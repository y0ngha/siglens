/**
 * Page-level tab guard tests for the fundamental page.
 *
 * Verifies that the equity-only guard (`isTabAllowedForSymbol`) runs before any
 * FMP/profile data fetch, calls `notFound()` for crypto symbols, and does NOT
 * call it for equity symbols. The full page body is not exercised — this is a
 * guard-ordering test, not a render test.
 */

// vi.mock calls are hoisted above imports by vitest.
vi.mock('@/entities/ticker/api', () => ({
    isTabAllowedForSymbol: vi.fn(),
}));
vi.mock('@/entities/ticker/lib/assetClassification', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/entities/ticker/lib/assetClassification')
    >()),
    // 탭 목록(`symbolTabKeys`)이 자산 종류를 묻는다. 이 테스트의 종목은 주식이다.
    classifyAssetStrict: vi.fn(() => 'stock'),
    buildAssetAboutNode: vi.fn().mockReturnValue(undefined),
}));
vi.mock('@/entities/ticker/lib/ticker', () => ({
    pickAssetName: (info: { name: string; koreanName?: string }) =>
        info.koreanName ?? info.name,
    buildDisplayName: vi.fn().mockReturnValue('Apple Inc.'),
}));
vi.mock('@/entities/ticker/server/getAssetInfoResilient', () => ({
    getAssetInfoResilient: vi.fn(),
}));
vi.mock('next/navigation', () => ({
    notFound: vi.fn(() => {
        throw new Error('NEXT_NOT_FOUND');
    }),
}));
vi.mock('@/entities/ticker/server/getProfileResilient', () => ({
    getProfileResilient: vi.fn(),
}));
vi.mock('@/app/[locale]/[symbol]/fundamental/fundamentalData', () => ({
    getAnalystEstimates: vi.fn(),
    getCashFlowStatement: vi.fn(),
    getFinancialScores: vi.fn(),
    getGradesConsensus: vi.fn(),
    getIncomeStatementGrowth: vi.fn(),
    getKeyMetricsTtm: vi.fn(),
    getPriceTargetConsensus: vi.fn(),
    getPriceTargetSummary: vi.fn(),
    getProfile: vi.fn(),
    getProfileDescriptionKo: vi.fn(),
    getRatiosTtm: vi.fn(),
    getStockPeers: vi.fn(),
}));
vi.mock('@/app/[locale]/[symbol]/fundamental/FundamentalDegraded', () => ({
    FundamentalDegraded: () => null,
}));
vi.mock('@/shared/cache/staticSymbolCache', () => ({
    staticSymbolCache: vi.fn(),
}));
vi.mock('@/entities/seo-snapshot/server/getSnapshotStatic', () => ({
    getSeoSnapshotsStatic: vi.fn().mockResolvedValue([]),
}));
// Widget mocks to avoid deep import chains.
vi.mock('@/widgets/fundamental/FundamentalAiSummary', () => ({
    FundamentalAiSummary: () => null,
}));
vi.mock('@/widgets/fundamental/FundamentalAiSummaryError', () => ({
    FundamentalAiSummaryError: () => null,
}));
vi.mock('@/widgets/fundamental/FundamentalAiSummarySkeleton', () => ({
    FundamentalAiSummarySkeleton: () => null,
}));
const { mockGetFundamentalFacts } = vi.hoisted(() => ({
    mockGetFundamentalFacts: vi.fn(
        async (): Promise<
            import('@/entities/fundamental-facts/model').FundamentalFactsResult
        > => ({ facts: [], complete: true, indexable: false })
    ),
}));
const { mockLoadFundFacts } = vi.hoisted(() => ({
    mockLoadFundFacts: vi.fn(),
}));
vi.mock('@/entities/fund-profile/server/loadFundFacts', () => ({
    loadFundFacts: mockLoadFundFacts,
}));
vi.mock('@/entities/fundamental-facts/server/getFundamentalFacts', () => ({
    getFundamentalFacts: mockGetFundamentalFacts,
}));
vi.mock('@/widgets/fundamental/sections/FundamentalFactsCard', () => ({
    FundamentalFactsCard: () => null,
}));
vi.mock('@/widgets/fundamental/sections/FinancialHealthCard', () => ({
    FinancialHealthCard: () => null,
}));
vi.mock('@/widgets/fundamental/sections/FutureDirectionCard', () => ({
    FutureDirectionCard: () => null,
}));
vi.mock('@/widgets/fundamental/sections/GrowthChart', () => ({
    GrowthChart: () => null,
}));
vi.mock('@/widgets/fundamental/sections/PeersTable', () => ({
    PeersTable: () => null,
}));
vi.mock('@/widgets/fundamental/sections/ProfileCard', () => ({
    ProfileCard: () => null,
}));
vi.mock('@/widgets/fundamental/sections/ProfitabilityCard', () => ({
    ProfitabilityCard: () => null,
}));
vi.mock('@/widgets/fundamental/sections/ValuationCard', () => ({
    ValuationCard: () => null,
}));
vi.mock('@/views/symbol/ui/SymbolPageHeading', () => ({
    SymbolPageHeading: () => null,
}));
vi.mock('@/shared/ui/CrossLinkCards', () => ({
    CrossLinkCards: () => null,
}));
vi.mock('@/views/symbol/SectionSkeleton', () => ({
    SectionSkeleton: () => null,
}));
vi.mock('@/shared/ui/JsonLd', () => ({ JsonLd: () => null }));
vi.mock('@/shared/lib/seo', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/lib/seo')>()),
    buildWebPageJsonLd: () => ({}),
    buildBreadcrumbJsonLd: vi.fn().mockReturnValue({}),
    SITE_URL: 'https://siglens.io',
}));
vi.mock('@/shared/lib/seoSymbol', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/lib/seoSymbol')>()),
    buildSymbolSeoContent: vi.fn().mockReturnValue({ url: '' }),
    buildSymbolFundamentalSeoContent: vi.fn().mockReturnValue({
        title: '',
        fullTitle: '',
        description: '',
        url: '',
        keywords: [],
    }),
}));
vi.mock('react-error-boundary', () => ({
    ErrorBoundary: ({ children }: { children: React.ReactNode }) => children,
}));

import { notFound } from 'next/navigation';
import {
    describe,
    expect,
    it,
    beforeEach,
    vi,
    type MockedFunction,
} from 'vitest';
import FundamentalPage, {
    generateMetadata,
} from '@/app/[locale]/[symbol]/fundamental/page';
import { getSeoSnapshotsStatic } from '@/entities/seo-snapshot/server/getSnapshotStatic';
import { isTabAllowedForSymbol } from '@/entities/ticker/api';
import { getAssetInfoResilient } from '@/entities/ticker/server/getAssetInfoResilient';
import { getProfileResilient } from '@/entities/ticker/server/getProfileResilient';
import { NOINDEX_SYMBOL_METADATA } from '@/shared/lib/seo';

const mockIsTabAllowed = isTabAllowedForSymbol as MockedFunction<
    typeof isTabAllowedForSymbol
>;
const mockNotFound = notFound as MockedFunction<typeof notFound>;
const mockGetAssetInfoResilient = getAssetInfoResilient as MockedFunction<
    typeof getAssetInfoResilient
>;
const mockGetProfileResilient = getProfileResilient as MockedFunction<
    typeof getProfileResilient
>;
const mockGetSeoSnapshotsStatic = getSeoSnapshotsStatic as MockedFunction<
    typeof getSeoSnapshotsStatic
>;

describe('Fundamental page tab guard', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('calls notFound() for a crypto symbol (isTabAllowedForSymbol → false)', async () => {
        mockIsTabAllowed.mockResolvedValue(false);

        await expect(
            FundamentalPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'BTCUSD' }),
            })
        ).rejects.toThrow('NEXT_NOT_FOUND');

        expect(mockIsTabAllowed).toHaveBeenCalledWith('BTCUSD', 'fundamental');
        expect(mockNotFound).toHaveBeenCalledTimes(1);
    });

    it('does not call notFound() from the guard for an equity symbol (isTabAllowedForSymbol → true)', async () => {
        mockIsTabAllowed.mockResolvedValue(true);
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: {
                symbol: 'AAPL',
                name: 'Apple Inc.',
                koreanName: '애플',
                fmpSymbol: 'AAPL',
            },
            degraded: false,
        } as Awaited<ReturnType<typeof getAssetInfoResilient>>);
        // profile degraded = degrade branch (returns JSX, no notFound). This is the
        // simplest path past the guard that does not require full widget rendering.
        mockGetProfileResilient.mockResolvedValue({
            profile: null,
            degraded: true,
        } as Awaited<ReturnType<typeof getProfileResilient>>);

        await FundamentalPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
        });

        expect(mockIsTabAllowed).toHaveBeenCalledWith('AAPL', 'fundamental');
        // notFound must NOT have been called (guard did not trigger).
        expect(mockNotFound).not.toHaveBeenCalled();
    });

    it('guard runs BEFORE getProfileResilient (guard short-circuits first)', async () => {
        mockIsTabAllowed.mockResolvedValue(false);

        await expect(
            FundamentalPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'BTCUSD' }),
            })
        ).rejects.toThrow('NEXT_NOT_FOUND');

        // getProfileResilient must NOT have been called — the guard prevented it.
        expect(mockGetProfileResilient).not.toHaveBeenCalled();
    });
});

/**
 * generateMetadata must mirror the page body's isTabAllowedForSymbol guard.
 * Without it, a crypto symbol would have canonical + index:true metadata while
 * the page body returns notFound() (noindex) — creating a soft-404 mismatch.
 */
describe('Fundamental generateMetadata crypto NOINDEX guard', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('crypto symbol (isTabAllowedForSymbol → false) → notFound()를 던진다 — 404에 탭 카피·self-canonical이 얹히지 않는다', async () => {
        mockIsTabAllowed.mockResolvedValue(false);

        await expect(
            generateMetadata({
                params: Promise.resolve({ locale: 'ko', symbol: 'BTCUSD' }),
            })
        ).rejects.toThrow('NEXT_NOT_FOUND');

        expect(mockIsTabAllowed).toHaveBeenCalledWith('BTCUSD', 'fundamental');
        expect(mockNotFound).toHaveBeenCalled();
    });

    it('사실이 모자란 equity symbol → noindex(follow 유지)이되 canonical은 null이 아니다', async () => {
        mockIsTabAllowed.mockResolvedValue(true);

        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: {
                symbol: 'AAPL',
                name: 'Apple Inc.',
                koreanName: '애플',
                fmpSymbol: 'AAPL',
            },
            degraded: false,
        } as Awaited<ReturnType<typeof getAssetInfoResilient>>);

        const result = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
        });

        expect(mockIsTabAllowed).toHaveBeenCalledWith('AAPL', 'fundamental');
        // 사실 블록이 3개 미만이면 noindex다(2026-11-07 게이트). 하드 sentinel
        // (NOINDEX_SYMBOL_METADATA)과 갈리는 신호는 `canonical`이다 — sentinel은
        // null이지만 이 경로는 self-canonical을 유지한다. (이 파일의 seo 목은 url을
        // ''로 스텁하므로 사이트 루트로 해석된다 — null이 아님이 계약이다.)
        expect(result).not.toEqual(NOINDEX_SYMBOL_METADATA);
        expect(result.robots).toEqual({ index: false, follow: true });
        expect(result.alternates?.canonical).not.toBeNull();
        expect(result.alternates?.canonical).toBeDefined();
        expect(result.title).toBeDefined();
    });

    it('사실 게이트를 통과하면 robots를 덮지 않는다(기본 index) — 같은 함수로 판정한다', async () => {
        mockIsTabAllowed.mockResolvedValue(true);
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: {
                symbol: 'LAES',
                name: 'SEALSQ Corp',
                koreanName: '실스큐',
                fmpSymbol: 'LAES',
            },
            degraded: false,
        } as Awaited<ReturnType<typeof getAssetInfoResilient>>);
        mockGetProfileResilient.mockResolvedValue({
            profile: { sector: 'Technology', description: null },
            degraded: false,
        } as Awaited<ReturnType<typeof getProfileResilient>>);
        mockGetFundamentalFacts.mockResolvedValueOnce({
            facts: [],
            complete: true,
            indexable: true,
        });

        const result = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'LAES' }),
        });

        expect(mockGetFundamentalFacts).toHaveBeenCalledWith('LAES');
        expect(result.robots).toBeUndefined();
        expect(result.alternates?.canonical).toBeDefined();
    });

    it.each([
        ['색인 기준을 채우면', true, undefined],
        ['모자라면', false, { index: false, follow: true }],
    ])(
        '펀드는 펀드용 제목을 쓰고 %s 그 판정대로 robots를 낸다',
        async (_label, indexable, robots) => {
            mockIsTabAllowed.mockResolvedValue(true);
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust' },
                degraded: false,
            } as Awaited<ReturnType<typeof getAssetInfoResilient>>);
            mockGetProfileResilient.mockResolvedValue({
                profile: { sector: '', description: null },
                degraded: false,
            } as Awaited<ReturnType<typeof getProfileResilient>>);
            mockLoadFundFacts.mockResolvedValue({ complete: true, indexable });

            const result = await generateMetadata({
                params: Promise.resolve({ locale: 'ko', symbol: 'SPY' }),
            });

            expect(JSON.stringify(result.title)).toContain('구성 종목과 보수');
            expect(result.robots).toEqual(robots);
            expect(mockGetFundamentalFacts).not.toHaveBeenCalled();
        }
    );

    it('한국 상장 펀드의 제목은 없는 구성과 보수를 약속하지 않는다', async () => {
        mockIsTabAllowed.mockResolvedValue(true);
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: {
                symbol: 'ZZTP',
                name: 'SAMPLE 200 ETF',
                marketProfile: 'kr-equity',
            },
            degraded: false,
        } as Awaited<ReturnType<typeof getAssetInfoResilient>>);

        const { title } = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'ZZTP' }),
        });

        expect(JSON.stringify(title)).toContain('펀드 정보');
        expect(JSON.stringify(title)).not.toContain('보수');
    });

    it('색인 대상이 아닌 펀드도 회사용 제목을 달지 않는다', async () => {
        mockIsTabAllowed.mockResolvedValue(true);
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: { symbol: 'SDS', name: 'ProShares UltraShort S&P500' },
            degraded: false,
        } as Awaited<ReturnType<typeof getAssetInfoResilient>>);

        const result = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'SDS' }),
        });

        expect(JSON.stringify(result.title)).toContain('구성 종목과 보수');
        expect(result.robots).toEqual({ index: false, follow: true });
        // 큐레이션 밖이라 판정이 이미 났다. 펀드 데이터를 읽지 않는다.
        expect(mockLoadFundFacts).not.toHaveBeenCalled();
    });

    it('프로필이 degrade면 사실을 읽지 않고 noindex다 — 본문이 안내 화면이다', async () => {
        mockIsTabAllowed.mockResolvedValue(true);
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: {
                symbol: 'LAES',
                name: 'SEALSQ Corp',
                koreanName: '실스큐',
                fmpSymbol: 'LAES',
            },
            degraded: false,
        } as Awaited<ReturnType<typeof getAssetInfoResilient>>);
        mockGetProfileResilient.mockResolvedValue({
            profile: null,
            degraded: true,
        } as Awaited<ReturnType<typeof getProfileResilient>>);

        const result = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'LAES' }),
        });

        expect(result.robots).toEqual({ index: false, follow: true });
        expect(mockGetFundamentalFacts).not.toHaveBeenCalled();
    });

    it('스냅샷 산문이 있어도 사실 게이트로만 판정하고 description은 템플릿 그대로다 (스냅샷을 읽지 않는다)', async () => {
        mockIsTabAllowed.mockResolvedValue(true);
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: {
                symbol: 'AAPL',
                name: 'Apple Inc.',
                koreanName: '애플',
                fmpSymbol: 'AAPL',
            },
            degraded: false,
        } as Awaited<ReturnType<typeof getAssetInfoResilient>>);
        mockGetSeoSnapshotsStatic.mockResolvedValue([
            {
                symbol: 'AAPL',
                tab: 'fundamental',
                content: { overallConclusionKo: '이익의 질이 개선되고 있다.' },
                model: 'deepseek-v4.1-flash',
                generatedAt: new Date(),
                updatedAt: new Date(),
            },
        ] as Awaited<ReturnType<typeof getSeoSnapshotsStatic>>);

        const result = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
        });

        expect(result.robots).toEqual({ index: false, follow: true });
        // seo 목이 description을 ''로 스텁한다 — 스냅샷 산문이 description에 섞이던
        // 예전 경로(2026-07-24)는 사라졌다.
        expect(result.description).toBe('');
        expect(mockGetSeoSnapshotsStatic).not.toHaveBeenCalled();
    });
});
