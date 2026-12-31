// spy → vi.mock → imports order (TESTING.md#TE-1).
const { mockGetSeoSnapshotsStatic } = vi.hoisted(() => ({
    mockGetSeoSnapshotsStatic: vi.fn(),
}));

vi.mock('@/entities/analysis/server/peekPastAnalysisStatic', () => ({
    peekPastAnalysisStatic: vi.fn().mockResolvedValue(null),
}));
vi.mock('@/entities/seo-snapshot/server/getSnapshotStatic', () => ({
    getSeoSnapshotsStatic: mockGetSeoSnapshotsStatic,
}));
vi.mock('@/views/symbol/SymbolPageClient', () => ({
    SymbolPageClient: () => null,
}));
vi.mock('@/shared/ui/JsonLd', () => ({ JsonLd: () => null }));
vi.mock('@/entities/analysis/lib/fallbackAnalysis', () => ({
    buildFallbackAnalysis: () => ({ summary: 'fallback' }),
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    // 상품 종류로 안내를 고르는 규칙은 실제 구현을 쓴다.
    instrumentNoticeOf: (
        await importOriginal<typeof import('@y0ngha/siglens-core')>()
    ).instrumentNoticeOf,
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
    peekAnalysisCache: vi.fn(),
    // FearGreedFactsSummary → fearGreedLabels reads POC_WINDOW_DEFAULT at
    // module scope whenever it lands in the import graph.
    POC_WINDOW_DEFAULT: 60,
    // getSeedBarsStatic이 부르는 toSeedBarsData(seedBars)가 지표 화이트리스트의 baseline으로 쓴다.
    EMPTY_INDICATOR_RESULT: { ma: {}, ema: {} },
    // quantizeBarsDataToLastClosed가 봉이 **있을 때만** 호출한다. 빈 배열은
    // `bars.length === 0`에서 단락되므로 이 목이 없던 동안에도 드러나지 않았지만,
    // 봉이 하나라도 있는 경로(콘텐츠 게이트 hasPriceData:true 검증)에서는 즉시
    // `is not a function`으로 터진다. 장 마감으로 고정해 quantize가 입력을 그대로
    // 통과시키게 한다 — 이 파일의 관심사는 세션 판정이 아니다.
    isRegularSessionOpen: vi.fn(() => false),
}));
vi.mock('@/shared/config/market', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/config/market')>()),
    DEFAULT_TIMEFRAME: '1Day',
}));
vi.mock('@/entities/ticker/lib/assetClassification', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/entities/ticker/lib/assetClassification')
    >()),
    buildAssetAboutNode: vi.fn().mockReturnValue(undefined),
    classifyAsset: vi.fn(() => 'stock'),
}));
// 헤더 증자·희석 배지 로더(DB·캐시) — 기본은 사건 없음.
vi.mock('@/entities/investor-flows/server/getRecentDilutionEvent', () => ({
    getRecentDilutionEvent: vi.fn(async () => null),
}));
vi.mock('@/entities/ticker/lib/ticker', () => ({
    pickAssetName: (info: { name: string; koreanName?: string }) =>
        info.koreanName ?? info.name,
    buildDisplayName: vi.fn().mockReturnValue('Apple Inc.'),
    // 차트 h1의 이름 조각(`resolveHeaderDisplayName`)이 쓴다.
    shouldShowEnglishName: () => true,
}));
vi.mock('@/entities/ticker/server/getAssetInfoResilient', () => ({
    getAssetInfoResilient: vi.fn(),
}));
vi.mock(
    '@/entities/symbol-indexability/lib/evaluateSymbolIndexability',
    () => ({
        evaluateSymbolIndexability: vi.fn(() => ({
            indexable: true,
            reason: 'popular',
        })),
    })
);
// `indicators`는 BarsData의 필수 필드다 — 비워 두면 seed 축소(getSeedBarsStatic)가
// undefined를 읽는다. 실제 shape에 맞춰 빈 지표를 함께 준다.
// 빈 봉은 `getBarsStatic`이 `EmptyBarsError`로 던져(캐시에 넣지 않으려고) 호출부가 degrade로 읽는다 —
// 정상 경로 픽스처는 봉이 하나 이상 있어야 한다.
vi.mock('@/entities/bars/server/loadBarsData', () => ({
    loadBarsData: vi.fn().mockResolvedValue({
        bars: [
            { time: 1, open: 1, high: 2, low: 0.5, close: 1.5, volume: 100 },
            { time: 2, open: 1.5, high: 2.5, low: 1, close: 2, volume: 120 },
        ],
        indicators: {
            ma: {},
            ema: {},
            rsi: [50],
            macd: [{ macd: 1, signal: 1, histogram: 1 }],
            buySellVolume: [],
        },
    }),
}));
// page.tsx calls sessionSpecFor(marketProfile) before quantize — stub it out so the
// core-level constants (US_EQUITY_SESSION) are not required in the partial core mock above.
vi.mock('@/shared/api/market/sessionSpecFor', () => ({
    sessionSpecFor: vi.fn(() => ({})),
}));
vi.mock('@/entities/skill/api', () => ({
    countSkillFiles: vi.fn().mockResolvedValue({
        indicators: 13,
        candlesticks: 30,
        patterns: 5,
        strategies: 4,
        supportResistance: 3,
    }),
}));
vi.mock('@/shared/config/queryConfig', () => ({
    QUERY_KEYS: {
        assetInfo: (s: string) => ['assetInfo', s],
        bars: (s: string, t: string) => ['bars', s, t],
    },
    QUERY_STALE_TIME_MS: 5000,
}));
vi.mock('@/shared/lib/seo', async importOriginal => ({
    // 실제 seo 모듈을 스프레드해 NOINDEX_SYMBOL_METADATA 같은 정적 export를 그대로
    // 가져온다(상수 인라인 복제 → drift 방지). 빌더만 아래에서 결정적으로 오버라이드한다.
    ...(await importOriginal<typeof import('@/shared/lib/seo')>()),
    buildWebPageJsonLd: () => ({}),
    buildBreadcrumbJsonLd: vi.fn().mockReturnValue({}),
    SITE_URL: 'https://siglens.io',
}));
vi.mock('@/shared/lib/seoSymbol', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/lib/seoSymbol')>()),
    buildSymbolSeoContent: vi.fn().mockReturnValue({
        title: 'AAPL 차트',
        fullTitle: 'AAPL 차트 | SIGLENS',
        description: 'desc',
        url: 'https://siglens.io/AAPL',
        keywords: ['AAPL'],
    }),
    // page.tsx delegates SEO content selection to resolveSymbolSeoContent, so
    // the mock must cover it directly (the real helper calls buildSymbolSeoContent
    // at module-scope, bypassing the mock above when spread via importOriginal).
    resolveSymbolSeoContent: vi.fn().mockReturnValue({
        title: 'AAPL 차트',
        fullTitle: 'AAPL 차트 | SIGLENS',
        description: 'desc',
        url: 'https://siglens.io/AAPL',
        keywords: ['AAPL'],
    }),
}));
vi.mock('@tanstack/react-query', () => ({
    dehydrate: vi.fn().mockReturnValue({}),
    HydrationBoundary: () => null,
    // 클래스로 모킹한다: page.tsx가 `new QueryClient(...)`로 생성하므로
    // 화살표 함수 구현(vi.fn().mockImplementation(() => ...))은 생성자로 쓸 수 없다.
    QueryClient: class {
        setQueryData = vi.fn();
        prefetchQuery = vi.fn();
    },
}));
vi.mock('next/navigation', () => ({
    notFound: vi.fn(),
}));

import {
    DEEPSEEK_V4_1_FLASH_MODEL,
    peekAnalysisCache,
    isRegularSessionOpen,
} from '@y0ngha/siglens-core';
import { notFound } from 'next/navigation';
import { isValidElement, type ReactNode } from 'react';
import type { MockedFunction } from 'vitest';
import { findElementByType } from '@/__tests__/utils/findElementByType';
import {
    generateMetadata,
    default as SymbolPage,
} from '@/app/[locale]/[symbol]/page';
import { peekPastAnalysisStatic } from '@/entities/analysis/server/peekPastAnalysisStatic';
import { loadBarsData } from '@/entities/bars/server/loadBarsData';
import { evaluateSymbolIndexability } from '@/entities/symbol-indexability/lib/evaluateSymbolIndexability';
import { getAssetInfoResilient } from '@/entities/ticker/server/getAssetInfoResilient';
import { RelatedSymbols } from '@/views/symbol/RelatedSymbols';
import { SymbolPageClient } from '@/views/symbol/SymbolPageClient';

const mockGetAssetInfoResilient = getAssetInfoResilient as MockedFunction<
    typeof getAssetInfoResilient
>;
const mockPeekAnalysisCache = peekAnalysisCache as MockedFunction<
    typeof peekAnalysisCache
>;
const mockEvaluateSymbolIndexability =
    evaluateSymbolIndexability as MockedFunction<
        typeof evaluateSymbolIndexability
    >;
// 콘텐츠 게이트(hasPriceData) 배선 검증용 — page.tsx는 getQuantizedBarsStatic을
// 거치지만 그 안쪽이 결국 이 액션을 부른다.
const mockGetBarsAction = loadBarsData as MockedFunction<typeof loadBarsData>;
// 위 `vi.mock('loadBarsData')` 기본 픽스처의 사본 — 케이스가 바꾼 뒤 되돌릴 때 쓴다.
const DEFAULT_BARS = {
    bars: [
        { time: 1, open: 1, high: 2, low: 0.5, close: 1.5, volume: 100 },
        { time: 2, open: 1.5, high: 2.5, low: 1, close: 2, volume: 120 },
    ],
    indicators: {
        ma: {},
        ema: {},
        rsi: [50],
        macd: [{ macd: 1, signal: 1, histogram: 1 }],
        buySellVolume: [],
    },
};

interface ClientSeedProps {
    initialAnalysis: unknown;
    initialAnalysisFailed: unknown;
    hasCachedSeed: unknown;
    isPastSeed: unknown;
    initialLockedInfoDepth: unknown;
    seedHasFormingBarTrimmed: unknown;
    hasBarsSeed: unknown;
}

describe('Symbol page', () => {
    describe('generateMetadata', () => {
        beforeEach(() => {
            vi.clearAllMocks();
            // getBlockedSymbolMetadata reads snapshots only on the degraded path
            // (symbolIndexabilityMetadata.ts) — default to no-snapshot so degraded
            // cases here don't spuriously flip to indexable via hasSnapshot.
            mockGetSeoSnapshotsStatic.mockResolvedValue([]);
            mockEvaluateSymbolIndexability.mockImplementation(
                ({ assetInfo, degraded }) => {
                    if (degraded) {
                        return { indexable: false, reason: 'degraded' };
                    }
                    if (assetInfo === null) {
                        return { indexable: false, reason: 'asset-missing' };
                    }
                    return { indexable: true, reason: 'popular' };
                }
            );
        });

        it('형식이 잘못된 ticker는 notFound()를 부른다 — 404에 홈 상속 메타가 얹히지 않는다', async () => {
            // `notFound`가 이 파일에선 던지지 않는 목이라 이후 흐름은 의미가 없다 — 호출만 본다.
            await generateMetadata({
                params: Promise.resolve({ locale: 'ko', symbol: '!!!invalid' }),
            }).catch(() => undefined);

            expect(vi.mocked(notFound)).toHaveBeenCalled();
        });

        it('returns metadata with title for valid ticker', async () => {
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: {
                    symbol: 'AAPL',
                    name: 'Apple Inc.',
                    koreanName: '애플',
                    fmpSymbol: 'AAPL',
                },
                degraded: false,
            } as never);

            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            // symbolMetadataFromSeo가 title을 { absolute }로 감싸 루트 레이아웃의
            // title.template("%s | SIGLENS" 자동 접미사)을 무시한다(Task 6).
            expect(metadata.title).toEqual({ absolute: 'AAPL 차트' });
        });

        // 2026-12-17: technical 프리웜 중단 — 차트 탭은 스냅샷을 읽지 않으므로 남은 옛 행이 있어도
        // description은 템플릿 그대로다(낡은 가격 서사가 검색 결과에 실리지 않는다).
        it('ignores a leftover technical snapshot and keeps the templated description', async () => {
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: {
                    symbol: 'AAPL',
                    name: 'Apple Inc.',
                    koreanName: '애플',
                    fmpSymbol: 'AAPL',
                },
                degraded: false,
            } as never);
            mockGetSeoSnapshotsStatic.mockResolvedValue([
                {
                    symbol: 'AAPL',
                    tab: 'technical',
                    locale: 'ko',
                    content: {
                        summary: 'AAPL은 200일선 위에서 상승 추세입니다.',
                    },
                    model: 'deepseek-v4.1-flash',
                    generatedAt: new Date(),
                    updatedAt: new Date(),
                },
            ]);

            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            expect(metadata.description).not.toContain('200일선');
            expect(mockGetSeoSnapshotsStatic).not.toHaveBeenCalled();
            const og = metadata.openGraph as Record<string, unknown>;
            expect(og.description).toBe(metadata.description);
        });

        it('falls back to the templated description when no technical snapshot exists', async () => {
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: {
                    symbol: 'AAPL',
                    name: 'Apple Inc.',
                    koreanName: '애플',
                    fmpSymbol: 'AAPL',
                },
                degraded: false,
            } as never);
            mockGetSeoSnapshotsStatic.mockResolvedValue([]);

            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            expect(metadata.description).toBe('desc');
        });

        it('canonical excludes tf — ISR page uses clean canonical regardless of query params', async () => {
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: {
                    symbol: 'AAPL',
                    name: 'Apple Inc.',
                    koreanName: '애플',
                    fmpSymbol: 'AAPL',
                },
                degraded: false,
            } as never);

            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            // ISR 페이지: searchParams 없이 렌더되므로 canonical은 clean URL
            expect(metadata.robots).toBeUndefined();
            expect(metadata.alternates?.canonical).toBe(
                'https://siglens.io/AAPL'
            );
        });

        it('does not add noindex when no tf param', async () => {
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: {
                    symbol: 'AAPL',
                    name: 'Apple Inc.',
                    koreanName: '애플',
                    fmpSymbol: 'AAPL',
                },
                degraded: false,
            } as never);

            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            expect(metadata.robots).toBeUndefined();
        });

        it('returns noindex when getAssetInfoResilient degrades on infra failure', async () => {
            // 인프라 실패 시 fallback의 종목 실재 여부가 불명하므로 검색 노출을 막는다.
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: { symbol: 'AAPL', name: 'AAPL' },
                degraded: true,
            } as never);

            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            expect(metadata.robots).toEqual({ index: false, follow: true });
        });

        it('gate blocked unapproved longtail returns noindex', async () => {
            const assetInfo = {
                symbol: '0NEUSD',
                name: 'Stone USD',
            };
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo,
                degraded: false,
            } as never);
            mockEvaluateSymbolIndexability.mockReturnValueOnce({
                indexable: false,
                reason: 'longtail-default-blocked',
            });

            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'ko', symbol: '0NEUSD' }),
            });

            expect(metadata.robots).toEqual({ index: false, follow: true });
            expect(mockEvaluateSymbolIndexability).toHaveBeenCalledWith({
                symbol: '0NEUSD',
                assetInfo,
                degraded: false,
                hasSnapshot: undefined,
                // 이 파일의 bars 모킹은 2봉을 돌려주므로(빈 봉은 `getBarsStatic`이 던져 degrade가
                // 된다) 콘텐츠 게이트가 true를 본다.
                hasPriceData: true,
                // 큐레이션 밖 롱테일은 산문 판정용 스냅샷 읽기를 하지 않는다.
                prose: undefined,
                // 로케일도 판정 입력이다 — 본문이 아직 한국어로만 생성되는
                // 로케일은 색인에서 뺀다(`locale-not-ready` 게이트).
                locale: 'ko',
            });
        });

        /**
         * 콘텐츠 게이트 배선 — 봉 유무가 실제로 평가기까지 전달돼야 한다.
         * 게이트 자체의 판정 로직은 `evaluateSymbolIndexability.test.ts`가 다룬다.
         */
        it('봉이 있으면 hasPriceData: true를 게이트에 넘긴다', async () => {
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: { symbol: 'HASBARS', name: 'Has Bars' },
                degraded: false,
            } as never);
            // 2봉 — `buildTechnicalFacts`가 등락률을 내려면 직전 봉이 필요하다.
            mockGetBarsAction.mockResolvedValueOnce({
                bars: [
                    { time: 1, open: 1, high: 1, low: 1, close: 1, volume: 1 },
                    { time: 2, open: 1, high: 2, low: 1, close: 2, volume: 1 },
                ],
                indicators: { ma: {}, ema: {}, rsi: [], macd: [] },
            } as never);

            await generateMetadata({
                params: Promise.resolve({ locale: 'ko', symbol: 'hasbars' }),
            });

            expect(mockEvaluateSymbolIndexability).toHaveBeenCalledWith(
                expect.objectContaining({ hasPriceData: true })
            );
        });

        /**
         * 게이트 술어는 본문과 **같아야** 한다. `bars.length > 0`으로 두었을 때
         * CTK(상장폐지, 봉 1개)가 프로덕션에서 새어 나갔다 — `buildTechnicalFacts`는
         * 등락률 분모로 직전 봉이 필요해 2개 미만이면 null을 반환하고, 그러면 본문의
         * 지표 요약 블록이 통째로 렌더되지 않아 페이지가 껍데기가 된다.
         */
        it('봉이 1개뿐이면 hasPriceData: false — 본문 지표 블록이 렌더되지 않는 조건과 일치', async () => {
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: { symbol: 'ONEBAR', name: 'One Bar' },
                degraded: false,
            } as never);
            mockGetBarsAction.mockResolvedValueOnce({
                bars: [
                    { time: 1, open: 1, high: 1, low: 1, close: 1, volume: 1 },
                ],
                indicators: { ma: {}, ema: {} },
            } as never);

            await generateMetadata({
                params: Promise.resolve({ locale: 'ko', symbol: 'onebar' }),
            });

            expect(mockEvaluateSymbolIndexability).toHaveBeenCalledWith(
                expect.objectContaining({ hasPriceData: false })
            );
        });

        /**
         * 인프라 장애(=조회 throw)를 `false`로 매핑하면 FMP 장애 한 번이 전 종목
         * 색인 해제로 번진다. 실패는 `undefined`(판단 보류)여야 한다.
         */
        it('봉 조회가 실패하면 hasPriceData를 undefined로 남긴다 (장애 ≠ 콘텐츠 없음)', async () => {
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: { symbol: 'NOBARS', name: 'No Bars' },
                degraded: false,
            } as never);
            mockGetBarsAction.mockRejectedValueOnce(new Error('FMP down'));

            await generateMetadata({
                params: Promise.resolve({ locale: 'ko', symbol: 'nobars' }),
            });

            expect(mockEvaluateSymbolIndexability).toHaveBeenCalledWith(
                expect.objectContaining({ hasPriceData: undefined })
            );
        });

        it('gate allowed curated crypto keeps metadata indexable', async () => {
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: {
                    symbol: 'BTCUSD',
                    name: 'Bitcoin USD',
                    fmpSymbol: 'BTCUSD',
                },
                degraded: false,
            } as never);

            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'ko', symbol: 'BTCUSD' }),
            });

            expect(metadata.robots).toBeUndefined();
        });
    });

    describe('SymbolPage (narrative seed)', () => {
        beforeEach(() => {
            // vi.clearAllMocks()를 쓰지 않는 이유: QueryClient 등 mockImplementation
            // 으로 구성한 모듈 모킹의 구현까지 지워져 생성자 모킹이 깨진다. 이 블록이
            // 의존하는 두 mock만 선택적으로 초기화한다.
            mockGetAssetInfoResilient.mockReset();
            mockPeekAnalysisCache.mockReset();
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

        async function getClientProps(): Promise<ClientSeedProps> {
            const tree = await SymbolPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });
            const client = findElementByType(tree, SymbolPageClient);
            if (client === null) {
                throw new Error('SymbolPageClient not found in tree');
            }
            return client.props as ClientSeedProps;
        }

        /**
         * 서버가 넘기는 값은 **생성 시점에 정규장이 열려 있었는가**(세션 기준)다 — quantize가 실제로
         * 봉을 뗐는지가 아니다. 장중에 만든 ISR HTML을 장 마감 뒤에 열면 seed에 그날 봉이 없을 수 있고
         * 분석 작도는 그 봉을 참조하므로(`chart-overlays` e2e가 이 경로를 지킨다) 클라이언트가 입력 없이
         * 라이브 봉을 받아야 한다. 오늘 봉이 아직 없어 quantize가 아무것도 안 떼는 장중에도 참이다.
         */
        describe('seedHasFormingBarTrimmed (세션 기준)', () => {
            const NOW = new Date('2026-10-06T03:00:00.000Z');
            const barAt = (iso: string, close: number) => ({
                time: Date.parse(`${iso}T00:00:00Z`) / 1000,
                open: close,
                high: close,
                low: close,
                close,
                volume: 1,
            });
            const dataOf = (...bars: ReturnType<typeof barAt>[]) => ({
                bars,
                indicators: {
                    ma: {},
                    ema: {},
                    rsi: [],
                    macd: [],
                    buySellVolume: [],
                },
            });

            beforeEach(() => {
                vi.useFakeTimers({ toFake: ['Date'] });
                vi.setSystemTime(NOW);
                mockPeekAnalysisCache.mockResolvedValue(null as never);
            });
            afterEach(() => {
                vi.useRealTimers();
                vi.mocked(isRegularSessionOpen).mockReturnValue(false);
                mockGetBarsAction.mockResolvedValue(DEFAULT_BARS as never);
            });

            it.each([
                [
                    '정규장 중 + 오늘 봉이 있어 quantize가 뗐다',
                    true,
                    ['2026-10-05', '2026-10-06'],
                    true,
                ],
                [
                    '정규장 중 + 오늘 봉이 아직 없어 quantize가 안 뗐다',
                    true,
                    ['2026-10-02', '2026-10-05'],
                    true,
                ],
                [
                    '장 마감 + 오늘 봉이 있어도',
                    false,
                    ['2026-10-05', '2026-10-06'],
                    false,
                ],
                [
                    '장 마감 + 오늘 봉 없음',
                    false,
                    ['2026-10-02', '2026-10-05'],
                    false,
                ],
            ])(
                '%s → seedHasFormingBarTrimmed=%s',
                async (_label, open, dates, expected) => {
                    vi.mocked(isRegularSessionOpen).mockReturnValue(open);
                    mockGetBarsAction.mockResolvedValue(
                        dataOf(...dates.map((d, i) => barAt(d, i + 1))) as never
                    );
                    const props = await getClientProps();
                    expect(props.seedHasFormingBarTrimmed).toBe(expected);
                }
            );
        });

        /**
         * 차트는 이제 서버에서 렌더된다 — seed 없이 SSR하면 서버 렌더가 봉 Server Action을
         * 부른다. 그래서 seed를 실제로 넣었는지를 클라이언트에 알린다(`hasBarsSeed`).
         */
        describe('hasBarsSeed', () => {
            beforeEach(() => {
                mockPeekAnalysisCache.mockResolvedValue(null);
            });

            it('봉 seed를 넣었으면 true', async () => {
                mockGetBarsAction.mockResolvedValue(DEFAULT_BARS as never);
                expect((await getClientProps()).hasBarsSeed).toBe(true);
            });

            it('봉 조회가 실패해 seed를 못 넣었으면 false', async () => {
                mockGetBarsAction.mockRejectedValue(new Error('FMP down'));
                try {
                    expect((await getClientProps()).hasBarsSeed).toBe(false);
                } finally {
                    mockGetBarsAction.mockResolvedValue(DEFAULT_BARS as never);
                }
            });
        });

        it('peek HIT 시 캐시된 분석을 initialAnalysis로 전달한다', async () => {
            const cached = { result: { summary: 'cached analysis' } };
            mockPeekAnalysisCache.mockResolvedValue(cached as never);

            const props = await getClientProps();

            expect(mockPeekAnalysisCache).toHaveBeenCalledWith(
                'AAPL',
                '1Day',
                'AAPL',
                DEEPSEEK_V4_1_FLASH_MODEL,
                false,
                'free',
                undefined,
                undefined,
                'ko',
                // writer의 비교 지수와 같은 심볼 — core 캐시 키(`:bm=`).
                { benchmarkSymbol: 'SPY', instrumentKind: 'stock' }
            );
            expect(props.initialAnalysis).toMatchObject(cached.result);
        });

        it('peek MISS(null) 시 FALLBACK_ANALYSIS를 전달한다', async () => {
            mockPeekAnalysisCache.mockResolvedValue(null);

            const props = await getClientProps();

            expect(props.initialAnalysis).toMatchObject({
                summary: 'fallback',
            });
        });

        it('peek가 throw해도 크래시 없이 FALLBACK_ANALYSIS로 degrade한다', async () => {
            mockPeekAnalysisCache.mockRejectedValue(new Error('redis down'));

            const props = await getClientProps();

            expect(props.initialAnalysis).toMatchObject({
                summary: 'fallback',
            });
        });

        it('peek은 bars 조회를 기다리지 않고 동시에 시작한다 (cold render TTFB)', async () => {
            // bars를 붙잡아 두고, 그동안 peek이 이미 호출됐는지 본다. 직렬이던 예전
            // 구현(bars → seed → peek)이면 bars가 풀리기 전에는 peek이 호출되지 않는다.
            let releaseBars: (value: {
                bars: never[];
                indicators: { ma: object; ema: object };
            }) => void = () => {};
            mockGetBarsAction.mockImplementationOnce(
                () =>
                    new Promise(resolve => {
                        releaseBars = resolve;
                    }) as never
            );
            mockPeekAnalysisCache.mockResolvedValue(null);

            const pending = getClientProps();

            await vi.waitFor(() =>
                expect(mockPeekAnalysisCache).toHaveBeenCalled()
            );
            releaseBars({ bars: [], indicators: { ma: {}, ema: {} } });
            const props = await pending;

            expect(props.initialAnalysis).toMatchObject({
                summary: 'fallback',
            });
        });

        it('peek 모델 상수(DEEPSEEK_V4_1_FLASH_MODEL)가 SEO pre-warm 스냅샷 저장 모델과 동일 참조다 (spec §7 5축 캐시 키 정합)', async () => {
            // harvest.ts는 이 상수를 PREWARM_MODEL_ID = DEEPSEEK_V4_1_FLASH_MODEL로 스냅샷
            // content.model에 저장한다. peek이 다른 모델 상수로 조회하면 스냅샷이 가리키는
            // 캐시 엔트리와 어긋나 5축 정합이 깨진다 — 여기선 페이지가 peek을 호출할 때 쓰는
            // modelId 인자가 core에서 import한 그 상수(mock 모듈에서도 동일 참조)임을 고정한다.
            mockPeekAnalysisCache.mockResolvedValue(null);

            await getClientProps();

            expect(mockPeekAnalysisCache).toHaveBeenCalledWith(
                'AAPL',
                '1Day',
                'AAPL',
                DEEPSEEK_V4_1_FLASH_MODEL,
                false,
                'free',
                undefined,
                undefined,
                'ko',
                // writer의 비교 지수와 같은 심볼 — core 캐시 키(`:bm=`).
                { benchmarkSymbol: 'SPY', instrumentKind: 'stock' }
            );
        });

        it('seed 여부와 무관하게 initialAnalysisFailed=true를 유지한다 (순수 additive)', async () => {
            mockPeekAnalysisCache.mockResolvedValue({
                result: { summary: 'cached analysis' },
            } as never);

            const props = await getClientProps();

            expect(props.initialAnalysisFailed).toBe(true);
        });

        it('peek MISS 시에도 initialAnalysisFailed=true를 유지한다', async () => {
            mockPeekAnalysisCache.mockResolvedValue(null);

            const props = await getClientProps();

            expect(props.initialAnalysisFailed).toBe(true);
        });

        // 진짜 캐시 HIT이면 클라가 진행 화면 없이 seed를 결과로 보인다(`useAnalysis`의 `hasCachedSeed`).
        it('peek HIT이면 hasCachedSeed=true를 넘긴다', async () => {
            mockPeekAnalysisCache.mockResolvedValue({
                result: { summary: 'cached analysis' },
            } as never);

            const props = await getClientProps();

            expect(props.hasCachedSeed).toBe(true);
        });

        it('peek MISS(폴백 seed)면 hasCachedSeed=false를 넘긴다', async () => {
            mockPeekAnalysisCache.mockResolvedValue(null);

            const props = await getClientProps();

            expect(props.hasCachedSeed).toBe(false);
        });

        it('peek MISS여도 지난 분석이 있으면 그것을 seed로 쓰고 hasCachedSeed=true를 넘긴다', async () => {
            mockPeekAnalysisCache.mockResolvedValue(null);
            vi.mocked(peekPastAnalysisStatic).mockResolvedValueOnce({
                result: { summary: 'past analysis' },
                lockedInfoDepth: ['partial_detail'],
            } as never);

            const props = await getClientProps();

            expect(props.hasCachedSeed).toBe(true);
            expect(props.isPastSeed).toBe(true);
            expect(props.initialAnalysis).toMatchObject({
                summary: 'past analysis',
            });
            expect(props.initialLockedInfoDepth).toEqual(['partial_detail']);
        });

        it('peek HIT이면 지난 분석을 읽지 않는다', async () => {
            vi.mocked(peekPastAnalysisStatic).mockClear();
            mockPeekAnalysisCache.mockResolvedValue({
                result: { summary: 'cached analysis' },
            } as never);

            const props = await getClientProps();

            expect(props.isPastSeed).toBe(false);
            expect(peekPastAnalysisStatic).not.toHaveBeenCalled();
        });

        it('peek HIT의 lockedInfoDepth를 initialLockedInfoDepth로 그대로 전달한다', async () => {
            mockPeekAnalysisCache.mockResolvedValue({
                result: { summary: 'cached analysis' },
                lockedInfoDepth: ['partial_detail', 'full_detail'],
            } as never);

            const props = await getClientProps();

            expect(props.initialLockedInfoDepth).toEqual([
                'partial_detail',
                'full_detail',
            ]);
        });

        it('peek MISS(null) 시 initialLockedInfoDepth는 빈 배열로 기본값 처리된다', async () => {
            mockPeekAnalysisCache.mockResolvedValue(null);

            const props = await getClientProps();

            expect(props.initialLockedInfoDepth).toEqual([]);
        });

        it('does not render chart FAQ JSON-LD', async () => {
            mockPeekAnalysisCache.mockResolvedValue(null);

            const tree = await SymbolPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });
            const serialized = JSON.stringify(tree);

            expect(serialized).not.toContain('FAQPage');
        });

        // 2026-12-17: technical 프리웜을 멈춰 차트 페이지는 스냅샷 산문 섹션을 그리지 않는다
        // (렌더러 `TechnicalSnapshotProse` 삭제) — 낡은 가격 서사가 다시 노출되지 않게 고정한다.
        it('does not read snapshots on the chart page', async () => {
            mockPeekAnalysisCache.mockResolvedValue(null);

            await SymbolPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            expect(mockGetSeoSnapshotsStatic).not.toHaveBeenCalled();
        });

        /**
         * 칩은 이제 **레이아웃**이 jail 밖에서 렌더한다(`[symbol]/layout.tsx`).
         * 예전에 이 `<main>`이 차트 라우트에서 자체 `overflow-y-auto` 스크롤
         * 컨테이너였을 때, 여기 두면 칩이 중첩 스크롤러 안쪽에 깔려 사용자가
         * 페이지를 내려 푸터를 봐도 도달하지 못했다 — DOM에는 있어 크롤러는 보지만
         * 사람은 못 보는 상태(2026-08-25 사용자 제보로 발견). 중첩 스크롤러는
         * 걷어냈지만 위치 계약은 그대로 유지한다.
         *
         * 되돌아오는 회귀를 막는다. 위치 계약은 layout.test.tsx가 고정한다.
         */
        it('RelatedSymbols를 <main> 안에 두지 않는다 (중첩 스크롤러에 묻힘)', async () => {
            mockPeekAnalysisCache.mockResolvedValue(null);

            const tree = await SymbolPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            const main = findElementByType(tree, 'main');
            if (main === null) throw new Error('<main> not found in tree');
            const mainChildren = (main.props as { children: unknown }).children;
            if (!Array.isArray(mainChildren)) {
                throw new Error('<main> children is not an array');
            }
            expect(
                mainChildren.some(
                    child =>
                        (child as { type?: unknown } | null)?.type ===
                        RelatedSymbols
                )
            ).toBe(false);
        });

        // <main>은 더 이상 스크롤 컨테이너가 아니다. 예전에는
        // jail이 첫 뷰포트에 고정돼 있어 main이 자기 overflow-y-auto로 아래
        // 콘텐츠를 노출해야 했는데, 그 결과 데스크톱 스크롤바가 셋이 됐다
        // (main · AI 패널 · body — 사용자 제보, v0.79.0). jail이 growable min-h로
        // 바뀌어(SymbolLayoutClient) 이 중첩 스크롤러가 불필요해졌다. (AI 패널은
        // 다시 자체 스크롤하지만 그건 ChartContent 안쪽 계약이다 — 아래 주석 참고.)
        it('<main>을 스크롤 컨테이너로 만들지 않는다', async () => {
            mockPeekAnalysisCache.mockResolvedValue(null);

            const tree = await SymbolPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            const main = findElementByType(tree, 'main');
            if (main === null) throw new Error('<main> not found in tree');

            const className = (main.props as { className: string }).className;
            expect(className).not.toContain('overflow-y-auto');
            expect(className).not.toContain('overflow-hidden');
        });

        // 위 단언은 <main> 한 단만 본다. 스크롤 컨테이너는 그 아래 어느 단에
        // 다시 생겨도 같은 증상(중첩 스크롤바)을 만들므로, 서버가 그리는 트리
        // 전체를 훑는다 — Suspense `fallback` prop 안쪽까지 포함해서.
        // ChartContent 아래(클라이언트 서브트리)는 불변성이 다르다 — 데스크톱 AI
        // 패널(aside)이 유일하게 허용된 내부 스크롤러이고, ChartContent.test.tsx가
        // 렌더된 DOM에서 "스크롤러는 aside 하나뿐"을 확인한다.
        it('차트 라우트 트리 어디에도 overflow-y-auto가 없다', async () => {
            mockPeekAnalysisCache.mockResolvedValue(null);

            const tree = await SymbolPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            const collectClassNames = (node: ReactNode): string[] => {
                if (Array.isArray(node)) return node.flatMap(collectClassNames);
                if (!isValidElement(node)) return [];
                const props = node.props as {
                    className?: unknown;
                    children?: ReactNode;
                    fallback?: ReactNode;
                };
                return [
                    ...(typeof props.className === 'string'
                        ? [props.className]
                        : []),
                    ...collectClassNames(props.children),
                    ...collectClassNames(props.fallback),
                ];
            };

            expect(
                collectClassNames(tree).filter(c =>
                    c.includes('overflow-y-auto')
                )
            ).toEqual([]);
        });

        // The page fixes no height at any width: on mobile the whole tab is one scrolling page, and the chart row
        // reserves its own min height (`SymbolPageClient`).
        it('leaves the chart wrapper at its natural height', async () => {
            mockPeekAnalysisCache.mockResolvedValue(null);

            const tree = await SymbolPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });

            const html = JSON.stringify(tree);
            expect(html).toContain('"className":"flex shrink-0 flex-col"');
            expect(html).not.toContain('h-[calc(var(--symbol-chart-h)');
        });

        it('does not render hidden keyword stuffing copy', async () => {
            mockPeekAnalysisCache.mockResolvedValue(null);

            const tree = await SymbolPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'aapl' }),
            });
            const serialized = JSON.stringify(tree);

            expect(serialized).not.toContain('도지나 해머');
            expect(serialized).not.toContain('볼린저밴드');
            expect(serialized).not.toContain('보조지표 13종');
        });
    });

    describe('SymbolPage — notFound gate (degraded path)', () => {
        const mockNotFound = notFound as MockedFunction<typeof notFound>;

        beforeEach(() => {
            // Reset all mocks so prior test state (e.g. peekAnalysisCache calls
            // from the narrative-seed suite) does not pollute these assertions.
            vi.clearAllMocks();
            // Restore stable defaults cleared by vi.clearAllMocks().
            mockPeekAnalysisCache.mockResolvedValue(null);
            mockGetSeoSnapshotsStatic.mockResolvedValue([]);
        });

        it('branch-taken: degraded + non-US ticker shape calls notFound()', async () => {
            // 1INCHUSD starts with a digit → fails VALID_TICKER_RE (^[A-Z]…)
            // and represents a crypto symbol that cannot be resolved when both
            // crypto_assets DB and FMP are down simultaneously.
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: { symbol: '1INCHUSD', name: '1inch' },
                degraded: true,
            } as never);

            await SymbolPage({
                params: Promise.resolve({ locale: 'ko', symbol: '1INCHUSD' }),
            });

            expect(mockNotFound).toHaveBeenCalled();
        });

        it('branch-not-taken: degraded + valid US ticker shape does NOT call notFound() for the degraded gate', async () => {
            // AAPL passes VALID_TICKER_RE: a US equity that is temporarily
            // degraded due to FMP downtime should continue to render (with
            // the existing noindex metadata guard), not 404.
            mockGetAssetInfoResilient.mockResolvedValue({
                assetInfo: {
                    symbol: 'AAPL',
                    name: 'Apple Inc.',
                    fmpSymbol: 'AAPL',
                },
                degraded: true,
            } as never);

            await SymbolPage({
                params: Promise.resolve({ locale: 'ko', symbol: 'AAPL' }),
            });

            expect(mockNotFound).not.toHaveBeenCalled();
        });
    });
});
