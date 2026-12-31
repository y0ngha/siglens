const { mockLoadInputs, mockProvider } = vi.hoisted(() => ({
    mockLoadInputs: vi.fn(),
    mockProvider: vi.fn(),
}));
vi.mock(
    '@/features/agent-tools/server/freshAnalysis/freshAnalysisInputs',
    () => ({ loadTechnicalAnalysisInputs: mockLoadInputs })
);
vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: mockProvider,
}));

import { US_EQUITY_SESSION } from '@y0ngha/siglens-core';
import { loadTechnicalPromptOptions } from '@/app/api/v1/technicalPromptOptions';
import { benchmarkFor } from '@/shared/config/marketProfile/benchmark';

const promptInputs = {
    priorAnalyses: [{ trend: 'bullish' }],
    marketEvents: [{ category: 'earnings' }],
    freshMarketEvents: [{ category: 'macro' }],
    earningsDates: ['2026-10-30'],
    instrument: { kind: 'etf' },
};
const inputs = { promptInputs, positionBucket: 'profit' };
const provider = { getBars: vi.fn(), getQuote: vi.fn() };
const request: Parameters<typeof loadTechnicalPromptOptions>[0] = {
    symbol: '122630.KS',
    timeframe: '1Day',
    locale: 'en',
    principal: {
        keyId: 'k1',
        keyName: 'n',
        keyPrefix: 'slk_abcdef',
        userId: 'user-7',
        tier: 'pro',
    },
    profile: 'kr-equity',
    fmpSymbol: 'FMP',
    krxTickTable: 'etp',
    logTag: '[tag]',
};

describe('loadTechnicalPromptOptions', () => {
    beforeEach(() => {
        mockProvider.mockReset().mockReturnValue(provider);
        mockLoadInputs.mockReset().mockResolvedValue({
            ...inputs,
            session: US_EQUITY_SESSION,
            marketContext: undefined,
        });
    });

    it('이력, 시장, 회원 입력을 빠짐없이 core 옵션으로 옮긴다', async () => {
        await expect(loadTechnicalPromptOptions(request)).resolves.toEqual({
            ...promptInputs,
            positionBucket: 'profit',
            marketDataProvider: provider,
            session: US_EQUITY_SESSION,
            assetClass: 'equity',
            currency: 'KRW',
            krxTickTable: 'etp',
            benchmark: benchmarkFor('kr-equity', '122630.KS'),
            tierContext: { userId: 'user-7', tier: 'pro' },
            locale: 'en',
        });
        expect(mockProvider).toHaveBeenCalledWith(US_EQUITY_SESSION);
    });

    it('시장 기대는 있을 때만 옵션에 싣는다', async () => {
        expect(await loadTechnicalPromptOptions(request)).not.toHaveProperty(
            'marketContext'
        );
        const marketContext = { events: [] };
        mockLoadInputs.mockResolvedValue({
            ...inputs,
            session: US_EQUITY_SESSION,
            marketContext,
        });
        await expect(
            loadTechnicalPromptOptions(request)
        ).resolves.toMatchObject({ marketContext });
    });

    it('이력은 회원과 종목으로 읽고, 보유종목 로그에 호출부 이름을 붙인다', async () => {
        await loadTechnicalPromptOptions(request);
        expect(mockLoadInputs).toHaveBeenCalledExactlyOnceWith({
            symbol: '122630.KS',
            timeframe: '1Day',
            profile: 'kr-equity',
            fmpSymbol: 'FMP',
            krxTickTable: 'etp',
            userId: 'user-7',
            tier: 'pro',
            positionBucketLogTag:
                '[tag] position bucket resolution failed, degrading to no-bucket:',
        });
    });
});
