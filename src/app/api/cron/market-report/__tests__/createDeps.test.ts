const mocks = vi.hoisted(() => ({
    getTranslations: vi.fn(),
    getMarketSummary: vi.fn(),
    collectUsCloseSnapshot: vi.fn(),
    ingestMarketNewsCategory: vi.fn(),
    isIndexNowEnabled: vi.fn(),
    enqueueIndexNow: vi.fn(),
    getQuote: vi.fn(),
    findPreviousPublished: vi.fn(),
    getMarketNewsList: vi.fn(),
    getCalendarFromDb: vi.fn(),
    resolveIndicatorLabels: vi.fn(),
    readLatestMarketNewsDigest: vi.fn(),
    readLatestMarketBriefing: vi.fn(),
    getFreshTreasuryRates: vi.fn(),
}));

vi.mock('next-intl/server', () => ({
    getTranslations: mocks.getTranslations,
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    getMarketSummary: mocks.getMarketSummary,
}));
vi.mock('@/app/api/cron/market-report/collectUsCloseSnapshot', () => ({
    collectUsCloseSnapshot: mocks.collectUsCloseSnapshot,
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: { marker: 'db' } }),
}));
vi.mock('@/entities/market-article/api/marketArticleRepository', () => ({
    DrizzleMarketArticleRepository: function () {
        return { findPreviousPublished: mocks.findPreviousPublished };
    },
}));
vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    revalidateMarketArticle: vi.fn(),
}));
vi.mock('@/entities/market-calendar/api/loadNextSessionCalendar', () => ({
    loadNextSessionCalendar: vi.fn(),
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
vi.mock('@/entities/economy/api/treasuryRatesCache', () => ({
    getFreshTreasuryRates: mocks.getFreshTreasuryRates,
}));
vi.mock('@/entities/economy/api/getCalendarFromDb', () => ({
    getCalendarFromDb: mocks.getCalendarFromDb,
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
    marketDataProviderFor: () => ({ getQuote: mocks.getQuote }),
}));
vi.mock('@/shared/email/operatorNotifier', () => ({
    notifyOperator: vi.fn(),
}));

import { coreMarketWrapComposer } from '@/app/api/cron/market-report/coreMarketWrapComposer';
import { createMarketReportDeps } from '@/app/api/cron/market-report/createDeps';
import { dataOnlyComposer } from '@/app/api/cron/market-report/marketWrapComposer';
import { buildUsCloseSnapshot } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { RUSSELL_2000 } from '@/shared/config/dashboard-tickers';
import { US_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import { GOLD_SYMBOL } from '@/shared/config/marketArticle';

const NOW = new Date('2026-12-09T21:30:00Z');
const COLLECT_INPUT = {
    sessionDate: '2026-12-09',
    earlyClose: false,
    closeAtMs: Date.parse('2026-12-09T21:00:00Z'),
    now: NOW,
};

function collectDeps() {
    createMarketReportDeps().collect(COLLECT_INPUT);
    return mocks.collectUsCloseSnapshot.mock.calls.find(
        ([input]) => input === COLLECT_INPUT
    )?.[1];
}

describe('createMarketReportDeps', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.collectUsCloseSnapshot.mockResolvedValue(buildUsCloseSnapshot());
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('기본은 core 서술 작성기다', () => {
        vi.stubEnv('MARKET_REPORT_NARRATIVE_ENABLED', undefined);

        expect(createMarketReportDeps().composer).toBe(coreMarketWrapComposer);
    });

    it.each(['false', '0', 'off', 'no'])(
        '서술 킬 스위치가 %j면 LLM을 부르지 않는 표 전용 작성기다',
        value => {
            vi.stubEnv('MARKET_REPORT_NARRATIVE_ENABLED', value);

            expect(createMarketReportDeps().composer).toBe(dataOnlyComposer);
        }
    );

    it('서술 킬 스위치는 만들 때마다 읽는다', () => {
        vi.stubEnv('MARKET_REPORT_NARRATIVE_ENABLED', 'false');
        const off = createMarketReportDeps().composer;
        vi.stubEnv('MARKET_REPORT_NARRATIVE_ENABLED', 'true');
        const on = createMarketReportDeps().composer;

        expect({ off, on }).toEqual({
            off: dataOnlyComposer,
            on: coreMarketWrapComposer,
        });
    });

    it('수집에는 입력을 그대로 넘긴다', () => {
        createMarketReportDeps().collect(COLLECT_INPUT);

        expect(mocks.collectUsCloseSnapshot).toHaveBeenCalledWith(
            COLLECT_INPUT,
            expect.any(Object)
        );
    });

    it('시세는 대시보드 지수에 러셀 2000을 더하고 섹터 ETF 전부로 부른다', async () => {
        const deps = collectDeps();

        await deps.getMarketSummary();

        expect(mocks.getMarketSummary).toHaveBeenCalledWith(
            expect.objectContaining({ getQuote: mocks.getQuote }),
            [...US_DASHBOARD_SCOPE.indices, RUSSELL_2000],
            [...US_DASHBOARD_SCOPE.sectorEtfs]
        );
    });

    it('금 시세는 공급자에 직접 묻는다', async () => {
        const deps = collectDeps();

        await deps.getQuote(GOLD_SYMBOL);

        expect(mocks.getQuote).toHaveBeenCalledWith('GCUSD');
    });

    it('일반 뉴스를 먼저 적재할 때 분석 상한 8건과 로그 접두를 쓴다', async () => {
        const deps = collectDeps();

        await deps.ingestGeneralNews();

        expect(mocks.ingestMarketNewsCategory).toHaveBeenCalledWith('general', {
            analyzeLimit: 8,
            logLabel: 'market-report',
        });
    });

    it('뉴스 목록은 일반 뉴스 센티널 버킷에서 읽는다', async () => {
        const deps = collectDeps();

        await deps.listGeneralNews();

        expect(mocks.getMarketNewsList).toHaveBeenCalledWith(
            '__NEWS_GENERAL__'
        );
    });

    it('캘린더는 미국·한국어로 읽는다', async () => {
        const deps = collectDeps();

        await deps.getCalendar('2026-12-09');

        expect(mocks.getCalendarFromDb).toHaveBeenCalledWith(
            '2026-12-09',
            'US',
            'ko'
        );
    });

    it('국채는 수집 시각 기준으로 읽는다', async () => {
        const deps = collectDeps();

        await deps.getTreasury();

        expect(mocks.getFreshTreasuryRates).toHaveBeenCalledWith(NOW);
    });

    it('직전 국채 값은 직전 발행 글의 스냅샷에서 가져온다', async () => {
        mocks.findPreviousPublished.mockResolvedValue({
            data: buildUsCloseSnapshot({ sessionDate: '2026-12-08' }),
        });
        const deps = collectDeps();

        const previous = await deps.loadPreviousTreasury('2026-12-09');

        expect(previous?.asOf).toBe('2026-12-09');
        expect(mocks.findPreviousPublished).toHaveBeenCalledWith('2026-12-09');
    });

    it('직전 발행 글이 없으면 직전 국채도 없다', async () => {
        mocks.findPreviousPublished.mockResolvedValue(null);
        const deps = collectDeps();

        expect(await deps.loadPreviousTreasury('2026-12-09')).toBeNull();
    });

    it('제목은 한국어 제목 네임스페이스의 번역으로 만든다', async () => {
        const messages: Record<string, string> = {
            close: '마감',
            closeWithOne: '마감 {index}',
            closeWithTwo: '{date} 마감: {first}, {second}',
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

        const title = await createMarketReportDeps().buildTitle(
            buildUsCloseSnapshot()
        );

        expect(title).toBe('12월 9일 마감: S&P 500 보합, 나스닥 0.16% 상승');
        expect(mocks.getTranslations).toHaveBeenCalledWith({
            locale: 'ko',
            namespace: 'entities.market-article.title',
        });
    });

    it('IndexNow는 운영 호스트에서만 대기열에 넣는다', async () => {
        const entries = [
            { url: 'https://siglens.io/market/daily', notBeforeMs: 1 },
        ];
        mocks.isIndexNowEnabled.mockReturnValue(false);
        const off = await createMarketReportDeps().enqueueIndexNow(
            entries,
            NOW
        );
        mocks.isIndexNowEnabled.mockReturnValue(true);
        mocks.enqueueIndexNow.mockResolvedValue(1);
        const on = await createMarketReportDeps().enqueueIndexNow(entries, NOW);

        expect({
            off,
            on,
            enqueued: mocks.enqueueIndexNow.mock.calls,
        }).toEqual({ off: 0, on: 1, enqueued: [[entries, NOW]] });
    });
});
