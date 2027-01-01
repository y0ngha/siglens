/**
 * FactLayer SSR integration tests for the overall [symbol]/overall/page.tsx.
 *
 * These tests invoke the RSC directly (no render) and traverse the returned
 * element tree to assert that:
 * - Happy: cached overall analysis present → OverallFactsSummary in Suspense fallback
 * - Worst: peek MISS (null) → OverallFactualFallback in Suspense fallback
 *
 * FactLayer content lives in the Suspense `fallback` prop, not in `children`,
 * so we locate the Suspense element then inspect its fallback.
 */

/** spy → vi.mock → imports order (TESTING.md#TE-1). */
const { mockGetSeoSnapshotsStatic } = vi.hoisted(() => ({
    mockGetSeoSnapshotsStatic: vi.fn(),
}));

// 저장된 쉬운 글 읽기는 DB와 시세 어댑터를 끌고 온다 — 이 페이지의 배선만 보므로 끊는다.
vi.mock('@/entities/analysis-plain/server/readStoredPlainText', () => ({
    readStoredPlainText: vi.fn(async () => null),
}));
vi.mock('@/entities/ticker/server/loadPageInstrumentProfile', () => ({
    loadPageInstrumentProfile: async () => ({ kind: 'stock' }),
    loadPageInstrument: async () => ({
        instrument: { kind: 'stock' },
        settled: true,
    }),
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
    getAssetInfoResilient: vi.fn().mockResolvedValue({
        assetInfo: {
            symbol: 'AAPL',
            name: 'Apple Inc.',
            koreanName: '애플',
            fmpSymbol: 'AAPL',
        },
        degraded: false,
    }),
}));
vi.mock('@/shared/lib/seo', async importOriginal => ({
    // 실제 seo를 스프레드해 NOINDEX_SYMBOL_METADATA 등 정적 export를 가져온다(drift 방지).
    ...(await importOriginal<typeof import('@/shared/lib/seo')>()),
    buildWebPageJsonLd: () => ({}),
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
// staticSymbolCache is the subject under test — mocked so each case can control
// what the page receives as cachedOverall without going through the unstable_cache chain.
vi.mock('@/shared/cache/staticSymbolCache', () => ({
    staticSymbolCache: vi.fn(),
}));
vi.mock('@/widgets/overall/OverallFactsSummary', () => ({
    OverallFactsSummary: () => null,
}));
vi.mock('@/widgets/overall/OverallFactualFallback', () => ({
    OverallFactualFallback: () => null,
}));

import { Suspense, type ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { findElementByType } from '@/__tests__/utils/findElementByType';
import { default as OverallPage } from '@/app/[locale]/[symbol]/overall/page';
import { NEWS_LIST_CACHE_KEY } from '@/entities/news-article/lib/cacheKeys';
import { staticSymbolCache } from '@/shared/cache/staticSymbolCache';
import { OverallSnapshotProse } from '@/views/symbol/snapshot/renderers/OverallSnapshotProse';
import { OverallFactsSummary } from '@/widgets/overall/OverallFactsSummary';
import { OverallFactualFallback } from '@/widgets/overall/OverallFactualFallback';

const mockStatic = vi.mocked(staticSymbolCache);

/**
 * Finds the `fallback` ReactNode inside the first Suspense element in `tree`.
 * OverallFactsSummary is placed in fallback (not children), so a standard
 * children-only traversal would miss it.
 */
function findSuspenseFallback(tree: ReactNode): ReactNode {
    const suspenseEl = findElementByType(tree, Suspense);
    if (!suspenseEl) return null;
    // 보장: suspenseEl은 findElementByType(tree, Suspense)가 반환한 Suspense 엘리먼트이므로
    // props는 SuspenseProps이고 fallback?: ReactNode를 가진다. ReactElement.props가 unknown(React 19)
    // 이라 좁히기 위한 cast이며, 키는 실재한다.
    return (suspenseEl.props as { fallback?: ReactNode }).fallback ?? null;
}

describe('OverallPage — FactLayer SSR integration', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        // Default: no SEO snapshot row — existing peek-first behavior.
        mockGetSeoSnapshotsStatic.mockResolvedValue([]);
    });

    it('Happy: cached 종합 분석 있으면 Suspense fallback에 OverallFactsSummary(SSR)를 렌더한다', async () => {
        const cached = {
            headlineKo: '강세 우위',
            integratedConclusionKo: '4축 종합 결론 텍스트',
            scenarios: [
                {
                    name: 'bullish' as const,
                    triggerConditionKo: '조건',
                    priceRangeKo: '$180~$200',
                },
            ],
            technicalBulletsKo: [],
            fundamentalBulletsKo: [],
            newsBulletsKo: [],
            optionsBulletsKo: [],
            riskFactorsKo: [],
        };
        // staticSymbolCache는 두 번 호출된다 — news:list(enrichment 게이트용)와
        // peek:overall-v2(SSR seed). key 기반 분기로 첫 호출(newsItems)은 빈 배열,
        // 두 번째(peek)는 cached 반환을 시뮬레이션한다.
        mockStatic.mockImplementation(async (key: readonly unknown[]) => {
            if (key[0] === NEWS_LIST_CACHE_KEY) {
                return [] as never;
            }
            return { data: cached, plain: null } as never;
        });

        const tree = await OverallPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });
        const fallback = findSuspenseFallback(tree);
        const factLayer = findElementByType(fallback, OverallFactsSummary);

        expect(factLayer).not.toBeNull();
        // 보장: findElementByType이 OverallFactsSummary 엘리먼트를 반환했으므로 props는
        // OverallFactsSummaryProps(symbol: string 필수)를 가진다 — React 19 unknown 좁히기.
        expect((factLayer?.props as { symbol: string }).symbol).toBe('AAPL');
    });

    it('Worst: peek MISS(null)면 OverallFactualFallback을 렌더한다', async () => {
        const newsItems = [
            { id: 'news-1', sentiment: 'bullish' },
            { id: 'news-2', sentiment: null },
        ];
        mockStatic.mockImplementation(async (key: readonly unknown[]) => {
            if (key[0] === NEWS_LIST_CACHE_KEY) {
                return newsItems as never;
            }
            return null as never;
        });

        const tree = await OverallPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });

        expect(tree).toBeTruthy();

        const fallback = findSuspenseFallback(tree);
        const factLayer = findElementByType(fallback, OverallFactsSummary);
        expect(factLayer).toBeNull();
        const factualFallback = findElementByType(
            fallback,
            OverallFactualFallback
        );
        expect(factualFallback).not.toBeNull();
        expect(
            factualFallback?.props as {
                displayName: string;
                newsItems: unknown[];
            }
        ).toMatchObject({
            displayName: 'Apple Inc.',
            newsItems,
        });
    });

    it('Worst: staticSymbolCache 실패(throw)해도 페이지가 깨지지 않는다(null degrade) — newsItems + peek 둘 다 catch fallback', async () => {
        // ISR safety: 두 staticSymbolCache 호출 모두 인프라 실패 시에도 페이지가 throw 안 한다.
        mockStatic.mockRejectedValue(new Error('redis infra down'));

        await expect(
            OverallPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            })
        ).resolves.toBeTruthy();
    });

    it('Worst: staticSymbolCache 실패 시 OverallFactualFallback으로 degrade한다', async () => {
        mockStatic.mockRejectedValue(new Error('redis infra down'));

        const tree = await OverallPage({
            params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
        });
        const fallback = findSuspenseFallback(tree);
        const factLayer = findElementByType(fallback, OverallFactsSummary);
        expect(factLayer).toBeNull();
        const factualFallback = findElementByType(
            fallback,
            OverallFactualFallback
        );
        expect(factualFallback).not.toBeNull();
        expect(
            factualFallback?.props as { newsItems: unknown[] }
        ).toMatchObject({
            newsItems: [],
        });
    });

    describe('SEO snapshot prose (snapshot-first, peek fallback, placeholder last)', () => {
        const OVERALL_SNAPSHOT_ROW = {
            symbol: 'AAPL',
            tab: 'overall',
            locale: 'ko',
            content: {
                headlineKo: '강세 우위 스냅샷',
                integratedConclusionKo: '스냅샷 종합 결론',
                scenarios: [
                    {
                        name: 'bullish' as const,
                        triggerConditionKo: '조건',
                        priceRangeKo: '$180~$200',
                    },
                ],
                technicalBulletsKo: [],
                fundamentalBulletsKo: [],
                newsBulletsKo: [],
                optionsBulletsKo: [],
                riskFactorsKo: [],
            },
            model: 'deepseek-v4.1-flash',
            generatedAt: new Date('2026-07-24'),
        };

        // audit fix FIX 1 / FIX 1b: OverallSnapshotProse moved OUT of the
        // Suspense fallback to a persistent server sibling (React destroys
        // the fallback subtree on hydration, so JS-executing crawlers never
        // saw it there). It is now found via a plain children-only traversal
        // of `tree`, not via `findSuspenseFallback`. The fallback itself is
        // `null` (suppressed) when the snapshot renders, per FIX 1b.
        it('스냅샷 있으면 peek HIT이어도 Suspense 밖 persistent sibling으로 OverallSnapshotProse를 렌더하고 fallback은 suppress한다(중복 방지)', async () => {
            mockGetSeoSnapshotsStatic.mockResolvedValue([OVERALL_SNAPSHOT_ROW]);
            mockStatic.mockImplementation(async (key: readonly unknown[]) => {
                if (key[0] === NEWS_LIST_CACHE_KEY) return [] as never;
                return {
                    data: { headlineKo: 'peek 결과' },
                    plain: null,
                } as never;
            });

            const tree = await OverallPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            const prose = findElementByType(tree, OverallSnapshotProse);
            expect(prose).not.toBeNull();
            expect((prose?.props as { content: unknown }).content).toEqual(
                OVERALL_SNAPSHOT_ROW.content
            );
            expect(findSuspenseFallback(tree)).toBeNull();
        });

        it.each([
            ['쉬운 글과 함께 있으면 접는다', '저장된 쉬운 글', true],
            ['쉬운 글이 없으면 펼쳐 둔다', null, false],
        ])('아래 위젯에 뜰 저장된 분석이 %s', async (_label, plain, folded) => {
            mockGetSeoSnapshotsStatic.mockResolvedValue([OVERALL_SNAPSHOT_ROW]);
            mockStatic.mockImplementation(async (key: readonly unknown[]) => {
                if (key[0] === NEWS_LIST_CACHE_KEY) return [] as never;
                return { data: { headlineKo: 'peek 결과' }, plain } as never;
            });

            const tree = await OverallPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            const prose = findElementByType(tree, OverallSnapshotProse);
            expect(
                (prose?.props as { duplicatesLiveWidget: boolean })
                    .duplicatesLiveWidget
            ).toBe(folded);
        });

        it('스냅샷 없고 peek HIT이면 기존대로 OverallFactsSummary를 렌더한다(peek fallback 유지)', async () => {
            mockGetSeoSnapshotsStatic.mockResolvedValue([]);
            mockStatic.mockImplementation(async (key: readonly unknown[]) => {
                if (key[0] === NEWS_LIST_CACHE_KEY) return [] as never;
                return {
                    data: { headlineKo: 'peek 결과' },
                    plain: null,
                } as never;
            });

            const tree = await OverallPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });
            const fallback = findSuspenseFallback(tree);

            expect(
                findElementByType(fallback, OverallSnapshotProse)
            ).toBeNull();
            expect(
                findElementByType(fallback, OverallFactsSummary)
            ).not.toBeNull();
        });

        it('스냅샷 없고 peek MISS면 기존대로 OverallFactualFallback을 렌더한다(placeholder 최종 단계)', async () => {
            mockGetSeoSnapshotsStatic.mockResolvedValue([]);
            mockStatic.mockImplementation(async (key: readonly unknown[]) => {
                if (key[0] === NEWS_LIST_CACHE_KEY) return [] as never;
                return null as never;
            });

            const tree = await OverallPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });
            const fallback = findSuspenseFallback(tree);

            expect(
                findElementByType(fallback, OverallSnapshotProse)
            ).toBeNull();
            expect(findElementByType(fallback, OverallFactsSummary)).toBeNull();
            expect(
                findElementByType(fallback, OverallFactualFallback)
            ).not.toBeNull();
        });

        it('다른 탭(technical)의 스냅샷은 overall 슬롯에 쓰이지 않는다(peek fallback으로 내려간다)', async () => {
            mockGetSeoSnapshotsStatic.mockResolvedValue([
                {
                    symbol: 'AAPL',
                    tab: 'technical',
                    locale: 'ko',
                    content: { summary: '기술적 요약' },
                    model: 'deepseek-v4.1-flash',
                    generatedAt: new Date('2026-07-24'),
                },
            ]);
            mockStatic.mockImplementation(async (key: readonly unknown[]) => {
                if (key[0] === NEWS_LIST_CACHE_KEY) return [] as never;
                return {
                    data: { headlineKo: 'peek 결과' },
                    plain: null,
                } as never;
            });

            const tree = await OverallPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });
            const fallback = findSuspenseFallback(tree);

            expect(
                findElementByType(fallback, OverallSnapshotProse)
            ).toBeNull();
            expect(
                findElementByType(fallback, OverallFactsSummary)
            ).not.toBeNull();
        });

        it('getSeoSnapshotsStatic는 이 페이지의 revalidate 리터럴(43200)로 호출된다', async () => {
            mockGetSeoSnapshotsStatic.mockResolvedValue([]);
            mockStatic.mockImplementation(async (key: readonly unknown[]) => {
                if (key[0] === NEWS_LIST_CACHE_KEY) return [] as never;
                return null as never;
            });

            await OverallPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            expect(mockGetSeoSnapshotsStatic).toHaveBeenCalledWith(
                'AAPL',
                43200,
                'ko'
            );
        });
    });
});
