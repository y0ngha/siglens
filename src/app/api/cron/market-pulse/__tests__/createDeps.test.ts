const mocks = vi.hoisted(() => ({
    getQuote: vi.fn(),
    getYahooChartQuotes: vi.fn(),
    ingestMarketNewsCategory: vi.fn(),
    notifyOperator: vi.fn(),
    markCronIngested: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: { marker: 'db' } }),
}));
vi.mock('@/entities/macro-snapshot/api/macroSnapshotRepository', () => ({
    DrizzleMacroSnapshotRepository: function () {
        return { marker: 'repo' };
    },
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
});
