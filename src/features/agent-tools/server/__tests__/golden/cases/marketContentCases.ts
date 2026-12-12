import {
    articleDbRow,
    krCloseArticleDbRow,
    krCloseArticleRecord,
    krPreopenArticleDbRow,
    krPreopenArticleRecord,
    marketArticleRecord,
    preopenArticleDbRow,
    preopenArticleRecord,
} from '@/__tests__/fixtures/marketArticleFixtures';
import {
    issueDbRow,
    issueRecord,
    timelineArticles,
} from '@/__tests__/fixtures/marketIssueFixtures';
import {
    buildKrCloseSnapshot,
    KR_FIXTURE_FLOWS,
    KR_FIXTURE_FUTURES,
} from '@/entities/market-article/__tests__/fixtures/krSnapshots';
import {
    buildUsCloseSnapshotV3,
    FIXTURE_ACTIVE_ISSUES,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import {
    toArticleListItem,
    type MarketArticleDbRow,
} from '@/entities/market-article/lib/mapArticleRow';
import { toListItem } from '@/entities/market-issue/lib/issueSummaries';
import type { MarketIssueDbRow } from '@/entities/market-issue/lib/mapIssueRow';
import { fakes } from '@/features/agent-tools/server/__tests__/golden/boundary';
import {
    CLOCKS,
    type GoldenCase,
} from '@/features/agent-tools/server/__tests__/golden/goldenCase';

/**
 * `get_market_report`·`get_market_issue` — 시장 글·이슈의 정적 캐시 로더(`marketArticleStaticCache`·`marketIssueStaticCache`)만
 * 가짜이고 글 한 건을 표로 줄이는 코드(`marketReportView`)·이슈 반응 표 라벨·결과 notes는 실제 코드가 돈다. 글과 이슈는 화면
 * 테스트와 같은 픽스처(DB 행 모양에서 매핑을 통과시킨 것)라 화면이 보이는 값과 도구가 돌려주는 값이 같은 입력에서 나온다.
 */
const found = <T>(value: T) => ({ status: 'found' as const, value });
const MISSING = { status: 'missing' as const };
const DEGRADED = { status: 'degraded' as const };
const list = (...rows: MarketArticleDbRow[]) =>
    found(rows.map(toArticleListItem));

/** 활성 이슈 세 건이 박제된 미국 마감 글(스냅샷 v3). */
const US_CLOSE_WITH_ISSUES = () =>
    marketArticleRecord(
        {},
        buildUsCloseSnapshotV3({ activeIssues: FIXTURE_ACTIVE_ISSUES })
    );

const KR_CLOSE_WITH_FLOWS = () =>
    krCloseArticleRecord(
        {},
        buildKrCloseSnapshot({
            investorFlows: KR_FIXTURE_FLOWS,
            futures: KR_FIXTURE_FUTURES,
        })
    );

/** 미국 마감 12-09·장 시작 전 12-10, 한국 마감 12-11·장 시작 전 12-11이 모두 발행된 세계. */
function publishedWorld(): void {
    fakes.loadRecentMarketArticlesStatic.mockResolvedValue(
        list(articleDbRow())
    );
    fakes.loadRecentPreopenArticlesStatic.mockResolvedValue(
        list(preopenArticleDbRow())
    );
    fakes.loadRecentKrArticlesStatic.mockResolvedValue(
        list(krCloseArticleDbRow())
    );
    fakes.loadRecentKrPreopenArticlesStatic.mockResolvedValue(
        list(krPreopenArticleDbRow())
    );
    fakes.loadMarketArticleStatic.mockImplementation(async (date: string) =>
        date === '2026-12-09' ? found(US_CLOSE_WITH_ISSUES()) : MISSING
    );
    fakes.loadMarketPreopenArticleStatic.mockImplementation(
        async (date: string) =>
            date === '2026-12-10' ? found(preopenArticleRecord()) : MISSING
    );
    fakes.loadKrMarketArticleStatic.mockImplementation(async (date: string) =>
        date === '2026-12-11' ? found(KR_CLOSE_WITH_FLOWS()) : MISSING
    );
    fakes.loadKrMarketPreopenArticleStatic.mockImplementation(
        async (date: string) =>
            date === '2026-12-11' ? found(krPreopenArticleRecord()) : MISSING
    );
}

export const marketReportCases: GoldenCase[] = [
    {
        tool: 'get_market_report',
        name: 'us-latest-of-either-kind-is-the-preopen',
        now: CLOCKS.report,
        args: { market: 'us' },
        arrange: publishedWorld,
    },
    {
        tool: 'get_market_report',
        name: 'us-close-by-date-with-active-issues-and-rates',
        now: CLOCKS.report,
        args: { market: 'us', kind: 'close', date: '2026-12-09' },
        arrange: publishedWorld,
    },
    {
        tool: 'get_market_report',
        name: 'kr-close-latest-with-investor-flows',
        now: CLOCKS.report,
        args: { market: 'kr', kind: 'close' },
        arrange: publishedWorld,
    },
    {
        tool: 'get_market_report',
        name: 'kr-preopen-by-date',
        now: CLOCKS.report,
        args: { market: 'kr', kind: 'preopen', date: '2026-12-11' },
        arrange: publishedWorld,
    },
    {
        tool: 'get_market_report',
        name: 'summary-missing-and-uncollected-items-notes',
        now: CLOCKS.report,
        args: { market: 'kr', kind: 'close' },
        arrange: () => {
            publishedWorld();
            fakes.loadKrMarketArticleStatic.mockResolvedValue(
                found(
                    krCloseArticleRecord(
                        { summary: null, narrative: null },
                        buildKrCloseSnapshot({
                            missing: ['investorFlows', 'futures'],
                        })
                    )
                )
            );
        },
    },
    {
        tool: 'get_market_report',
        name: 'future-date-and-unpublished-row-not-found',
        now: CLOCKS.report,
        args: { market: 'us', date: '2026-12-12' },
        arrange: publishedWorld,
    },
    {
        tool: 'get_market_report',
        name: 'row-published-after-now-is-skipped',
        now: CLOCKS.report,
        args: { market: 'kr', kind: 'close' },
        arrange: () => {
            publishedWorld();
            fakes.loadRecentKrArticlesStatic.mockResolvedValue(
                list(
                    krCloseArticleDbRow({
                        publishedAt: new Date('2026-12-11T09:00:00.000Z'),
                    })
                )
            );
        },
    },
    {
        tool: 'get_market_report',
        name: 'list-read-failed-says-unavailable',
        now: CLOCKS.report,
        args: { market: 'kr' },
        arrange: () => {
            fakes.loadRecentKrArticlesStatic.mockResolvedValue(DEGRADED);
            fakes.loadRecentKrPreopenArticlesStatic.mockResolvedValue(DEGRADED);
        },
    },
    {
        tool: 'get_market_report',
        name: 'invalid-args-unknown-market',
        now: CLOCKS.report,
        args: { market: 'jp' },
    },
];

const FED_SLUG = 'fed-rate-hike-fears-20261209';

/** 연준 이슈: 해설(공식 문서 근거)과 반응이 있고 미국 시장 구조 주제가 아니라 한국 의미는 없다. */
function fedRow(overrides: Partial<MarketIssueDbRow> = {}): MarketIssueDbRow {
    const base = issueDbRow();
    return issueDbRow({
        slug: FED_SLUG,
        topic: 'monetary_policy',
        titleKo: '연준 금리 인상 우려가 커졌어요',
        summaryKo:
            '연준 위원들이 금리 인상 가능성을 언급했어요.\n국채 금리가 오르고 지수 선물은 내렸어요.',
        stage: 'escalate',
        lastSeen: new Date('2026-12-10T20:00:00Z'),
        verification: {
            ...(base.verification as object),
            explainer: {
                titleKo: '연준은 어떻게 금리를 정할까요',
                summaryKo: '연준은 공개시장위원회(FOMC)에서 기준금리를 정해요.',
                sections: [
                    {
                        heading: '누가 정하나요',
                        body: '연준 이사 7명과 지역 연은 총재 5명이 투표권을 가져요.\n투표는 한 해 여덟 번 열리는 회의에서 이뤄져요.',
                        sourceIds: ['s1'],
                    },
                    {
                        heading: '무엇으로 정하나요',
                        body: '물가와 고용 지표를 함께 보고 결정해요.',
                        sourceIds: ['s1'],
                    },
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
            },
        },
        ...overrides,
    });
}

/** 미국 시장 구조 이슈: 한국 투자자에게 주는 의미가 있다. */
function structureRow(): MarketIssueDbRow {
    const base = issueDbRow().verification as object;
    return issueDbRow({
        slug: 'us-market-structure-20261208',
        topic: 'market_structure',
        titleKo: '미국 증시 거래 시간 확대 논의가 나왔어요',
        summaryKo: '거래소가 거래 시간을 늘리는 방안을 검토한다고 알려졌어요.',
        verification: {
            ...base,
            koreaImplication:
                '한국 투자자가 밤에 미국 주식을 거래할 수 있는 시간이 늘 수 있어요.',
        },
    });
}

const rowToPage = (row: MarketIssueDbRow, articleCount = 7) =>
    found({
        issue: issueRecord(row),
        articles: timelineArticles(articleCount),
    });

/** 미국 공개 이슈 셋(연준, 도매물가, 시장 구조)과 한국 이슈 없음. */
function issueWorld(): void {
    const rows = [fedRow(), issueDbRow(), structureRow()];
    fakes.loadActiveIssuesStatic.mockImplementation(async (market: string) =>
        found(
            market === 'us'
                ? rows.slice(0, 2).map(row => {
                      const issue = issueRecord(row);
                      return {
                          slug: issue.slug,
                          titleKo: issue.titleKo,
                          summaryKo: issue.summaryKo ?? '',
                          lastSeen: issue.lastSeen,
                          indexable: true,
                      };
                  })
                : []
        )
    );
    fakes.loadPublicIssueListStatic.mockImplementation(async (market: string) =>
        found(
            market === 'us'
                ? rows.flatMap(row => {
                      const item = toListItem(issueRecord(row), 'us');
                      return item === null ? [] : [item];
                  })
                : []
        )
    );
    fakes.loadIssuePageStatic.mockImplementation(async (slug: string) => {
        const row = rows.find(candidate => candidate.slug === slug);
        return row === undefined ? MISSING : rowToPage(row);
    });
}

export const marketIssueCases: GoldenCase[] = [
    {
        tool: 'get_market_issue',
        name: 'active-list-both-markets',
        now: CLOCKS.report,
        args: {},
        arrange: issueWorld,
    },
    {
        tool: 'get_market_issue',
        name: 'slug-with-explainer-and-reaction',
        now: CLOCKS.report,
        args: { slug: FED_SLUG },
        arrange: issueWorld,
    },
    {
        tool: 'get_market_issue',
        name: 'query-best-match-with-others',
        now: CLOCKS.report,
        args: { query: '연준 금리 인상', market: 'us' },
        arrange: issueWorld,
    },
    {
        tool: 'get_market_issue',
        name: 'slug-korea-implication-without-explainer',
        now: CLOCKS.report,
        args: { slug: 'us-market-structure-20261208' },
        arrange: issueWorld,
    },
    {
        tool: 'get_market_issue',
        name: 'slug-without-reaction-or-explainer-notes',
        now: CLOCKS.report,
        args: { slug: FED_SLUG },
        arrange: () => {
            issueWorld();
            const bare = fedRow({
                reaction: [],
                verification: issueDbRow().verification,
            });
            fakes.loadIssuePageStatic.mockResolvedValue(rowToPage(bare, 0));
        },
    },
    {
        tool: 'get_market_issue',
        name: 'query-no-match',
        now: CLOCKS.report,
        args: { query: '비트코인 현물 ETF' },
        arrange: issueWorld,
    },
    {
        tool: 'get_market_issue',
        name: 'unknown-slug-not-found',
        now: CLOCKS.report,
        args: { slug: 'no-such-issue-20261201' },
        arrange: issueWorld,
    },
    {
        tool: 'get_market_issue',
        name: 'active-read-failed-says-unavailable',
        now: CLOCKS.report,
        args: { market: 'kr' },
        arrange: () => fakes.loadActiveIssuesStatic.mockResolvedValue(DEGRADED),
    },
    {
        tool: 'get_market_issue',
        name: 'invalid-args-bad-slug',
        now: CLOCKS.report,
        args: { slug: 'Not A Slug' },
    },
];
