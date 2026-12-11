const mocks = vi.hoisted(() => ({
    getQuote: vi.fn(),
    getYahooChartQuotes: vi.fn(),
    ingestMarketNewsCategory: vi.fn(),
    notifyOperator: vi.fn(),
    markCronIngested: vi.fn(),
    listAnnouncedSince: vi.fn(),
    listInRange: vi.fn(),
    listWindowArticles: vi.fn(),
    isMarketIssuesEnabled: vi.fn(),
    isMarketIssuesKrEnabled: vi.fn(),
    readRange: vi.fn(),
    findBySlug: vi.fn(),
    isMarketReportEnabled: vi.fn(),
    loadExpectations: vi.fn(),
    isMarketExpectationsEnabled: vi.fn(),
    revalidateIfBucketChanged: vi.fn(),
    listActivePublic: vi.fn(),
    readLatest: vi.fn(),
    revalidateIssueOdds: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: { marker: 'db' } }),
}));
vi.mock('@/entities/macro-snapshot/api/macroSnapshotRepository', () => ({
    DrizzleMacroSnapshotRepository: function () {
        return { marker: 'repo', readRange: mocks.readRange };
    },
}));
vi.mock('@/entities/economy/api/economicCalendarRepository', () => ({
    DrizzleEconomicCalendarRepository: function () {
        return {
            listAnnouncedSince: mocks.listAnnouncedSince,
            listInRange: mocks.listInRange,
        };
    },
}));
vi.mock('@/entities/market-issue/api/marketIssueRepository', () => ({
    DrizzleMarketIssueRepository: function () {
        return {
            marker: 'issue-repo',
            listWindowArticles: mocks.listWindowArticles,
            listActivePublic: mocks.listActivePublic,
        };
    },
}));
vi.mock('@/entities/market-article/api/marketArticleRepository', () => ({
    DrizzleMarketArticleRepository: function () {
        return { findBySlug: mocks.findBySlug };
    },
}));
vi.mock('@/shared/config/marketArticle', () => ({
    isMarketReportEnabled: mocks.isMarketReportEnabled,
}));
vi.mock('@/app/api/cron/market-pulse/redisCloseWatchdogSlot', () => ({
    redisCloseWatchdogSlot: {
        claimAlert: vi.fn(),
        releaseAlert: vi.fn(),
    },
}));
vi.mock('@/shared/api/marketIssuesEnabled', () => ({
    isMarketIssuesEnabled: mocks.isMarketIssuesEnabled,
    isMarketIssuesKrEnabled: mocks.isMarketIssuesKrEnabled,
}));
vi.mock('@/entities/market-expectations/api/expectationRepository', () => ({
    DrizzleExpectationRepository: function () {
        return { marker: 'expectation-repo' };
    },
}));
vi.mock('@/entities/market-expectations/api/expectationCache', () => ({
    redisExpectationCache: {
        marker: 'expectation-cache',
        readLatest: mocks.readLatest,
    },
}));
vi.mock('@/entities/market-expectations/api/issueOddsStore', () => ({
    redisIssueOddsStore: { marker: 'issue-odds-store' },
}));
vi.mock('@/entities/market-expectations/api/issueOddsStaticCache', () => ({
    revalidateIssueOdds: mocks.revalidateIssueOdds,
}));
vi.mock('@/entities/market-expectations/api/expectationHealthStore', () => ({
    redisHealthStore: { marker: 'health-store' },
}));
vi.mock('@/entities/market-expectations/api/expectationBucketStore', () => ({
    redisBucketStore: { marker: 'bucket-store' },
}));
vi.mock(
    '@/entities/market-expectations/api/revalidateMarketExpectations',
    () => ({
        revalidateIfBucketChanged: mocks.revalidateIfBucketChanged,
    })
);
vi.mock('@/entities/market-expectations/api/loadExpectations', () => ({
    liveAdapters: { marker: 'live-adapters' },
    loadExpectations: mocks.loadExpectations,
}));
vi.mock('@/shared/api/marketExpectationsEnabled', () => ({
    isMarketExpectationsEnabled: mocks.isMarketExpectationsEnabled,
}));
vi.mock('@/app/api/cron/market-pulse/redisExpectationsAlertSlot', () => ({
    redisExpectationsAlertSlot: { marker: 'alert-slot' },
}));
vi.mock('@/shared/api/market/getMarketDataProvider', () => ({
    marketDataProviderFor: () => ({ getQuote: mocks.getQuote }),
}));
vi.mock('@/shared/api/yahoo/yahooChartQuote', () => ({
    getYahooChartQuotes: mocks.getYahooChartQuotes,
}));
vi.mock('@/entities/market-news/api/ingestMarketNewsCategory', () => ({
    ingestMarketNewsCategory: mocks.ingestMarketNewsCategory,
}));
vi.mock('@/entities/market-news/api/marketNewsRefreshFlags', () => ({
    markCronIngested: mocks.markCronIngested,
}));
vi.mock('@/shared/email/operatorNotifier', () => ({
    notifyOperator: mocks.notifyOperator,
}));
vi.mock('@/app/api/cron/market-pulse/newsDailyBudget', () => ({
    createRedisNewsBudget: () => ({ marker: 'budget' }),
}));
vi.mock('@/app/api/cron/market-pulse/redisFailureTracker', () => ({
    createRedisFailureTracker: () => ({ marker: 'tracker' }),
}));

import { createMarketPulseDeps } from '@/app/api/cron/market-pulse/createDeps';
import { MARKET_ISSUE_ACTIVE_LIMIT } from '@/entities/market-issue/model';
import { MARKET_ISSUE_WINDOW_ARTICLE_LIMIT } from '@/shared/config/marketIssues';

describe('createMarketPulseDeps', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('FMP 시세는 심볼마다 받아 초 단위 시각을 Date로 바꾸고, 실패·없음은 null로 둔다', async () => {
        mocks.getQuote.mockImplementation(async (symbol: string) => {
            if (symbol === 'B') throw new Error('429');
            if (symbol === 'C') return null;
            return {
                symbol,
                price: 5,
                changesPercentage: 1.2,
                name: symbol,
                timestamp: 1_765_000_000,
            };
        });

        const quotes = await createMarketPulseDeps().fetchFmpQuotes([
            'A',
            'B',
            'C',
        ]);

        expect(quotes.get('A')).toEqual({
            price: 5,
            changePct: 1.2,
            quoteAt: new Date(1_765_000_000_000),
        });
        expect(quotes.get('B')).toBeNull();
        expect(quotes.get('C')).toBeNull();
    });

    it('Yahoo 시세는 chart 기반 헬퍼로 받아 같은 모양으로 맞춘다', async () => {
        mocks.getYahooChartQuotes.mockResolvedValue(
            new Map([
                [
                    'X',
                    {
                        price: 4,
                        changePct: -0.5,
                        timeIso: '2026-12-10T12:00:00.000Z',
                    },
                ],
                ['Y', null],
            ])
        );

        const quotes = await createMarketPulseDeps().fetchYahooQuotes([
            'X',
            'Y',
            'Z',
        ]);

        expect(quotes.get('X')).toEqual({
            price: 4,
            changePct: -0.5,
            quoteAt: new Date('2026-12-10T12:00:00.000Z'),
        });
        expect(quotes.get('Y')).toBeNull();
        expect(quotes.get('Z')).toBeNull();
    });

    it('뉴스 적재는 보강 한도와 로그 라벨을 그대로 넘긴다', async () => {
        mocks.ingestMarketNewsCategory.mockResolvedValue({ status: 'ok' });

        await createMarketPulseDeps().ingestNews('crypto', 0);

        expect(mocks.ingestMarketNewsCategory).toHaveBeenCalledWith('crypto', {
            analyzeLimit: 0,
            logLabel: 'market-pulse',
        });
    });

    it('뉴스 적재 표식은 seo-prewarm이 읽는 카테고리 센티널로 남긴다', async () => {
        await createMarketPulseDeps().markNewsIngested('crypto');

        expect(mocks.markCronIngested).toHaveBeenCalledWith('__NEWS_CRYPTO__');
    });

    describe('장 마감 감시 배선', () => {
        it('그 세션의 장 마감 글 행을 키로 찾고, 있으면 true', async () => {
            mocks.findBySlug.mockResolvedValue({ id: 'row' });

            const has =
                await createMarketPulseDeps().closeWatchdog.hasCloseRow(
                    '2026-12-10'
                );

            expect({ has, key: mocks.findBySlug.mock.calls.length }).toEqual({
                has: true,
                key: 1,
            });
            expect(mocks.findBySlug).toHaveBeenCalledWith({
                kind: 'close',
                market: 'us',
                slug: '2026-12-10',
                locale: 'ko',
            });
        });

        it('행이 없으면 false', async () => {
            mocks.findBySlug.mockResolvedValue(null);

            expect(
                await createMarketPulseDeps().closeWatchdog.hasCloseRow(
                    '2026-12-10'
                )
            ).toBe(false);
        });

        it('글 스위치를 그대로 따른다', () => {
            mocks.isMarketReportEnabled.mockReturnValue(false);

            expect(createMarketPulseDeps().closeWatchdog.isEnabled()).toBe(
                false
            );
        });
    });

    describe('시장 기대 단계 배선', () => {
        it('수집은 실제 어댑터와 Redis 캐시를 넘겨 부른다', async () => {
            const now = new Date('2026-12-10T22:05:00Z');
            mocks.loadExpectations.mockResolvedValue({ marker: 'loaded' });

            const signal = new AbortController().signal;

            const loaded = await createMarketPulseDeps().expectations.load(
                now,
                signal
            );

            expect(loaded).toEqual({ marker: 'loaded' });
            expect(mocks.loadExpectations).toHaveBeenCalledWith(
                { marker: 'live-adapters' },
                expect.objectContaining({ marker: 'expectation-cache' }),
                now,
                signal
            );
        });

        it('구간 서명은 Redis 저장소에 두고 무효화는 태그 무효화 입구로 부른다', () => {
            mocks.revalidateIfBucketChanged.mockReturnValue(true);
            const { expectations } = createMarketPulseDeps();

            expect(expectations.bucketStore).toEqual({
                marker: 'bucket-store',
            });
            expect(expectations.revalidateIfBucketChanged(null, { a: 5 })).toBe(
                true
            );
            expect(mocks.revalidateIfBucketChanged).toHaveBeenCalledWith(null, {
                a: 5,
            });
        });

        it('켜짐 판정은 스위치 값을 그대로 따른다', () => {
            mocks.isMarketExpectationsEnabled.mockReturnValue(false);

            expect(createMarketPulseDeps().expectations.isEnabled()).toBe(
                false
            );
        });

        it('발표된 일정은 미국 캘린더에서 읽는다', async () => {
            mocks.listAnnouncedSince.mockResolvedValue([{ event: 'CPI YoY' }]);

            const events =
                await createMarketPulseDeps().expectations.announcedSince(
                    '2026-12-04 00:00:00'
                );

            expect(events).toEqual([{ event: 'CPI YoY' }]);
            expect(mocks.listAnnouncedSince).toHaveBeenCalledWith(
                'US',
                '2026-12-04 00:00:00'
            );
        });

        it('결과 기록의 시세 구간은 거시 스냅샷 저장소에서 읽는다', async () => {
            const from = new Date('2026-12-10T13:00:00Z');
            const to = new Date('2026-12-10T15:00:00Z');
            mocks.readRange.mockResolvedValue([{ price: 1 }]);

            const rows =
                await createMarketPulseDeps().expectations.readMacroRange(
                    '^GSPC',
                    from,
                    to
                );

            expect(rows).toEqual([{ price: 1 }]);
            expect(mocks.readRange).toHaveBeenCalledWith('^GSPC', from, to);
        });
    });
    describe('사건 확률 이음 단계 배선', () => {
        it('활성 이슈는 공개 이슈 상한만큼 읽고 이음에 필요한 필드만 넘긴다', async () => {
            const now = new Date('2026-12-10T12:20:00Z');
            mocks.listActivePublic.mockResolvedValue([
                {
                    slug: 'us-shutdown',
                    titleKo: '셧다운 위기',
                    eventKey: 'us-government-shutdown-2026',
                    topic: 'fiscal',
                    firstSeen: '2026-12-09T00:00:00.000Z',
                    lastSeen: '2026-12-10T10:00:00.000Z',
                    summaryKo: '요약은 넘기지 않는다',
                },
            ]);

            const issues =
                await createMarketPulseDeps().issueOdds.listActive(now);

            // 사건 확률은 미국 이슈에만 잇는다(시장을 명시해 읽는다).
            expect(mocks.listActivePublic).toHaveBeenCalledWith(
                'us',
                MARKET_ISSUE_ACTIVE_LIMIT,
                now
            );
            expect(issues).toEqual([
                {
                    slug: 'us-shutdown',
                    titleKo: '셧다운 위기',
                    eventKey: 'us-government-shutdown-2026',
                    topic: 'fiscal',
                    firstSeen: '2026-12-09T00:00:00.000Z',
                    lastSeen: '2026-12-10T10:00:00.000Z',
                },
            ]);
        });

        it('사건 확률은 Redis 최신값의 event_odds 가족에서 읽고 못 읽으면 null이다(빈 배열과 다르다)', async () => {
            mocks.readLatest.mockResolvedValueOnce({
                asOf: 'x',
                items: [{ subject: 'event-shutdown:2026-12-12' }],
            });
            mocks.readLatest.mockResolvedValueOnce(null);
            const { issueOdds } = createMarketPulseDeps();

            expect(await issueOdds.readEventOdds()).toEqual([
                { subject: 'event-shutdown:2026-12-12' },
            ]);
            expect(await issueOdds.readEventOdds()).toBeNull();
            expect(mocks.readLatest).toHaveBeenCalledWith('event_odds');
        });

        it('이음 저장소와 무효화는 시장 기대 엔티티의 것을 그대로 쓴다', () => {
            const { issueOdds } = createMarketPulseDeps();

            expect(issueOdds.store).toEqual({ marker: 'issue-odds-store' });
            issueOdds.revalidate('us-shutdown');
            expect(mocks.revalidateIssueOdds).toHaveBeenCalledWith(
                'us-shutdown'
            );
        });
    });

    describe('주요 이슈 단계 배선', () => {
        it('켜짐 판정은 MARKET_ISSUES_ENABLED 스위치를 그대로 따른다', () => {
            mocks.isMarketIssuesEnabled.mockReturnValue(true);

            expect(createMarketPulseDeps().issues.isEnabled()).toBe(true);
        });

        it('저장소는 이슈 저장소를 그대로 넘긴다', () => {
            expect(createMarketPulseDeps().issues.repo).toMatchObject({
                marker: 'issue-repo',
            });
        });

        it('한국 켜짐 판정은 한국 스위치(MARKET_ISSUES_KR_ENABLED)를 그대로 따른다', () => {
            mocks.isMarketIssuesKrEnabled.mockReturnValue(true);

            expect(createMarketPulseDeps().issues.isKrEnabled()).toBe(true);
        });

        it('한국 후보 기사는 한국 시장 피드 버킷에서 상한과 함께 읽는다', async () => {
            const since = new Date('2026-12-10T00:00:00Z');
            const until = new Date('2026-12-10T05:00:00Z');
            mocks.listWindowArticles.mockResolvedValue([{ id: 'kr-1' }]);

            await createMarketPulseDeps().issues.listWindowArticles(
                'kr',
                since,
                until
            );

            expect(mocks.listWindowArticles).toHaveBeenCalledWith(
                '__NEWS_KR__',
                since,
                until,
                MARKET_ISSUE_WINDOW_ARTICLE_LIMIT
            );
        });

        it('후보 기사는 일반 피드 버킷에서 상한과 함께 읽는다', async () => {
            const since = new Date('2026-12-10T09:00:00Z');
            const until = new Date('2026-12-10T15:00:00Z');
            mocks.listWindowArticles.mockResolvedValue([{ id: 'news-1' }]);

            const rows =
                await createMarketPulseDeps().issues.listWindowArticles(
                    'us',
                    since,
                    until
                );

            expect(rows).toEqual([{ id: 'news-1' }]);
            expect(mocks.listWindowArticles).toHaveBeenCalledWith(
                '__NEWS_GENERAL__',
                since,
                until,
                MARKET_ISSUE_WINDOW_ARTICLE_LIMIT
            );
        });

        it('일정은 미국·한국 캘린더를 합쳐 국가 표시와 함께 돌려준다', async () => {
            mocks.listInRange.mockImplementation(
                async (_from: string, _to: string, country: string) =>
                    country === 'US'
                        ? [
                              {
                                  date: '2026-12-10 13:30:00',
                                  event: 'CPI s.a (Nov)',
                              },
                          ]
                        : [
                              {
                                  date: '2026-11-26 01:00:00',
                                  event: 'Interest Rate Decision',
                              },
                          ]
            );

            const rows = await createMarketPulseDeps().issues.listCalendar(
                '2026-12-07',
                '2026-12-10'
            );

            expect(rows).toEqual([
                {
                    country: 'US',
                    dateEt: '2026-12-10 13:30:00',
                    event: 'CPI s.a (Nov)',
                },
                {
                    country: 'KR',
                    dateEt: '2026-11-26 01:00:00',
                    event: 'Interest Rate Decision',
                },
            ]);
            expect(mocks.listInRange).toHaveBeenCalledWith(
                '2026-12-07',
                '2026-12-10',
                'US'
            );
            expect(mocks.listInRange).toHaveBeenCalledWith(
                '2026-12-07',
                '2026-12-10',
                'KR'
            );
        });

        it('반응 시세는 거시 스냅샷 저장소에서 읽는다', async () => {
            const from = new Date('2026-12-05T12:00:00Z');
            const to = new Date('2026-12-10T15:00:00Z');
            mocks.readRange.mockResolvedValue([{ price: 5 }]);

            const rows = await createMarketPulseDeps().issues.readMacroRange(
                'ES=F',
                from,
                to
            );

            expect(rows).toEqual([{ price: 5 }]);
            expect(mocks.readRange).toHaveBeenCalledWith('ES=F', from, to);
        });
    });
});
