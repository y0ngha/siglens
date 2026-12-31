/**
 * Fear-greed page crypto-branch tests.
 *
 * Verifies two call sites added during the crypto audit:
 *   (a) buildAssetAboutNode receives assetClass 'crypto' for a crypto asset,
 *       causing the about node to be omitted from the JSON-LD output.
 *   (b) getSessionBarsStatic receives the right marketProfile string
 *       ('crypto' / 'us-equity'). 세션 spec 매핑 자체는 그 헬퍼 내부 책임이라
 *       src/entities/bars/__tests__/server/sessionBarsStaticCache.test.ts가 검증한다.
 *
 * Mirrors the mocking style of src/app/[symbol]/__tests__/layout.test.tsx.
 */

/** TESTING.md#TE-1: all vi.mock + vi.hoisted declarations must come before imports. */
const {
    mockSetQueryData,
    mockGetAssetInfoResilient,
    mockBuildAssetAboutNode,
    mockGetSeedBarsStatic,
} = vi.hoisted(() => ({
    mockSetQueryData: vi.fn(),
    mockGetAssetInfoResilient: vi.fn(),
    mockBuildAssetAboutNode: vi.fn(),
    mockGetSeedBarsStatic: vi.fn(),
}));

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
    US_EQUITY_SESSION: {
        kind: 'scheduled' as const,
        timeZone: 'America/New_York',
        openMinute: 570,
        closeMinute: 960,
        weekendDays: [0, 6],
    },
    CRYPTO_SESSION: { kind: 'always-open' as const },
    // 페이지가 `hasFearGreedScore`로 요약 렌더 여부를 판정한다. 이 스위트는 요약이
    // 아니라 헬퍼 인자·about 노드만 보므로 점수 없음(null)으로 고정해 요약을 건너뛴다.
    computeFearGreedIndex: () => null,
    computeFearGreedHistory: () => [],
    fearGreedInputs: (d: {
        bars: unknown[];
        indicators: { buySellVolume: unknown[] };
    }) => ({ bars: d.bars, buySellVolume: d.indicators.buySellVolume }),
}));

vi.mock('@tanstack/react-query', () => ({
    dehydrate: () => ({}),
    HydrationBoundary: () => null,
    QueryClient: function MockQueryClientClass() {
        return { setQueryData: mockSetQueryData };
    },
}));

vi.mock('@/entities/ticker/lib/assetClassification', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/entities/ticker/lib/assetClassification')
    >()),
    buildAssetAboutNode: (
        symbol: string,
        name: string,
        fmpSymbol?: string,
        assetClass?: string
    ) => mockBuildAssetAboutNode(symbol, name, fmpSymbol, assetClass),
}));
vi.mock('@/entities/ticker/lib/ticker', () => ({
    pickAssetName: (info: { name: string; koreanName?: string }) =>
        info.koreanName ?? info.name,
    buildDisplayName: vi.fn().mockReturnValue('Bitcoin USD'),
}));
vi.mock('@/entities/ticker/server/getAssetInfoResilient', () => ({
    getAssetInfoResilient: (ticker: string) =>
        mockGetAssetInfoResilient(ticker),
}));

// 시장 판독은 시장 허브 정적 캐시(FMP·Redis)를 읽는다 — 이 테스트의 관심사가 아니다.
vi.mock('@/entities/market-fear-greed/api/marketFearGreedReading', () => ({
    getMarketFearGreedReading: vi.fn(async () => null),
}));
vi.mock('@/entities/bars/server/sessionBarsStaticCache', () => ({
    // 세션 spec 유도는 헬퍼 내부 책임이라 여기서는 위임 인자
    // (ticker, marketProfile, fmpSymbol)만 포착한다. 페이지는 5년 일봉이 담긴
    // 세션 키 축소 봉(getSessionBarsStatic, revalidate 24h)을 쓴다 — 6h 봉 캐시를 읽으면
    // 이 탭(24h 선언)이 6h로 clamp된다.
    getSessionBarsStatic: mockGetSeedBarsStatic,
}));

vi.mock('next/navigation', () => ({
    notFound: vi.fn(() => {
        throw new Error('NEXT_NOT_FOUND');
    }),
}));

vi.mock('@/widgets/fear-greed/FearGreedPage', () => ({
    FearGreedPage: () => null,
}));
vi.mock('@/widgets/fear-greed/FearGreedPageError', () => ({
    FearGreedPageError: () => null,
}));
vi.mock('@/views/symbol/ui/SymbolPageHeading', () => ({
    SymbolPageHeading: () => null,
}));
vi.mock('@/views/symbol/fearGreed/FearGreedFactsSummary', () => ({
    FearGreedFactsSummary: () => null,
}));
vi.mock('@/shared/ui/CrossLinkCards', () => ({
    CrossLinkCards: () => null,
}));
vi.mock('@/shared/ui/JsonLd', () => ({ JsonLd: () => null }));
vi.mock('react-error-boundary', () => ({
    ErrorBoundary: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/shared/lib/seo', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/lib/seo')>()),
    buildWebPageJsonLd: () => ({}),
    buildBreadcrumbJsonLd: vi.fn().mockReturnValue({}),
    SITE_URL: 'https://siglens.io',
    NOINDEX_SYMBOL_METADATA: {
        robots: { index: false, follow: true },
        alternates: { canonical: null },
    },
}));
vi.mock('@/shared/lib/seoSymbol', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/lib/seoSymbol')>()),
    buildSymbolSeoContent: vi.fn().mockReturnValue({ url: '' }),
    resolveSymbolFearGreedSeoContent: vi
        .fn()
        .mockReturnValue({ fullTitle: '', description: '', url: '' }),
}));

import { describe, expect, it, beforeEach, vi } from 'vitest';
import SymbolFearGreedPage from '@/app/[locale]/[symbol]/fear-greed/page';

const LAST_BAR_TIME = 1717718400;
const QUANTIZED = { bars: [{ time: LAST_BAR_TIME }], indicators: {} };

const CRYPTO_ASSET_INFO = {
    symbol: 'BTCUSD',
    name: 'Bitcoin USD',
    fmpSymbol: 'BTCUSD',
    marketProfile: 'crypto' as const,
};

const EQUITY_ASSET_INFO = {
    symbol: 'AAPL',
    name: 'Apple Inc.',
    fmpSymbol: 'AAPL',
    // marketProfile intentionally absent (legacy equity → defaults to us-equity)
};

describe('SymbolFearGreedPage — crypto branching', () => {
    beforeEach(() => {
        mockSetQueryData.mockClear();
        mockGetAssetInfoResilient.mockReset();
        mockGetSeedBarsStatic.mockReset();
        mockBuildAssetAboutNode.mockReset();
        mockGetSeedBarsStatic.mockResolvedValue(QUANTIZED);
        // Default: about node returns undefined (crypto / non-stock).
        mockBuildAssetAboutNode.mockReturnValue(undefined);
    });

    it('(a) crypto asset → buildAssetAboutNode receives assetClass "crypto"', async () => {
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: CRYPTO_ASSET_INFO,
            degraded: false,
        });

        await SymbolFearGreedPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'BTCUSD' }),
        });

        // The page resolves assetClass via getDescriptor(marketProfileOf(assetInfo)).
        // For marketProfile:'crypto', assetClass === 'crypto'.
        // buildAssetAboutNode must receive 'crypto' as the 4th argument.
        expect(mockBuildAssetAboutNode).toHaveBeenCalledWith(
            'BTCUSD',
            expect.any(String), // name (from buildDisplayName mock)
            'BTCUSD',
            'crypto'
        );
    });

    it('(a) equity asset → buildAssetAboutNode receives assetClass "equity"', async () => {
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: EQUITY_ASSET_INFO,
            degraded: false,
        });

        await SymbolFearGreedPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
        });

        // For assetInfo without marketProfile (legacy equity), marketProfileOf returns
        // 'us-equity' → getDescriptor gives assetClass 'equity'.
        expect(mockBuildAssetAboutNode).toHaveBeenCalledWith(
            'AAPL',
            expect.any(String),
            'AAPL',
            'equity'
        );
    });

    it('(b) crypto asset → 헬퍼에 marketProfile "crypto"를 넘긴다', async () => {
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: CRYPTO_ASSET_INFO,
            degraded: false,
        });

        await SymbolFearGreedPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'BTCUSD' }),
        });

        // 세션 매핑(crypto → always-open)은 `getSessionBarsStatic` 내부 책임이다
        // (sessionBarsStaticCache.test.ts가 검증). 여기서는 페이지가 crypto
        // marketProfile을 헬퍼에 정확히 넘기는지만 본다.
        expect(mockGetSeedBarsStatic).toHaveBeenCalledWith(
            'BTCUSD',
            'crypto',
            expect.anything()
        );
    });

    it('(b) equity asset → 헬퍼에 marketProfile "us-equity"를 넘긴다', async () => {
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: EQUITY_ASSET_INFO,
            degraded: false,
        });

        await SymbolFearGreedPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
        });

        expect(mockGetSeedBarsStatic).toHaveBeenCalledWith(
            'AAPL',
            'us-equity',
            expect.anything()
        );
    });
});
