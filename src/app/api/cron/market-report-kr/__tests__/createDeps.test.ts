const mocks = vi.hoisted(() => ({
    getTranslations: vi.fn(),
    getMarketSummary: vi.fn(),
    collectKrCloseSnapshot: vi.fn(),
    collectKrPreopenSnapshot: vi.fn(),
    ingestMarketNewsCategory: vi.fn(),
    isIndexNowEnabled: vi.fn(),
    enqueueIndexNow: vi.fn(),
    getQuote: vi.fn(),
    findPreviousPublished: vi.fn(),
    listRecent: vi.fn(),
    getMarketNewsList: vi.fn(),
    readFreshCalendar: vi.fn(),
    resolveIndicatorLabels: vi.fn(),
    readLatestMarketNewsDigest: vi.fn(),
    readLatestMarketBriefing: vi.fn(),
    revalidateMarketArticle: vi.fn(),
    fetchNaverIndexClose: vi.fn(),
    fetchNaverIndexInvestorFlow: vi.fn(),
    fetchNaverKospi200Futures: vi.fn(),
    isMarketIssuesKrEnabled: vi.fn(),
    listActivePublic: vi.fn(),
    findKrCloseBySlug: vi.fn(),
    isDartEnabled: vi.fn(),
    fetchFairDisclosureList: vi.fn(),
    fetchDocumentZip: vi.fn(),
    dartFatalReason: vi.fn(),
    loadKrProvisionalEarnings: vi.fn(),
    isEcosEnabled: vi.fn(),
    fetchEcosMarketRate: vi.fn(),
    listFedRemarkRows: vi.fn(),
    getYahooPriceAt: vi.fn(),
}));

vi.mock('next-intl/server', () => ({
    getTranslations: mocks.getTranslations,
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    getMarketSummary: mocks.getMarketSummary,
}));
vi.mock(
    '@/app/api/cron/market-report-kr/collectKrCloseSnapshot',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/app/api/cron/market-report-kr/collectKrCloseSnapshot')
        >()),
        collectKrCloseSnapshot: mocks.collectKrCloseSnapshot,
    })
);
vi.mock('@/app/api/cron/market-report-kr/collectKrPreopenSnapshot', () => ({
    collectKrPreopenSnapshot: mocks.collectKrPreopenSnapshot,
}));
vi.mock('@/shared/api/yahoo/yahooPriceAt', () => ({
    getYahooPriceAt: mocks.getYahooPriceAt,
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: { marker: 'db' } }),
}));
vi.mock('@/entities/market-article/api/marketArticleRepository', () => ({
    DrizzleMarketArticleRepository: function () {
        return {
            findPreviousPublished: mocks.findPreviousPublished,
            listRecent: mocks.listRecent,
            findKrCloseBySlug: mocks.findKrCloseBySlug,
        };
    },
}));
vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    revalidateMarketArticle: mocks.revalidateMarketArticle,
}));
vi.mock('@/entities/market-news/api/ingestMarketNewsCategory', () => ({
    ingestMarketNewsCategory: mocks.ingestMarketNewsCategory,
}));
vi.mock('@/entities/market-news/api/marketNewsDigestCooldown', () => ({
    readLatestMarketNewsDigest: mocks.readLatestMarketNewsDigest,
}));
vi.mock('@/entities/market-news/api/marketNewsRepository', () => ({
    getMarketNewsList: mocks.getMarketNewsList,
}));
vi.mock('@/entities/market-summary/api/latestMarketBriefing', () => ({
    readLatestMarketBriefing: mocks.readLatestMarketBriefing,
}));
vi.mock('@/entities/economy/api/readFreshCalendar', () => ({
    readFreshCalendar: mocks.readFreshCalendar,
}));
vi.mock('@/entities/economy/api/resolveIndicatorLabels', () => ({
    resolveIndicatorLabels: mocks.resolveIndicatorLabels,
}));
vi.mock('@/shared/api/indexNow', () => ({
    isIndexNowEnabled: mocks.isIndexNowEnabled,
}));
vi.mock('@/shared/api/indexNowQueue', () => ({
    enqueueIndexNow: mocks.enqueueIndexNow,
}));
vi.mock('@/shared/api/market/getMarketDataProvider', () => ({
    marketDataProviderFor: (scope: string) =>
        scope === 'kr' ? { getQuote: mocks.getQuote } : undefined,
}));
vi.mock('@/shared/api/naver/naverIndexMarket', () => ({
    fetchNaverIndexClose: mocks.fetchNaverIndexClose,
    fetchNaverIndexInvestorFlow: mocks.fetchNaverIndexInvestorFlow,
    fetchNaverKospi200Futures: mocks.fetchNaverKospi200Futures,
}));
vi.mock('@/shared/api/marketIssuesEnabled', () => ({
    isMarketIssuesKrEnabled: mocks.isMarketIssuesKrEnabled,
}));
vi.mock('@/entities/market-issue/api/marketIssueRepository', () => ({
    DrizzleMarketIssueRepository: function () {
        return { listActivePublic: mocks.listActivePublic };
    },
}));
vi.mock('@/shared/api/dart/dartClient', () => ({
    isDartEnabled: mocks.isDartEnabled,
    fetchFairDisclosureList: mocks.fetchFairDisclosureList,
    fetchDocumentZip: mocks.fetchDocumentZip,
    dartFatalReason: mocks.dartFatalReason,
}));
vi.mock('@/shared/api/ecos/ecosClient', () => ({
    ECOS_KR_TREASURY_ITEM: { year3: '010200000', year10: '010210000' },
    isEcosEnabled: mocks.isEcosEnabled,
    fetchEcosMarketRate: mocks.fetchEcosMarketRate,
}));
vi.mock('@/entities/kr-earnings/api/loadKrProvisionalEarnings', () => ({
    loadKrProvisionalEarnings: mocks.loadKrProvisionalEarnings,
}));
vi.mock('@/app/api/cron/market-report/fedRemarkRows', () => ({
    listFedRemarkRows: mocks.listFedRemarkRows,
}));
vi.mock('@/shared/email/operatorNotifier', () => ({
    notifyOperator: vi.fn(),
}));

import { createKrMarketReportDeps } from '@/app/api/cron/market-report-kr/createDeps';
import { coreMarketWrapComposer } from '@/app/api/cron/market-report/coreMarketWrapComposer';
import { dataOnlyComposer } from '@/app/api/cron/market-report/marketWrapComposer';
import { KR_FIXTURE_PROVISIONAL_EARNING } from '@/entities/kr-earnings/__tests__/fixtures/provisionalEarnings';
import type { KrProvisionalEarningsDeps } from '@/entities/kr-earnings/api/loadKrProvisionalEarnings';
import {
    buildKrCloseSnapshot,
    buildKrPreopenSnapshot,
    KR_FIXTURE_FX,
} from '@/entities/market-article/__tests__/fixtures/krSnapshots';
import { buildUsCloseSnapshot } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import type { QuoteRow } from '@/entities/market-article/model';
import { KR_ARTICLE_SECTOR_ETFS } from '@/shared/config/dashboard-tickers-kr';
import { KR_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import { KR_INDEX_UNIVERSE_SNAPSHOT } from '@/shared/config/signalScanUniverse/krIndexUniverse.generated';

const NOW = new Date('2026-12-11T06:55:00Z');
const CLOSE_INPUT = {
    sessionDate: '2026-12-11',
    closeAtMs: Date.parse('2026-12-11T06:30:00Z'),
    now: NOW,
};
const PREOPEN_INPUT = { sessionDate: '2026-12-11', now: NOW };

function closeCollectDeps() {
    createKrMarketReportDeps().collectClose(CLOSE_INPUT);
    return mocks.collectKrCloseSnapshot.mock.calls.find(
        ([input]) => input === CLOSE_INPUT
    )?.[1];
}

function preopenCollectDeps() {
    createKrMarketReportDeps().collectPreopen(PREOPEN_INPUT);
    return mocks.collectKrPreopenSnapshot.mock.calls.find(
        ([input]) => input === PREOPEN_INPUT
    )?.[1];
}

describe('createKrMarketReportDeps', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.collectKrCloseSnapshot.mockResolvedValue(buildKrCloseSnapshot());
        mocks.collectKrPreopenSnapshot.mockResolvedValue(
            buildKrPreopenSnapshot()
        );
        mocks.isDartEnabled.mockReturnValue(true);
        mocks.loadKrProvisionalEarnings.mockResolvedValue([]);
        mocks.isEcosEnabled.mockReturnValue(false);
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('기본은 core 서술 작성기다', () => {
        vi.stubEnv('MARKET_REPORT_NARRATIVE_ENABLED', undefined);

        expect(createKrMarketReportDeps().composer).toBe(
            coreMarketWrapComposer
        );
    });

    it.each(['false', '0', 'off', 'no'])(
        '서술 킬 스위치가 %j면 LLM을 부르지 않는 표 전용 작성기다(미국 글과 같은 스위치)',
        value => {
            vi.stubEnv('MARKET_REPORT_NARRATIVE_ENABLED', value);

            expect(createKrMarketReportDeps().composer).toBe(dataOnlyComposer);
        }
    );

    it('마감 수집에는 입력을 그대로 넘긴다', () => {
        createKrMarketReportDeps().collectClose(CLOSE_INPUT);

        expect(mocks.collectKrCloseSnapshot).toHaveBeenCalledWith(
            CLOSE_INPUT,
            expect.any(Object)
        );
    });

    it('개장 전 수집에는 입력을 그대로 넘긴다', () => {
        createKrMarketReportDeps().collectPreopen(PREOPEN_INPUT);

        expect(mocks.collectKrPreopenSnapshot).toHaveBeenCalledWith(
            PREOPEN_INPUT,
            expect.any(Object)
        );
    });

    it('시세는 한국 대시보드 지수와 글 섹터 ETF(대시보드 6종 + 조선·방산·전력기기) 전부로 한국 공급자에 부른다', async () => {
        mocks.getMarketSummary.mockResolvedValue({ indices: [], sectors: [] });
        const deps = closeCollectDeps();

        await deps.getMarketSummary();

        expect(mocks.getMarketSummary).toHaveBeenCalledWith(
            expect.objectContaining({ getQuote: expect.any(Function) }),
            [...KR_DASHBOARD_SCOPE.indices],
            [...KR_ARTICLE_SECTOR_ETFS]
        );
    });

    it('core가 부른 getQuote의 시세 시각을 요약 행의 심볼로 돌려준다(지수는 캐럿 없는 심볼, 섹터는 ETF 심볼)', async () => {
        const kospi = KR_DASHBOARD_SCOPE.indices.find(
            index => index.symbol === 'KS11'
        );
        const sector = KR_DASHBOARD_SCOPE.sectorEtfs[0];
        if (kospi === undefined) throw new Error('KS11 missing from KR scope');
        mocks.getQuote.mockImplementation(async (symbol: string) => ({
            symbol,
            price: 1,
            changesPercentage: 0,
            name: symbol,
            timestamp: symbol === kospi.fmpSymbol ? 111 : 222,
        }));
        mocks.getMarketSummary.mockImplementation(async provider => {
            await provider.getQuote(kospi.fmpSymbol);
            await provider.getQuote(sector.symbol);
            return {
                indices: [{ ...kospi, price: 1, changesPercentage: 0 }],
                sectors: [{ ...sector, price: 1, changesPercentage: 0 }],
            };
        });
        const deps = closeCollectDeps();

        const result = await deps.getMarketSummary();

        expect(result.quotedAtSec).toEqual({
            KS11: 111,
            [sector.symbol]: 222,
        });
    });

    it('투자자별 순매수는 코스피와 코스닥 둘 다 읽고 한쪽이 실패하면 던진다', async () => {
        mocks.fetchNaverIndexInvestorFlow.mockImplementation(
            async (market: string) => {
                if (market === 'KOSDAQ') throw new Error('naver down');
                return { market };
            }
        );
        const deps = closeCollectDeps();

        await expect(deps.getInvestorFlows('2026-12-11')).rejects.toThrow(
            'naver down'
        );
        expect(mocks.fetchNaverIndexInvestorFlow.mock.calls).toEqual([
            ['KOSPI', '2026-12-11'],
            ['KOSDAQ', '2026-12-11'],
        ]);
    });

    it('마감 글과 개장 전 글 모두 같은 순매수·선물 출처를 쓴다', async () => {
        mocks.fetchNaverIndexInvestorFlow.mockImplementation(
            async (market: string) => ({ market })
        );
        mocks.fetchNaverKospi200Futures.mockResolvedValue({ price: 800 });

        const close = closeCollectDeps();
        const preopen = preopenCollectDeps();

        expect(await close.getInvestorFlows('2026-12-11')).toEqual([
            { market: 'KOSPI' },
            { market: 'KOSDAQ' },
        ]);
        expect(await preopen.getInvestorFlows('2026-12-10')).toEqual([
            { market: 'KOSPI' },
            { market: 'KOSDAQ' },
        ]);
        expect(await close.getFutures()).toEqual({ price: 800 });
        expect(await preopen.getFutures()).toEqual({ price: 800 });
    });

    it('마감 글의 공식 종가는 네이버에서 두 지수를 읽어 지수 심볼로 돌려준다', async () => {
        mocks.fetchNaverIndexClose.mockImplementation(
            async (market: string) => ({ market })
        );
        const deps = closeCollectDeps();

        const closes = await deps.getOfficialIndexCloses();

        expect([...closes]).toEqual([
            ['KS11', { market: 'KOSPI' }],
            ['KQ11', { market: 'KOSDAQ' }],
        ]);
    });

    it('한국 뉴스를 적재할 때 kr 카테고리·분석 상한 8건·한국 로그 접두를 쓴다', async () => {
        const deps = closeCollectDeps();

        await deps.ingestKrNews();

        expect(mocks.ingestMarketNewsCategory).toHaveBeenCalledWith('kr', {
            analyzeLimit: 8,
            logLabel: 'market-report-kr',
        });
    });

    it('뉴스 목록은 한국 뉴스 센티널 버킷에서 읽는다', async () => {
        const deps = closeCollectDeps();

        await deps.listKrNews();

        expect(mocks.getMarketNewsList).toHaveBeenCalledWith('__NEWS_KR__');
    });

    it('발언 요지 후보는 미국 일반 뉴스에 연준 공식 발언을 더한 것이다', async () => {
        mocks.getMarketNewsList.mockResolvedValueOnce([{ id: 'news-1' }]);
        mocks.listFedRemarkRows.mockResolvedValueOnce([{ id: 'fed-1' }]);
        mocks.getMarketNewsList.mockResolvedValueOnce([{ id: 'news-2' }]);
        mocks.listFedRemarkRows.mockResolvedValueOnce([{ id: 'fed-2' }]);
        const close = closeCollectDeps();
        const preopen = preopenCollectDeps();

        expect(await close.listGlobalNews()).toEqual([
            { id: 'news-1' },
            { id: 'fed-1' },
        ]);
        expect(await preopen.listGlobalNews()).toEqual([
            { id: 'news-2' },
            { id: 'fed-2' },
        ]);
        expect(mocks.getMarketNewsList).toHaveBeenCalledWith(
            '__NEWS_GENERAL__'
        );
    });

    it('캘린더는 한국·한국어로 읽는다', async () => {
        const deps = closeCollectDeps();

        await deps.getCalendar('2026-12-11');

        expect(mocks.readFreshCalendar).toHaveBeenCalledWith(
            '2026-12-11',
            'KR',
            'market-report-kr'
        );
    });

    it('브리핑은 한국 대시보드 scope의 것을 읽는다', async () => {
        const deps = closeCollectDeps();

        await deps.readBriefing();

        expect(mocks.readLatestMarketBriefing).toHaveBeenCalledWith(
            KR_DASHBOARD_SCOPE
        );
    });

    it.each([
        ['마감', closeCollectDeps],
        ['개장 전', preopenCollectDeps],
    ])(
        '%s 수집은 한국 이슈 스위치가 켜졌을 때 한국 활성 공개 이슈를 읽는다',
        async (_label, collectDeps) => {
            mocks.isMarketIssuesKrEnabled.mockReturnValue(true);
            mocks.listActivePublic.mockResolvedValue([{ slug: 'kr-1' }]);
            const deps = collectDeps();

            expect(await deps?.readActiveIssues(NOW)).toEqual([
                { slug: 'kr-1' },
            ]);
            expect(mocks.listActivePublic).toHaveBeenCalledWith(
                'kr',
                undefined,
                NOW
            );
        }
    );

    it.each([
        ['마감', closeCollectDeps],
        ['개장 전', preopenCollectDeps],
    ])(
        '%s 수집은 한국 이슈 스위치가 꺼져 있으면 DB를 읽지 않고 빈 배열이다',
        async (_label, collectDeps) => {
            mocks.isMarketIssuesKrEnabled.mockReturnValue(false);
            const deps = collectDeps();

            expect(await deps?.readActiveIssues(NOW)).toEqual([]);
            expect(mocks.listActivePublic).not.toHaveBeenCalled();
        }
    );

    it('다이제스트는 kr 카테고리·한국어로 읽는다', async () => {
        const deps = closeCollectDeps();

        const digest = { currentDriverKo: '반도체 업종 강세' };
        mocks.readLatestMarketNewsDigest.mockResolvedValue({
            digest,
            generatedAt: '2026-12-10T07:00:00.000Z',
        });

        await expect(deps.readDigest()).resolves.toBe(digest);
        expect(mocks.readLatestMarketNewsDigest).toHaveBeenCalledWith(
            'kr',
            'ko'
        );
    });

    it('간밤 미국 장은 한국 세션 날짜보다 앞선 미국 마감 글에서 만든다', async () => {
        mocks.findPreviousPublished.mockResolvedValue({
            slug: '2026-12-10',
            sessionDate: '2026-12-10',
            title: '12월 10일 미국 증시 마감',
            data: buildUsCloseSnapshot(),
        });
        const deps = closeCollectDeps();

        const overnight = await deps.readUsOvernight('2026-12-11');

        expect({
            asked: mocks.findPreviousPublished.mock.calls.find(
                ([date]) => date === '2026-12-11'
            ),
            overnight: [overnight?.sessionDate, overnight?.path],
        }).toEqual({
            asked: ['2026-12-11'],
            overnight: ['2026-12-10', '/market/daily/us/2026-12-10'],
        });
    });

    it('미국 마감 글이 있어도 반도체 지수·한국 ETF·반도체 종목은 시세에서 읽어 지수 뒤에 붙인다', async () => {
        mocks.findPreviousPublished.mockResolvedValue({
            slug: '2026-12-10',
            sessionDate: '2026-12-10',
            title: '12월 10일 미국 증시 마감',
            data: buildUsCloseSnapshot(),
        });
        const closeSec = Date.parse('2026-12-10T21:00:00Z') / 1000;
        mocks.getQuote.mockImplementation(async (symbol: string) =>
            symbol === 'MU'
                ? null
                : {
                      symbol,
                      price: 100,
                      changesPercentage: 1,
                      name: symbol,
                      timestamp: closeSec,
                  }
        );
        const deps = closeCollectDeps();

        const overnight = await deps.readUsOvernight('2026-12-11');

        expect({
            asked: mocks.getQuote.mock.calls.map(([symbol]) => symbol),
            tail: overnight?.rows.slice(-3).map((row: QuoteRow) => row.symbol),
        }).toEqual({
            asked: ['^SOX', 'EWY', 'NVDA', 'MU'],
            tail: ['SOX', 'EWY', 'NVDA'],
        });
    });

    it('관련 시세 하나가 던져도 그 행만 빼고 미국 마감 글의 지수 행은 싣는다', async () => {
        const warn = vi
            .spyOn(console, 'warn')
            .mockImplementation(() => undefined);
        mocks.findPreviousPublished.mockResolvedValue({
            slug: '2026-12-10',
            sessionDate: '2026-12-10',
            title: '12월 10일 미국 증시 마감',
            data: buildUsCloseSnapshot(),
        });
        const closeSec = Date.parse('2026-12-10T21:00:00Z') / 1000;
        mocks.getQuote.mockImplementation(async (symbol: string) => {
            if (symbol === 'EWY') throw new Error('quote down');
            return {
                symbol,
                price: 100,
                changesPercentage: 1,
                name: symbol,
                timestamp: closeSec,
            };
        });
        const deps = closeCollectDeps();

        const overnight = await deps.readUsOvernight('2026-12-11');

        expect({
            path: overnight?.path,
            tail: overnight?.rows.slice(-3).map((row: QuoteRow) => row.symbol),
        }).toEqual({
            path: '/market/daily/us/2026-12-10',
            tail: ['SOX', 'NVDA', 'MU'],
        });
        expect(warn).toHaveBeenCalledWith(
            '[market-report-kr] overnight quote EWY failed:',
            expect.anything()
        );
    });

    it('미국 마감 글이 없으면 지수 시세에서 바로 만든다(링크할 글은 없다)', async () => {
        mocks.findPreviousPublished.mockResolvedValue(null);
        // 2026-12-10 16:00 ET = 21:00 UTC.
        const closeSec = Date.parse('2026-12-10T21:00:00Z') / 1000;
        mocks.getQuote.mockImplementation(async (symbol: string) => ({
            symbol,
            price: 100,
            changesPercentage: 1,
            name: symbol,
            timestamp: closeSec,
        }));
        const deps = closeCollectDeps();

        const overnight = await deps.readUsOvernight('2026-12-11');

        expect({
            asked: mocks.getQuote.mock.calls.map(([symbol]) => symbol),
            overnight: [
                overnight?.sessionDate,
                overnight?.path,
                overnight?.rows.map((row: QuoteRow) => row.symbol),
            ],
        }).toEqual({
            asked: ['^SOX', 'EWY', 'NVDA', 'MU', '^GSPC', '^IXIC', '^DJI'],
            overnight: [
                '2026-12-10',
                null,
                ['GSPC', 'IXIC', 'DJI', 'SOX', 'EWY', 'NVDA', 'MU'],
            ],
        });
    });

    it('미국 마감 글도 없고 지수 시세도 못 읽으면 간밤 미국 장은 없다', async () => {
        mocks.findPreviousPublished.mockResolvedValue(null);
        mocks.getQuote.mockResolvedValue(null);
        const deps = closeCollectDeps();

        expect(await deps.readUsOvernight('2026-12-11')).toBeNull();
    });

    it.each([
        ['2026-12-10', '2026-12-10T06:30:00.000Z'],
        // 수능일은 16:30에 마감한다.
        ['2026-11-19', '2026-11-19T07:30:00.000Z'],
    ])(
        '%s의 마감 환율은 그날 장 마감 시각의 KRW=X다',
        async (date, closeIso) => {
            mocks.getYahooPriceAt.mockResolvedValue(1447.8);

            const results = [
                await closeCollectDeps().readFxAtKrClose(date),
                await preopenCollectDeps().readFxAtKrClose(date),
            ];

            expect(results).toEqual([1447.8, 1447.8]);
            expect(mocks.getYahooPriceAt.mock.calls).toEqual([
                ['KRW=X', new Date(closeIso)],
                ['KRW=X', new Date(closeIso)],
            ]);
        }
    );

    it('개장 전 환율은 한국 공급자에 환율 심볼로 묻는다', async () => {
        const deps = preopenCollectDeps();

        await deps.getFxQuote();

        expect(mocks.getQuote).toHaveBeenCalledWith('KRW=X');
    });

    it('전 거래일 마감 글은 한국 마감 글 목록에서 날짜가 앞선 발행 글이다', async () => {
        mocks.listRecent.mockResolvedValue([
            {
                slug: '2026-12-11',
                sessionDate: '2026-12-11',
                status: 'published',
                title: '오늘 글',
            },
            {
                slug: '2026-12-10',
                sessionDate: '2026-12-10',
                status: 'data_only',
                title: '표만 있는 글',
            },
            {
                slug: '2026-12-09',
                sessionDate: '2026-12-09',
                status: 'published',
                title: '12월 9일 코스피 마감',
            },
        ]);
        const deps = preopenCollectDeps();

        const previous = await deps.findPreviousClose('2026-12-11');

        expect(previous).toEqual({
            sessionDate: '2026-12-09',
            title: '12월 9일 코스피 마감',
            path: '/market/daily/kr/2026-12-09',
        });
    });

    it('날짜가 앞선 발행 글이 없으면 전 거래일 마감 글도 없다', async () => {
        mocks.listRecent.mockResolvedValue([]);
        const deps = preopenCollectDeps();

        expect(await deps.findPreviousClose('2026-12-11')).toBeNull();
    });

    it('마감 제목은 한국어 제목 네임스페이스의 번역으로 만든다', async () => {
        const messages: Record<string, string> = {
            krClose: '{date} 코스피 마감',
            krCloseWithOne: '{date} 코스피 마감: {index}',
            krCloseWithTwo: '{date} 코스피 마감: {first}, {second}',
            date: '{month}월 {day}일',
            down: '{pct}% 하락',
            flat: '보합',
            indexChange: '{name} {change}',
            indexKospi: '코스피',
            indexKosdaq: '코스닥',
            up: '{pct}% 상승',
        };
        mocks.getTranslations.mockResolvedValue(
            (key: string, values: Record<string, string | number> = {}) =>
                Object.entries(values).reduce(
                    (text, [name, value]) =>
                        text.replace(`{${name}}`, String(value)),
                    messages[key]
                )
        );

        const title = await createKrMarketReportDeps().buildCloseTitle(
            buildKrCloseSnapshot()
        );

        expect(title).toBe(
            '12월 11일 코스피 마감: 코스피 1.20% 상승, 코스닥 0.80% 하락'
        );
        expect(mocks.getTranslations).toHaveBeenCalledWith({
            locale: 'ko',
            namespace: 'entities.market-article.title',
        });
    });

    it('개장 전 제목은 한국 지표(환율)를 앞세우고 간밤 S&P 500을 뒤에 둔다', async () => {
        const messages: Record<string, string> = {
            krPreopen: '{date} 코스피 개장 전',
            krPreopenLead: '{date} 코스피 개장 전: {kr}, 간밤 {us}',
            krPreopenLeadOnly: '{date} 코스피 개장 전: {kr}',
            futuresKospi200: '코스피 200 선물',
            fxUsdKrw: '원/달러 환율',
            krPreopenWithOne: '{date} 코스피 개장 전: 간밤 {index}',
            krPreopenWithTwo: '{date} 코스피 개장 전: 간밤 {first}, {second}',
            date: '{month}월 {day}일',
            down: '{pct}% 하락',
            flat: '보합',
            indexChange: '{name} {change}',
            indexNdx: '나스닥',
            indexSpx: 'S&P 500',
            up: '{pct}% 상승',
        };
        mocks.getTranslations.mockResolvedValue(
            (key: string, values: Record<string, string | number> = {}) =>
                Object.entries(values).reduce(
                    (text, [name, value]) =>
                        text.replace(`{${name}}`, String(value)),
                    messages[key]
                )
        );

        const title = await createKrMarketReportDeps().buildPreopenTitle(
            buildKrPreopenSnapshot({
                // 환율은 1% 이상 움직여야 제목 맨 앞에 선다(작은 등락은 간밤 미국 지수에 자리를 내준다).
                fx: KR_FIXTURE_FX.map(row => ({ ...row, changePct: 1.31 })),
            })
        );

        expect(title).toBe(
            '12월 11일 코스피 개장 전: 원/달러 환율 1.31% 상승, 간밤 S&P 500 보합'
        );
    });

    it('태그 무효화는 한국 시장으로 부른다', () => {
        createKrMarketReportDeps().revalidate('2026-12-11', 'preopen');

        expect(mocks.revalidateMarketArticle).toHaveBeenCalledWith(
            '2026-12-11',
            'preopen',
            'kr'
        );
    });

    it('IndexNow는 운영 호스트에서만 대기열에 넣는다', async () => {
        const entries = [
            { url: 'https://siglens.io/market/daily', notBeforeMs: 1 },
        ];
        mocks.isIndexNowEnabled.mockReturnValue(false);
        const off = await createKrMarketReportDeps().enqueueIndexNow(
            entries,
            NOW
        );
        mocks.isIndexNowEnabled.mockReturnValue(true);
        mocks.enqueueIndexNow.mockResolvedValue(1);
        const on = await createKrMarketReportDeps().enqueueIndexNow(
            entries,
            NOW
        );

        expect({
            off,
            on,
            enqueued: mocks.enqueueIndexNow.mock.calls,
        }).toEqual({ off: 0, on: 1, enqueued: [[entries, NOW]] });
    });

    describe('DART 잠정 실적', () => {
        const WINDOW = { beginDate: '2026-12-11', endDate: '2026-12-11' };

        /** 수집 의존성의 `loadProvisionalEarnings`를 불러 로더가 받은 의존성을 돌려준다. */
        async function loaderDeps(
            collectDeps:
                | {
                      loadProvisionalEarnings?: (
                          window: typeof WINDOW
                      ) => Promise<unknown>;
                  }
                | undefined,
            window = WINDOW
        ): Promise<KrProvisionalEarningsDeps> {
            await collectDeps?.loadProvisionalEarnings?.(window);
            // 이번에 넘긴 창(같은 객체)으로 받은 호출을 찾는다.
            const call = mocks.loadKrProvisionalEarnings.mock.calls.find(
                ([received]) => received === window
            );
            expect(call).toBeDefined();
            return call?.[1] as KrProvisionalEarningsDeps;
        }

        it('DART 키가 없으면 마감·개장 전 수집에 잠정 실적 의존성을 넘기지 않는다', () => {
            mocks.isDartEnabled.mockReturnValue(false);

            expect(closeCollectDeps()).not.toHaveProperty(
                'loadProvisionalEarnings'
            );
            expect(preopenCollectDeps()).not.toHaveProperty(
                'loadProvisionalEarnings'
            );
        });

        it('공정공시 목록과 원문을 재시도 없이 짧게 읽고, 코스피 200 다음 코스닥 150을 유니버스로 쓴다', async () => {
            const deps = await loaderDeps(closeCollectDeps());
            const zip = new Uint8Array([1]);
            mocks.fetchFairDisclosureList.mockResolvedValue({ rows: [] });
            mocks.fetchDocumentZip.mockResolvedValue(zip);
            mocks.dartFatalReason.mockReturnValue('quota_exhausted');
            const query = { ...WINDOW, pageNo: 2 };

            await expect(deps.fetchListPage(query)).resolves.toEqual({
                rows: [],
            });
            await expect(deps.fetchDocumentZip('20261211800123')).resolves.toBe(
                zip
            );
            expect(mocks.fetchFairDisclosureList).toHaveBeenCalledWith(query, {
                timeoutMs: 10_000,
                maxRetries: 0,
            });
            expect(mocks.fetchDocumentZip).toHaveBeenCalledWith(
                '20261211800123',
                { timeoutMs: 10_000, maxRetries: 0 }
            );
            expect(deps.fatalReason(new Error('x'))).toBe('quota_exhausted');
            expect(deps.universe).toEqual([
                ...KR_INDEX_UNIVERSE_SNAPSHOT.kospi200,
                ...KR_INDEX_UNIVERSE_SNAPSHOT.kosdaq150,
            ]);
        });

        it('마감 글은 시세 시각이 그 세션일 때만 정규장 등락률을 준다', async () => {
            const deps = await loaderDeps(closeCollectDeps());
            const sessionSec = Date.parse('2026-12-11T06:30:00Z') / 1000;
            const staleSec = Date.parse('2026-12-10T06:30:00Z') / 1000;
            mocks.getQuote
                .mockResolvedValueOnce({
                    changesPercentage: 2.1,
                    timestamp: sessionSec,
                })
                .mockResolvedValueOnce({
                    changesPercentage: 3.5,
                    timestamp: staleSec,
                })
                .mockResolvedValueOnce(null);

            const current = await deps.getSessionChangePct?.('005930.KS');
            const stale = await deps.getSessionChangePct?.('005930.KS');
            const absent = await deps.getSessionChangePct?.('005930.KS');

            expect({ current, stale, absent }).toEqual({
                current: 2.1,
                stale: null,
                absent: null,
            });
            expect(mocks.getQuote).toHaveBeenCalledWith('005930.KS');
            expect(deps.readExcludedRceptNos).toBeUndefined();
        });

        it('개장 전 글은 전 거래일 마감 글에 실은 접수번호를 뺀다', async () => {
            const window = { beginDate: '2026-12-10', endDate: '2026-12-11' };
            const deps = await loaderDeps(preopenCollectDeps(), window);
            mocks.findKrCloseBySlug.mockResolvedValue({
                data: buildKrCloseSnapshot({
                    provisionalEarnings: [KR_FIXTURE_PROVISIONAL_EARNING],
                }),
            });

            await expect(deps.readExcludedRceptNos?.()).resolves.toEqual([
                KR_FIXTURE_PROVISIONAL_EARNING.rceptNo,
            ]);
            expect(mocks.findKrCloseBySlug).toHaveBeenCalledWith('2026-12-10');
            expect(deps.getSessionChangePct).toBeUndefined();
        });

        it('전 거래일 마감 글이 없거나 실적이 없거나 못 읽으면 아무것도 빼지 않는다', async () => {
            vi.spyOn(console, 'warn').mockImplementation(() => {});
            const deps = await loaderDeps(preopenCollectDeps());
            mocks.findKrCloseBySlug
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce({ data: buildKrCloseSnapshot() })
                .mockRejectedValueOnce(new Error('db down'));

            const results = [
                await deps.readExcludedRceptNos?.(),
                await deps.readExcludedRceptNos?.(),
                await deps.readExcludedRceptNos?.(),
            ];

            expect(results).toEqual([[], [], []]);
            expect(console.warn).toHaveBeenCalledWith(
                '[market-report-kr] previous close for earnings unavailable:',
                expect.anything()
            );
            vi.mocked(console.warn).mockRestore();
        });
    });
    describe('아시아 지수·국고채', () => {
        // 2026-12-11 15:30 KST = 06:30 UTC.
        const sessionSec = Date.parse('2026-12-11T06:30:00Z') / 1000;

        it('아시아 지수는 그 세션 날짜에 체결된 시세만 싣고, 던진 시세는 그 행만 뺀다', async () => {
            // 대만 가권은 전날 시세(휴장일)라 빠진다.
            const quotedAt = (symbol: string) =>
                symbol === '^TWII' ? sessionSec - 86_400 : sessionSec;
            mocks.getQuote.mockImplementation(async (symbol: string) => {
                if (symbol === '^HSI') throw new Error('timeout');
                return {
                    symbol,
                    name: symbol,
                    price: 100,
                    changesPercentage: 1.5,
                    timestamp: quotedAt(symbol),
                };
            });
            const deps = closeCollectDeps();

            const rows: QuoteRow[] | undefined =
                await deps?.getAsiaIndices?.('2026-12-11');

            expect(rows?.map(row => row.symbol)).toEqual([
                '^N225',
                '000001.SS',
            ]);
        });

        it('ECOS 키가 없으면 국고채 의존성을 넘기지 않는다', () => {
            mocks.isEcosEnabled.mockReturnValue(false);

            expect(closeCollectDeps()).not.toHaveProperty('loadKrTreasury');
        });

        it('ECOS 키가 있으면 국고채 3년·10년을 세션 날짜 앞 2주 창으로 읽는다', async () => {
            mocks.isEcosEnabled.mockReturnValue(true);
            mocks.fetchEcosMarketRate.mockImplementation(
                async (item: string) => ({
                    ok: true,
                    data: [
                        {
                            date: '2026-12-10',
                            value: item === '010200000' ? 2.9 : 3.1,
                        },
                    ],
                })
            );
            const deps = closeCollectDeps();

            const treasury = await deps?.loadKrTreasury?.('2026-12-11');

            expect(treasury).toEqual({
                asOf: '2026-12-10',
                year3: 2.9,
                year10: 3.1,
                prevYear3: null,
                prevYear10: null,
            });
            expect(mocks.fetchEcosMarketRate).toHaveBeenCalledWith(
                '010200000',
                '2026-11-27',
                '2026-12-11'
            );
            expect(mocks.fetchEcosMarketRate).toHaveBeenCalledWith(
                '010210000',
                '2026-11-27',
                '2026-12-11'
            );
        });
    });

    describe('대형주 등락', () => {
        // 2026-12-11 15:30 KST = 06:30 UTC.
        const sessionSec = Date.parse('2026-12-11T06:30:00Z') / 1000;

        it('그 세션 날짜(KST)에 체결된 시세만 싣고, 던진 종목은 그 행만 뺀다', async () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
            mocks.getQuote.mockImplementation(async (symbol: string) => {
                if (symbol === '373220.KS') throw new Error('timeout');
                if (symbol !== '005930.KS' && symbol !== '000660.KS') {
                    return null;
                }
                return {
                    symbol,
                    name: symbol,
                    price: 71_300,
                    changesPercentage: -0.42,
                    // SK하이닉스는 전날 시세라 빠진다.
                    timestamp:
                        symbol === '005930.KS'
                            ? sessionSec
                            : sessionSec - 86_400,
                };
            });
            const deps = closeCollectDeps();

            const rows: QuoteRow[] | undefined =
                await deps?.getStockMoves?.('2026-12-11');

            expect(rows?.map(row => row.symbol)).toEqual(['005930.KS']);
            expect(mocks.getQuote).toHaveBeenCalledWith('373220.KS');
            warn.mockRestore();
        });
    });
});
