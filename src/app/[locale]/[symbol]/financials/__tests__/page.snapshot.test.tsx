/**
 * SEO snapshot prose integration tests for the financials page — Task 7b.
 *
 * FinancialsAiSummary is a client component that fetches its analysis via a
 * client-side hook, so during ISR generation it bakes its loading skeleton
 * into the static HTML (no crawlable AI text). This suite verifies that
 * `FinancialsSnapshotProse` is mounted as a plain SSR sibling, reads the
 * snapshot with the page's exact revalidate literal (86400), and stays wired
 * through both FMP-profile-degraded and all-empty-snapshot degraded branches
 * (spec 2026-07-24 §7).
 *
 * Strategy: invoke the RSC directly (no render) and traverse the returned
 * element tree with findElementByType.
 */

/** TESTING.md#TE-1: all vi.mock + vi.hoisted above imports. */
const { mockGetSeoSnapshotsStatic } = vi.hoisted(() => ({
    mockGetSeoSnapshotsStatic: vi.fn(),
}));

vi.mock('@/entities/seo-snapshot/server/getSnapshotStatic', () => ({
    getSeoSnapshotsStatic: mockGetSeoSnapshotsStatic,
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
    notFound: vi.fn(),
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
    FinancialsDegraded: (props: { snapshotContent?: unknown }) => (
        // Render-detectable stub — the test asserts on the mock call args, not DOM.
        <div data-testid="financials-degraded" {...props} />
    ),
}));
vi.mock(
    '@/entities/financials-statements/server/getFinancialsSnapshot',
    () => ({
        getFinancialsSnapshot: vi.fn(),
    })
);
vi.mock('@/entities/financials-statements/lib/financialsSnapshot', () => ({
    isEmptyFinancialsSnapshot: vi.fn().mockReturnValue(false),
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
    SymbolPageHeading: ({ children }: { children: unknown }) => children,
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

import { Children, isValidElement, type ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { expectNoFaq } from '@/__tests__/utils/expectFaqSingleSource';
import { expectSymbolBreadcrumbName } from '@/__tests__/utils/expectSymbolBreadcrumbName';
import { findElementByType } from '@/__tests__/utils/findElementByType';
import { FinancialsNotApplicable } from '@/app/[locale]/[symbol]/financials/_components/FinancialsNotApplicable';
import FinancialsPage from '@/app/[locale]/[symbol]/financials/page';
import { isEmptyFinancialsSnapshot } from '@/entities/financials-statements/lib/financialsSnapshot';
import { getAssetInfoResilient } from '@/entities/ticker/server/getAssetInfoResilient';
import { getProfileResilient } from '@/entities/ticker/server/getProfileResilient';
import { AdSlot } from '@/features/ad-slot/ui/AdSlot';
import { CrossLinkCards } from '@/shared/ui/CrossLinkCards';
import { FinancialsSnapshotProse } from '@/views/symbol/snapshot/renderers/FinancialsSnapshotProse';
import { FinancialsAiSummary } from '@/widgets/financials/FinancialsAiSummary';
import { FinancialsScorecard } from '@/widgets/financials/FinancialsScorecard';

const mockGetAssetInfoResilient = vi.mocked(getAssetInfoResilient);
const mockGetProfileResilient = vi.mocked(getProfileResilient);
const mockIsEmptyFinancialsSnapshot = vi.mocked(isEmptyFinancialsSnapshot);

const EQUITY_ASSET_INFO = {
    assetInfo: {
        symbol: 'AAPL',
        name: 'Apple Inc.',
        koreanName: '애플',
        fmpSymbol: 'AAPL',
    },
    degraded: false,
} as Awaited<ReturnType<typeof getAssetInfoResilient>>;

const KR_ASSET_INFO = {
    assetInfo: {
        symbol: '005930.KS',
        name: 'Samsung Electronics',
        koreanName: '삼성전자',
        fmpSymbol: undefined,
        marketProfile: 'kr-equity' as const,
    },
    degraded: false,
} as Awaited<ReturnType<typeof getAssetInfoResilient>>;

const PROFILE_OK = {
    profile: { sector: 'Technology', description: 'A tech company.' },
    degraded: false,
} as Awaited<ReturnType<typeof getProfileResilient>>;

const PROFILE_DEGRADED = {
    profile: null,
    degraded: true,
} as Awaited<ReturnType<typeof getProfileResilient>>;

const SNAPSHOT_CONTENT = {
    overallConclusionKo: '현금창출력이 견조합니다.',
    overallSentiment: 'bullish',
    axisAssessments: [],
    riskFactorsKo: [],
};

describe('FinancialsPage — SEO snapshot prose (Task 7b)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);
        mockGetProfileResilient.mockResolvedValue(PROFILE_OK);
        mockIsEmptyFinancialsSnapshot.mockReturnValue(false);
    });

    it('스냅샷 있으면 FinancialsSnapshotProse를 렌더하고, 중복되는 AI 위젯(FinancialsAiSummary)은 hideView로 UI만 끈다 (audit fix FIX 2)', async () => {
        mockGetSeoSnapshotsStatic.mockResolvedValue([
            {
                symbol: 'AAPL',
                tab: 'financials',
                locale: 'ko',
                content: SNAPSHOT_CONTENT,
                model: 'deepseek-v4.1-flash',
                generatedAt: new Date('2026-07-24'),
            },
        ]);

        const tree = await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        const prose = findElementByType(tree, FinancialsSnapshotProse);
        expect(prose).not.toBeNull();
        expect((prose?.props as { content: unknown }).content).toEqual(
            SNAPSHOT_CONTENT
        );
        // C3(감사): content만 확인하고 generatedAt은 확인하지 않았다 —
        // 페이지에서 `generatedAt={…}` prop을 통째로 지워도 이 테스트는
        // 여전히 그린이었다.
        expect((prose?.props as { generatedAt?: Date }).generatedAt).toEqual(
            new Date('2026-07-24')
        );
        const widget = findElementByType(tree, FinancialsAiSummary);
        expect(widget).not.toBeNull();
        expect(widget?.props).toMatchObject({ hideView: true });
    });

    /**
     * 회귀 가드: FAQPage 마크업과 화면 Q&A는 배열 하나에서 나와야 한다. 이 탭은
     * 오랫동안 마크업만 내보내고 화면에는 Q&A가 없었다 — 구글은 대응하는 내용이
     * 페이지에 보일 것을 요구하며, 없으면 리치 결과 자격을 잃는다. JSON-LD가
     * 유효한지만 보는 테스트로는 이 결함이 잡히지 않는다.
     */
    it('화면 FAQ는 렌더하고 FAQPage 구조화데이터는 싣지 않는다', async () => {
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);
        const tree = await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expectNoFaq(tree);
    });

    it('목록에 없는 미국 펀드도 상품 종류로 가려 안내 화면을 그린다', async () => {
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: { symbol: 'SDS', name: 'ProShares UltraShort S&P500' },
            degraded: false,
        });
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);

        const tree = await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'sds' }),
        });

        const notice = findElementByType(tree, FinancialsNotApplicable);
        expect(notice?.props).toMatchObject({ symbol: 'SDS', category: 'etf' });
        expect((notice?.props as { tabKeys: string[] }).tabKeys).not.toContain(
            'financials'
        );
        expect(findElementByType(tree, FinancialsAiSummary)).toBeNull();
    });

    /**
     * 회귀 가드: BreadcrumbList position 2는 화면 브레드크럼과 같은 이름이어야 한다.
     * 근거는 `expectSymbolBreadcrumbName` JSDoc 참고.
     */
    it('BreadcrumbList가 티커가 아니라 displayName을 쓴다', async () => {
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);
        await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expectSymbolBreadcrumbName('Apple Inc.');
    });

    it('스냅샷 없으면(빈 배열) FinancialsSnapshotProse 대신 FinancialsAiSummary(AI 위젯)를 렌더한다 (audit fix FIX 2)', async () => {
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);

        const tree = await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(findElementByType(tree, FinancialsSnapshotProse)).toBeNull();
        expect(findElementByType(tree, FinancialsAiSummary)).not.toBeNull();
    });

    /**
     * 크롤러 전용 `sr-only` 개요는 제거했다(2026-09-17 정책 감사 M3 — Google
     * "숨겨진 텍스트"). 화면에 보이는 FAQ·표가 같은 내용을 이미 말한다.
     */
    it('sr-only 개요 섹션을 렌더하지 않는다', async () => {
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);

        const tree = await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(JSON.stringify(tree)).not.toContain('sr-only');
    });

    it('getSeoSnapshotsStatic은 페이지의 revalidate 리터럴(86400)로 호출된다', async () => {
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);

        await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(mockGetSeoSnapshotsStatic).toHaveBeenCalledWith(
            'AAPL',
            86400,
            'ko'
        );
    });

    it('profile degraded 분기에서도 스냅샷 콘텐츠가 FinancialsDegraded에 전달된다(spec §7)', async () => {
        mockGetProfileResilient.mockResolvedValue(PROFILE_DEGRADED);
        mockGetSeoSnapshotsStatic.mockResolvedValue([
            {
                symbol: 'AAPL',
                tab: 'financials',
                locale: 'ko',
                content: SNAPSHOT_CONTENT,
                model: 'deepseek-v4.1-flash',
                generatedAt: new Date('2026-07-24'),
            },
        ]);

        const tree = await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        const degradedEl = tree as unknown as {
            props: { snapshotContent: unknown };
        };
        expect(degradedEl.props.snapshotContent).toEqual(SNAPSHOT_CONTENT);
    });

    it('all-empty financials snapshot 분기에서도 스냅샷 콘텐츠가 FinancialsDegraded에 전달된다(spec §7)', async () => {
        mockIsEmptyFinancialsSnapshot.mockReturnValue(true);
        mockGetSeoSnapshotsStatic.mockResolvedValue([
            {
                symbol: 'AAPL',
                tab: 'financials',
                locale: 'ko',
                content: SNAPSHOT_CONTENT,
                model: 'deepseek-v4.1-flash',
                generatedAt: new Date('2026-07-24'),
            },
        ]);

        const tree = await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        const degradedEl = tree as unknown as {
            props: { snapshotContent: unknown };
        };
        expect(degradedEl.props.snapshotContent).toEqual(SNAPSHOT_CONTENT);
    });
});

/**
 * 회귀 가드(SEO 감사 finding 4, 2026-08-18): `CrossLinkCards`는 `marketProfile`을
 * 안 받으면 `'us-equity'` 기본값으로 떨어져, 한국 종목 페이지에도 존재하지 않는
 * `/options`·`/congress` 링크(soft-404: notFound()가 Suspense 안이라 200 반환 —
 * `e2e/specs/kr-equity-seo.spec.ts`)를 노출했다. 페이지가 계산한 marketProfile이
 * 정상 분기와 두 degrade 분기(profileDegraded/all-empty) 모두
 * `CrossLinkCards`/`FinancialsDegraded`에 그대로 전달되는지 pin한다 — hrefs
 * 자체는 `CrossLinkCards.test.tsx`의 tabs whitelist 테스트가 이미 검증한다.
 */
describe('FinancialsPage — marketProfile 전달 (SEO 감사 finding 4)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);
        mockIsEmptyFinancialsSnapshot.mockReturnValue(false);
    });

    it('한국 종목은 CrossLinkCards에 marketProfile="kr-equity"를 전달한다', async () => {
        mockGetAssetInfoResilient.mockResolvedValue(KR_ASSET_INFO);
        mockGetProfileResilient.mockResolvedValue(PROFILE_OK);

        const tree = await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: '005930.ks' }),
        });

        const links = findElementByType(tree, CrossLinkCards);
        expect((links?.props as { marketProfile?: string }).marketProfile).toBe(
            'kr-equity'
        );
    });

    it('미국 종목은 CrossLinkCards에 marketProfile="us-equity"를 전달한다 (회귀 아님 확인)', async () => {
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);
        mockGetProfileResilient.mockResolvedValue(PROFILE_OK);

        const tree = await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        const links = findElementByType(tree, CrossLinkCards);
        expect((links?.props as { marketProfile?: string }).marketProfile).toBe(
            'us-equity'
        );
    });

    it('profile degraded 분기에서도 한국 종목은 FinancialsDegraded에 marketProfile="kr-equity"를 전달한다', async () => {
        mockGetAssetInfoResilient.mockResolvedValue(KR_ASSET_INFO);
        mockGetProfileResilient.mockResolvedValue(PROFILE_DEGRADED);

        const tree = await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: '005930.ks' }),
        });

        const degradedEl = tree as unknown as {
            props: { marketProfile?: string };
        };
        expect(degradedEl.props.marketProfile).toBe('kr-equity');
    });

    it('all-empty financials snapshot 분기에서도 한국 종목은 FinancialsDegraded에 marketProfile="kr-equity"를 전달한다', async () => {
        mockGetAssetInfoResilient.mockResolvedValue(KR_ASSET_INFO);
        mockGetProfileResilient.mockResolvedValue(PROFILE_OK);
        mockIsEmptyFinancialsSnapshot.mockReturnValue(true);

        const tree = await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: '005930.ks' }),
        });

        const degradedEl = tree as unknown as {
            props: { marketProfile?: string };
        };
        expect(degradedEl.props.marketProfile).toBe('kr-equity');
    });
});

describe('FinancialsPage — 광고 자리', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);
        mockGetProfileResilient.mockResolvedValue(PROFILE_OK);
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);
        mockIsEmptyFinancialsSnapshot.mockReturnValue(false);
    });

    it('광고는 재무 종합 점수 바로 다음에 둔다', async () => {
        const tree = await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        const main = findElementByType(tree, 'main');
        const types = Children.toArray(
            (main?.props as { children: ReactNode }).children
        ).map(child => (isValidElement(child) ? child.type : null));
        const adIndex = types.indexOf(AdSlot);

        expect(types[adIndex - 1]).toBe(FinancialsScorecard);
        expect(findElementByType(tree, AdSlot)?.props).toEqual({
            placement: 'symbol-content',
        });
    });

    it('재무제표가 비어 안내 화면이 나오면 광고를 넣지 않는다', async () => {
        mockIsEmptyFinancialsSnapshot.mockReturnValue(true);
        const tree = await FinancialsPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(findElementByType(tree, AdSlot)).toBeNull();
    });
});
