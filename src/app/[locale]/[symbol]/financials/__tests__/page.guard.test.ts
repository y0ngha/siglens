/**
 * Page-level tab guard tests for the financials page.
 *
 * Verifies that the equity-only guard (`isTabAllowedForSymbol`) runs before any
 * FMP/financials data fetch, calls `notFound()` for crypto symbols, and does NOT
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
const { mockEtfFlag, mockShorten, mockFlagNoindex } = vi.hoisted(() => ({
    mockEtfFlag: vi.fn(async (): Promise<boolean | undefined> => false),
    mockShorten: vi.fn(async () => undefined),
    mockFlagNoindex: vi.fn(async () => undefined),
}));
vi.mock('@/entities/ticker/server/resolveUsEtfFlag', () => ({
    resolveUsEtfFlagStatic: mockEtfFlag,
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/cache/buildDegradedRevalidate')
    >()),
    shortenRevalidateForRuntimeDegrade: mockShorten,
    flagNoindexDegradedRender: mockFlagNoindex,
}));
vi.mock('@/entities/ticker/server/getProfileResilient', () => ({
    getProfileResilient: vi.fn(),
}));
vi.mock('@/app/[locale]/[symbol]/financials/financialData', () => ({
    getFinancialsPageData: vi.fn().mockResolvedValue({
        snapshot: {
            income: [{}],
            balance: [],
            cashFlow: [],
            incomeGrowth: [],
            financialGrowth: [],
            cashFlowGrowth: [],
        },
        scorecard: null,
    }),
}));
vi.mock('@/app/[locale]/[symbol]/financials/FinancialsDegraded', () => ({
    FinancialsDegraded: () => null,
}));
vi.mock(
    '@/entities/financials-statements/server/getFinancialsSnapshot',
    () => ({
        getFinancialsSnapshot: vi.fn(),
    })
);
vi.mock('@/entities/financials-statements/lib/financialsSnapshot', () => ({
    isEmptyFinancialsSnapshot: vi.fn().mockReturnValue(false),
    hasIndexableFinancialStatements: vi.fn().mockReturnValue(false),
}));
vi.mock('@/entities/seo-snapshot/server/getSnapshotStatic', () => ({
    getSeoSnapshotsStatic: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/widgets/financials/FinancialsAiSummary', () => ({
    FinancialsAiSummary: () => null,
}));
vi.mock('@/widgets/financials/FinancialsScorecard', () => ({
    FinancialsScorecard: () => null,
}));
vi.mock('@/widgets/financials/FinancialsStatements', () => ({
    FinancialsStatements: () => null,
}));
vi.mock('@/views/symbol/ui/SymbolPageHeading', () => ({
    SymbolPageHeading: () => null,
}));
vi.mock('@/shared/ui/CrossLinkCards', () => ({
    CrossLinkCards: () => null,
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
    buildSymbolFinancialsSeoContent: vi.fn().mockReturnValue({
        title: '',
        fullTitle: '',
        description: '',
        url: '',
        keywords: [],
    }),
}));

import { notFound } from 'next/navigation';
import type { ReactElement } from 'react';
import {
    describe,
    expect,
    it,
    beforeEach,
    vi,
    type MockedFunction,
} from 'vitest';
import { FinancialsNotApplicable } from '@/app/[locale]/[symbol]/financials/_components/FinancialsNotApplicable';
import { getFinancialsPageData } from '@/app/[locale]/[symbol]/financials/financialData';
import FinancialsPage, {
    generateMetadata,
} from '@/app/[locale]/[symbol]/financials/page';
import { isEmptyFinancialsSnapshot } from '@/entities/financials-statements/lib/financialsSnapshot';
import { isTabAllowedForSymbol } from '@/entities/ticker/api';
import { classifyAssetStrict } from '@/entities/ticker/lib/assetClassification';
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

describe('Financials page tab guard', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('calls notFound() for a crypto symbol (isTabAllowedForSymbol → false)', async () => {
        mockIsTabAllowed.mockResolvedValue(false);

        await expect(
            FinancialsPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'BTCUSD' }),
            })
        ).rejects.toThrow('NEXT_NOT_FOUND');

        expect(mockIsTabAllowed).toHaveBeenCalledWith('BTCUSD', 'financials');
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
        mockGetProfileResilient.mockResolvedValue({
            profile: { sector: 'Technology', description: '' },
            degraded: false,
        } as Awaited<ReturnType<typeof getProfileResilient>>);

        await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
        });

        expect(mockIsTabAllowed).toHaveBeenCalledWith('AAPL', 'financials');
        // Guard must not have triggered notFound.
        expect(mockNotFound).not.toHaveBeenCalled();
    });

    /**
     * ETF·지수는 재무제표가 없다. 탭 레일은 이 탭을 숨기지만 주소로 들어오면 예전에는 거짓 장애 안내("일시적으로
     * 불러올 수 없어요")가 떴다. 없는 이유와 대신 볼 탭을 보이는 화면을 그리고, 재무 FMP fetch는 하지 않는다.
     */
    it.each(['etf', 'index'] as const)(
        '%s는 재무 fetch 없이 "재무제표가 없어요" 화면을 그리고, 하단 링크에서 재무제표를 뺀다',
        async category => {
            vi.mocked(classifyAssetStrict).mockReturnValue(category);
            try {
                mockIsTabAllowed.mockResolvedValue(true);
                mockGetAssetInfoResilient.mockResolvedValue({
                    assetInfo: {
                        symbol: 'SPY',
                        name: 'SPDR S&P 500 ETF Trust',
                        koreanName: 'S&P500 ETF',
                    },
                    degraded: false,
                } as Awaited<ReturnType<typeof getAssetInfoResilient>>);
                mockGetProfileResilient.mockResolvedValue({
                    profile: { sector: 'Financial Services', description: '' },
                    degraded: false,
                } as Awaited<ReturnType<typeof getProfileResilient>>);

                const tree = (await FinancialsPage({
                    params: Promise.resolve({ locale: 'ko', symbol: 'SPY' }),
                })) as ReactElement<{
                    category: string;
                    tabKeys: readonly string[];
                }>;
                await Promise.resolve();

                expect(tree.type).toBe(FinancialsNotApplicable);
                expect(tree.props.category).toBe(category);
                expect(tree.props.tabKeys).not.toContain('financials');
                expect(tree.props.tabKeys).toContain('fundamental');
                expect(getFinancialsPageData).not.toHaveBeenCalled();
                expect(mockNotFound).not.toHaveBeenCalled();
            } finally {
                vi.mocked(classifyAssetStrict).mockReturnValue('stock');
            }
        }
    );

    it.each([
        ['읽었으면 선언한 주기를 그대로 쓴다', async () => false, 0],
        [
            '읽지 못했으면 회사로 그리되 이 렌더를 굳히지 않는다',
            async () => {
                throw new Error('FMP 429');
            },
            1,
        ],
    ])('공급자의 ETF 여부를 %s', async (_label, readFlag, times) => {
        mockEtfFlag.mockImplementationOnce(readFlag);
        // 재무 fetch를 먼저 시작하는 쪽도 같은 값을 읽는다.
        mockEtfFlag.mockImplementationOnce(readFlag);
        mockIsTabAllowed.mockResolvedValue(true);
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: { symbol: 'AAPL', name: 'Apple Inc.' },
            degraded: false,
        } as Awaited<ReturnType<typeof getAssetInfoResilient>>);
        mockGetProfileResilient.mockResolvedValue({
            profile: { sector: 'Technology', description: '' },
            degraded: false,
        } as Awaited<ReturnType<typeof getProfileResilient>>);

        const tree = (await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
        })) as ReactElement;

        expect(tree.type).not.toBe(FinancialsNotApplicable);
        expect(mockShorten).toHaveBeenCalledTimes(times);
        expect(mockFlagNoindex).toHaveBeenCalledTimes(times);
    });

    it('목록에 없는 펀드도 상품 종류로 가려 재무제표 공급자를 부르지 않는다', async () => {
        mockIsTabAllowed.mockResolvedValue(true);
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: {
                symbol: 'SDS',
                name: 'ProShares UltraShort S&P500',
            },
            degraded: false,
        } as Awaited<ReturnType<typeof getAssetInfoResilient>>);
        mockGetProfileResilient.mockResolvedValue({
            profile: { sector: 'Financial Services', description: '' },
            degraded: false,
        } as Awaited<ReturnType<typeof getProfileResilient>>);

        const tree = (await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'SDS' }),
        })) as ReactElement<{ category: string }>;

        expect(tree.type).toBe(FinancialsNotApplicable);
        expect(tree.props.category).toBe('etf');
        expect(getFinancialsPageData).not.toHaveBeenCalled();
    });

    it('guard runs BEFORE getProfileResilient (guard short-circuits first)', async () => {
        mockIsTabAllowed.mockResolvedValue(false);

        await expect(
            FinancialsPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'BTCUSD' }),
            })
        ).rejects.toThrow('NEXT_NOT_FOUND');

        // getProfileResilient must NOT have been called — the guard prevented it.
        expect(mockGetProfileResilient).not.toHaveBeenCalled();
        // 재무 fetch도 가드 뒤에 있다 — 크립토에는 FMP를 부르지 않는다.
        expect(getFinancialsPageData).not.toHaveBeenCalled();
    });

    it('게이트가 notFound()로 끝나는 동안 병렬로 시작한 재무 fetch가 reject해도 unhandledRejection이 없다', async () => {
        vi.useFakeTimers();
        const onUnhandled = vi.fn();
        process.on('unhandledRejection', onUnhandled);
        try {
            mockIsTabAllowed.mockResolvedValue(true);
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: { symbol: 'AAPL', name: 'Apple Inc.' },
                degraded: false,
            } as Awaited<ReturnType<typeof getAssetInfoResilient>>);
            vi.mocked(getFinancialsPageData).mockRejectedValueOnce(
                new Error('fmp down')
            );
            // profile === null → 게이트가 notFound()로 끝난다.
            mockGetProfileResilient.mockResolvedValue({
                profile: null,
                degraded: false,
            } as Awaited<ReturnType<typeof getProfileResilient>>);

            await expect(
                FinancialsPage({
                    params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
                })
            ).rejects.toThrow('NEXT_NOT_FOUND');
            // unhandledRejection은 매크로태스크 경계에서 보고된다 — fake timer 진행이 한 번 넘겨 준다.
            await vi.advanceTimersByTimeAsync(10);

            expect(getFinancialsPageData).toHaveBeenCalledWith('AAPL');
            expect(onUnhandled).not.toHaveBeenCalled();
        } finally {
            process.off('unhandledRejection', onUnhandled);
            vi.useRealTimers();
        }
    });

    it('재무 fetch를 profile 게이트와 병렬로 시작한다 — profile을 기다리지 않는다', async () => {
        mockIsTabAllowed.mockResolvedValue(true);
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: { symbol: 'AAPL', name: 'Apple Inc.' },
            degraded: false,
        } as Awaited<ReturnType<typeof getAssetInfoResilient>>);
        let resolveProfile!: (
            v: Awaited<ReturnType<typeof getProfileResilient>>
        ) => void;
        mockGetProfileResilient.mockReturnValue(
            new Promise(resolve => {
                resolveProfile = resolve;
            })
        );

        const pending = FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
        });
        await vi.waitFor(() =>
            expect(mockGetProfileResilient).toHaveBeenCalled()
        );
        // profile이 아직 끝나지 않았는데 재무 fetch는 이미 시작됐다.
        expect(getFinancialsPageData).toHaveBeenCalledWith('AAPL');

        resolveProfile({
            profile: { sector: 'Technology', description: '' },
            degraded: false,
        } as Awaited<ReturnType<typeof getProfileResilient>>);
        await pending;
        expect(getFinancialsPageData).toHaveBeenCalledTimes(1);
    });
});

/**
 * generateMetadata must mirror the page body's isTabAllowedForSymbol guard.
 * Without it, a crypto symbol would have canonical + index:true metadata while
 * the page body returns notFound() (noindex) — creating a soft-404 mismatch.
 */
describe('Financials generateMetadata crypto NOINDEX guard', () => {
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

        expect(mockIsTabAllowed).toHaveBeenCalledWith('BTCUSD', 'financials');
        expect(mockNotFound).toHaveBeenCalled();
    });

    it('equity symbol (isTabAllowedForSymbol → true), 재무 3표 전부 빔 → noindex(follow 유지)이되 canonical은 null이 아니다', async () => {
        mockIsTabAllowed.mockResolvedValue(true);
        mockGetProfileResilient.mockResolvedValue({
            profile: { sector: 'Technology', description: '' },
            degraded: false,
        } as Awaited<ReturnType<typeof getProfileResilient>>);
        // 이 파일은 `isEmptyFinancialsSnapshot`을 목으로 둔다 — 빈 스냅샷 분기로 고정한다.
        vi.mocked(isEmptyFinancialsSnapshot).mockReturnValueOnce(true);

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

        expect(mockIsTabAllowed).toHaveBeenCalledWith('AAPL', 'financials');
        // 데이터 게이트(`getFinancialsIndexability`)가 noindex를 낸 경로다. 하드 sentinel
        // (NOINDEX_SYMBOL_METADATA)과 갈리는 신호는 `canonical`이다 — sentinel은
        // null이지만 이 경로는 self-canonical을 유지한다.
        expect(result).not.toEqual(NOINDEX_SYMBOL_METADATA);
        expect(result.robots).toEqual({ index: false, follow: true });
        expect(result.alternates?.canonical).not.toBeNull();
        expect(result.alternates?.canonical).toBeDefined();
    });
});
