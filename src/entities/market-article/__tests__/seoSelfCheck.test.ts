import { describe, expect, it } from 'vitest';
import {
    MARKET_ARTICLE_MIN_NARRATIVE_CHARS,
    MARKET_PREOPEN_MIN_NARRATIVE_CHARS,
} from '@/shared/config/marketArticle';
import {
    DESCRIPTION_MAX_CHARS,
    DESCRIPTION_MIN_CHARS,
    TITLE_MAX_CHARS,
    TITLE_MIN_CHARS,
} from '@/shared/lib/seoCopyCheck';
import { NARRATIVE_SIMILARITY_THRESHOLD } from '@/shared/lib/textSimilarity';
import {
    MIN_INTERNAL_LINKS,
    MIN_PARAGRAPHS,
    MIN_PREOPEN_PARAGRAPHS,
    seoSelfCheck,
    type SeoSelfCheckInput,
} from '../lib/seoSelfCheck';
import type { MarketArticleNarrative } from '../model';
import {
    FIXTURE_INDICES,
    FIXTURE_NARRATIVE,
    FIXTURE_SECTORS,
} from './fixtures/usCloseSnapshot';
import { FIXTURE_FUTURES } from './fixtures/usPreopenSnapshot';

/** 서술의 공백 뺀 글자 수가 정확히 `chars`인 서술(단락 수는 `paragraphs`). */
function narrativeOfLength(
    chars: number,
    paragraphs = 3
): MarketArticleNarrative {
    const each = Math.floor(chars / paragraphs);
    const remainder = chars - each * paragraphs;
    return {
        summary: '',
        paragraphs: Array.from({ length: paragraphs }, (_, index) => ({
            topic: 'drivers' as const,
            body: '가'.repeat(each + (index === 0 ? remainder : 0)),
            sourceIds: [],
        })),
    };
}

const LONG_NARRATIVE = narrativeOfLength(
    MARKET_ARTICLE_MIN_NARRATIVE_CHARS + 20
);

const PASSING: SeoSelfCheckInput = {
    title: '12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승',
    description: FIXTURE_NARRATIVE.summary,
    narrative: LONG_NARRATIVE,
    snapshot: { indices: FIXTURE_INDICES, sectors: FIXTURE_SECTORS },
    internalLinkCount: 5,
    jsonLd: {
        headline: '12월 9일 미국 증시 마감',
        datePublished: '2026-12-09T21:40:00.000Z',
        url: 'https://siglens.io/market/daily/us/2026-12-09',
    },
    duplicateSession: false,
    similarity: 0.2,
};

describe('seoSelfCheck', () => {
    it('모든 조건을 채우면 색인 대상이다', () => {
        expect(seoSelfCheck(PASSING)).toEqual({ indexable: true, reasons: [] });
    });

    it('비교할 직전 글이 없어도(similarity null) 통과한다', () => {
        expect(seoSelfCheck({ ...PASSING, similarity: null }).indexable).toBe(
            true
        );
    });

    describe('제목', () => {
        it('하한 미만이면 title_length다', () => {
            const title = '가'.repeat(TITLE_MIN_CHARS - 1);
            expect(seoSelfCheck({ ...PASSING, title }).reasons).toEqual([
                'title_length',
            ]);
        });

        it('상한 초과면 title_length다', () => {
            const title = '가'.repeat(TITLE_MAX_CHARS + 1);
            expect(seoSelfCheck({ ...PASSING, title }).reasons).toEqual([
                'title_length',
            ]);
        });

        it('경계(하한·상한 정확히)는 통과한다', () => {
            for (const length of [TITLE_MIN_CHARS, TITLE_MAX_CHARS])
                expect(
                    seoSelfCheck({ ...PASSING, title: '가'.repeat(length) })
                        .reasons
                ).toEqual([]);
        });
    });

    describe('설명', () => {
        it('없으면 description_length다', () => {
            expect(
                seoSelfCheck({ ...PASSING, description: null }).reasons
            ).toEqual(['description_length']);
        });

        it('하한 미만·상한 초과면 description_length이고 경계는 통과한다', () => {
            const under = '가'.repeat(DESCRIPTION_MIN_CHARS - 1);
            const over = '가'.repeat(DESCRIPTION_MAX_CHARS + 1);
            expect(
                seoSelfCheck({ ...PASSING, description: under }).reasons
            ).toEqual(['description_length']);
            expect(
                seoSelfCheck({ ...PASSING, description: over }).reasons
            ).toEqual(['description_length']);
            for (const length of [DESCRIPTION_MIN_CHARS, DESCRIPTION_MAX_CHARS])
                expect(
                    seoSelfCheck({
                        ...PASSING,
                        description: '가'.repeat(length),
                    }).reasons
                ).toEqual([]);
        });
    });

    describe('서술', () => {
        it('서술이 없으면(data_only) no_narrative다', () => {
            expect(
                seoSelfCheck({ ...PASSING, narrative: null }).reasons
            ).toEqual(['no_narrative']);
        });

        it('최소 글자 수 직전은 narrative_too_short, 정확히 최소면 통과한다', () => {
            const under = narrativeOfLength(
                MARKET_ARTICLE_MIN_NARRATIVE_CHARS - 1
            );
            const exact = narrativeOfLength(MARKET_ARTICLE_MIN_NARRATIVE_CHARS);
            expect(
                seoSelfCheck({ ...PASSING, narrative: under }).reasons
            ).toEqual(['narrative_too_short']);
            expect(
                seoSelfCheck({ ...PASSING, narrative: exact }).reasons
            ).toEqual([]);
        });

        it('공백과 줄바꿈은 글자 수에 세지 않는다', () => {
            const padded: MarketArticleNarrative = {
                summary: '',
                paragraphs: narrativeOfLength(
                    MARKET_ARTICLE_MIN_NARRATIVE_CHARS - 1
                ).paragraphs.map(paragraph => ({
                    ...paragraph,
                    body: `${paragraph.body}   \n  `,
                })),
            };
            expect(
                seoSelfCheck({ ...PASSING, narrative: padded }).reasons
            ).toEqual(['narrative_too_short']);
        });

        it('단락이 최소보다 적으면 paragraph_count다', () => {
            const two = narrativeOfLength(
                MARKET_ARTICLE_MIN_NARRATIVE_CHARS + 50,
                MIN_PARAGRAPHS - 1
            );
            expect(
                seoSelfCheck({ ...PASSING, narrative: two }).reasons
            ).toEqual(['paragraph_count']);
        });
    });

    describe('표와 링크', () => {
        it('지수나 섹터 표가 비면 no_tables다', () => {
            expect(
                seoSelfCheck({
                    ...PASSING,
                    snapshot: { indices: [], sectors: FIXTURE_SECTORS },
                }).reasons
            ).toEqual(['no_tables']);
            expect(
                seoSelfCheck({
                    ...PASSING,
                    snapshot: { indices: FIXTURE_INDICES, sectors: [] },
                }).reasons
            ).toEqual(['no_tables']);
        });

        it('내부 링크가 하한 미만이면 internal_links이고 하한은 통과한다', () => {
            expect(
                seoSelfCheck({
                    ...PASSING,
                    internalLinkCount: MIN_INTERNAL_LINKS - 1,
                }).reasons
            ).toEqual(['internal_links']);
            expect(
                seoSelfCheck({
                    ...PASSING,
                    internalLinkCount: MIN_INTERNAL_LINKS,
                }).reasons
            ).toEqual([]);
        });
    });

    describe('JSON-LD 필수 필드', () => {
        it.each(['headline', 'datePublished', 'url'] as const)(
            '%s가 null이면 jsonld_missing_field다',
            field => {
                expect(
                    seoSelfCheck({
                        ...PASSING,
                        jsonLd: { ...PASSING.jsonLd, [field]: null },
                    }).reasons
                ).toEqual(['jsonld_missing_field']);
            }
        );

        it('공백뿐인 값도 비어 있는 것으로 본다', () => {
            expect(
                seoSelfCheck({
                    ...PASSING,
                    jsonLd: { ...PASSING.jsonLd, url: '   ' },
                }).reasons
            ).toEqual(['jsonld_missing_field']);
        });
    });

    describe('중복과 유사도', () => {
        it('같은 세션이 이미 발행됐으면 duplicate_session이다', () => {
            expect(
                seoSelfCheck({ ...PASSING, duplicateSession: true }).reasons
            ).toEqual(['duplicate_session']);
        });

        it('유사도가 임계값 직전이면 통과, 임계값이면 too_similar다', () => {
            expect(
                seoSelfCheck({
                    ...PASSING,
                    similarity: NARRATIVE_SIMILARITY_THRESHOLD - 0.01,
                }).reasons
            ).toEqual([]);
            expect(
                seoSelfCheck({
                    ...PASSING,
                    similarity: NARRATIVE_SIMILARITY_THRESHOLD,
                }).reasons
            ).toEqual(['too_similar']);
        });

        it('다른 종류 글과의 유사도는 같은 임계값에서 too_similar_cross_kind다(직전 글 점검과 별개 이유)', () => {
            expect(
                seoSelfCheck({
                    ...PASSING,
                    crossKindSimilarity: NARRATIVE_SIMILARITY_THRESHOLD - 0.01,
                }).reasons
            ).toEqual([]);
            expect(
                seoSelfCheck({
                    ...PASSING,
                    crossKindSimilarity: NARRATIVE_SIMILARITY_THRESHOLD,
                }).reasons
            ).toEqual(['too_similar_cross_kind']);
            expect(
                seoSelfCheck({
                    ...PASSING,
                    similarity: 0.9,
                    crossKindSimilarity: 0.9,
                }).reasons
            ).toEqual(['too_similar', 'too_similar_cross_kind']);
        });

        it('다른 종류 글을 비교하지 않았으면(null·생략) 걸리지 않는다', () => {
            expect(
                seoSelfCheck({ ...PASSING, crossKindSimilarity: null }).reasons
            ).toEqual([]);
        });
    });

    it('여러 조건이 걸리면 이유를 모두 돌려준다', () => {
        const result = seoSelfCheck({
            ...PASSING,
            narrative: null,
            internalLinkCount: 0,
            duplicateSession: true,
        });
        expect(result.indexable).toBe(false);
        expect(result.reasons).toEqual([
            'no_narrative',
            'internal_links',
            'duplicate_session',
        ]);
    });
});

describe('seoSelfCheck: 장 시작 전 글', () => {
    const PREOPEN: SeoSelfCheckInput = {
        ...PASSING,
        title: '12월 10일 미국 증시 개장 전: S&P 500 선물 0.30% 상승',
        snapshot: { futures: FIXTURE_FUTURES },
        narrative: narrativeOfLength(
            MARKET_PREOPEN_MIN_NARRATIVE_CHARS + 10,
            2
        ),
        internalLinkCount: 4,
    };

    it('짧은 판(2단락, 마감 글보다 낮은 글자 수)도 모든 조건을 채우면 색인 대상이다', () => {
        expect(MARKET_PREOPEN_MIN_NARRATIVE_CHARS).toBeLessThan(
            MARKET_ARTICLE_MIN_NARRATIVE_CHARS
        );
        expect(seoSelfCheck(PREOPEN)).toEqual({ indexable: true, reasons: [] });
    });

    it('단락 하한은 2개다: 1개면 paragraph_count, 마감 글이라면 2개도 부족하다', () => {
        expect(MIN_PREOPEN_PARAGRAPHS).toBe(2);
        expect(
            seoSelfCheck({
                ...PREOPEN,
                narrative: narrativeOfLength(
                    MARKET_PREOPEN_MIN_NARRATIVE_CHARS + 10,
                    1
                ),
            }).reasons
        ).toEqual(['paragraph_count']);
        expect(
            seoSelfCheck({
                ...PASSING,
                narrative: narrativeOfLength(
                    MARKET_ARTICLE_MIN_NARRATIVE_CHARS + 20,
                    2
                ),
            }).reasons
        ).toEqual(['paragraph_count']);
    });

    it('서술 글자 수 하한 직전은 narrative_too_short이고 하한은 통과한다', () => {
        expect(
            seoSelfCheck({
                ...PREOPEN,
                narrative: narrativeOfLength(
                    MARKET_PREOPEN_MIN_NARRATIVE_CHARS - 1,
                    2
                ),
            }).reasons
        ).toEqual(['narrative_too_short']);
        expect(
            seoSelfCheck({
                ...PREOPEN,
                narrative: narrativeOfLength(
                    MARKET_PREOPEN_MIN_NARRATIVE_CHARS,
                    2
                ),
            }).indexable
        ).toBe(true);
    });

    describe('한국 장 시작 전 글: 발표 일정이 없는 날', () => {
        const KR_PREOPEN: SeoSelfCheckInput = {
            ...PREOPEN,
            title: '12월 14일 코스피 개장 전: 코스피 200 선물 전 거래일 5.55% 하락',
            snapshot: {
                fx: [
                    {
                        symbol: 'USDKRW',
                        nameKo: '원/달러',
                        price: 1325.36,
                        changePct: -0.37,
                        asOf: null,
                    },
                ],
                usOvernight: null,
            },
        };
        const narrativeOf = (
            summaryChars: number,
            bodyChars: number,
            scheduleChars: number
        ): MarketArticleNarrative => ({
            summary: '가'.repeat(summaryChars),
            paragraphs: [
                {
                    topic: 'overnight_futures',
                    body: '나'.repeat(bodyChars),
                    sourceIds: [],
                },
                {
                    topic: 'today_schedule',
                    body: '다'.repeat(scheduleChars),
                    sourceIds: [],
                },
            ],
        });

        it('하한은 200이다', () => {
            expect(MARKET_PREOPEN_MIN_NARRATIVE_CHARS).toBe(200);
        });

        it('본문 단락이 충실하고 일정이 한 문장뿐인 글(실측 50 + 162 + 28 = 240자)은 색인 대상이다', () => {
            expect(
                seoSelfCheck({
                    ...KR_PREOPEN,
                    narrative: narrativeOf(50, 162, 28),
                })
            ).toEqual({ indexable: true, reasons: [] });
        });

        it('본문이 한두 문장뿐이라 일정 한 줄을 더해도 하한에 못 닿는 얇은 글은 noindex다', () => {
            expect(
                seoSelfCheck({
                    ...KR_PREOPEN,
                    narrative: narrativeOf(50, 100, 28),
                }).reasons
            ).toEqual(['narrative_too_short']);
        });
    });

    it('선물 표가 비면 no_tables다', () => {
        expect(
            seoSelfCheck({ ...PREOPEN, snapshot: { futures: [] } }).reasons
        ).toEqual(['no_tables']);
    });
});

describe('seoSelfCheck: 한국 글', () => {
    const KR_CLOSE: SeoSelfCheckInput = {
        ...PASSING,
        title: '12월 11일 코스피 마감: 코스피 1.20% 상승, 코스닥 0.80% 하락',
        snapshot: { indices: FIXTURE_INDICES, sectors: FIXTURE_SECTORS },
    };
    const KR_PREOPEN: SeoSelfCheckInput = {
        ...PASSING,
        title: '12월 11일 코스피 개장 전: 간밤 S&P 500 보합, 나스닥 0.16% 상승',
        snapshot: { fx: [FIXTURE_INDICES[0]], usOvernight: null },
        narrative: narrativeOfLength(
            MARKET_PREOPEN_MIN_NARRATIVE_CHARS + 10,
            2
        ),
        internalLinkCount: 3,
    };

    it('한국 마감 글은 미국 마감 글과 같은 기준(3단락, 400자)이다', () => {
        expect(
            seoSelfCheck({
                ...KR_CLOSE,
                narrative: narrativeOfLength(
                    MARKET_ARTICLE_MIN_NARRATIVE_CHARS + 20,
                    2
                ),
            }).reasons
        ).toEqual(['paragraph_count']);
    });

    it('한국 개장 전 글은 선물 없이도(환율 표만 있어도) 짧은 판 기준으로 색인 대상이다', () => {
        expect(seoSelfCheck(KR_PREOPEN)).toEqual({
            indexable: true,
            reasons: [],
        });
    });

    it('한국 개장 전 글의 단락 하한은 2개다', () => {
        expect(
            seoSelfCheck({
                ...KR_PREOPEN,
                narrative: narrativeOfLength(
                    MARKET_PREOPEN_MIN_NARRATIVE_CHARS + 10,
                    1
                ),
            }).reasons
        ).toEqual(['paragraph_count']);
    });

    it('한국 개장 전 글은 환율도 간밤 미국 지수도 없으면 no_tables다', () => {
        expect(
            seoSelfCheck({
                ...KR_PREOPEN,
                snapshot: { fx: [], usOvernight: null },
            }).reasons
        ).toEqual(['no_tables']);
    });

    it('한국 개장 전 글은 간밤 미국 지수 표만 있어도 표가 있는 것이다', () => {
        expect(
            seoSelfCheck({
                ...KR_PREOPEN,
                snapshot: {
                    fx: [],
                    usOvernight: {
                        sessionDate: '2026-12-10',
                        title: 't',
                        path: '/market/daily/us/2026-12-10',
                        rows: [FIXTURE_INDICES[0]],
                    },
                },
            }).indexable
        ).toBe(true);
    });
});
