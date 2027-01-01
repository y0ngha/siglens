// vi.mock은 hoist되므로 모든 import 위에 둔다 (TESTING.md#TE-1).
// Default: equity symbol (allowed) — individual tests that need crypto behavior
// can override mockIsTabAllowedForSymbol per-call.
vi.mock('@/entities/ticker/server/resolveUsEtfFlag', () => ({
    resolveUsEtfFlagStatic: vi.fn(async () => false),
}));
vi.mock('@/entities/ticker/api', () => ({
    isTabAllowedForSymbol: vi.fn().mockResolvedValue(true),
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
    SymbolPageHeading: ({ children }: { children: React.ReactNode }) =>
        children,
}));
vi.mock('@/shared/ui/CrossLinkCards', () => ({
    CrossLinkCards: () => null,
}));
vi.mock('@/shared/ui/JsonLd', () => ({ JsonLd: () => null }));
vi.mock('@/shared/config/market', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/config/market')>()),
}));
// 자산 분류(`classifyAssetStrict`)는 실제 함수다 — 색인 게이트가 ETF·지수를 가른다.
vi.mock('@/entities/ticker/lib/assetClassification', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/entities/ticker/lib/assetClassification')
    >()),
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
vi.mock('@/entities/ticker/server/getProfileResilient', () => ({
    getProfileResilient: vi.fn(),
}));
vi.mock('@/app/[locale]/[symbol]/financials/financialData', () => ({
    getFinancialsPageData: vi.fn().mockResolvedValue({
        snapshot: { incomeStatement: [], balanceSheet: [], cashFlow: [] },
        scorecard: null,
    }),
}));
vi.mock('@/app/[locale]/[symbol]/financials/FinancialsDegraded', () => ({
    FinancialsDegraded: () => null,
}));
// I/O(재무 6종)만 목이다. 색인 판정(`getFinancialsIndexability`)과 데이터 기준
// (`financialsSnapshot.ts`)은 실제 함수가 이 스냅샷으로 판정한다.
vi.mock(
    '@/entities/financials-statements/server/getFinancialsSnapshot',
    () => ({
        getFinancialsSnapshot: vi.fn(),
    })
);
vi.mock('@/shared/lib/seo', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/lib/seo')>()),
    buildBreadcrumbJsonLd: vi.fn().mockReturnValue({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [],
    }),
    SITE_URL: 'https://siglens.io',
}));
vi.mock('@/shared/lib/seoSymbol', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/lib/seoSymbol')>()),
    buildSymbolSeoContent: vi
        .fn()
        .mockReturnValue({ url: 'https://siglens.io/AAPL' }),
    buildSymbolFinancialsSeoContent: vi.fn().mockReturnValue({
        title: 'AAPL 재무제표 — 매출·이익·현금흐름 5년 추이',
        fullTitle: 'AAPL 재무제표 — 매출·이익·현금흐름 5년 추이 | SIGLENS',
        description:
            'AAPL의 손익·재무상태·현금흐름과 성장성·수익성·안정성·현금창출력 점수를 한눈에 확인합니다.',
        url: 'https://siglens.io/AAPL/financials',
        keywords: ['AAPL', 'AAPL 재무제표'],
    }),
}));
vi.mock('next/navigation', () => ({
    notFound: vi.fn(),
}));

import type { FinancialsSnapshot } from '@y0ngha/siglens-core';
import { notFound } from 'next/navigation';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import type { MockedFunction } from 'vitest';
import { generateMetadata } from '@/app/[locale]/[symbol]/financials/page';
import { getFinancialsSnapshot } from '@/entities/financials-statements/server/getFinancialsSnapshot';
import { getAssetInfoResilient } from '@/entities/ticker/server/getAssetInfoResilient';
import { getProfileResilient } from '@/entities/ticker/server/getProfileResilient';

// resolved 반환 타입 별칭 — mock fixture를 as never(bottom type) 대신 명시 타입으로
// 캐스팅하기 위함(CONVENTIONS.md#TS-1). 부분 객체는 as unknown as <Result>로 통과시킨다.
type AssetInfoResult = Awaited<ReturnType<typeof getAssetInfoResilient>>;

const mockGetAssetInfoResilient = getAssetInfoResilient as MockedFunction<
    typeof getAssetInfoResilient
>;
const mockGetProfileResilient = vi.mocked(getProfileResilient);
const mockGetFinancialsSnapshot = vi.mocked(getFinancialsSnapshot);

type ProfileResult = Awaited<ReturnType<typeof getProfileResilient>>;

const row = <
    K extends keyof FinancialsSnapshot,
>(): FinancialsSnapshot[K][number] =>
    ({}) as unknown as FinancialsSnapshot[K][number];
const snapshotOf = (counts: {
    income?: number;
    balance?: number;
    cashFlow?: number;
}): FinancialsSnapshot => ({
    income: Array.from({ length: counts.income ?? 0 }, row<'income'>),
    balance: Array.from({ length: counts.balance ?? 0 }, row<'balance'>),
    cashFlow: Array.from({ length: counts.cashFlow ?? 0 }, row<'cashFlow'>),
    incomeGrowth: [],
    financialGrowth: [],
    cashFlowGrowth: [],
});

describe('generateMetadata', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: {
                symbol: 'AAPL',
                name: 'Apple Inc.',
                koreanName: '애플',
                fmpSymbol: 'AAPL',
            },
            degraded: false,
        } as unknown as AssetInfoResult);
        mockGetProfileResilient.mockResolvedValue({
            profile: { sector: 'Technology' },
            degraded: false,
        } as unknown as ProfileResult);
        mockGetFinancialsSnapshot.mockResolvedValue(
            snapshotOf({ income: 5, balance: 5, cashFlow: 5 })
        );
    });

    it('형식이 잘못된 ticker는 notFound()를 부른다 — 404에 홈 상속 메타가 얹히지 않는다', async () => {
        // `notFound`가 이 파일에선 던지지 않는 목이라 이후 흐름은 의미가 없다 — 호출만 본다.
        await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: '!!!invalid' }),
        }).catch(() => undefined);

        expect(vi.mocked(notFound)).toHaveBeenCalled();
    });

    it('returns noindex when assetInfo is degraded', async () => {
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: null,
            degraded: true,
        } as unknown as AssetInfoResult);

        const metadata = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
        });

        expect(metadata.robots).toEqual({ index: false, follow: true });
        expect(metadata.alternates?.canonical).toBe(
            'https://siglens.io/AAPL/financials'
        );
    });

    it('returns canonical /{symbol}/financials for a valid existing symbol', async () => {
        const metadata = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(metadata.alternates?.canonical).toBe(
            'https://siglens.io/AAPL/financials'
        );
    });

    // 2026-12-18 사용자 결정: 실제 재무제표가 그려질 때만 색인한다(그전엔 항상 noindex).
    it('재무제표가 있는 주식은 색인한다(robots 없음)·self-canonical·SEO title', async () => {
        const metadata = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(metadata.robots).toBeUndefined();
        expect(metadata.alternates?.canonical).toBe(
            'https://siglens.io/AAPL/financials'
        );
        expect(JSON.stringify(metadata.title)).toContain('재무제표');
        // 본문(`getFinancialsPageData`)과 같은 요청 캐시 인자로 읽는다.
        expect(mockGetProfileResilient).toHaveBeenCalledWith('AAPL');
        expect(mockGetFinancialsSnapshot).toHaveBeenCalledWith('AAPL');
    });

    it('ETF는 재무 데이터를 읽지 않고 noindex다(본문은 FinancialsNotApplicable)', async () => {
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: { symbol: 'SPY', name: 'SPDR S&P 500 ETF' },
            degraded: false,
        } as unknown as AssetInfoResult);

        const metadata = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'SPY' }),
        });

        expect(metadata.robots).toEqual({ index: false, follow: true });
        expect(mockGetFinancialsSnapshot).not.toHaveBeenCalled();
    });

    it.each([
        ['재무 3표가 모두 빔(안내 화면)', {}],
        ['손익 한 기간뿐', { income: 1, balance: 1, cashFlow: 1 }],
        ['손익만 있음', { income: 5 }],
    ])('%s이면 noindex(follow 유지)다', async (_label, counts) => {
        mockGetFinancialsSnapshot.mockResolvedValue(snapshotOf(counts));

        const metadata = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(metadata.robots).toEqual({ index: false, follow: true });
        expect(metadata.alternates?.canonical).toBe(
            'https://siglens.io/AAPL/financials'
        );
    });

    it('프로필이 degrade면 재무를 읽지 않고 noindex다', async () => {
        mockGetProfileResilient.mockResolvedValue({
            profile: null,
            degraded: true,
        } as unknown as ProfileResult);

        const metadata = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(metadata.robots).toEqual({ index: false, follow: true });
        expect(mockGetFinancialsSnapshot).not.toHaveBeenCalled();
    });

    it('프로필이 없으면(본문 404) 재무를 읽지 않고 noindex다', async () => {
        mockGetProfileResilient.mockResolvedValue({
            profile: null,
            degraded: false,
        } as unknown as ProfileResult);

        const metadata = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(metadata.robots).toEqual({ index: false, follow: true });
        expect(mockGetFinancialsSnapshot).not.toHaveBeenCalled();
    });

    it('자산 정보가 degrade면 데이터 게이트 전에 noindex다', async () => {
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: null,
            degraded: true,
        } as unknown as AssetInfoResult);

        await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
        });

        expect(mockGetProfileResilient).not.toHaveBeenCalled();
        expect(mockGetFinancialsSnapshot).not.toHaveBeenCalled();
    });

    it('sets openGraph with ko_KR locale and OG label for 재무제표', async () => {
        const metadata = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(metadata.openGraph?.locale).toBe('ko_KR');
        expect(metadata.openGraph?.title).toContain('재무제표');
    });

    it('sets twitter card to summary_large_image', async () => {
        const metadata = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(metadata.twitter).toEqual(
            expect.objectContaining({ card: 'summary_large_image' })
        );
    });

    it('sets siteName in openGraph', async () => {
        const metadata = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(metadata.openGraph?.siteName).toBe('시그렌즈');
    });
});

describe('Financials page JSON-LD schema types', () => {
    // 소스 그렙 단언(readFileSync + toContain('buildWebPageJsonLd('))은
    // 동작이 아니라 구현 세부를 검사하므로 제거됐다.
    // WebPage/FAQPage 런타임 JSON-LD 출력은 e2e/specs/symbol-seo.spec.ts가
    // /AAPL/financials 페이지를 크롤러처럼 HTTP로 fetch해 검증한다.

    it('buildBreadcrumbJsonLd produces a BreadcrumbList schema', async () => {
        const { buildBreadcrumbJsonLd } = await import('@/shared/lib/seo');
        const result = buildBreadcrumbJsonLd(
            [
                { name: 'AAPL', url: '/AAPL' },
                { name: '재무제표', url: '/AAPL/financials' },
            ],
            'ko'
        );
        expect(result['@type']).toBe('BreadcrumbList');
    });
});
