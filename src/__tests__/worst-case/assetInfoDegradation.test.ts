vi.mock('@y0ngha/siglens-core', () => ({
    isClaudeAdaptiveModelSpec: (s: { thinkingApi?: string }) =>
        s.thinkingApi === 'adaptive',
    isClaudeBudgetModelSpec: (s: { thinkingApi?: string }) =>
        s.thinkingApi === 'budget',
    isReasoningToggleable: () => true,
    getModelAccess: (m: string) =>
        m === 'claude-opus-5-5' || m === 'gpt-6.2-astra' ? 'byok' : 'free',
    supportsHardOff: () => true,
    resolveReasoningConfig: (
        modes: { off: unknown; on: unknown; default: string },
        r?: boolean
    ) => ((r ?? modes.default === 'on') ? modes.on : modes.off),
    createCacheProvider: (...args: unknown[]) =>
        mockCreateCacheProvider(...args),
}));

vi.mock('@/entities/ticker/api', () => ({
    DrizzleAssetTranslationRepository: vi.fn(),
}));

vi.mock('@/entities/ticker/cryptoAssetApi', () => ({
    fetchCryptoAssetList: vi.fn().mockResolvedValue([]),
}));

vi.mock('@/shared/db/client', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/db/client')>()),
    tryGetDatabaseClient: vi.fn().mockReturnValue(null),
}));

vi.mock('@/entities/ticker/server/fmpTickerApi', async () => ({
    searchBySymbol: (...args: unknown[]) => mockSearchBySymbol(...args),
    filterUsExchanges: (...args: unknown[]) => mockFilterUsExchanges(...args),
    // `findExactUsMatch`는 정규화 규칙(dot→hyphen)을 품고 있어 stub하면 안 된다 —
    // 이 스펙은 degrade 체인만 검증하므로 실제 구현을 그대로 쓴다.
    findExactUsMatch: (
        await vi.importActual<
            typeof import('@/entities/ticker/server/fmpTickerApi')
        >('@/entities/ticker/server/fmpTickerApi')
    ).findExactUsMatch,
}));

vi.mock('@/entities/ticker/server/koreanNameStore', () => ({
    getKoreanNames: vi.fn().mockResolvedValue({}),
    setKoreanTickers: vi.fn().mockResolvedValue(undefined),
    getTickerDisplayNames: vi.fn().mockResolvedValue({}),
    lookupTickerDisplayNames: vi.fn().mockResolvedValue({}),
}));

vi.mock('@/entities/ticker/server/koreanTranslator', () => ({
    translateCompanyNames: vi.fn().mockResolvedValue({}),
}));

vi.mock('@/entities/ticker/lib/cacheKeys', () => ({
    buildAssetInfoProvisionalCacheKey: vi.fn((s: string) => `asset:${s}`),
    ASSET_INFO_CACHE_TTL_WITHOUT_KOREAN: 43200,
    CRYPTO_FMP_LIST_CACHE_KEY: 'crypto:fmp-list',
}));

import {
    getAssetInfo,
    _resetInFlightTranslationsForTest,
} from '@/entities/ticker/server/getAssetInfo';

const mockCacheGet = vi.fn();
const mockCacheSet = vi.fn();
const mockCreateCacheProvider = vi.fn();

const mockSearchBySymbol = vi.fn().mockResolvedValue([]);
const mockFilterUsExchanges = vi.fn().mockReturnValue([]);

describe('getAssetInfo degradation chain', () => {
    beforeEach(() => {
        _resetInFlightTranslationsForTest();
        mockCreateCacheProvider.mockReturnValue(null);
        mockSearchBySymbol.mockResolvedValue([]);
        mockFilterUsExchanges.mockReturnValue([]);
        mockCacheGet.mockResolvedValue(null);
        mockCacheSet.mockResolvedValue(undefined);
    });

    it('returns null when cache, DB, and FMP all return nothing', async () => {
        const result = await getAssetInfo('AAPL');

        expect(result).toBeNull();
    });

    it('returns null for invalid ticker format', async () => {
        // isAdmissibleSymbolShape rejects symbols starting with special chars —
        // no mock needed; the real check runs and returns null immediately.
        const result = await getAssetInfo('!!!');

        expect(result).toBeNull();
    });

    it('falls through to FMP when cache read throws', async () => {
        mockCreateCacheProvider.mockReturnValue({
            get: vi.fn().mockRejectedValue(new Error('Redis down')),
            set: vi.fn().mockResolvedValue(undefined),
        });
        const fmpResults = [
            {
                symbol: 'AAPL',
                name: 'Apple Inc.',
                exchange: 'NASDAQ',
                exchangeFullName: 'NASDAQ Global Select Market',
            },
        ];
        mockSearchBySymbol.mockResolvedValue(fmpResults);
        mockFilterUsExchanges.mockReturnValue(fmpResults);

        const result = await getAssetInfo('AAPL');

        expect(result).not.toBeNull();
        expect(result?.symbol).toBe('AAPL');
    });

    it('logs warning when cache write fails (best-effort)', async () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
        mockCreateCacheProvider.mockReturnValue({
            get: vi.fn().mockResolvedValue(null),
            set: vi.fn().mockRejectedValue(new Error('Redis write failed')),
        });
        const fmpResults = [
            {
                symbol: 'TSLA',
                name: 'Tesla Inc.',
                exchange: 'NASDAQ',
                exchangeFullName: 'NASDAQ',
            },
        ];
        mockSearchBySymbol.mockResolvedValue(fmpResults);
        mockFilterUsExchanges.mockReturnValue(fmpResults);

        const result = await getAssetInfo('TSLA');

        expect(result).not.toBeNull();
        await vi.waitFor(() => {
            expect(warnSpy).toHaveBeenCalledWith(
                '[getAssetInfo] cache write failed',
                expect.any(Error)
            );
        });
    });

    it('returns cached data when available', async () => {
        const cachedInfo = {
            symbol: 'MSFT',
            name: 'Microsoft Corporation',
            koreanName: '마이크로소프트',
        };
        mockCreateCacheProvider.mockReturnValue({
            get: vi.fn().mockResolvedValue(cachedInfo),
            set: vi.fn(),
        });

        mockSearchBySymbol.mockClear();
        const result = await getAssetInfo('MSFT');

        expect(result).toEqual(cachedInfo);
        expect(mockSearchBySymbol).not.toHaveBeenCalled();
    });
});
