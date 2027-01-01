/**
 * SEO snapshot prose integration tests for the congress page — Task 7b.
 *
 * CongressTrendSummary is a client component that fetches its analysis via a
 * client-side hook, so during ISR generation it bakes its loading skeleton
 * into the static HTML (no crawlable AI text). This suite verifies that
 * `CongressSnapshotProse` is mounted as a plain SSR sibling, reads the
 * snapshot with the page's exact revalidate literal (86400), and stays wired
 * through both FMP-profile-degraded and trades-degraded branches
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
vi.mock('@/app/[locale]/[symbol]/congress/congressData', () => ({
    getCongressPageData: vi
        .fn()
        .mockResolvedValue({ trades: [], degraded: false }),
}));
vi.mock('@/entities/congress-trades/server/getCongressTradesResilient', () => ({
    getCongressTradesResilient: vi.fn(),
}));
vi.mock('@/widgets/congress/CongressTrendSummary', () => ({
    CongressTrendSummary: () => null,
}));
vi.mock('@/widgets/congress/CongressTradesTable', () => ({
    CongressTradesTable: () => null,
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
    buildSymbolCongressSeoContent: vi.fn().mockReturnValue({
        title: '',
        fullTitle: '',
        description: '',
        url: '',
        keywords: [],
    }),
}));

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { expectNoFaq } from '@/__tests__/utils/expectFaqSingleSource';
import { expectSymbolBreadcrumbName } from '@/__tests__/utils/expectSymbolBreadcrumbName';
import { findElementByType } from '@/__tests__/utils/findElementByType';
import { getCongressPageData } from '@/app/[locale]/[symbol]/congress/congressData';
import { CongressDegraded } from '@/app/[locale]/[symbol]/congress/CongressDegraded';
import CongressPage from '@/app/[locale]/[symbol]/congress/page';
import { getAssetInfoResilient } from '@/entities/ticker/server/getAssetInfoResilient';
import { getProfileResilient } from '@/entities/ticker/server/getProfileResilient';
import { CrossLinkCards } from '@/shared/ui/CrossLinkCards';
import { CongressSnapshotProse } from '@/views/symbol/snapshot/renderers/CongressSnapshotProse';
import { ChartConclusionStrip } from '@/widgets/analysis/ui/ChartConclusionStrip';
import { CongressTrendSummary } from '@/widgets/congress/CongressTrendSummary';

const mockGetAssetInfoResilient = vi.mocked(getAssetInfoResilient);
const mockGetProfileResilient = vi.mocked(getProfileResilient);
const mockGetCongressPageData = vi.mocked(getCongressPageData);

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

const PROFILE_DEGRADED = {
    profile: null,
    degraded: true,
} as Awaited<ReturnType<typeof getProfileResilient>>;

const SNAPSHOT_CONTENT = {
    summaryKo: '최근 30일간 매수 우위 동향이 관찰됩니다.',
    overallSentiment: 'bullish',
    notableMembersKo: [],
    riskNoteKo: '',
};

describe('CongressPage — 하단 링크의 펀드 판정', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);
        mockGetProfileResilient.mockResolvedValue(PROFILE_OK);
    });

    it.each([
        ['본문', false, CrossLinkCards],
        ['degrade 안내', true, CongressDegraded],
    ] as const)('%s에 펀드인지를 넘긴다', async (_label, degraded, type) => {
        mockGetCongressPageData.mockResolvedValue({
            trades: [],
            degraded,
        } as Awaited<ReturnType<typeof getCongressPageData>>);
        const isFundFor = async (name: string) => {
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: { symbol: 'ZZTP', name },
                degraded: false,
            });
            const tree = await CongressPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'ZZTP' }),
            });
            return (
                findElementByType(tree, type)?.props as
                    | { isFund?: boolean }
                    | undefined
            )?.isFund;
        };

        await expect(isFundFor('Invesco NASDAQ 100 ETF')).resolves.toBe(true);
        await expect(isFundFor('Quantum Corp.')).resolves.toBe(false);
    });
});

describe('CongressPage — SEO snapshot prose (Task 7b)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetAssetInfoResilient.mockResolvedValue(EQUITY_ASSET_INFO);
        mockGetProfileResilient.mockResolvedValue(PROFILE_OK);
        mockGetCongressPageData.mockResolvedValue({
            trades: [],
            degraded: false,
        } as Awaited<ReturnType<typeof getCongressPageData>>);
    });

    it('스냅샷 있으면 CongressSnapshotProse를 렌더하고, 중복되는 AI 위젯(CongressTrendSummary)은 hideView로 UI만 끈다 (audit fix FIX 2)', async () => {
        mockGetSeoSnapshotsStatic.mockResolvedValue([
            {
                symbol: 'AAPL',
                tab: 'congress',
                locale: 'ko',
                content: SNAPSHOT_CONTENT,
                model: 'deepseek-v4.1-flash',
                generatedAt: new Date('2026-07-24'),
            },
        ]);

        const tree = await CongressPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        const prose = findElementByType(tree, CongressSnapshotProse);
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
        const widget = findElementByType(tree, CongressTrendSummary);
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
        const tree = await CongressPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expectNoFaq(tree);
    });

    it('결론 띠에 자산 정보로 정한 상품 종류를 넘긴다(펀드)', async () => {
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: { symbol: 'SDS', name: 'ProShares UltraShort S&P500' },
            degraded: false,
        });
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);

        const tree = await CongressPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'sds' }),
        });

        expect(
            findElementByType(tree, ChartConclusionStrip)?.props
        ).toMatchObject({ symbol: 'SDS', instrumentKind: 'inverse_etf' });
    });

    /**
     * 회귀 가드: BreadcrumbList position 2는 화면 브레드크럼과 같은 이름이어야 한다.
     * 근거는 `expectSymbolBreadcrumbName` JSDoc 참고.
     */
    it('BreadcrumbList가 티커가 아니라 displayName을 쓴다', async () => {
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);
        await CongressPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expectSymbolBreadcrumbName('Apple Inc.');
    });

    it('스냅샷 없으면(빈 배열) 렌더러가 자체 null을 반환하는 CongressSnapshotProse 대신 CongressTrendSummary(AI 위젯)를 렌더한다 (audit fix FIX 2)', async () => {
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);

        const tree = await CongressPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(findElementByType(tree, CongressSnapshotProse)).toBeNull();
        expect(findElementByType(tree, CongressTrendSummary)).not.toBeNull();
    });

    /**
     * 크롤러 전용 `sr-only` 개요는 제거했다(2026-09-17 정책 감사 M3 — Google
     * "숨겨진 텍스트"). 화면에 보이는 FAQ·표가 같은 내용을 이미 말한다.
     */
    it('sr-only 개요 섹션을 렌더하지 않는다', async () => {
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);

        const tree = await CongressPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(JSON.stringify(tree)).not.toContain('sr-only');
    });

    it('getSeoSnapshotsStatic은 페이지의 revalidate 리터럴(86400)로 호출된다', async () => {
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);

        await CongressPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(mockGetSeoSnapshotsStatic).toHaveBeenCalledWith(
            'AAPL',
            86400,
            'ko'
        );
    });

    it('profile degraded 분기에서도 스냅샷 콘텐츠가 CongressDegraded에 전달된다(spec §7)', async () => {
        mockGetProfileResilient.mockResolvedValue(PROFILE_DEGRADED);
        mockGetSeoSnapshotsStatic.mockResolvedValue([
            {
                symbol: 'AAPL',
                tab: 'congress',
                locale: 'ko',
                content: SNAPSHOT_CONTENT,
                model: 'deepseek-v4.1-flash',
                generatedAt: new Date('2026-07-24'),
            },
        ]);

        const tree = await CongressPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        const degradedEl = tree as unknown as {
            props: { snapshotContent: unknown };
        };
        expect(degradedEl.props.snapshotContent).toEqual(SNAPSHOT_CONTENT);
    });

    it('trades degraded 분기에서도 스냅샷 콘텐츠가 CongressDegraded에 전달된다(spec §7)', async () => {
        mockGetCongressPageData.mockResolvedValue({
            trades: [],
            degraded: true,
        } as Awaited<ReturnType<typeof getCongressPageData>>);
        mockGetSeoSnapshotsStatic.mockResolvedValue([
            {
                symbol: 'AAPL',
                tab: 'congress',
                locale: 'ko',
                content: SNAPSHOT_CONTENT,
                model: 'deepseek-v4.1-flash',
                generatedAt: new Date('2026-07-24'),
            },
        ]);

        const tree = await CongressPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        const degradedEl = tree as unknown as {
            props: { snapshotContent: unknown };
        };
        expect(degradedEl.props.snapshotContent).toEqual(SNAPSHOT_CONTENT);
    });
});
