/**
 * ISR empty-cache prevention tests for the fundamental page.
 *
 * A transient throw from any FMP section loader during ISR cold-gen must NOT
 * propagate — it must degrade to the section's existing null/empty-state UI
 * while keeping the page non-empty.
 *
 * Architecture note: FundamentalPage returns an RSC tree where each section
 * (ValuationSection, PeersSection, …) is a lazy async RSC child (no Suspense —
 * the sections render in parallel with the document shell).
 * These children are NOT awaited when FundamentalPage() is invoked directly in
 * tests — they only execute when React's async streaming pipeline renders them.
 * Because of this, testing "loader throw → section degrade" at the RSC-call
 * level requires a different approach per layer:
 *
 *   Layer A — page body (top-level async): FundamentalPage itself awaits
 *   getProfileResilient + getAssetInfoResilient. Tests here verify that the
 *   top-level degrade guard (profile-level) works correctly.
 *
 *   Layer B — section functions (exported async RSCs): ValuationSection,
 *   PeersSection, etc. are exported from page.tsx as named exports and tested
 *   by calling them directly. staticSymbolCache is mocked to call fetcher()
 *   directly so a rejection propagates to the section's .catch() handler.
 *   Widget mocks render a visible data-testid so the degraded path (null/[]
 *   passed to the card) is assertable. This is falsifiable: removing a
 *   section's .catch() causes the test to fail with an unhandled rejection.
 *
 * Mirrors page.guard.test.ts mocking pattern.
 */

// vi.mock calls are hoisted above imports by vitest.
// degrade 섹션은 렌더 revalidate를 5분으로 낮춘다 — 호출 여부만 관찰한다.
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade: vi.fn().mockResolvedValue(undefined),
    // `noindex`로 나가는 degrade 렌더의 표식 — 캐시 핸들러가 창이 지난 사본을 stale로 내보내지 않게 한다.
    flagNoindexDegradedRender: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/entities/ticker/api', () => ({
    isTabAllowedForSymbol: vi.fn().mockResolvedValue(true),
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
const { mockEtfFlag } = vi.hoisted(() => ({
    mockEtfFlag: vi.fn(async (): Promise<boolean | undefined> => false),
}));
vi.mock('@/entities/ticker/server/resolveUsEtfFlag', () => ({
    resolveUsEtfFlagStatic: mockEtfFlag,
}));
vi.mock('@/entities/ticker/server/getProfileResilient', () => ({
    getProfileResilient: vi.fn(),
}));
vi.mock('@/app/[locale]/[symbol]/fundamental/fundamentalData', () => ({
    getAnalystEstimates: vi.fn().mockResolvedValue(null),
    getCashFlowStatement: vi.fn().mockResolvedValue(null),
    getFinancialScores: vi.fn().mockResolvedValue(null),
    getIncomeStatementGrowth: vi.fn().mockResolvedValue(null),
    getKeyMetricsTtm: vi.fn().mockResolvedValue(null),
    getPriceTargetConsensus: vi.fn().mockResolvedValue(null),
    getPriceTargetSummary: vi.fn().mockResolvedValue(null),
    getProfile: vi.fn().mockResolvedValue(null),
    getProfileDescription: vi.fn().mockResolvedValue(null),
    getRatiosTtm: vi.fn().mockResolvedValue(null),
    getStockPeers: vi.fn().mockResolvedValue([]),
}));
const { mockLoadKrValuation } = vi.hoisted(() => ({
    mockLoadKrValuation: vi.fn(),
}));
vi.mock('@/entities/kr-valuation/server/loadPageKrValuation', () => ({
    loadPageKrValuation: mockLoadKrValuation,
}));
const { mockLoadGrades } = vi.hoisted(() => ({ mockLoadGrades: vi.fn() }));
vi.mock('@/shared/api/fmp/loadPageGradesConsensus', () => ({
    loadPageGradesConsensus: mockLoadGrades,
}));
vi.mock('@/entities/analyst-views/server/loadAnalystTargetsSummary', () => ({
    loadAnalystTargetsSummary: vi.fn().mockResolvedValue(null),
}));
const { mockLoadEstimateTrend } = vi.hoisted(() => ({
    mockLoadEstimateTrend: vi.fn(),
}));
vi.mock('@/entities/analyst-views/server/loadAnalystEstimateTrend', () => ({
    loadAnalystEstimateTrend: mockLoadEstimateTrend,
}));
vi.mock('@/app/[locale]/[symbol]/fundamental/FundamentalDegraded', () => ({
    FundamentalDegraded: () => <div data-testid="fundamental-degraded" />,
}));
vi.mock('@/entities/seo-snapshot/server/getSnapshotStatic', () => ({
    getSeoSnapshotsStatic: vi.fn().mockResolvedValue([]),
}));
// staticSymbolCache: call fetcher() directly so tests stay pure (no I/O).
// This is the key — section functions call staticSymbolCache(..., fetcher),
// and we must route that call to the fetcher so the rejection propagates to
// the section's .catch() handler.
vi.mock('@/shared/cache/staticSymbolCache', () => ({
    staticSymbolCache: vi.fn(
        (
            _key: readonly string[],
            _symbol: string,
            fetcher: () => Promise<unknown>
        ) => fetcher()
    ),
}));
// Widget card mocks render a data-testid that reflects the data they received.
// When the section's .catch() fires, the loader returns null/[] and the card
// renders with degraded props — the testid becomes assertable in Layer B tests.
// When no .catch() fires (success path), the same mock renders the same testid
// but it still proves the section did not throw.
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
vi.mock('@/entities/fundamental-facts/server/getFundamentalFacts', () => ({
    getFundamentalFacts: mockGetFundamentalFacts,
}));
vi.mock('@/widgets/fundamental/sections/FundamentalFactsCard', () => ({
    FundamentalFactsCard: () => null,
}));
vi.mock('@/widgets/fundamental/sections/FinancialHealthCard', () => ({
    FinancialHealthCard: ({
        ratios,
        scores,
        cashFlow,
    }: {
        ratios: unknown;
        scores: unknown;
        cashFlow: unknown;
    }) => (
        <div
            data-testid="financial-health-card"
            data-degraded={
                ratios === null && scores === null && cashFlow === null
                    ? 'true'
                    : 'false'
            }
        />
    ),
}));
vi.mock('@/widgets/fundamental/sections/FutureDirectionCard', () => ({
    FutureDirectionCard: ({
        estimates,
        estimateTrend,
        grades,
        gradesSource,
        ptConsensus,
        ptSummary,
    }: {
        estimates: unknown;
        estimateTrend: unknown;
        grades: unknown;
        gradesSource: string | null;
        ptConsensus: unknown;
        ptSummary: unknown;
    }) => (
        <div
            data-testid="future-direction-card"
            data-grades-source={gradesSource ?? ''}
            data-estimate-trend={estimateTrend === null ? 'null' : 'set'}
            data-degraded={
                estimates === null &&
                grades === null &&
                ptConsensus === null &&
                ptSummary === null
                    ? 'true'
                    : 'false'
            }
        />
    ),
}));
vi.mock('@/widgets/fundamental/sections/GrowthChart', () => ({
    GrowthChart: ({ growth }: { growth: unknown }) => (
        <div
            data-testid="growth-chart"
            data-degraded={growth === null ? 'true' : 'false'}
        />
    ),
}));
vi.mock('@/widgets/fundamental/sections/PeersTable', () => ({
    PeersTable: ({ peers }: { peers: unknown[] }) => (
        <div
            data-testid="peers-table"
            data-degraded={peers.length === 0 ? 'true' : 'false'}
        />
    ),
}));
vi.mock('@/widgets/fundamental/sections/ProfileCard', () => ({
    ProfileCard: ({
        profile,
        descriptionSlot,
    }: {
        profile: unknown;
        descriptionSlot: React.ReactNode;
    }) => (
        <div
            data-testid="profile-card"
            data-degraded={profile === null ? 'true' : 'false'}
        >
            {descriptionSlot}
        </div>
    ),
}));
vi.mock('@/widgets/fundamental/sections/ProfitabilityCard', () => ({
    ProfitabilityCard: ({ ratios }: { ratios: unknown }) => (
        <div
            data-testid="profitability-card"
            data-degraded={ratios === null ? 'true' : 'false'}
        />
    ),
}));
vi.mock('@/widgets/fundamental/sections/ValuationCard', () => ({
    ValuationCard: ({
        metrics,
        basis,
    }: {
        metrics: unknown;
        basis?: { source: string } | null;
    }) => (
        <div
            data-testid="valuation-card"
            data-degraded={metrics === null ? 'true' : 'false'}
            data-basis={basis?.source ?? 'none'}
        />
    ),
}));
vi.mock('@/views/symbol/ui/SymbolPageHeading', () => ({
    SymbolPageHeading: ({ children }: { children: unknown }) => children,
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

import { render, screen } from '@testing-library/react';
import React, { isValidElement } from 'react';
import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    type MockedFunction,
} from 'vitest';
import { findElementByType } from '@/__tests__/utils/findElementByType';
import {
    ProfileSection,
    ValuationSection,
    PeersSection,
    ProfitabilitySection,
    GrowthSection,
    FinancialHealthSection,
    FutureDirectionSection,
} from '@/app/[locale]/[symbol]/fundamental/_components/FundamentalSections';
import {
    getProfile,
    getProfileDescription,
    getKeyMetricsTtm,
    getStockPeers,
    getRatiosTtm,
    getIncomeStatementGrowth,
    getFinancialScores,
    getCashFlowStatement,
    getAnalystEstimates,
    getPriceTargetConsensus,
    getPriceTargetSummary,
} from '@/app/[locale]/[symbol]/fundamental/fundamentalData';
import FundamentalPage from '@/app/[locale]/[symbol]/fundamental/page';
import { PROFILE_DESCRIPTION_TIMEOUT_MS } from '@/app/[locale]/[symbol]/fundamental/profileDescription';
import { getAssetInfoResilient } from '@/entities/ticker/server/getAssetInfoResilient';
import { getProfileResilient } from '@/entities/ticker/server/getProfileResilient';
import {
    flagNoindexDegradedRender,
    shortenRevalidateForRuntimeDegrade,
} from '@/shared/cache/buildDegradedRevalidate';
import { FundamentalFactsCard } from '@/widgets/fundamental/sections/FundamentalFactsCard';

const mockGetAssetInfoResilient = getAssetInfoResilient as MockedFunction<
    typeof getAssetInfoResilient
>;
const mockGetProfileResilient = getProfileResilient as MockedFunction<
    typeof getProfileResilient
>;
const mockGetProfile = getProfile as MockedFunction<typeof getProfile>;
const mockGetProfileDescription = getProfileDescription as MockedFunction<
    typeof getProfileDescription
>;
const mockGetKeyMetricsTtm = getKeyMetricsTtm as MockedFunction<
    typeof getKeyMetricsTtm
>;
const mockGetStockPeers = getStockPeers as MockedFunction<typeof getStockPeers>;
const mockGetRatiosTtm = getRatiosTtm as MockedFunction<typeof getRatiosTtm>;
const mockGetIncomeStatementGrowth = getIncomeStatementGrowth as MockedFunction<
    typeof getIncomeStatementGrowth
>;
const mockGetFinancialScores = getFinancialScores as MockedFunction<
    typeof getFinancialScores
>;
const mockGetCashFlowStatement = getCashFlowStatement as MockedFunction<
    typeof getCashFlowStatement
>;
const mockGetAnalystEstimates = getAnalystEstimates as MockedFunction<
    typeof getAnalystEstimates
>;

const mockGetPriceTargetConsensus = getPriceTargetConsensus as MockedFunction<
    typeof getPriceTargetConsensus
>;
const mockGetPriceTargetSummary = getPriceTargetSummary as MockedFunction<
    typeof getPriceTargetSummary
>;

const EQUITY_ASSET_INFO = {
    assetInfo: {
        symbol: 'AAPL',
        name: 'Apple Inc.',
        koreanName: '애플',
        fmpSymbol: 'AAPL',
    },
    degraded: false,
} as Awaited<ReturnType<typeof getAssetInfoResilient>>;

const PROFILE_OK = {
    profile: { sector: 'Technology', description: 'A tech company.' },
    degraded: false,
} as Awaited<ReturnType<typeof getProfileResilient>>;

describe('Fundamental page ISR empty-cache prevention — top-level guard', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);
        mockGetProfileResilient.mockResolvedValue(PROFILE_OK);
    });

    it('page does not throw and returns a non-null JSX element when all loaders succeed', async () => {
        const tree = await FundamentalPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
        });
        expect(isValidElement(tree)).toBe(true);
        expect(shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
        expect(flagNoindexDegradedRender).not.toHaveBeenCalled();
    });

    // 2026-11-14 운영 실측: FMP 429로 만들어진 안내문 + noindex 사본이 18시간 뒤 첫 요청까지 캐시에
    // 남아 크롤러에게 그대로 나갔다. 표식이 있어야 캐시 핸들러가 창이 지난 사본을 miss로 돌린다.
    it('프로필이 degrade면 안내문을 그리고 noindex degrade 렌더로 표시한다', async () => {
        mockGetProfileResilient.mockResolvedValueOnce({
            profile: null,
            degraded: true,
        });

        const tree = await FundamentalPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
        });

        expect(isValidElement(tree)).toBe(true);
        expect(flagNoindexDegradedRender).toHaveBeenCalledTimes(1);
        // 본문 데이터는 읽지 않는다 — 안내문 분기는 사실 입력원을 때리지 않는다.
        expect(mockGetFundamentalFacts).not.toHaveBeenCalled();
    });

    it('사실 입력이 불완전하면 이 렌더의 revalidate를 낮춘다 — 장애 중 noindex가 12h 굳지 않게', async () => {
        mockGetFundamentalFacts.mockResolvedValueOnce({
            facts: [],
            complete: false,
            indexable: false,
        });

        await FundamentalPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
        });

        expect(shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(1);
        // 이 렌더는 noindex다(`indexable: false`) — 창이 지난 뒤 stale로도 내보내지 않게 표시한다.
        expect(flagNoindexDegradedRender).toHaveBeenCalledTimes(1);
    });

    it('상품 종류를 읽지 못했으면 회사로 그리되 이 렌더를 굳히지 않는다', async () => {
        mockEtfFlag.mockRejectedValueOnce(new Error('FMP 429'));

        const tree = await FundamentalPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
        });

        expect(findElementByType(tree, FundamentalFactsCard)).not.toBeNull();
        expect(shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(1);
        expect(flagNoindexDegradedRender).toHaveBeenCalledTimes(1);
    });
});

/**
 * Layer B: section-level ISR degrade tests.
 *
 * Each section is exported from page.tsx as a named async function. We render
 * the real section directly with staticSymbolCache mocked to call fetcher()
 * directly — so a loader rejection propagates to the section's .catch() handler.
 *
 * Widget card mocks render a data-testid with data-degraded="true" when the
 * section passes null/[] (the degrade value from .catch()). This makes each
 * test falsifiable: removing a section's .catch() causes an unhandled rejection
 * instead of a successful render with data-degraded="true".
 *
 * Falsifiability check (performed once after writing this suite):
 *   1. Temporarily remove the .catch() from ValuationSection in page.tsx.
 *   2. Run: yarn vitest run src/app/[symbol]/fundamental/__tests__/page.isr-degrade.test.tsx
 *   3. The "ValuationSection: loader throw → renders degraded card" test FAILS.
 *   4. Restore .catch() → test PASSES again. ✓
 */
describe('Fundamental page ISR empty-cache prevention — section layer (Layer B)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        // Default: all loaders succeed with safe empty values.
        mockLoadEstimateTrend.mockResolvedValue(null);
        mockGetProfile.mockResolvedValue(null);
        mockGetProfileDescription.mockResolvedValue(null);
        mockGetKeyMetricsTtm.mockResolvedValue(null);
        mockGetStockPeers.mockResolvedValue(
            [] as Awaited<ReturnType<typeof getStockPeers>>
        );
        mockGetRatiosTtm.mockResolvedValue(null);
        mockGetIncomeStatementGrowth.mockResolvedValue(null);
        mockGetFinancialScores.mockResolvedValue(null);
        mockGetCashFlowStatement.mockResolvedValue(null);
        mockGetAnalystEstimates.mockResolvedValue(null);
        mockLoadGrades.mockResolvedValue({ grades: null, yahooFailed: false });
        mockGetPriceTargetConsensus.mockResolvedValue(null);
        mockGetPriceTargetSummary.mockResolvedValue(null);
    });

    it('ProfileSection: loader throw → renders degraded card (data-degraded="true"), does not throw', async () => {
        mockGetProfile.mockRejectedValue(new Error('FMP profile 500'));
        const consoleSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        // Must not throw — .catch() in ProfileSection absorbs the rejection
        // and passes null to ProfileCard, which the mock renders as data-degraded="true".
        render(
            await ProfileSection({
                symbol: 'AAPL',
                locale: 'ko',
                isFund: false,
            })
        );

        const card = screen.getByTestId('profile-card');
        expect(card).toBeInTheDocument();
        expect(card.getAttribute('data-degraded')).toBe('true');
        expect(consoleSpy).toHaveBeenCalledWith(
            expect.stringContaining('[ProfileSection]'),
            expect.any(Error)
        );

        consoleSpy.mockRestore();
    });

    describe('ProfileSection 회사 설명(AI 번역)', () => {
        const PROFILE = {
            sector: 'Technology',
            description: 'English description fallback',
        } as Awaited<ReturnType<typeof getProfile>>;

        it('번역 설명이 있으면 원문 대신 그것을 렌더한다', async () => {
            mockGetProfile.mockResolvedValue(PROFILE);
            mockGetProfileDescription.mockResolvedValue('번역된 설명');

            render(
                await ProfileSection({
                    symbol: 'AAPL',
                    locale: 'ko',
                    isFund: false,
                })
            );

            expect(screen.getByText('번역된 설명')).toBeInTheDocument();
            expect(
                screen.queryByText('English description fallback')
            ).not.toBeInTheDocument();
            expect(shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
        });

        /** 비-ko에서 번역 행이 없어 `null`인 것은 정상 결과다 — revalidate를 낮추지 않는다. */
        it('설명이 정상적으로 null이면 원문으로 렌더하되 revalidate는 낮추지 않는다', async () => {
            mockGetProfile.mockResolvedValue(PROFILE);
            mockGetProfileDescription.mockResolvedValue(null);

            render(
                await ProfileSection({
                    symbol: 'AAPL',
                    locale: 'en',
                    isFund: false,
                })
            );

            expect(
                screen.getByText('English description fallback')
            ).toBeInTheDocument();
            expect(shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
        });

        it('설명 로더가 throw하면 원문으로 렌더하고 섹션은 던지지 않는다', async () => {
            mockGetProfile.mockResolvedValue(PROFILE);
            mockGetProfileDescription.mockRejectedValue(
                new Error('translation service 503')
            );
            const consoleSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});

            render(
                await ProfileSection({
                    symbol: 'AAPL',
                    locale: 'ko',
                    isFund: false,
                })
            );

            expect(
                screen.getByText('English description fallback')
            ).toBeInTheDocument();
            expect(consoleSpy).toHaveBeenCalledWith(
                expect.stringContaining('[loadProfileDescription]'),
                expect.any(Error)
            );
            // 원문 폴백이 24h 동안 굳지 않게 이 렌더의 revalidate를 낮춘다.
            expect(shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(1);
            // 본문과 색인 상태가 멀쩡한 부분 degrade다 — noindex 표식은 달지 않는다(stale 서빙 유지).
            expect(flagNoindexDegradedRender).not.toHaveBeenCalled();
            consoleSpy.mockRestore();
        });

        it('설명이 PROFILE_DESCRIPTION_TIMEOUT_MS를 넘기면 기다리지 않고 원문으로 렌더한다', async () => {
            vi.useFakeTimers();
            const warnSpy = vi
                .spyOn(console, 'warn')
                .mockImplementation(() => {});
            try {
                mockGetProfile.mockResolvedValue(PROFILE);
                // 끝나지 않는 번역(LLM 지연)
                mockGetProfileDescription.mockReturnValue(
                    new Promise<string | null>(() => {})
                );

                const pending = ProfileSection({
                    symbol: 'AAPL',
                    locale: 'ko',
                    isFund: false,
                });
                await vi.advanceTimersByTimeAsync(
                    PROFILE_DESCRIPTION_TIMEOUT_MS
                );
                const element = await pending;
                vi.useRealTimers();
                render(element);

                expect(
                    screen.getByText('English description fallback')
                ).toBeInTheDocument();
                expect(warnSpy).toHaveBeenCalledWith(
                    expect.stringContaining('exceeded')
                );
                expect(
                    shortenRevalidateForRuntimeDegrade
                ).toHaveBeenCalledTimes(1);
            } finally {
                vi.useRealTimers();
                warnSpy.mockRestore();
            }
        });

        it('설명이 상한 직전에 도착하면 번역본을 쓴다', async () => {
            vi.useFakeTimers();
            try {
                mockGetProfile.mockResolvedValue(PROFILE);
                let resolveDescription: (value: string) => void = () => {};
                mockGetProfileDescription.mockReturnValue(
                    new Promise<string | null>(resolve => {
                        resolveDescription = resolve;
                    })
                );

                const pending = ProfileSection({
                    symbol: 'AAPL',
                    locale: 'ko',
                    isFund: false,
                });
                await vi.advanceTimersByTimeAsync(
                    PROFILE_DESCRIPTION_TIMEOUT_MS - 1
                );
                resolveDescription('늦었지만 상한 안의 번역');
                const element = await pending;
                vi.useRealTimers();
                render(element);

                expect(
                    screen.getByText('늦었지만 상한 안의 번역')
                ).toBeInTheDocument();
            } finally {
                vi.useRealTimers();
            }
        });

        it('설명 조회를 프로필이 끝나기 전에 시작한다(직렬 왕복 없음)', async () => {
            let resolveProfile: (value: typeof PROFILE) => void = () => {};
            mockGetProfile.mockReturnValue(
                new Promise(resolve => {
                    resolveProfile = resolve;
                })
            );
            mockGetProfileDescription.mockResolvedValue('번역된 설명');

            const pending = ProfileSection({
                symbol: 'AAPL',
                locale: 'ko',
                isFund: false,
            });
            // 프로필이 아직 미해결인데도 설명 조회가 이미 나갔다.
            await Promise.resolve();
            expect(mockGetProfile).toHaveBeenCalledTimes(1);
            expect(mockGetProfileDescription).toHaveBeenCalledWith(
                'AAPL',
                'ko'
            );

            resolveProfile(PROFILE);
            render(await pending);
            expect(screen.getByText('번역된 설명')).toBeInTheDocument();
        });
    });

    it('ValuationSection: loader throw → renders degraded card (data-degraded="true"), does not throw', async () => {
        mockGetKeyMetricsTtm.mockRejectedValue(new Error('FMP 429'));
        const consoleSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        // Must not throw — .catch() in ValuationSection absorbs the rejection
        // and passes null to ValuationCard, which the mock renders as data-degraded="true".
        render(await ValuationSection({ symbol: 'AAPL' }));

        const card = screen.getByTestId('valuation-card');
        expect(card).toBeInTheDocument();
        expect(card.getAttribute('data-degraded')).toBe('true');
        expect(consoleSpy).toHaveBeenCalledWith(
            expect.stringContaining('[ValuationSection]'),
            expect.any(Error)
        );

        consoleSpy.mockRestore();
    });

    describe('ValuationSection 한국 종목 PER·PBR (DART 기준 + 계산 기준 캡션)', () => {
        const DART_PAGE = {
            metrics: { peRatioTTM: 7.7 },
            basis: { source: 'dart' },
            transient: false,
        };

        beforeEach(() => {
            mockLoadKrValuation.mockReset();
            vi.mocked(shortenRevalidateForRuntimeDegrade).mockClear();
        });

        it('한국 종목은 지표와 기준을 한 로더에서 받아 카드에 넘긴다(미국용 지표 로더는 부르지 않는다)', async () => {
            mockLoadKrValuation.mockResolvedValue(DART_PAGE);
            mockGetKeyMetricsTtm.mockClear();
            render(await ValuationSection({ symbol: '029780.KS' }));
            expect(mockLoadKrValuation).toHaveBeenCalledWith('029780.KS');
            expect(mockGetKeyMetricsTtm).not.toHaveBeenCalled();
            const card = screen.getByTestId('valuation-card');
            expect(card.getAttribute('data-degraded')).toBe('false');
            expect(card.getAttribute('data-basis')).toBe('dart');
            expect(shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
        });

        it('일시적 대체 값이면 값은 그대로 그리고 이 렌더의 revalidate를 낮춘다', async () => {
            mockLoadKrValuation.mockResolvedValue({
                metrics: { peRatioTTM: 7.4 },
                basis: { source: 'provider' },
                transient: true,
            });
            render(await ValuationSection({ symbol: '029780.KS' }));
            expect(
                screen.getByTestId('valuation-card').getAttribute('data-basis')
            ).toBe('provider');
            expect(shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(1);
        });

        it('로더가 던지면 빈 카드로 내려가고 revalidate를 낮춘다', async () => {
            mockLoadKrValuation.mockRejectedValue(new Error('provider down'));
            const error = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});
            render(await ValuationSection({ symbol: '029780.KS' }));
            const card = screen.getByTestId('valuation-card');
            expect(card.getAttribute('data-degraded')).toBe('true');
            expect(card.getAttribute('data-basis')).toBe('none');
            expect(shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(1);
            error.mockRestore();
        });

        it('미국 종목은 한국 로더를 거치지 않고 캡션도 없다', async () => {
            mockGetKeyMetricsTtm.mockResolvedValue({
                peRatioTTM: 30,
            } as Awaited<ReturnType<typeof getKeyMetricsTtm>>);
            render(await ValuationSection({ symbol: 'AAPL' }));
            expect(mockLoadKrValuation).not.toHaveBeenCalled();
            expect(
                screen.getByTestId('valuation-card').getAttribute('data-basis')
            ).toBe('none');
        });
    });

    it('PeersSection: loader throw → renders degraded card (data-degraded="true"), does not throw', async () => {
        mockGetStockPeers.mockRejectedValue(new Error('FMP peers down'));
        const consoleSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        render(await PeersSection({ symbol: 'AAPL' }));

        const card = screen.getByTestId('peers-table');
        expect(card).toBeInTheDocument();
        expect(card.getAttribute('data-degraded')).toBe('true');
        expect(consoleSpy).toHaveBeenCalledWith(
            expect.stringContaining('[PeersSection]'),
            expect.any(Error)
        );

        consoleSpy.mockRestore();
    });

    it('ProfitabilitySection: loader throw → renders degraded card (data-degraded="true"), does not throw', async () => {
        mockGetRatiosTtm.mockRejectedValue(new Error('FMP ratios down'));
        const consoleSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        render(await ProfitabilitySection({ symbol: 'AAPL' }));

        const card = screen.getByTestId('profitability-card');
        expect(card).toBeInTheDocument();
        expect(card.getAttribute('data-degraded')).toBe('true');
        expect(consoleSpy).toHaveBeenCalledWith(
            expect.stringContaining('[ProfitabilitySection]'),
            expect.any(Error)
        );
        // 렌더 예산 초과 등으로 degrade된 카드가 24h 굳지 않게 revalidate를 낮춘다.
        expect(shortenRevalidateForRuntimeDegrade).toHaveBeenCalled();

        consoleSpy.mockRestore();
    });

    it('GrowthSection: loader throw → renders degraded card (data-degraded="true"), does not throw', async () => {
        mockGetIncomeStatementGrowth.mockRejectedValue(
            new Error('FMP growth down')
        );
        const consoleSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        render(await GrowthSection({ symbol: 'AAPL' }));

        const card = screen.getByTestId('growth-chart');
        expect(card).toBeInTheDocument();
        expect(card.getAttribute('data-degraded')).toBe('true');
        expect(consoleSpy).toHaveBeenCalledWith(
            expect.stringContaining('[GrowthSection]'),
            expect.any(Error)
        );

        consoleSpy.mockRestore();
    });

    it('FinancialHealthSection: all three loaders throw → renders degraded card (data-degraded="true"), does not throw', async () => {
        mockGetRatiosTtm.mockRejectedValue(new Error('ratios down'));
        mockGetFinancialScores.mockRejectedValue(new Error('scores down'));
        mockGetCashFlowStatement.mockRejectedValue(new Error('cashflow down'));
        const consoleSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        render(await FinancialHealthSection({ symbol: 'AAPL' }));

        const card = screen.getByTestId('financial-health-card');
        expect(card).toBeInTheDocument();
        expect(card.getAttribute('data-degraded')).toBe('true');
        expect(consoleSpy).toHaveBeenCalledWith(
            expect.stringContaining('[FinancialHealthSection] getRatiosTtm'),
            expect.any(Error)
        );
        expect(consoleSpy).toHaveBeenCalledWith(
            expect.stringContaining(
                '[FinancialHealthSection] getFinancialScores'
            ),
            expect.any(Error)
        );
        expect(consoleSpy).toHaveBeenCalledWith(
            expect.stringContaining(
                '[FinancialHealthSection] getCashFlowStatement'
            ),
            expect.any(Error)
        );

        consoleSpy.mockRestore();
    });

    it('FutureDirectionSection: all four loaders throw → renders degraded card (data-degraded="true"), does not throw', async () => {
        mockGetAnalystEstimates.mockRejectedValue(new Error('estimates down'));
        mockLoadGrades.mockRejectedValue(new Error('grades down'));
        mockGetPriceTargetConsensus.mockRejectedValue(
            new Error('pt-consensus down')
        );
        mockGetPriceTargetSummary.mockRejectedValue(
            new Error('pt-summary down')
        );
        const consoleSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        render(await FutureDirectionSection({ symbol: 'AAPL' }));

        const card = screen.getByTestId('future-direction-card');
        expect(card).toBeInTheDocument();
        expect(card.getAttribute('data-degraded')).toBe('true');
        expect(consoleSpy).toHaveBeenCalledWith(
            expect.stringContaining(
                '[FutureDirectionSection] getAnalystEstimates'
            ),
            expect.any(Error)
        );

        consoleSpy.mockRestore();
    });

    describe('FutureDirectionSection 실적 추정치 변화(보강)', () => {
        it('값이 있으면 카드에 넘긴다', async () => {
            mockLoadEstimateTrend.mockResolvedValue([{ period: '0q' }]);
            render(await FutureDirectionSection({ symbol: 'AAPL' }));
            expect(mockLoadEstimateTrend).toHaveBeenCalledWith('AAPL');
            expect(
                screen
                    .getByTestId('future-direction-card')
                    .getAttribute('data-estimate-trend')
            ).toBe('set');
        });

        it('Yahoo가 실패해도 경고만 남기고 null로 그리며 revalidate는 낮추지 않는다', async () => {
            mockLoadEstimateTrend.mockRejectedValue(new Error('yahoo down'));
            const warn = vi
                .spyOn(console, 'warn')
                .mockImplementation(() => undefined);
            render(await FutureDirectionSection({ symbol: 'AAPL' }));
            expect(
                screen
                    .getByTestId('future-direction-card')
                    .getAttribute('data-estimate-trend')
            ).toBe('null');
            expect(warn).toHaveBeenCalledWith(
                '[FutureDirectionSection] loadAnalystEstimateTrend failed, degrading to null:',
                expect.any(Error)
            );
            expect(shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
            warn.mockRestore();
        });
    });

    describe('FutureDirectionSection 투자의견 분포 revalidate', () => {
        const GRADES = {
            strongBuy: 40,
            buy: 70,
            hold: 32,
            sell: 2,
            strongSell: 1,
            source: 'fmp' as const,
        };

        it('정상 값이면 revalidate를 낮추지 않는다', async () => {
            mockLoadGrades.mockResolvedValue({
                grades: { ...GRADES, source: 'yahoo' },
                yahooFailed: false,
            });
            render(await FutureDirectionSection({ symbol: 'AAPL' }));
            expect(shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
            expect(
                screen
                    .getByTestId('future-direction-card')
                    .getAttribute('data-grades-source')
            ).toBe('yahoo');
        });

        it('Yahoo 실패 fallback이면 값은 그리되 인원 수 출처(yahoo)는 없고 revalidate를 낮춘다', async () => {
            mockLoadGrades.mockResolvedValue({
                grades: GRADES,
                yahooFailed: true,
            });
            render(await FutureDirectionSection({ symbol: 'AAPL' }));
            expect(shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(1);
            const card = screen.getByTestId('future-direction-card');
            expect(card.getAttribute('data-degraded')).toBe('false');
            expect(card.getAttribute('data-grades-source')).toBe('fmp');
        });

        it('진짜 실패면 null로 떨어지고 revalidate를 낮춘다', async () => {
            mockLoadGrades.mockRejectedValue(new Error('fmp down'));
            const consoleSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});
            render(await FutureDirectionSection({ symbol: 'AAPL' }));
            expect(shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(1);
            expect(
                screen
                    .getByTestId('future-direction-card')
                    .getAttribute('data-degraded')
            ).toBe('true');
            consoleSpy.mockRestore();
        });
    });

    it('success path — all loaders succeed → cards receive real data (data-degraded="false"), no throw', async () => {
        // Override defaults with non-null values to prove the success path.
        const fakeMetrics = { peRatioTTM: 30 };
        mockGetKeyMetricsTtm.mockResolvedValue(
            fakeMetrics as Awaited<ReturnType<typeof getKeyMetricsTtm>>
        );
        // Use a non-empty array cast through unknown to avoid needing full peer shape.
        mockGetStockPeers.mockResolvedValue([
            { symbol: 'MSFT' },
        ] as unknown as Awaited<ReturnType<typeof getStockPeers>>);

        render(await ValuationSection({ symbol: 'AAPL' }));
        expect(
            screen.getByTestId('valuation-card').getAttribute('data-degraded')
        ).toBe('false');

        render(await PeersSection({ symbol: 'AAPL' }));
        expect(
            screen.getByTestId('peers-table').getAttribute('data-degraded')
        ).toBe('false');
    });
});
