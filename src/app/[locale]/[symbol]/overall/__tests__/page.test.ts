/**
 * Overall page (narrative seed) 테스트. async 서버 컴포넌트는 RTL로 직접 렌더할
 * 수 없으므로(Promise<JSX.Element> 반환), 반환된 element 트리를 순회해
 * OverallContent에 전달된 initialAnalysis prop을 검증한다.
 */

/** spy → vi.mock → imports order (TESTING.md#TE-1). */
const { mockGetSeoSnapshotsStatic } = vi.hoisted(() => ({
    mockGetSeoSnapshotsStatic: vi.fn(),
}));

// vi.mock은 hoist되므로 가독성을 위해 모든 import 위에 둔다 (TESTING.md#TE-1).
// 저장된 쉬운 글 읽기는 DB와 시세 어댑터를 끌고 온다 — 이 페이지의 배선만 보므로 끊는다.
vi.mock('@/entities/analysis-plain/server/readStoredPlainText', () => ({
    readStoredPlainText: vi.fn(async () => null),
}));
const { mockLoadInstrument, mockShorten } = vi.hoisted(() => ({
    mockLoadInstrument: vi.fn(),
    mockShorten: vi.fn(),
}));
vi.mock('@/entities/ticker/server/loadPageInstrumentProfile', () => ({
    loadPageInstrument: mockLoadInstrument,
    loadPageInstrumentProfile: async (...args: unknown[]) =>
        (await mockLoadInstrument(...args)).instrument,
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/cache/buildDegradedRevalidate')
    >()),
    shortenRevalidateForRuntimeDegrade: mockShorten,
}));
vi.mock('@/entities/seo-snapshot/server/getSnapshotStatic', () => ({
    getSeoSnapshotsStatic: mockGetSeoSnapshotsStatic,
}));
vi.mock('@/widgets/overall/OverallContent', () => ({
    OverallContent: () => null,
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
    DEFAULT_TIMEFRAME: '1Day',
    isValidTimeframe: vi.fn().mockReturnValue(false),
}));
vi.mock('@/entities/ticker/lib/assetClassification', () => ({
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
vi.mock('@/shared/lib/seo', async importOriginal => ({
    // 실제 seo를 스프레드해 NOINDEX_SYMBOL_METADATA 등 정적 export를 가져온다(drift 방지).
    ...(await importOriginal<typeof import('@/shared/lib/seo')>()),
    // 페이지가 넘긴 값을 그대로 돌려줘 구조화 데이터의 배선을 볼 수 있게 한다.
    buildWebPageJsonLd: (input: object) => input,
    buildBreadcrumbJsonLd: vi.fn().mockReturnValue({}),
    SITE_URL: 'https://siglens.io',
}));
vi.mock('@/shared/lib/seoSymbol', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/lib/seoSymbol')>()),
    buildSymbolSeoContent: vi
        .fn()
        .mockReturnValue({ url: 'https://siglens.io/AAPL' }),
    buildSymbolOverallSeoContent: vi.fn().mockReturnValue({
        title: 'AAPL 종합 분석',
        fullTitle: 'AAPL 종합 분석 | SIGLENS',
        description: 'desc',
        url: 'https://siglens.io/AAPL/overall',
        keywords: ['AAPL'],
    }),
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
    DEEPSEEK_V4_1_FLASH_MODEL: 'deepseek-v4.1-flash',
    peekOverallAnalysisCache: vi.fn(),
}));
vi.mock('next/navigation', () => ({
    notFound: vi.fn(),
}));
// /news와 동일 게이트(useWaitForNewsCards) 적용을 위해 newsItems를 SSR에서 조회한다.
// getNewsList는 @/entities/news-article/api에 정의돼 있다.
vi.mock('@/entities/news-article/api', () => ({
    getNewsList: vi.fn().mockResolvedValue([]),
}));

import {
    DEEPSEEK_V4_1_FLASH_MODEL,
    peekOverallAnalysisCache,
} from '@y0ngha/siglens-core';
import { Suspense, isValidElement, type ReactNode } from 'react';
import type { MockedFunction } from 'vitest';
import { findElementByType } from '@/__tests__/utils/findElementByType';
import {
    generateMetadata,
    default as OverallPage,
} from '@/app/[locale]/[symbol]/overall/page';
import { getAssetInfoResilient } from '@/entities/ticker/server/getAssetInfoResilient';
import { CrossLinkCards } from '@/shared/ui/CrossLinkCards';
import { JsonLd } from '@/shared/ui/JsonLd';
import { OverallSnapshotProse } from '@/views/symbol/snapshot/renderers/OverallSnapshotProse';
import { SymbolPageHeading } from '@/views/symbol/ui/SymbolPageHeading';
import { OverallContent } from '@/widgets/overall/OverallContent';
import { OverallFactsSummary } from '@/widgets/overall/OverallFactsSummary';
import { OverallFactualFallback } from '@/widgets/overall/OverallFactualFallback';

const mockGetAssetInfoResilient = getAssetInfoResilient as MockedFunction<
    typeof getAssetInfoResilient
>;
const STOCK = { instrument: { kind: 'stock' }, settled: true };
const ETF = { instrument: { kind: 'etf' }, settled: true };
const mockPeekOverall = peekOverallAnalysisCache as MockedFunction<
    typeof peekOverallAnalysisCache
>;

describe('generateMetadata', () => {
    beforeEach(() => {
        mockLoadInstrument.mockReset().mockResolvedValue(STOCK);
        mockShorten.mockReset();
        vi.clearAllMocks();
        // getBlockedSymbolMetadata reads snapshots only on the degraded path
        // (symbolIndexabilityMetadata.ts) — default to no-snapshot here.
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: {
                symbol: 'AAPL',
                name: 'Apple Inc.',
                koreanName: '애플',
                fmpSymbol: 'AAPL',
            },
            degraded: false,
        } as never);
    });

    it('returns noindex when degraded on infra failure', async () => {
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: { symbol: 'AAPL', name: 'AAPL' },
            degraded: true,
        } as never);

        const metadata = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(metadata.robots).toEqual({ index: false, follow: true });
    });

    // 2026-10-01 SEO 감사: 종합 탭은 **항상 noindex**다. 스냅샷 산문·peek 캐시
    // 유무로 갈리던 게이트는 사라졌다(사용자 방문이 캐시를 채웠는지에 따라 색인이
    // 뒤집히는 걸 막는다). title·self-canonical은 남는다.
    it('유효한 종목은 항상 noindex(follow 유지)이고 self-canonical·SEO title은 남는다', async () => {
        const metadata = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(metadata.robots).toEqual({ index: false, follow: true });
        expect(metadata.alternates?.canonical).toBe(
            'https://siglens.io/AAPL/overall'
        );
        expect(JSON.stringify(metadata.title)).toContain('종합 분석');
    });

    it('펀드의 설명에는 실적이 없다', async () => {
        const describe = async () =>
            (
                await generateMetadata({
                    params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
                })
            ).description;
        expect(await describe()).toContain('실적');
        mockLoadInstrument.mockResolvedValue(ETF);
        expect(await describe()).not.toContain('실적');
    });

    it('returns noindex for invalid ticker', async () => {
        const metadata = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: '!!!invalid' }),
        });

        expect(metadata.robots).toEqual({ index: false, follow: true });
    });

    it('peek 캐시·스냅샷 산문 유무와 무관하게 noindex이고 둘 다 조회하지 않는다', async () => {
        mockPeekOverall.mockResolvedValue({
            headlineKo: 'cached overall',
        } as never);
        mockGetSeoSnapshotsStatic.mockResolvedValue([
            {
                symbol: 'AAPL',
                tab: 'overall',
                locale: 'ko',
                content: { headlineKo: 'valid headline' },
                model: 'deepseek-v4.1-flash',
                generatedAt: new Date(),
                updatedAt: new Date(),
            },
        ] as never);

        const metadata = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(metadata.robots).toEqual({ index: false, follow: true });
        expect(mockPeekOverall).not.toHaveBeenCalled();
        expect(mockGetSeoSnapshotsStatic).not.toHaveBeenCalled();
    });
});

describe('Overall page (narrative seed)', () => {
    interface OverallSeedProps {
        initialAnalysis: unknown;
        instrumentKind: unknown;
        hasEnrichedNews: boolean;
    }

    // describe 내부에 두어 beforeEach가 설정하는 mock 의존성과 co-locate한다
    // (모듈 최상위에 두면 setup 의존이 암묵적이라는 리뷰 제안 반영).
    async function getOverallProps(): Promise<OverallSeedProps> {
        const tree = await OverallPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });
        const content = findElementByType(tree, OverallContent);
        if (content === null) {
            throw new Error('OverallContent not found in tree');
        }
        return content.props as OverallSeedProps;
    }

    beforeEach(() => {
        mockLoadInstrument.mockReset().mockResolvedValue(STOCK);
        mockShorten.mockReset();
        mockGetAssetInfoResilient.mockReset();
        mockPeekOverall.mockReset();
        mockGetSeoSnapshotsStatic.mockReset();
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: {
                symbol: 'AAPL',
                name: 'Apple Inc.',
                koreanName: '애플',
                fmpSymbol: 'AAPL',
            },
            degraded: false,
        } as never);
        // Default: no SEO snapshot row — this describe covers peek/initialAnalysis
        // seeding, which is orthogonal to the snapshot section.
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);
    });

    it('peek HIT 시 캐시된 종합 분석을 initialAnalysis로 전달한다', async () => {
        const cached = { headlineKo: 'cached overall' };
        mockPeekOverall.mockResolvedValue(cached as never);

        const props = await getOverallProps();

        expect(mockPeekOverall).toHaveBeenCalledWith(
            'AAPL',
            'Apple Inc.',
            '1Day',
            DEEPSEEK_V4_1_FLASH_MODEL,
            false,
            undefined,
            undefined,
            'ko',
            {}
        );
        expect(props.initialAnalysis).toEqual({ data: cached, plain: null });
    });

    it('펀드면 페이지가 읽은 종류로 펀더멘털 축을 뺀 키를 엿보고, 위젯에도 그 종류를 넘긴다', async () => {
        mockPeekOverall.mockResolvedValue(null);
        mockLoadInstrument.mockResolvedValue(ETF);

        const props = await getOverallProps();

        expect(mockLoadInstrument).toHaveBeenCalledWith(
            'AAPL',
            expect.objectContaining({ name: 'Apple Inc.' })
        );
        expect(mockPeekOverall).toHaveBeenCalledWith(
            'AAPL',
            'Apple Inc.',
            '1Day',
            DEEPSEEK_V4_1_FLASH_MODEL,
            false,
            undefined,
            undefined,
            'ko',
            { skipFundamental: true }
        );
        expect(props.instrumentKind).toBe('etf');
    });

    it('종류를 읽지 못하면 옵션 없이 엿보고, 그 렌더의 revalidate를 낮춘다', async () => {
        mockPeekOverall.mockResolvedValue(null);
        mockLoadInstrument.mockResolvedValue({
            instrument: undefined,
            settled: false,
        });

        const props = await getOverallProps();

        expect(mockPeekOverall.mock.lastCall?.at(-1)).toEqual({});
        expect(props.instrumentKind).toBeUndefined();
        expect(mockShorten).toHaveBeenCalledTimes(1);
    });

    it('종류를 읽었으면 revalidate를 낮추지 않는다', async () => {
        mockPeekOverall.mockResolvedValue(null);
        await getOverallProps();
        expect(mockShorten).not.toHaveBeenCalled();
    });

    it('peek MISS(null) 시 initialAnalysis로 undefined를 전달한다', async () => {
        mockPeekOverall.mockResolvedValue(null);

        const props = await getOverallProps();

        expect(props.initialAnalysis).toBeUndefined();
    });

    it('peek가 throw해도 크래시 없이 undefined로 degrade한다', async () => {
        mockPeekOverall.mockRejectedValue(new Error('redis down'));

        const props = await getOverallProps();

        expect(props.initialAnalysis).toBeUndefined();
    });

    it('peek 모델 상수(DEEPSEEK_V4_1_FLASH_MODEL)가 SEO pre-warm 스냅샷 저장 모델과 동일 참조다 (spec §7 5축 캐시 키 정합)', async () => {
        // harvest.ts는 이 상수를 PREWARM_MODEL_ID = DEEPSEEK_V4_1_FLASH_MODEL로 스냅샷
        // content.model에 저장한다. 이 페이지가 peek을 호출할 때 쓰는 modelId 인자가
        // core에서 import한 그 상수(mock 모듈에서도 동일 참조)임을 고정해 캐시 키 5축
        // 정합을 지킨다.
        mockPeekOverall.mockResolvedValue(null);

        await getOverallProps();

        expect(mockPeekOverall).toHaveBeenCalledWith(
            'AAPL',
            'Apple Inc.',
            '1Day',
            DEEPSEEK_V4_1_FLASH_MODEL,
            false,
            undefined,
            undefined,
            'ko',
            {}
        );
    });

    /**
     * Task S7 (prior-analysis-context) — locale must reach both the peek
     * call and the `unstable_cache` key, or a non-ko page reads the Korean
     * writer's cache entry (or always misses it).
     */
    it('non-ko 페이지는 그 로케일로 peekOverallAnalysisCache를 호출한다', async () => {
        mockPeekOverall.mockResolvedValue(null);

        await OverallPage({
            params: Promise.resolve({ locale: 'ja', symbol: 'aapl' }),
        });

        expect(mockPeekOverall).toHaveBeenCalledWith(
            'AAPL',
            'Apple Inc.',
            '1Day',
            DEEPSEEK_V4_1_FLASH_MODEL,
            false,
            undefined,
            undefined,
            'ja',
            {}
        );
    });

    // hasEnrichedNews 분기 (TESTING.md#TE-4): true/false 두 경로 모두 검증.
    // /news와 동일 게이트로 client(useWaitForNewsCards)가 SSR snapshot의 enrichment
    // 여부를 보고 즉시 ready 결정하거나 폴링을 시작해야 한다.
    it('hasEnrichedNews=false: getNewsList가 빈 배열이면 false 전달 (게이트 폴링 시작)', async () => {
        mockPeekOverall.mockResolvedValue(null);
        // 모듈 상단 vi.mock 기본값(빈 배열)을 그대로 사용해 false 경로를 검증.
        const props = await getOverallProps();
        expect(props.hasEnrichedNews).toBe(false);
    });

    it('모든 row가 미분석(sentiment=null)이면 hasEnrichedNews=false 전달', async () => {
        mockPeekOverall.mockResolvedValue(null);
        const { getNewsList } = await import('@/entities/news-article/api');
        (
            getNewsList as MockedFunction<typeof getNewsList>
        ).mockResolvedValueOnce([
            { id: 'r1', sentiment: null } as never,
            { id: 'r2', sentiment: null } as never,
        ]);
        const props = await getOverallProps();
        expect(props.hasEnrichedNews).toBe(false);
    });

    it('hasEnrichedNews=true: enriched row(sentiment!==null)가 1개라도 있으면 true 전달 (게이트 즉시 통과)', async () => {
        mockPeekOverall.mockResolvedValue(null);
        const { getNewsList } = await import('@/entities/news-article/api');
        (
            getNewsList as MockedFunction<typeof getNewsList>
        ).mockResolvedValueOnce([
            { id: 'r1', sentiment: null } as never,
            { id: 'r2', sentiment: 'bullish' } as never,
            { id: 'r3', sentiment: null } as never,
        ]);
        const props = await getOverallProps();
        expect(props.hasEnrichedNews).toBe(true);
    });

    it('getNewsList가 throw해도 ISR-safe하게 hasEnrichedNews=false로 degrade한다', async () => {
        mockPeekOverall.mockResolvedValue(null);
        const { getNewsList } = await import('@/entities/news-article/api');
        (
            getNewsList as MockedFunction<typeof getNewsList>
        ).mockRejectedValueOnce(new Error('db down'));
        const props = await getOverallProps();
        // 페이지가 throw 안 함 + hasEnrichedNews=false로 client가 폴링 시작
        expect(props.hasEnrichedNews).toBe(false);
    });
});

// audit fix FIX 1 / FIX 1b: OverallSnapshotProse must be a PERSISTENT server
// sibling OUTSIDE the Suspense fallback — React destroys the fallback subtree
// on hydration, so JS-executing crawlers (Googlebot renderer included) never
// see prose that only lives inside `fallback`. findElementByType only follows
// `.props.children` (never `.props.fallback`), so it is a reliable proxy for
// "is this element a plain sibling, not buried in the fallback prop" — it
// would have returned null against the pre-fix tree.
describe('Overall page snapshot prose placement (FIX 1 / FIX 1b)', () => {
    // Local helper (test-only): descends through `.props.children` until it
    // hits the page's <Suspense>, then returns that Suspense's `fallback`
    // prop node so we can assert what's INSIDE the fallback subtree —
    // findElementByType intentionally never does this (see file-header note).
    function findSuspenseFallback(node: ReactNode): ReactNode {
        if (Array.isArray(node)) {
            for (const child of node) {
                const result = findSuspenseFallback(child);
                if (result !== undefined) return result;
            }
            return undefined;
        }
        if (!isValidElement(node)) return undefined;
        if (node.type === Suspense) {
            return (node.props as { fallback?: ReactNode }).fallback;
        }
        const childProps = node.props as { children?: ReactNode };
        return findSuspenseFallback(childProps.children);
    }

    beforeEach(() => {
        mockLoadInstrument.mockReset().mockResolvedValue(STOCK);
        mockShorten.mockReset();
        mockGetAssetInfoResilient.mockReset();
        mockPeekOverall.mockReset();
        mockGetSeoSnapshotsStatic.mockReset();
        mockGetAssetInfoResilient.mockResolvedValue({
            assetInfo: {
                symbol: 'AAPL',
                name: 'Apple Inc.',
                koreanName: '애플',
                fmpSymbol: 'AAPL',
            },
            degraded: false,
        } as never);
    });

    it('(a) valid snapshot: OverallSnapshotProse renders as a sibling OUTSIDE Suspense; FactsSummary/FactualFallback suppressed', async () => {
        mockPeekOverall.mockResolvedValue(null);
        mockGetSeoSnapshotsStatic.mockResolvedValue([
            {
                symbol: 'AAPL',
                tab: 'overall',
                locale: 'ko',
                content: { headlineKo: 'valid headline' },
                model: 'deepseek-v4.1-flash',
                generatedAt: new Date(),
                updatedAt: new Date(),
            },
        ]);

        const tree = await OverallPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(findElementByType(tree, OverallSnapshotProse)).not.toBeNull();
        expect(findSuspenseFallback(tree)).toBeNull();
    });

    it('(b) row present but content malformed: prose does NOT render, peek/fallback chain renders instead (regression guard — this must fail against row-existence gating)', async () => {
        const cached = { headlineKo: 'cached overall' };
        mockPeekOverall.mockResolvedValue(cached as never);
        mockGetSeoSnapshotsStatic.mockResolvedValue([
            {
                symbol: 'AAPL',
                tab: 'overall',
                locale: 'ko',
                // Malformed: none of the fields narrowOverallContent recognizes
                // are present, so hasOverallProse(content) === false.
                content: { unrelatedField: 'nope' },
                model: 'deepseek-v4.1-flash',
                generatedAt: new Date(),
                updatedAt: new Date(),
            },
        ]);

        const tree = await OverallPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(findElementByType(tree, OverallSnapshotProse)).toBeNull();
        const fallback = findSuspenseFallback(tree);
        expect(findElementByType(fallback, OverallFactsSummary)).not.toBeNull();
    });

    it('(c) no snapshot row: peek/fallback chain renders as today (OverallFactualFallback when no peek either)', async () => {
        mockPeekOverall.mockResolvedValue(null);
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);

        const tree = await OverallPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(findElementByType(tree, OverallSnapshotProse)).toBeNull();
        const fallback = findSuspenseFallback(tree);
        expect(
            findElementByType(fallback, OverallFactualFallback)
        ).not.toBeNull();
    });

    it.each([
        ['etf', ETF, true],
        ['stock', STOCK, false],
    ] as const)(
        '페이지가 읽은 종류(%s)를 제목, 구조화 데이터, 산문, fallback, 하단 링크에 넘긴다',
        async (kind, loaded, isFund) => {
            mockPeekOverall.mockResolvedValue(null);
            mockLoadInstrument.mockResolvedValue(loaded);
            const render = () =>
                OverallPage({
                    params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
                });

            mockGetSeoSnapshotsStatic.mockResolvedValue([]);
            const withoutProse = await render();
            expect(
                findElementByType(
                    findSuspenseFallback(withoutProse),
                    OverallFactualFallback
                )?.props
            ).toMatchObject({ instrumentKind: kind });
            expect(
                findElementByType(withoutProse, CrossLinkCards)?.props
            ).toMatchObject({ isFund });
            // 제목(h1)과 구조화 데이터의 설명도 펀드에서는 실적을 말하지 않는다.
            const heading = findElementByType(withoutProse, SymbolPageHeading)
                ?.props as { children: string };
            const jsonLd = findElementByType(withoutProse, JsonLd)?.props as {
                data: { description: string };
            };
            expect(heading.children.includes('실적')).toBe(!isFund);
            expect(jsonLd.data.description.includes('실적')).toBe(!isFund);

            mockGetSeoSnapshotsStatic.mockResolvedValue([
                {
                    symbol: 'AAPL',
                    tab: 'overall',
                    locale: 'ko',
                    content: { headlineKo: 'valid headline' },
                    model: 'deepseek-v4.1-flash',
                    generatedAt: new Date(),
                    updatedAt: new Date(),
                },
            ]);
            expect(
                findElementByType(await render(), OverallSnapshotProse)?.props
            ).toMatchObject({ instrumentKind: kind });
        }
    );
});
