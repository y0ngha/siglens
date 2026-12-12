vi.mock('server-only', () => ({}));
const intl = vi.hoisted(() => ({ failTranslations: false }));
vi.mock('next-intl/server', async () => {
    const { nextIntlServerStub } =
        await import('@/shared/test-utils/catalogTranslator');
    const stub = nextIntlServerStub();
    return {
        ...stub,
        getTranslations: (arg: Parameters<typeof stub.getTranslations>[0]) => {
            if (intl.failTranslations)
                return Promise.reject(new Error('catalog unavailable'));
            return stub.getTranslations(arg);
        },
    };
});

const cache = vi.hoisted(() => ({
    loadActiveIssuesStatic: vi.fn(),
    loadIssuePageStatic: vi.fn(),
    loadPublicIssueListStatic: vi.fn(),
}));
vi.mock('@/entities/market-issue/api/marketIssueStaticCache', async () => {
    const actual = await vi.importActual<
        typeof import('@/entities/market-issue/api/marketIssueStaticCache')
    >('@/entities/market-issue/api/marketIssueStaticCache');
    return { ...actual, ...cache };
});
vi.mock('@/shared/lib/logToolDegrade', () => ({ logToolDegrade: vi.fn() }));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    ISSUE_SLUG,
    ISSUE_SUMMARY,
    ISSUE_TITLE,
    issueDbRow,
    issueRecord,
    timelineArticles,
} from '@/__tests__/fixtures/marketIssueFixtures';
import { toListItem } from '@/entities/market-issue/lib/issueSummaries';
import type { MarketIssueDbRow } from '@/entities/market-issue/lib/mapIssueRow';
import { getMarketIssueTool } from '@/features/agent-tools/server/tools/getMarketIssue';
import { MARKET_ISSUE_RESULT_NOTES } from '@/features/agent-tools/spec/resultNotes';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';

const ctx = {
    userId: 'u',
    tier: 'member' as const,
    locale: 'ko' as const,
    signal: new AbortController().signal,
};
const rt = {
    analysisModel: 'deepseek-v4.1-flash' as const,
    ensureSymbolData: async (): Promise<void> => {},
};
const run = (args: Record<string, unknown>) =>
    getMarketIssueTool(args, ctx, rt);

const NOW = '2026-12-11T08:00:00.000Z';
const found = <T>(value: T) => ({ status: 'found' as const, value });
const MISSING = { status: 'missing' as const };
const DEGRADED = { status: 'degraded' as const };

const FED_SLUG = 'fed-rate-hike-fears-20261209';
const EXPLAINER = {
    titleKo: '연준 금리 결정은 이렇게 움직여요',
    summaryKo: '연준은 공개시장위원회에서 기준금리를 정해요.',
    sections: [
        { heading: '누가 정하나', body: '가'.repeat(900), sourceIds: ['s1'] },
        { heading: '무엇을 보나', body: '나'.repeat(900), sourceIds: ['s1'] },
    ],
    sources: [
        {
            id: 's1',
            publisher: 'federalreserve.gov',
            url: 'https://www.federalreserve.gov/monetarypolicy/openmarket.htm',
            title: 'Open Market Operations',
        },
    ],
    generatedAt: '2026-12-10T10:00:00.000Z',
    model: 'deepseek-v4.1-pro',
    promptVersions: '1/1',
};

/** 연준 금리 인상 이슈: 미국 시장 구조 주제가 아니라 한국 의미는 없고, 해설과 반응이 있다. */
function fedRow(overrides: Partial<MarketIssueDbRow> = {}): MarketIssueDbRow {
    const base = issueDbRow();
    return issueDbRow({
        slug: FED_SLUG,
        topic: 'monetary_policy',
        titleKo: '연준 금리 인상 우려가 커졌어요',
        summaryKo:
            '연준 위원들이 금리 인상 가능성을 말했어요.\n국채 금리가 올랐어요.',
        stage: 'escalate',
        lastSeen: new Date('2026-12-10T20:00:00Z'),
        verification: {
            ...(base.verification as object),
            explainer: EXPLAINER,
        },
        ...overrides,
    });
}

const page = (row: MarketIssueDbRow) =>
    found({ issue: issueRecord(row), articles: timelineArticles(7) });

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(NOW));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(logToolDegrade).mockClear();
    intl.failTranslations = false;
    for (const loader of Object.values(cache)) loader.mockReset();
    cache.loadActiveIssuesStatic.mockResolvedValue(found([]));
    cache.loadPublicIssueListStatic.mockResolvedValue(found([]));
    cache.loadIssuePageStatic.mockResolvedValue(MISSING);
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

type IssueResult = Record<string, unknown> & {
    issue: Record<string, unknown>;
};

describe('getMarketIssueTool 인자', () => {
    it.each([
        { slug: 'Not A Slug' },
        { slug: 7 },
        { slug: '../etc/passwd' },
        { query: '' },
        { query: '   ' },
        { query: 'x'.repeat(61) },
        // 문자열로 바꾸면 올바른 슬러그가 되는 비문자열도 받지 않는다.
        { slug: [FED_SLUG] },
        { query: 3 },
        { market: 'jp' },
    ])(
        '잘못된 인자(%j)는 invalid_args이고 아무것도 읽지 않는다',
        async args => {
            expect(await run(args)).toEqual({ error: 'invalid_args' });
            for (const loader of Object.values(cache))
                expect(loader).not.toHaveBeenCalled();
        }
    );
});

describe('getMarketIssueTool 질의 길이 경계', () => {
    it('질의가 최대 글자 수와 같으면 받고, 하나 넘으면 invalid_args다', async () => {
        expect(await run({ query: 'x'.repeat(60) })).toMatchObject({
            found: false,
            reason: 'no_match',
        });
        expect(await run({ query: 'x'.repeat(61) })).toEqual({
            error: 'invalid_args',
        });
    });
});

describe('getMarketIssueTool 활성 이슈 목록', () => {
    it('인자가 없으면 두 시장의 활성 이슈를 시장 표시와 첫 문장 요약, 주소와 함께 돌려준다', async () => {
        cache.loadActiveIssuesStatic.mockImplementation(
            async (market: string) =>
                found(
                    market === 'us'
                        ? [
                              {
                                  slug: ISSUE_SLUG,
                                  titleKo: ISSUE_TITLE,
                                  summaryKo: ISSUE_SUMMARY,
                                  lastSeen: '2026-12-10T15:40:00.000Z',
                                  indexable: true,
                              },
                          ]
                        : []
                )
        );

        expect(await run({})).toEqual({
            asOf: NOW,
            found: true,
            mode: 'active',
            issues: [
                {
                    market: 'us',
                    slug: ISSUE_SLUG,
                    title: ISSUE_TITLE,
                    summary: '10월 도매물가가 시장 예상보다 크게 올랐어요.',
                    url: `https://siglens.io/market/issues/${ISSUE_SLUG}`,
                },
            ],
        });
        expect(cache.loadActiveIssuesStatic).toHaveBeenCalledTimes(2);
    });

    it('market을 정하면 그 시장만 읽는다', async () => {
        await run({ market: 'kr' });

        expect(cache.loadActiveIssuesStatic).toHaveBeenCalledTimes(1);
        expect(cache.loadActiveIssuesStatic).toHaveBeenCalledWith('kr');
    });

    it('이슈가 없으면 빈 목록의 found다(없는 것이 사실이다)', async () => {
        expect(await run({})).toEqual({
            asOf: NOW,
            found: true,
            mode: 'active',
            issues: [],
        });
    });

    it('읽지 못했고 보여 줄 이슈가 없으면 unavailable이다 — 이슈가 없다고 하지 않는다', async () => {
        cache.loadActiveIssuesStatic.mockResolvedValue(DEGRADED);

        expect(await run({})).toEqual({
            asOf: NOW,
            found: false,
            reason: 'unavailable',
        });
    });

    it('한 시장만 읽지 못하면 읽은 시장의 이슈는 돌려준다', async () => {
        cache.loadActiveIssuesStatic.mockImplementation(
            async (market: string) =>
                market === 'kr'
                    ? DEGRADED
                    : found([
                          {
                              slug: ISSUE_SLUG,
                              titleKo: ISSUE_TITLE,
                              summaryKo: ISSUE_SUMMARY,
                              lastSeen: '2026-12-10T15:40:00.000Z',
                              indexable: true,
                          },
                      ])
        );

        expect(await run({})).toMatchObject({
            found: true,
            issues: [expect.objectContaining({ market: 'us' })],
        });
    });
});

describe('getMarketIssueTool 슬러그', () => {
    it('이슈 상세: 요약·단계·반응(화면과 같은 라벨)·최근 기사와 주소를 싣는다', async () => {
        cache.loadIssuePageStatic.mockResolvedValue(
            found({
                issue: issueRecord(),
                articles: timelineArticles(7),
            })
        );

        const result = (await run({ slug: ISSUE_SLUG })) as IssueResult;

        expect(cache.loadIssuePageStatic).toHaveBeenCalledWith(ISSUE_SLUG);
        expect(result).toMatchObject({
            asOf: NOW,
            found: true,
            mode: 'slug',
            issue: {
                slug: ISSUE_SLUG,
                market: 'us',
                title: ISSUE_TITLE,
                summary: ISSUE_SUMMARY,
                stage: 'start',
                status: 'published',
                topic: 'macro_surprise',
                firstSeen: '2026-12-10T13:20:00.000Z',
                lastSeen: '2026-12-10T15:40:00.000Z',
                url: `https://siglens.io/market/issues/${ISSUE_SLUG}`,
            },
        });
        expect(result.issue.reaction).toEqual([
            { metric: 'S&P 500 선물', change: '-0.9%' },
            { metric: 'VIX', change: '+11.0%' },
            { metric: '미국 10년물 금리', change: '+8bp' },
        ]);
        const articles = result.issue.articles as { title: string }[];
        expect(articles).toHaveLength(5);
        expect(articles[0]?.title).toBe('도매 물가 관련 기사 제목 7번');
        expect(result.issue).not.toHaveProperty('explainer');
        expect(result.notes).toEqual([
            MARKET_ISSUE_RESULT_NOTES.explainerAbsent,
        ]);
    });

    it('해설이 있으면 구역과 근거 문서를 싣고 notes가 없다. 결과는 상한 안에 든다', async () => {
        cache.loadIssuePageStatic.mockResolvedValue(page(fedRow()));

        const result = (await run({ slug: FED_SLUG })) as IssueResult;

        expect(result.issue.explainer).toMatchObject({
            title: EXPLAINER.titleKo,
            summary: EXPLAINER.summaryKo,
            sources: [
                {
                    publisher: 'federalreserve.gov',
                    title: 'Open Market Operations',
                    url: EXPLAINER.sources[0]?.url,
                },
            ],
        });
        expect(result).not.toHaveProperty('notes');
        expect(JSON.stringify(result).length).toBeLessThanOrEqual(5_500);
    });

    it('반응 기록이 없는 이슈는 reaction 키 없이 notes로 알린다', async () => {
        cache.loadIssuePageStatic.mockResolvedValue(
            page(fedRow({ reaction: [] }))
        );

        const result = (await run({ slug: FED_SLUG })) as IssueResult;

        expect(result.issue).not.toHaveProperty('reaction');
        expect(result.notes).toEqual([
            MARKET_ISSUE_RESULT_NOTES.reactionAbsent,
        ]);
    });

    it('한국 의미는 미국 시장 구조 이슈에만 싣는다', async () => {
        const base = issueDbRow().verification as object;
        const withImplication = {
            ...base,
            koreaImplication: '원화 약세가 이어질 수 있어요.',
        };
        cache.loadIssuePageStatic.mockResolvedValue(
            page(
                issueDbRow({
                    topic: 'market_structure',
                    verification: withImplication,
                })
            )
        );
        expect(
            ((await run({ slug: ISSUE_SLUG })) as IssueResult).issue
                .koreaImplication
        ).toBe('원화 약세가 이어질 수 있어요.');

        cache.loadIssuePageStatic.mockResolvedValue(
            page(
                issueDbRow({
                    topic: 'monetary_policy',
                    verification: withImplication,
                })
            )
        );
        expect(
            ((await run({ slug: ISSUE_SLUG })) as IssueResult).issue
        ).not.toHaveProperty('koreaImplication');
    });

    it('공개되지 않은 슬러그는 not_found, 읽지 못하면 unavailable이다', async () => {
        expect(await run({ slug: 'no-such-issue' })).toEqual({
            asOf: NOW,
            found: false,
            reason: 'not_found',
        });

        cache.loadIssuePageStatic.mockResolvedValue(DEGRADED);
        expect(await run({ slug: 'no-such-issue' })).toEqual({
            asOf: NOW,
            found: false,
            reason: 'unavailable',
        });
        // 읽기 실패를 분기로 처리한 것이지, 값 없음에서 예외가 나 catch로 떨어진 것이 아니다.
        expect(logToolDegrade).not.toHaveBeenCalled();
    });

    it('반응 라벨 번역을 못 읽으면 지표 키를 그대로 쓰고 기록한 채 상세는 돌려준다', async () => {
        intl.failTranslations = true;
        cache.loadIssuePageStatic.mockResolvedValue(
            found({ issue: issueRecord(), articles: [] })
        );

        const result = (await run({ slug: ISSUE_SLUG })) as IssueResult;

        expect(result.found).toBe(true);
        expect(result.issue.reaction).toEqual([
            { metric: 'metric.index_futures', change: '-0.9%' },
            { metric: 'metric.vix', change: '+11.0%' },
            { metric: 'metric.us10y', change: '+8bp' },
        ]);
        expect(logToolDegrade).toHaveBeenCalledWith(
            'get_market_issue',
            'reaction labels',
            expect.any(Error)
        );
    });

    it('로더가 던져도 던지지 않고 unavailable로 낮춰 기록한다', async () => {
        cache.loadIssuePageStatic.mockRejectedValue(new Error('boom'));

        expect(await run({ slug: ISSUE_SLUG })).toEqual({
            asOf: NOW,
            found: false,
            reason: 'unavailable',
        });
        expect(logToolDegrade).toHaveBeenCalledWith(
            'get_market_issue',
            'market issue read',
            expect.any(Error)
        );
    });
});

describe('getMarketIssueTool 질의', () => {
    const fed = issueRecord(fedRow());
    const tariff = issueRecord(
        issueDbRow({
            slug: 'tariff-talks-20261208',
            titleKo: '관세 협상이 다시 시작됐어요',
            summaryKo: '미국과 주요 교역국이 관세 협상을 재개했어요.',
            lastSeen: new Date('2026-12-09T20:00:00Z'),
        })
    );
    const other = issueRecord(
        issueDbRow({
            slug: 'rate-pause-20261201',
            titleKo: '금리 동결 기대가 이어져요',
            summaryKo: '연준이 금리를 동결할 것이라는 기대가 커졌어요.',
            lastSeen: new Date('2026-12-01T20:00:00Z'),
        })
    );

    beforeEach(() => {
        cache.loadPublicIssueListStatic.mockImplementation(
            async (market: string) =>
                found(
                    market === 'us'
                        ? [fed, tariff, other].flatMap(issue => {
                              const item = toListItem(issue, 'us');
                              return item === null ? [] : [item];
                          })
                        : []
                )
        );
        cache.loadIssuePageStatic.mockImplementation(async (slug: string) =>
            slug === FED_SLUG
                ? page(fedRow())
                : found({ issue: tariff, articles: [] })
        );
    });

    it('제목에 가장 많이 맞는 이슈를 상세로 돌려주고 다른 일치는 others로 알린다', async () => {
        const result = (await run({ query: '연준 금리 인상' })) as IssueResult;

        expect(result).toMatchObject({
            found: true,
            mode: 'query',
            issue: { slug: FED_SLUG },
            others: [
                {
                    slug: 'rate-pause-20261201',
                    title: '금리 동결 기대가 이어져요',
                    url: 'https://siglens.io/market/issues/rate-pause-20261201',
                },
            ],
        });
        expect(cache.loadIssuePageStatic).toHaveBeenCalledWith(FED_SLUG);
    });

    it('market을 정하면 그 시장의 목록만 읽는다', async () => {
        await run({ query: '관세', market: 'us' });

        expect(cache.loadPublicIssueListStatic).toHaveBeenCalledTimes(1);
        expect(cache.loadPublicIssueListStatic).toHaveBeenCalledWith('us');
    });

    it('일치가 없으면 no_match, 목록을 읽지 못했으면 unavailable이다', async () => {
        expect(await run({ query: '비트코인 ETF' })).toEqual({
            asOf: NOW,
            found: false,
            reason: 'no_match',
        });

        cache.loadPublicIssueListStatic.mockResolvedValue(DEGRADED);
        expect(await run({ query: '비트코인 ETF' })).toEqual({
            asOf: NOW,
            found: false,
            reason: 'unavailable',
        });
    });

    it('고른 이슈의 페이지를 읽지 못하면 unavailable, 그새 내려갔으면 not_found다', async () => {
        cache.loadIssuePageStatic.mockResolvedValue(DEGRADED);
        expect(await run({ query: '관세' })).toMatchObject({
            reason: 'unavailable',
        });
        expect(logToolDegrade).not.toHaveBeenCalled();

        cache.loadIssuePageStatic.mockResolvedValue(MISSING);
        expect(await run({ query: '관세' })).toMatchObject({
            reason: 'not_found',
        });
    });

    it('시장 하나의 목록을 못 읽어도 다른 시장에서 찾은 이슈는 돌려준다', async () => {
        cache.loadPublicIssueListStatic.mockImplementation(
            async (market: string) =>
                market === 'us'
                    ? found(
                          [tariff].flatMap(issue => {
                              const item = toListItem(issue, 'us');
                              return item === null ? [] : [item];
                          })
                      )
                    : DEGRADED
        );

        const result = (await run({ query: '관세' })) as IssueResult;

        expect(result).toMatchObject({
            found: true,
            mode: 'query',
            issue: { slug: 'tariff-talks-20261208' },
        });
        expect(logToolDegrade).not.toHaveBeenCalled();
    });

    it('slug가 질의보다 먼저다', async () => {
        const result = (await run({
            slug: FED_SLUG,
            query: '관세',
        })) as IssueResult;

        expect(result).toMatchObject({ mode: 'slug' });
        expect(cache.loadPublicIssueListStatic).not.toHaveBeenCalled();
    });
});

describe('getMarketIssueTool 질의 일치 규칙', () => {
    const item = (
        slug: string,
        titleKo: string,
        summaryKo: string,
        lastSeen: string
    ) => ({
        market: 'us' as const,
        slug,
        titleKo,
        summaryKo,
        firstSeen: lastSeen,
        lastSeen,
        modifiedAt: lastSeen,
        publishedAt: lastSeen,
        indexable: true,
    });

    /** 목록을 주고 질의를 돌린 뒤, 고른 이슈 slug와 others의 slug 순서를 돌려준다. */
    async function rank(
        items: ReturnType<typeof item>[],
        query: string
    ): Promise<{ best: string | null; others: string[]; reason?: string }> {
        cache.loadPublicIssueListStatic.mockImplementation(
            async (market: string) => found(market === 'us' ? items : [])
        );
        cache.loadIssuePageStatic.mockImplementation(async (slug: string) =>
            found({
                issue: issueRecord(issueDbRow({ slug })),
                articles: [],
            })
        );
        const result = (await run({ query })) as {
            found: boolean;
            reason?: string;
            issue?: { slug: string };
            others?: { slug: string }[];
        };
        return {
            best: result.issue?.slug ?? null,
            others: (result.others ?? []).map(other => other.slug),
            ...(result.reason === undefined ? {} : { reason: result.reason }),
        };
    }

    it('한 글자 낱말은 두 글자 이상 낱말이 있으면 버리고, 그것뿐이면 남긴다', async () => {
        const items = [
            item('gold', '금 시세 급등', '', '2026-12-02T00:00:00Z'),
            item('price', '유가 가격 하락', '', '2026-12-01T00:00:00Z'),
        ];

        // "금 가격"의 한 글자 "금"은 버려지고 "가격"만 남는다: 제목에 "가격"이 있는 이슈만 맞는다.
        expect((await rank(items, '  금 가격  ')).best).toBe('price');
        // 한 글자뿐이면 남긴다.
        expect((await rank(items, '금')).best).toBe('gold');
        // 앞 공백이 빈 낱말로 남아 모든 제목에 맞는 것으로 읽히지 않는다.
        const spaced = await rank(items, ' 금');
        expect(spaced.best).toBe('gold');
        expect(spaced.others).toEqual([]);
    });

    it('낱말의 절반 이상(올림)이 제목이나 요약에 있어야 일치이고, 제목 일치가 요약 일치보다 앞선다', async () => {
        const items = [
            item('a', '관세 협상', '금리 이야기', '2026-12-02T00:00:00Z'),
            item('b', '금리 인상 우려', '연준', '2026-12-01T00:00:00Z'),
            item('c', '유가 급락', '관세와 무관', '2026-12-03T00:00:00Z'),
        ];

        // 세 낱말 중 둘 이상이어야 한다: a는 관세·금리(요약) 둘, b는 금리·인상 둘, c는 하나.
        const result = await rank(items, '관세 금리 인상');
        expect(result.best).toBe('b');
        expect(result.others).toEqual(['a']);
    });

    it('점수가 같으면 마지막 기사가 늦은 이슈가 앞선다', async () => {
        const items = [
            item('old', '관세 협상', '', '2026-12-01T00:00:00Z'),
            item('new', '관세 발효', '', '2026-12-05T00:00:00Z'),
        ];

        const result = await rank(items, '관세');
        expect(result.best).toBe('new');
        expect(result.others).toEqual(['old']);
    });
});
