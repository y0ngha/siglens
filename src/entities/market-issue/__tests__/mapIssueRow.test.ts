import { describe, expect, it } from 'vitest';
import {
    toIssueRecord,
    toIssueRecords,
    toStageEvent,
} from '../lib/mapIssueRow';
import type {
    MarketIssueDbRow,
    MarketIssueEventDbRow,
} from '../lib/mapIssueRow';
import { MarketIssueRowError } from '../lib/parseIssueJson';

/** jsonb는 저장·조회를 거친 값처럼 JSON 왕복을 통과시킨다. */
const roundTrip = (value: unknown): unknown =>
    JSON.parse(JSON.stringify(value));

function dbRow(overrides: Partial<MarketIssueDbRow> = {}): MarketIssueDbRow {
    return {
        id: '3f1c2b7a-9d54-4e0a-b6a1-6c1d2f8e9a01',
        slug: 'fomc-dec-rate-decision-20261210',
        market: 'us',
        topic: 'monetary_policy',
        eventKey: 'fomc-dec-rate-decision',
        titleKo: '연준, 기준금리 0.25%p 인하',
        summaryKo: '연준이 12월 회의에서 금리를 내렸어요.',
        stage: 'start',
        status: 'published',
        scheduled: true,
        firstSeen: new Date('2026-12-10T19:00:00Z'),
        lastSeen: new Date('2026-12-10T21:30:00Z'),
        articleCount: 14,
        outletCount: 6,
        reaction: roundTrip([
            { metric: 'us10y_bp', value: -9 },
            { metric: 'dxy_pct', value: -0.6 },
        ]),
        verification: roundTrip({
            verdict: 'pass',
            reasons: ['scheduled'],
            briefVerified: true,
        }),
        indexable: true,
        createdAt: new Date('2026-12-10T19:05:00Z'),
        updatedAt: new Date('2026-12-10T21:31:00Z'),
        ...overrides,
    };
}

describe('toIssueRecord', () => {
    it('날짜를 ISO 문자열로, jsonb를 모델로 바꾼다', () => {
        expect(toIssueRecord(dbRow())).toEqual({
            id: '3f1c2b7a-9d54-4e0a-b6a1-6c1d2f8e9a01',
            slug: 'fomc-dec-rate-decision-20261210',
            market: 'us',
            topic: 'monetary_policy',
            eventKey: 'fomc-dec-rate-decision',
            titleKo: '연준, 기준금리 0.25%p 인하',
            summaryKo: '연준이 12월 회의에서 금리를 내렸어요.',
            stage: 'start',
            status: 'published',
            scheduled: true,
            firstSeen: '2026-12-10T19:00:00.000Z',
            lastSeen: '2026-12-10T21:30:00.000Z',
            articleCount: 14,
            outletCount: 6,
            reaction: [
                { metric: 'us10y_bp', value: -9 },
                { metric: 'dxy_pct', value: -0.6 },
            ],
            verification: {
                verdict: 'pass',
                reasons: ['scheduled'],
                briefVerified: true,
            },
            indexable: true,
            createdAt: '2026-12-10T19:05:00.000Z',
            updatedAt: '2026-12-10T21:31:00.000Z',
        });
    });

    it('컬럼 기본값(reaction [], verification {})은 후보·미검증으로 읽는다', () => {
        const record = toIssueRecord(
            dbRow({ reaction: [], verification: {}, status: 'candidate' })
        );
        expect(record.reaction).toEqual([]);
        expect(record.verification).toEqual({
            verdict: 'candidate',
            reasons: [],
            briefVerified: false,
        });
    });

    it('verification의 peak(강도 최고치)를 읽는다', () => {
        const record = toIssueRecord(
            dbRow({
                verification: roundTrip({
                    verdict: 'pass',
                    reasons: [],
                    briefVerified: false,
                    peak: 2.4,
                }),
            })
        );
        expect(record.verification.peak).toBe(2.4);
    });

    it('verification의 koreaImplication(한국 투자자에게 주는 의미)을 읽는다', () => {
        const record = toIssueRecord(
            dbRow({
                verification: roundTrip({
                    verdict: 'pass',
                    reasons: [],
                    briefVerified: true,
                    koreaImplication: '원/달러 환율에 부담이 될 수 있어요.',
                }),
            })
        );
        expect(record.verification.koreaImplication).toBe(
            '원/달러 환율에 부담이 될 수 있어요.'
        );
    });

    it.each([
        ['문자열이 아니다', 3],
        ['공백뿐이다', '   '],
    ])(
        'verification의 koreaImplication이 %s이면 행을 버리지 않고 생략한다',
        (_label, koreaImplication) => {
            const record = toIssueRecord(
                dbRow({
                    verification: roundTrip({
                        verdict: 'pass',
                        reasons: [],
                        briefVerified: true,
                        koreaImplication,
                    }),
                })
            );
            expect('koreaImplication' in record.verification).toBe(false);
        }
    );

    it('verification의 seo(자가 점검 기록)를 읽는다', () => {
        const record = toIssueRecord(
            dbRow({
                verification: roundTrip({
                    verdict: 'pass',
                    reasons: [],
                    briefVerified: true,
                    seo: { reasons: ['too_similar'], similarity: 0.72 },
                }),
            })
        );
        expect(record.verification.seo).toEqual({
            reasons: ['too_similar'],
            similarity: 0.72,
        });
    });

    it.each([
        ['객체가 아니다', 'bad'],
        ['reasons가 배열이 아니다', { reasons: 'x', similarity: 0.1 }],
        ['reasons에 문자열이 아닌 값이 있다', { reasons: [1], similarity: 0 }],
    ])(
        'verification의 seo가 %s이면 행을 버리지 않고 seo만 생략한다',
        (_label, seo) => {
            const record = toIssueRecord(
                dbRow({
                    verification: roundTrip({
                        verdict: 'pass',
                        reasons: [],
                        briefVerified: true,
                        seo,
                    }),
                })
            );
            expect(record.verification).toEqual({
                verdict: 'pass',
                reasons: [],
                briefVerified: true,
            });
        }
    );

    it('seo의 similarity가 숫자가 아니면 null로 읽는다', () => {
        const record = toIssueRecord(
            dbRow({
                verification: roundTrip({
                    verdict: 'pass',
                    reasons: [],
                    briefVerified: true,
                    seo: { reasons: [], similarity: 'x' },
                }),
            })
        );
        expect(record.verification.seo).toEqual({
            reasons: [],
            similarity: null,
        });
    });

    it.each([
        ['문자열', 'high'],
        ['음수', -1],
        ['null', null],
    ])(
        'verification의 peak가 %s이면 행을 버리지 않고 peak만 생략한다',
        (_label, peak) => {
            const record = toIssueRecord(
                dbRow({
                    verification: roundTrip({
                        verdict: 'pass',
                        reasons: [],
                        briefVerified: false,
                        peak,
                    }),
                })
            );
            expect(record.verification).toEqual({
                verdict: 'pass',
                reasons: [],
                briefVerified: false,
            });
        }
    );

    it.each([
        ['reaction이 배열이 아니다', { reaction: { metric: 'x' } }],
        [
            'reaction 항목의 value가 숫자가 아니다',
            { reaction: [{ metric: 'x', value: '1' }] },
        ],
        [
            'reaction 항목의 value가 유한하지 않다 (JSON null)',
            { reaction: roundTrip([{ metric: 'x', value: NaN }]) },
        ],
        [
            'verification의 verdict가 모르는 값이다',
            {
                verification: {
                    verdict: 'maybe',
                    reasons: [],
                    briefVerified: false,
                },
            },
        ],
        [
            'verification의 reasons에 문자열이 아닌 것이 있다',
            {
                verification: {
                    verdict: 'pass',
                    reasons: [1],
                    briefVerified: true,
                },
            },
        ],
        [
            'verification에 briefVerified가 없다',
            { verification: { verdict: 'pass', reasons: [] } },
        ],
    ] as const)('%s면 던진다', (_label, overrides) => {
        expect(() =>
            toIssueRecord(dbRow(overrides as Partial<MarketIssueDbRow>))
        ).toThrow(MarketIssueRowError);
    });

    it('던지는 에러에 슬러그와 열 이름이 담긴다', () => {
        expect(() => toIssueRecord(dbRow({ reaction: 'x' }))).toThrow(
            'slug=fomc-dec-rate-decision-20261210, column=reaction'
        );
    });
});

describe('toIssueRecords', () => {
    it('깨진 행은 건너뛰고 onSkip으로 알리며 나머지는 그대로 돌려준다', () => {
        const skipped: string[] = [];
        const records = toIssueRecords(
            [
                dbRow({ slug: 'a' }),
                dbRow({ slug: 'bad', reaction: 'x' }),
                dbRow({ slug: 'c' }),
            ],
            error => skipped.push(error.message)
        );
        expect(records.map(record => record.slug)).toEqual(['a', 'c']);
        expect(skipped).toEqual([
            '[market-issue] market_issues row is corrupt: slug=bad, column=reaction',
        ]);
    });

    it('행 모양 에러가 아니면 삼키지 않고 던진다', () => {
        expect(() =>
            toIssueRecords(
                [
                    {
                        ...dbRow(),
                        firstSeen: null,
                    } as unknown as MarketIssueDbRow,
                ],
                () => {}
            )
        ).toThrow(TypeError);
    });
});

describe('toStageEvent', () => {
    const eventRow = (
        overrides: Partial<MarketIssueEventDbRow> = {}
    ): MarketIssueEventDbRow => ({
        id: '9a8b7c6d-1111-4222-8333-444455556666',
        issueId: '3f1c2b7a-9d54-4e0a-b6a1-6c1d2f8e9a01',
        stage: 'escalate',
        at: new Date('2026-12-10T20:00:00Z'),
        reaction: roundTrip([{ metric: 'vix_pct', value: 12 }]),
        ...overrides,
    });

    it('날짜를 ISO로, 반응을 모델로 바꾼다', () => {
        expect(toStageEvent(eventRow(), 's')).toEqual({
            id: '9a8b7c6d-1111-4222-8333-444455556666',
            issueId: '3f1c2b7a-9d54-4e0a-b6a1-6c1d2f8e9a01',
            stage: 'escalate',
            at: '2026-12-10T20:00:00.000Z',
            reaction: [{ metric: 'vix_pct', value: 12 }],
        });
    });

    it('반응이 null이면 null이다', () => {
        expect(toStageEvent(eventRow({ reaction: null }), 's').reaction).toBe(
            null
        );
    });
});

describe('toIssueRecord: 브리프 시도 기록(verification.brief)', () => {
    const brief = {
        rejections: 1,
        lastAttemptAt: '2026-12-10T20:00:00.000Z',
        promptVersions: '2026-12-10.1/2026-12-10.1',
        problems: ['number: 3.2%'],
    };

    it('저장된 시도 기록을 그대로 읽는다', () => {
        const record = toIssueRecord(
            dbRow({
                verification: roundTrip({
                    verdict: 'pass',
                    reasons: [],
                    briefVerified: false,
                    brief,
                }),
            })
        );

        expect(record.verification.brief).toEqual(brief);
    });

    it('공급자 오류 횟수(providerFailures)를 읽는다', () => {
        const record = toIssueRecord(
            dbRow({
                verification: roundTrip({
                    verdict: 'pass',
                    reasons: [],
                    briefVerified: false,
                    brief: { ...brief, providerFailures: 3 },
                }),
            })
        );

        expect(record.verification.brief?.providerFailures).toBe(3);
    });

    it.each([-1, 1.5, 'x', 0])(
        '모양이 틀리거나 0인 providerFailures(%s)는 생략하고 나머지 기록은 살린다',
        providerFailures => {
            const record = toIssueRecord(
                dbRow({
                    verification: roundTrip({
                        verdict: 'pass',
                        reasons: [],
                        briefVerified: false,
                        brief: { ...brief, providerFailures },
                    }),
                })
            );

            expect(record.verification.brief).toEqual(brief);
        }
    );

    it('기록이 없는 옛 행은 brief 없이 읽는다', () => {
        const record = toIssueRecord(dbRow());

        expect(record.verification.brief).toBeUndefined();
    });

    it.each([
        ['횟수가 음수', { ...brief, rejections: -1 }],
        ['시각이 날짜가 아님', { ...brief, lastAttemptAt: 'yesterday' }],
        ['problems가 문자열 배열이 아님', { ...brief, problems: [1] }],
        ['객체가 아님', 'oops'],
    ])('깨진 기록(%s)은 버리고 행 전체는 살린다', (_label, broken) => {
        const record = toIssueRecord(
            dbRow({
                verification: roundTrip({
                    verdict: 'pass',
                    reasons: [],
                    briefVerified: false,
                    brief: broken,
                }),
            })
        );

        expect(record.verification.brief).toBeUndefined();
        expect(record.verification.briefVerified).toBe(false);
    });
});
