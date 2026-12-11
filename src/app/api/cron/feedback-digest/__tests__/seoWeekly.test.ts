import { issueRecord } from '@/__tests__/fixtures/marketIssueFixtures';
import type { MarketArticleWeeklyRow } from '@/entities/market-article/api/marketArticleRepository';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import {
    DATA_ONLY_ALERT_RATE,
    renderSeoWeekly,
    summarizeSeoWeek,
    type SeoWeeklyInput,
} from '../seoWeekly';

// 2026-12-14(월) KST 아침. 글 사이트맵 창은 60일, 이슈는 90일이다.
const NOW = new Date('2026-12-13T23:05:00Z');

function article(
    overrides: Partial<MarketArticleWeeklyRow> = {}
): MarketArticleWeeklyRow {
    return {
        kind: 'close',
        market: 'us',
        sessionDate: '2026-12-10',
        status: 'published',
        indexable: true,
        model: 'deepseek-v4.1-pro',
        verification: { attempts: [{ check: null, review: null }] },
        ...overrides,
    };
}

function input(overrides: Partial<SeoWeeklyInput> = {}): SeoWeeklyInput {
    return {
        now: NOW,
        articles: [],
        issues: { published: [], retiredCount: 0 },
        guides: { publishedCount: 0, noindex: [], heldBack: [] },
        marketWrap: { subscribers: 0, addedSince: 0, unsubscribedSince: 0 },
        ...overrides,
    };
}

function kindOf(report: ReturnType<typeof summarizeSeoWeek>, label: string) {
    return report.kinds.find(kind => kind.label === label);
}

function withSeo(
    issue: MarketIssueRecord,
    seo: { reasons: string[]; similarity: number | null }
): MarketIssueRecord {
    return { ...issue, verification: { ...issue.verification, seo } };
}

describe('summarizeSeoWeek: 종류별 수', () => {
    it('글은 종류마다 발행·색인 대상·사이트맵 수를 센다', () => {
        const report = summarizeSeoWeek(
            input({
                articles: [
                    article({ sessionDate: '2026-12-09' }),
                    article({ sessionDate: '2026-12-10', indexable: false }),
                    article({ kind: 'preopen', sessionDate: '2026-12-10' }),
                    article({
                        sessionDate: '2026-12-11',
                        status: 'data_only',
                        indexable: false,
                        model: null,
                    }),
                ],
            })
        );

        expect(report.kinds.slice(0, 2)).toEqual([
            {
                label: '미국 장 마감 글',
                published: 2,
                indexable: 1,
                noindex: 1,
                inSitemap: 1,
            },
            {
                label: '미국 장 시작 전 글',
                published: 1,
                indexable: 1,
                noindex: 0,
                inSitemap: 1,
            },
        ]);
    });

    it('색인 대상이어도 사이트맵 창(60일) 밖의 세션은 사이트맵에 세지 않는다', () => {
        const report = summarizeSeoWeek(
            input({
                articles: [article({ sessionDate: '2026-09-01' })],
            })
        );

        expect(kindOf(report, '미국 장 마감 글')).toMatchObject({
            indexable: 1,
            inSitemap: 0,
        });
    });

    it('이슈는 isIssueIndexable 판정을 그대로 쓴다(매체·기사 수, SEO 점검)', () => {
        const report = summarizeSeoWeek(
            input({
                issues: {
                    published: [
                        issueRecord({ outletCount: 4, articleCount: 7 }),
                        issueRecord({
                            slug: 'few',
                            outletCount: 2,
                            articleCount: 7,
                        }),
                        withSeo(
                            issueRecord({
                                slug: 'dup',
                                outletCount: 4,
                                articleCount: 7,
                            }),
                            { reasons: ['too_similar'], similarity: 0.8 }
                        ),
                    ],
                    retiredCount: 2,
                },
            })
        );

        expect(kindOf(report, '주요 이슈')).toEqual({
            label: '주요 이슈',
            published: 3,
            indexable: 1,
            noindex: 2,
            inSitemap: 1,
        });
        expect(report.issues).toEqual({ published: 3, retired: 2 });
    });

    it('마지막 기사가 90일 창 밖인 이슈는 사이트맵에 세지 않는다', () => {
        const report = summarizeSeoWeek(
            input({
                issues: {
                    published: [
                        issueRecord({
                            outletCount: 4,
                            articleCount: 7,
                            lastSeen: new Date('2026-08-01T00:00:00Z'),
                        }),
                    ],
                    retiredCount: 0,
                },
            })
        );

        expect(kindOf(report, '주요 이슈')).toMatchObject({
            indexable: 1,
            inSitemap: 0,
        });
    });

    it('SEO 점검에 걸린 공개 글은 색인 대상과 사이트맵에서 뺀다', () => {
        const report = summarizeSeoWeek(
            input({
                guides: {
                    publishedCount: 3,
                    noindex: [
                        {
                            title: '스프레드란',
                            generation: {
                                seo: {
                                    reasons: ['too_similar'],
                                    similarity: 0.9,
                                },
                            },
                        },
                    ],
                    heldBack: [],
                },
            })
        );

        expect(kindOf(report, '생성 해설')).toEqual({
            label: '생성 해설',
            published: 3,
            indexable: 2,
            noindex: 1,
            inSitemap: 2,
        });
        expect(report.failures).toEqual([
            {
                label: '생성 해설(공개, noindex) 스프레드란',
                reasons: ['too_similar'],
                similarity: 0.9,
            },
        ]);
    });

    it('생성 해설은 점검에 걸린 글이 없으면 공개된 글이 곧 색인 대상이다', () => {
        const report = summarizeSeoWeek(
            input({
                guides: { publishedCount: 1, noindex: [], heldBack: [] },
            })
        );

        expect(kindOf(report, '생성 해설')).toEqual({
            label: '생성 해설',
            published: 1,
            indexable: 1,
            noindex: 0,
            inSitemap: 1,
        });
    });
});

describe('summarizeSeoWeek: 시장별 장 시작 전 글', () => {
    it('미국·한국 글을 종류와 시장마다 따로 세고 색인 대상과 noindex를 가른다', () => {
        const report = summarizeSeoWeek(
            input({
                articles: [
                    article({ kind: 'preopen', market: 'us' }),
                    article({
                        kind: 'preopen',
                        market: 'us',
                        sessionDate: '2026-12-09',
                        indexable: false,
                    }),
                    article({ kind: 'preopen', market: 'kr' }),
                    article({ kind: 'close', market: 'kr' }),
                    article({
                        kind: 'close',
                        market: 'kr',
                        sessionDate: '2026-12-09',
                        indexable: false,
                    }),
                    article({
                        kind: 'close',
                        market: 'kr',
                        sessionDate: '2026-12-08',
                        status: 'data_only',
                        indexable: false,
                    }),
                ],
            })
        );

        expect(
            report.kinds
                .slice(0, 4)
                .map(kind => [
                    kind.label,
                    kind.published,
                    kind.indexable,
                    kind.noindex,
                ])
        ).toEqual([
            ['미국 장 마감 글', 0, 0, 0],
            ['미국 장 시작 전 글', 2, 1, 1],
            ['한국 장 마감 글', 2, 1, 1],
            ['한국 장 시작 전 글', 1, 1, 0],
        ]);
    });

    it('점검에 걸린 글의 이름에 시장이 들어간다', () => {
        const report = summarizeSeoWeek(
            input({
                articles: [
                    article({
                        kind: 'preopen',
                        market: 'kr',
                        indexable: false,
                        verification: {
                            attempts: [],
                            seo: {
                                indexable: false,
                                reasons: ['too_similar_cross_kind'],
                                similarity: null,
                            },
                        },
                    }),
                ],
            })
        );

        expect(report.failures).toEqual([
            {
                label: '한국 장 시작 전 글 2026-12-10',
                reasons: ['too_similar_cross_kind'],
                similarity: null,
            },
        ]);
    });

    it('메일은 장 시작 전 글만 시장별로 색인 비율을 따로 싣는다', () => {
        const report = summarizeSeoWeek(
            input({
                articles: [
                    article({ kind: 'preopen', market: 'us' }),
                    article({
                        kind: 'preopen',
                        market: 'kr',
                        indexable: false,
                    }),
                    article({ kind: 'close', market: 'us' }),
                ],
            })
        );

        const { text } = renderSeoWeekly(report);

        expect(text).toContain('장 시작 전 글 색인 비율(시장별)');
        expect(text).toContain(
            '- 미국 장 시작 전 글: 색인 대상 1편, noindex 0편 (100%)'
        );
        expect(text).toContain(
            '- 한국 장 시작 전 글: 색인 대상 0편, noindex 1편 (0%)'
        );
        expect(text).not.toContain('- 미국 장 마감 글: 색인 대상');
    });
});

describe('summarizeSeoWeek: 자가 점검 실패', () => {
    it('색인하지 않은 글은 이유와 유사도를 싣고, 색인한 글과 표만 낸 글은 싣지 않는다', () => {
        const report = summarizeSeoWeek(
            input({
                articles: [
                    article({
                        indexable: false,
                        verification: {
                            attempts: [],
                            seo: {
                                indexable: false,
                                reasons: ['too_similar'],
                                similarity: 0.71,
                            },
                        },
                    }),
                    article({ sessionDate: '2026-12-09' }),
                    article({
                        sessionDate: '2026-12-11',
                        status: 'data_only',
                        indexable: false,
                    }),
                ],
            })
        );

        expect(report.failures).toEqual([
            {
                label: '미국 장 마감 글 2026-12-10',
                reasons: ['too_similar'],
                similarity: 0.71,
            },
        ]);
    });

    it('이슈의 이유와 막힌 생성 해설을 함께 싣는다(해설은 SEO 이유가 없으면 감사 미통과)', () => {
        const report = summarizeSeoWeek(
            input({
                issues: {
                    published: [
                        withSeo(issueRecord(), {
                            reasons: ['description_length'],
                            similarity: null,
                        }),
                    ],
                    retiredCount: 0,
                },
                guides: {
                    publishedCount: 1,
                    noindex: [
                        {
                            title: '스프레드란',
                            generation: {
                                seo: {
                                    reasons: ['too_similar'],
                                    similarity: 0.9,
                                },
                            },
                        },
                    ],
                    heldBack: [
                        {
                            title: 'CPI란',
                            // 감사 실패 글에 SEO 이유가 함께 있어도 공개를 막은 것은 감사다.
                            generation: {
                                seo: {
                                    reasons: ['description_length'],
                                    similarity: null,
                                },
                            },
                        },
                    ],
                },
            })
        );

        expect(report.failures.map(f => [f.label, f.reasons])).toEqual([
            ['이슈 미국 도매물가 급등', ['description_length']],
            ['생성 해설(공개, noindex) 스프레드란', ['too_similar']],
            ['생성 해설(비공개) CPI란', ['audit_failed']],
        ]);
    });

    it('verification이 이상한 모양이어도 던지지 않고 이유 없이 싣는다', () => {
        const report = summarizeSeoWeek(
            input({
                articles: [
                    article({ indexable: false, verification: 'broken' }),
                ],
            })
        );

        expect(report.failures).toEqual([
            {
                label: '미국 장 마감 글 2026-12-10',
                reasons: [],
                similarity: null,
            },
        ]);
    });
});

describe('summarizeSeoWeek: 검증 통과율', () => {
    it('서술을 시도한 글만 센다(표 전용 글과 실패 행 제외), 첫 시도 통과를 따로 센다', () => {
        const report = summarizeSeoWeek(
            input({
                articles: [
                    article({ sessionDate: '2026-12-07' }),
                    article({
                        sessionDate: '2026-12-08',
                        verification: {
                            attempts: [
                                { check: null, review: null },
                                { check: null, review: null },
                            ],
                        },
                    }),
                    article({
                        sessionDate: '2026-12-09',
                        status: 'data_only',
                        indexable: false,
                    }),
                    article({
                        sessionDate: '2026-12-10',
                        status: 'data_only',
                        indexable: false,
                        model: null,
                    }),
                ],
            })
        );

        expect(report.verification).toEqual({
            attempted: 3,
            published: 2,
            dataOnly: 1,
            firstTryPassed: 1,
        });
    });
});

describe('renderSeoWeekly', () => {
    const FULL = summarizeSeoWeek(
        input({
            articles: [
                article({
                    indexable: false,
                    verification: {
                        attempts: [],
                        seo: {
                            indexable: false,
                            reasons: ['too_similar'],
                            similarity: 0.71,
                        },
                    },
                }),
                article({
                    sessionDate: '2026-12-09',
                    status: 'data_only',
                    indexable: false,
                }),
            ],
            issues: { published: [issueRecord()], retiredCount: 1 },
            marketWrap: {
                subscribers: 12,
                addedSince: 3,
                unsubscribedSince: 4,
            },
        })
    );

    it('종류별 표와 실패, 검증, 이슈, 구독 현황을 한국어로 싣는다', () => {
        const { text } = renderSeoWeekly(FULL);

        expect(text).toContain('[이번 주 SEO 발행 현황]');
        expect(text).toContain('- 미국 장 마감 글: 1 / 0 / 1 / 0');
        expect(text).toContain(
            '- 미국 장 마감 글 2026-12-10: 직전 글과 너무 비슷함, 직전 글과 71% 비슷함'
        );
        expect(text).toContain('- 검증 통과율: 50% (1/2)');
        expect(text).toContain('- 표만 나간 비율: 50% (1/2)');
        expect(text).toContain('발행 1건, 내려간 이슈 1건');
        expect(text).toContain(
            '구독자 12명, 이번 주 새 구독 3명, 이번 주 수신 거부 4건'
        );
        expect(text).not.toContain('지난주 구독자 수에');
    });

    it('표만 나간 비율이 기준을 넘으면 프롬프트 점검을 알린다', () => {
        expect(renderSeoWeekly(FULL).text).toContain(
            `${DATA_ONLY_ALERT_RATE * 100}%를 넘었어요. 프롬프트를 점검해 주세요`
        );
    });

    it('기준 이하면 경고 문구가 없다', () => {
        const report = summarizeSeoWeek(
            input({
                articles: [article(), article({ sessionDate: '2026-12-09' })],
            })
        );

        expect(renderSeoWeekly(report).text).not.toContain('프롬프트를 점검');
    });

    it('걸린 글이 없으면 그렇게 적고, 글이 없으면 검증 줄도 한 줄이다', () => {
        const { text } = renderSeoWeekly(summarizeSeoWeek(input()));

        expect(text).toContain('- 걸린 글이 없어요');
        expect(text).toContain('- 서술을 시도한 글이 없어요');
    });

    it('걸린 글이 많으면 8줄만 싣고 나머지는 건수로 줄인다', () => {
        const many = Array.from({ length: 10 }, (_, i) =>
            article({
                sessionDate: `2026-12-${String(i + 1).padStart(2, '0')}`,
                indexable: false,
            })
        );

        const { text } = renderSeoWeekly(
            summarizeSeoWeek(input({ articles: many }))
        );

        expect(text).toContain('- 외 2건');
    });

    it('HTML은 제목을 이스케이프한다', () => {
        const report = summarizeSeoWeek(
            input({
                guides: {
                    publishedCount: 0,
                    noindex: [],
                    heldBack: [{ title: '<b>x</b>', generation: null }],
                },
            })
        );

        const { html } = renderSeoWeekly(report);

        expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
        expect(html).not.toContain('<b>x</b>');
    });

    it('줄표와 가운뎃점을 쓰지 않는다(UW-6)', () => {
        const { text } = renderSeoWeekly(FULL);

        expect(/[—·]/.test(text)).toBe(false);
    });
});
