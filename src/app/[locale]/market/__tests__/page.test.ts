// Mock all server/client dependencies before any imports

vi.mock('@tanstack/react-query', () => ({
    dehydrate: vi.fn(() => ({})),
    HydrationBoundary: () => null,
    QueryClient: MockQueryClientClass,
}));

vi.mock('@/widgets/dashboard/MarketSummaryPanel', () => ({
    MarketSummaryPanel: () => null,
}));
vi.mock('@/widgets/dashboard/MarketSummaryPanelSkeleton', () => ({
    MarketSummaryPanelSkeleton: () => null,
}));
vi.mock('@/widgets/dashboard/SectorFactsSummary', () => ({
    SectorFactsSummary: () => null,
}));
vi.mock('@/widgets/dashboard/SectorSignalPanel', () => ({
    SectorSignalPanel: () => null,
}));
vi.mock('@/widgets/dashboard/SectorSignalPanelSkeleton', () => ({
    SectorSignalPanelSkeleton: () => null,
}));
vi.mock('@/widgets/dashboard/SignalTypeGuide', () => ({
    SignalTypeGuide: () => null,
}));

vi.mock('@/entities/market-summary/api/marketSummaryStaticCache', () => ({
    getMarketSummaryStatic: (...args: unknown[]) =>
        mockGetMarketSummaryStatic(...args),
}));

vi.mock('@/entities/market-summary/api/briefingStaticCache', () => ({
    peekBriefingStatic: (...args: unknown[]) => mockPeekBriefingStatic(...args),
}));

vi.mock('@/entities/sector-signal/api/sectorSignalsStaticCache', () => ({
    getSectorSignalsStatic: (...args: unknown[]) =>
        mockGetSectorSignalsStatic(...args),
}));

vi.mock('@/shared/config/dashboard-tickers', () => ({
    DEFAULT_DASHBOARD_TIMEFRAME: '1Day',
    // `dashboardScope`가 이 모듈에서 US 설정을 조립하므로 목이 전부를 덮어야 한다.
    // 하나라도 빠지면 scope 생성 단계에서 터진다.
    MARKET_INDICES: [
        {
            symbol: 'GSPC',
            fmpSymbol: '^GSPC',
            displayName: 'S&P 500',
            koreanName: '미국 대형주 500',
        },
    ],
    SECTOR_ETFS: [
        { symbol: 'XLK', koreanName: 'AI 반도체', sectorName: 'Technology' },
    ],
    SECTOR_GROUPS: [{ label: '성장', symbols: ['XLK'] }],
    SECTOR_STOCKS: [
        { symbol: 'AAPL', koreanName: '애플', sectorSymbol: 'XLK' },
    ],
    // 실제 설정과 같은 모양 — 스캐너 탭 목록에는 ETF가 없는 가상 테마가 더 붙는다.
    // 목에서 이걸 빼면 "ItemList가 sectorEtfs만 싣는다" 단언이 판별력을 잃는다.
    SIGNAL_SECTORS: [
        { symbol: 'XLK', koreanName: 'AI 반도체', sectorName: 'Technology' },
        { symbol: 'QNTM', koreanName: '양자', sectorName: 'Quantum' },
    ],
}));

vi.mock('@/shared/config/queryConfig', () => ({
    QUERY_KEYS: {
        marketSummary: (scope: string) => ['market-summary', scope],
        sectorSignals: (scope: string, tf: string) => [
            'sector-signals',
            scope,
            tf,
        ],
        marketBriefing: (scope: string) => ['market-briefing', scope],
    },
}));

/**
 * **부분 목이다.** 전체 목이면 이 모듈에 export가 하나 생길 때마다 이 파일이
 * `No "x" export is defined on the mock`으로 깨진다 — 실제로 `SYMBOLS_PATH`를
 * 추가했을 때 이 파일의 테스트 5건이 그렇게 깨졌다(TESTING.md#TE-3).
 */
vi.mock('@/shared/lib/seo', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/lib/seo')>()),
    buildWebPageJsonLd: () => ({ '@type': 'WebPage' }),
    buildBreadcrumbJsonLd: vi.fn().mockReturnValue({}),
    ROOT_KEYWORDS: ['주식'],
    SITE_URL: 'https://siglens.io',
}));
vi.mock('@/shared/lib/seoClamp', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/lib/seoClamp')>()),
    clampSeoDescription: (text: string) => text,
}));

vi.mock('@/shared/lib/og', () => ({
    OG_IMAGE_WIDTH: 1200,
    OG_IMAGE_HEIGHT: 630,
}));

vi.mock('@/shared/ui/JsonLd', () => ({ JsonLd: () => null }));
// 가장 최근 마감 시황 카드의 데이터 — DB를 읽는 정적 캐시는 이 파일의 관심사가 아니다.
vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    loadLatestIndexableArticleStatic: (...args: unknown[]) =>
        mockLoadLatestIndexableArticle(...args),
    loadLatestIndexableKrArticleStatic: (...args: unknown[]) =>
        mockLoadLatestIndexableKrArticle(...args),
}));

// 활성 이슈 띠의 데이터 — DB를 읽는 정적 캐시는 이 파일의 관심사가 아니다.
vi.mock('@/entities/market-issue/api/marketIssueStaticCache', () => ({
    loadActiveIssueSummaries: (...args: unknown[]) =>
        mockLoadActiveIssueSummaries(...args),
}));

import { existsSync, readFileSync } from 'node:fs';
import { blankComments } from '@/__tests__/guards/support/sourceScan';
// `MarketContent`는 미국·한국 라우트가 공유하는 본문으로 옮겨졌다 — scope를 인자로 받는다.
import { MarketContent } from '@/app/[locale]/market/MarketRouteBody';
import * as pageModule from '@/app/[locale]/market/page';
import { generateMetadata } from '@/app/[locale]/market/page';
import {
    KR_DASHBOARD_SCOPE,
    US_DASHBOARD_SCOPE,
} from '@/shared/config/dashboardScope';
import { INDEXABLE_PAGE_ROBOTS } from '@/shared/test-utils/indexablePageRobots';

const mockLoadLatestIndexableArticle = vi.fn().mockResolvedValue(null);
const mockLoadLatestIndexableKrArticle = vi.fn().mockResolvedValue(null);
const mockLoadActiveIssueSummaries = vi.fn().mockResolvedValue([]);
const mockSetQueryData = vi.fn();
// QueryClient must remain a proper constructor (class/function) so `new QueryClient()` in
// MarketContent does not throw "not a constructor". An arrow function in vi.mock would break this.
function MockQueryClientClass() {
    return { setQueryData: mockSetQueryData };
}

const mockGetMarketSummaryStatic = vi.fn().mockResolvedValue({
    indices: [],
    sectors: [],
});

const mockPeekBriefingStatic = vi.fn().mockResolvedValue(null);

// Intentionally includes minutes/seconds to verify quantization strips them off
const mockGetSectorSignalsStatic = vi.fn().mockResolvedValue({
    computedAt: '2026-06-04T14:37:22.000Z',
    stocks: [],
});

describe('Market page', () => {
    // 단언이 먼저 실패해도 console 스파이가 다음 테스트로 새지 않게 여기서 복원한다(TESTING.md#TE-30).
    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('ISR route config', () => {
        it('does NOT export generateStaticParams (static route, not dynamic segment)', () => {
            // /market is a static route — generateStaticParams is only for [param] routes
            expect(
                (pageModule as Record<string, unknown>).generateStaticParams
            ).toBeUndefined();
        });
    });

    describe('generateMetadata', () => {
        // 두 loader 모두 콘텐츠가 있는 정상 상태. 모듈 기본 mock(둘 다 빈 배열)은
        // degrade 판정 테스트 쪽에서 그대로 재사용한다.
        beforeEach(() => {
            mockGetMarketSummaryStatic.mockResolvedValue({
                indices: [{ symbol: 'GSPC' }],
                sectors: [{ symbol: 'XLK' }],
            });
            mockGetSectorSignalsStatic.mockResolvedValue({
                computedAt: '2026-06-04T14:37:22.000Z',
                stocks: [{ symbol: 'AAPL' }],
            });
        });

        describe('RSS 발견 링크', () => {
            const ko = () =>
                generateMetadata({ params: Promise.resolve({ locale: 'ko' }) });
            const en = () =>
                generateMetadata({ params: Promise.resolve({ locale: 'en' }) });

            afterEach(() => {
                vi.unstubAllEnvs();
            });

            it('미국 시장 글이 켜져 있으면 ko는 시장 전용 피드를 건다(허브 브리핑은 /rss.xml에서 빠진다)', async () => {
                vi.stubEnv('MARKET_REPORT_ENABLED', 'true');

                expect((await ko()).alternates?.types).toEqual({
                    'application/rss+xml': 'https://siglens.io/rss/market.xml',
                });
            });

            it('미국 시장 글이 꺼져 있으면 허브 브리핑이 남은 /rss.xml을 건다', async () => {
                vi.stubEnv('MARKET_REPORT_ENABLED', 'false');

                expect((await ko()).alternates?.types).toEqual({
                    'application/rss+xml': 'https://siglens.io/rss.xml',
                });
            });

            it('비-ko는 어느 쪽이든 걸지 않는다', async () => {
                vi.stubEnv('MARKET_REPORT_ENABLED', 'true');
                expect((await en()).alternates?.types).toBeUndefined();

                vi.stubEnv('MARKET_REPORT_ENABLED', 'false');
                expect((await en()).alternates?.types).toBeUndefined();
            });
        });

        it('공유 카드는 공용 이미지가 아니라 로케일별 opengraph-image다', async () => {
            const [ko, en] = await Promise.all(
                ['ko', 'en'].map(locale =>
                    generateMetadata({ params: Promise.resolve({ locale }) })
                )
            );
            expect([ko.twitter?.images, en.twitter?.images]).toEqual([
                [expect.stringMatching(/\/market\/opengraph-image$/)],
                [expect.stringMatching(/\/en\/market\/opengraph-image$/)],
            ]);
        });

        it('returns metadata with market title', async () => {
            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'ko' }),
            });
            expect(metadata.title).toContain('미국 주식 시장');
        });

        // i18n 회귀 가드: `/en/market`의 title/description이 한국어로 새면
        // (`shared.seo` 번역자를 빠뜨리는 실수) 여기서 잡힌다.
        it('en 로케일에서는 title/description에 한글이 없다', async () => {
            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'en' }),
            });
            expect(String(metadata.title)).not.toMatch(/[가-힣]/);
            expect(String(metadata.description)).not.toMatch(/[가-힣]/);
        });

        it('sets canonical to /market when at least one loader has data', async () => {
            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'ko' }),
            });
            expect(metadata.alternates?.canonical).toBe(
                'https://siglens.io/market'
            );
        });

        it('does not set noindex — variant URLs consolidate via clean canonical', async () => {
            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'ko' }),
            });
            expect(metadata.robots).toMatchObject(INDEXABLE_PAGE_ROBOTS);
        });

        /**
         * 회귀 가드(SEO 감사 라운드 2 finding 4): `/market`은 두 loader(summary/sector)가
         * 모두 빈 값으로 떨어져도 canonical=/market + robots=index:true를 냈다 — 본문은
         * MarketSummaryPanel/SectorSignalPanel이 빈 배열로 non-empty degraded view를
         * 렌더하는데(의도된 graceful fallback), 그 상태를 그대로 색인시키고 있었다.
         * economy/fear-greed 형제 페이지와 동일하게 canonical=null + noindex로 gate한다.
         */
        it('두 loader가 모두 빈 값이면 canonical=null + noindex', async () => {
            mockGetMarketSummaryStatic.mockResolvedValue({
                indices: [],
                sectors: [],
            });
            mockGetSectorSignalsStatic.mockResolvedValue({
                computedAt: '',
                stocks: [],
            });

            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'ko' }),
            });

            // degraded(noindex)도 self-canonical — null로 비우면 신호가 사라진다. hreflang은 없다.
            expect(metadata.alternates).toEqual({
                canonical: 'https://siglens.io/market',
            });
            expect(metadata.robots).toEqual({ index: false, follow: true });
        });

        it('한 loader만 비어도 다른 loader에 데이터가 있으면 degrade로 보지 않는다', async () => {
            mockGetMarketSummaryStatic.mockResolvedValue({
                indices: [],
                sectors: [],
            });
            // sectorData는 beforeEach의 non-empty 값을 그대로 유지.

            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'ko' }),
            });

            expect(metadata.alternates?.canonical).toBe(
                'https://siglens.io/market'
            );
            expect(metadata.robots).toMatchObject(INDEXABLE_PAGE_ROBOTS);
        });

        it('두 loader가 모두 throw해도 degrade 경로로 폴백해 canonical=null + noindex', async () => {
            mockGetMarketSummaryStatic.mockRejectedValue(new Error('FMP 5xx'));
            mockGetSectorSignalsStatic.mockRejectedValue(
                new Error('cache miss')
            );
            vi.spyOn(console, 'error').mockImplementation(() => undefined);

            const metadata = await generateMetadata({
                params: Promise.resolve({ locale: 'ko' }),
            });

            // degraded(noindex)도 self-canonical — null로 비우면 신호가 사라진다. hreflang은 없다.
            expect(metadata.alternates).toEqual({
                canonical: 'https://siglens.io/market',
            });
            expect(metadata.robots).toEqual({ index: false, follow: true });
        });
    });

    describe('MarketContent — static prefetch', () => {
        beforeEach(() => {
            mockGetMarketSummaryStatic.mockResolvedValue({
                indices: [],
                sectors: [],
            });
            mockGetSectorSignalsStatic.mockResolvedValue({
                // Intentionally includes minutes/seconds to verify quantization strips them off
                computedAt: '2026-06-04T14:37:22.000Z',
                stocks: [],
            });
            mockPeekBriefingStatic.mockResolvedValue(null);
            mockSetQueryData.mockClear();
        });

        it('calls getMarketSummaryStatic (no args — static route)', async () => {
            await MarketContent({ scope: US_DASHBOARD_SCOPE });
            expect(mockGetMarketSummaryStatic).toHaveBeenCalled();
        });

        /**
         * `signalSectors[0]`이 없으면 스캐너 fallback sector가 없다는 뜻이라 렌더할
         * 초기 섹터를 정할 수 없다 — 잘못된 scope 설정을 조용히 빈 화면으로 넘기지
         * 않고 즉시 던져 배포 전에 드러나게 한다.
         */
        it('scope.signalSectors가 비어 있으면 즉시 던진다', async () => {
            await expect(
                MarketContent({
                    scope: { ...US_DASHBOARD_SCOPE, signalSectors: [] },
                })
            ).rejects.toThrow(
                `[MarketContent] scope has no sectors: ${US_DASHBOARD_SCOPE.id}`
            );
        });

        it('calls getSectorSignalsStatic with DEFAULT_DASHBOARD_TIMEFRAME', async () => {
            await MarketContent({ scope: US_DASHBOARD_SCOPE });
            expect(mockGetSectorSignalsStatic).toHaveBeenCalledWith(
                US_DASHBOARD_SCOPE,
                '1Day'
            );
        });

        it('seeds QueryClient with setQueryData for both marketSummary and sectorSignals keys', async () => {
            await MarketContent({ scope: US_DASHBOARD_SCOPE });

            // MarketContent calls queryClient.setQueryData twice: once for marketSummary
            // and once for sectorSignals. mockSetQueryData is shared across all QueryClient
            // instances created by MockQueryClientClass.
            // page.tsx: queryClient.setQueryData(QUERY_KEYS.marketSummary(), { summary }, { updatedAt })
            // updatedAt 옵션은 dehydrate 시 ISR HTML 결정성 보장용이다.
            expect(mockSetQueryData).toHaveBeenCalledWith(
                ['market-summary', 'us'],
                expect.objectContaining({
                    summary: expect.objectContaining({
                        indices: [],
                        sectors: [],
                    }),
                    scope: 'us',
                }),
                expect.objectContaining({ updatedAt: expect.any(Number) })
            );
            // page.tsx: queryClient.setQueryData(QUERY_KEYS.sectorSignals(...), sectorData, { updatedAt })
            expect(mockSetQueryData).toHaveBeenCalledWith(
                ['sector-signals', 'us', '1Day'],
                expect.objectContaining({ stocks: [] }),
                expect.objectContaining({ updatedAt: expect.any(Number) })
            );
        });

        /**
         * 같은 본문이 두 시장을 그린다 — scope가 로더·쿼리 키·peek까지 끝까지
         * 흐르지 않으면 `/market/kr`이 미국 데이터를 조용히 렌더한다.
         */
        it('kr scope로 부르면 로더·쿼리 키·peek가 전부 kr로 간다', async () => {
            await MarketContent({ scope: KR_DASHBOARD_SCOPE });

            expect(mockGetMarketSummaryStatic).toHaveBeenCalledWith(
                KR_DASHBOARD_SCOPE
            );
            expect(mockGetSectorSignalsStatic).toHaveBeenCalledWith(
                KR_DASHBOARD_SCOPE,
                '1Day'
            );
            expect(mockPeekBriefingStatic).toHaveBeenCalledWith(
                expect.anything(),
                expect.any(String),
                KR_DASHBOARD_SCOPE
            );
            // 시드는 자기 시장을 밝혀야 한다 — `useMarketSummary`는 미국 밖 시장에서
            // `scope`가 일치하지 않는 데이터를 버리므로, 빠지면 `/market/kr`의 서버
            // HTML에 지수·섹터 카드가 하나도 안 그려진다.
            expect(mockSetQueryData).toHaveBeenCalledWith(
                ['market-summary', 'kr'],
                expect.objectContaining({ scope: 'kr' }),
                expect.anything()
            );
            expect(mockSetQueryData).toHaveBeenCalledWith(
                ['sector-signals', 'kr', '1Day'],
                expect.anything(),
                expect.anything()
            );
        });

        it('SSR seed quantizes sectorData.computedAt to hour bucket — raw minutes/seconds are stripped', async () => {
            // page.tsx는 raw computedAt이 아니라 `new Date().toISOString().slice(0, 13)` 즉
            // SSR 렌더 시점의 시간 버킷으로 교체한다 — vi.setSystemTime으로 시간 고정 후 exact 검증.
            vi.useFakeTimers();
            vi.setSystemTime(new Date('2026-06-04T14:37:22.000Z'));
            try {
                await MarketContent({ scope: US_DASHBOARD_SCOPE });

                const sectorSignalsCall = (
                    mockSetQueryData.mock.calls as [
                        unknown[],
                        unknown,
                        unknown,
                    ][]
                ).find(
                    ([key]) => Array.isArray(key) && key[0] === 'sector-signals'
                );
                expect(sectorSignalsCall).toBeDefined();
                const seededData = sectorSignalsCall![1] as {
                    computedAt: string;
                };

                // Exact: 고정된 system time → '2026-06-04T14' (13 chars, no minutes)
                expect(seededData.computedAt).toBe('2026-06-04T14');

                // updatedAt 옵션도 결정론적: dateHour:00:00 ms = '2026-06-04T14:00:00.000Z'
                const expectedUpdatedAt = new Date(
                    '2026-06-04T14:00:00.000Z'
                ).getTime();
                expect(sectorSignalsCall![2]).toEqual({
                    updatedAt: expectedUpdatedAt,
                });
            } finally {
                vi.useRealTimers();
            }
        });

        it('SSR seed quantization works when stocks is empty', async () => {
            mockGetSectorSignalsStatic.mockResolvedValue({
                computedAt: '2026-06-04T09:52:11.000Z',
                stocks: [],
            });
            vi.useFakeTimers();
            vi.setSystemTime(new Date('2026-06-04T09:52:11.000Z'));
            try {
                await MarketContent({ scope: US_DASHBOARD_SCOPE });

                const sectorSignalsCall = (
                    mockSetQueryData.mock.calls as [unknown[], unknown][]
                ).find(
                    ([key]) => Array.isArray(key) && key[0] === 'sector-signals'
                );
                expect(sectorSignalsCall).toBeDefined();
                const seededData = sectorSignalsCall![1] as {
                    computedAt: string;
                    stocks: unknown[];
                };

                expect(seededData.stocks).toEqual([]);
                // Exact: fixed system time → '2026-06-04T09'
                expect(seededData.computedAt).toBe('2026-06-04T09');
            } finally {
                vi.useRealTimers();
            }
        });

        it('peekBriefingStatic returns null → graceful fallback (client triggers submit)', async () => {
            mockPeekBriefingStatic.mockResolvedValue(null);
            // MarketContent must render without throwing when peekSeed is null
            await expect(
                MarketContent({ scope: US_DASHBOARD_SCOPE })
            ).resolves.toBeDefined();
        });

        it('peekBriefingStatic가 null이면(실제 실패 형태) 오류 로그 없이 브리핑 seed 없이 그린다', async () => {
            // `cacheNonNull`이 읽기 실패를 삼켜 null로 돌려주므로 호출부 `.catch`는 방어용이다.
            // 브리핑 실패는 소프트 실패(클라가 직접 받는다)라 로그·알람 대상이 아니다.
            mockPeekBriefingStatic.mockResolvedValue(null);
            const consoleSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});

            await expect(
                MarketContent({ scope: US_DASHBOARD_SCOPE })
            ).resolves.toBeDefined();
            expect(consoleSpy).not.toHaveBeenCalled();
        });

        it('getMarketSummaryStatic throwing → .catch() degraded empty summary, page does not throw', async () => {
            // ISR 빈 캐시 동결 방지: summary loader throw 시 { indices: [], sectors: [] }로
            // 폴백해 MarketContent가 non-empty 결과를 반환해야 한다.
            mockGetMarketSummaryStatic.mockRejectedValue(new Error('FMP 5xx'));
            const consoleSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => undefined);

            await expect(
                MarketContent({ scope: US_DASHBOARD_SCOPE })
            ).resolves.toBeDefined();
            expect(consoleSpy).toHaveBeenCalledWith(
                expect.stringContaining(
                    '[loadMarketSignals:us] getMarketSummaryStatic failed:'
                ),
                expect.any(Error)
            );
        });

        it('getSectorSignalsStatic throwing → .catch() degraded empty stocks, page does not throw', async () => {
            // ISR 빈 캐시 동결 방지: signals loader throw 시 { computedAt, stocks: [] }로
            // 폴백해 MarketContent가 non-empty 결과를 반환해야 한다.
            mockGetSectorSignalsStatic.mockRejectedValue(
                new Error('cache miss')
            );
            const consoleSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => undefined);

            await expect(
                MarketContent({ scope: US_DASHBOARD_SCOPE })
            ).resolves.toBeDefined();
            expect(consoleSpy).toHaveBeenCalledWith(
                expect.stringContaining(
                    '[loadMarketSignals:us] getSectorSignalsStatic failed:'
                ),
                expect.any(Error)
            );
        });
    });

    describe('page structure — no searchParams dependency', () => {
        /**
         * `searchParams`를 소비하면 Next가 라우트를 dynamic으로 분류해 ISR이 꺼진다.
         * 라우트 파일은 얇은 래퍼라, 라우트 로직을 실제로 가진 파일 전부를 읽는다 —
         * 코드가 옮겨 가면 목록도 따라간다. 주석은 비우고 본다(TESTING.md#TE-42) —
         * 이 계약을 설명하는 주석이 오탐을 내지 않게. `params`(로케일 세그먼트)는
         * 라우트 세그먼트라 정적 렌더와 양립한다.
         */
        const ROUTE_LOGIC_FILES = [
            '../page.tsx',
            '../kr/page.tsx',
            '../MarketRouteBody.tsx',
            '../marketMetadata.ts',
            '../loadMarketSignals.ts',
            '../copy.ts',
            '../_lib/marketSeed.ts',
            '../_lib/marketItemListJsonLd.ts',
        ];

        it.each(ROUTE_LOGIC_FILES)('%s가 존재한다', file => {
            expect(existsSync(new URL(file, import.meta.url))).toBe(true);
        });

        it.each(ROUTE_LOGIC_FILES)('%s는 searchParams를 읽지 않는다', file => {
            const source = blankComments(
                readFileSync(new URL(file, import.meta.url), 'utf8')
            );
            expect(source).not.toMatch(/searchParams/);
        });
    });
});

/**
 * 이 파일은 `buildBreadcrumbJsonLd`를 `{}`로 목킹해서 렌더된 JSON-LD로는 이름을
 * 볼 수 없다. 그래서 **호출 인자**로 고정한다 — breadcrumb 이름은 SERP에 실제로
 * 출력되는 문자열이고, 여기가 유일한 관측점이다.
 */
describe('/market BreadcrumbList 이름', () => {
    it('시장을 명시한다', async () => {
        const { buildBreadcrumbJsonLd } = await import('@/shared/lib/seo');
        // 라우트는 이제 공유 본문 컴포넌트를 반환만 한다 — breadcrumb는 그 본문이
        // 렌더될 때 만들어지므로 본문을 직접 호출해야 관측된다.
        const { MarketRouteBody } = await import('../MarketRouteBody');
        vi.mocked(buildBreadcrumbJsonLd).mockClear();
        const tree = await MarketRouteBody({
            locale: 'ko',
            scope: US_DASHBOARD_SCOPE,
        });
        expect(buildBreadcrumbJsonLd).toHaveBeenCalledWith(
            [expect.objectContaining({ name: '미국 시장' })],
            'ko'
        );

        // 화면 마디도 같은 문자열이어야 한다 — 구글은 둘이 다르면 마크업을 무시한다.
        const { expectVisibleBreadcrumbLabels } =
            await import('@/__tests__/utils/expectVisibleBreadcrumb');
        expectVisibleBreadcrumbLabels(tree, ['미국 시장']);
    });
});

/**
 * degrade 상태에서 구조화데이터를 내보내면 `generateMetadata`가 건 noindex와
 * 정면으로 어긋난다 — "색인하지 말라"면서 "이 URL은 정식 WebPage이고 섹터
 * ETF 목록을 담고 있다"고 주장하는 상태다. metadata와 **같은 술어**
 * (`loadMarketSignals`)를 본다.
 */
describe('/market 구조화데이터 degrade 게이트', () => {
    async function bodyJsonLd() {
        const { MarketRouteBody } = await import('../MarketRouteBody');
        const { collectJsonLdData } =
            await import('@/__tests__/utils/collectJsonLdData');
        return collectJsonLdData(
            await MarketRouteBody({ locale: 'ko', scope: US_DASHBOARD_SCOPE })
        );
    }

    function withData() {
        mockGetMarketSummaryStatic.mockResolvedValue({
            indices: [{ symbol: 'GSPC' }],
            sectors: [{ symbol: 'XLK' }],
        });
        mockGetSectorSignalsStatic.mockResolvedValue({
            computedAt: '2026-06-04T14',
            stocks: [{ symbol: 'AAPL' }],
        });
    }

    it('두 loader가 모두 비면 JSON-LD를 하나도 내지 않는다', async () => {
        mockGetMarketSummaryStatic.mockResolvedValue({
            indices: [],
            sectors: [],
        });
        mockGetSectorSignalsStatic.mockResolvedValue({
            computedAt: '',
            stocks: [],
        });

        expect(await bodyJsonLd()).toEqual([]);
    });

    it('데이터가 있으면 세 블록을 낸다', async () => {
        withData();

        const types = (await bodyJsonLd()).map(d => d['@type']);
        // breadcrumb 빌더는 이 파일에서 `{}`로 목킹돼 `@type`이 없다 —
        // 개수로 세 블록이 전부 나갔음을 확인한다.
        expect(types).toContain('WebPage');
        expect(types).toContain('ItemList');
        expect(types).toHaveLength(3);
    });

    /**
     * ItemList는 **실제 조회되는 섹터 ETF**만 싣는다. `signalSectors`는 스캐너 탭
     * 목록이라 ETF가 없는 가상 테마(QNTM·SPACE)까지 들어 있는데, 존재하지 않는
     * 티커를 ListItem으로 선언하면 마크업이 실물과 어긋난다.
     */
    it('ItemList는 가상 테마가 아니라 sectorEtfs만 싣는다', async () => {
        withData();

        const itemList = (await bodyJsonLd()).find(
            d => d['@type'] === 'ItemList'
        ) as { itemListElement: Array<{ name: string }> };

        // 개수는 scope 설정에서 파생한다 — 숫자를 하드코딩하면 설정이 바뀌어도 통과한다.
        expect(itemList.itemListElement).toHaveLength(
            US_DASHBOARD_SCOPE.sectorEtfs.length
        );
        for (const virtual of ['QNTM', 'SPACE']) {
            expect(
                itemList.itemListElement.some(i => i.name.includes(virtual))
            ).toBe(false);
        }
    });
});

/**
 * ItemList 항목의 `url`은 **색인되는 큐레이션 종목**(`isPopularSymbol`)에만 단다. 색인되지 않는
 * 종목 페이지를 ListItem 대상으로 선언하면 크롤 예산만 그쪽으로 간다.
 */
describe('/market ItemList — 큐레이션 종목에만 url', () => {
    async function itemListFor(
        scope: typeof US_DASHBOARD_SCOPE | typeof KR_DASHBOARD_SCOPE
    ) {
        mockGetMarketSummaryStatic.mockResolvedValue({
            indices: [{ symbol: 'GSPC' }],
            sectors: [{ symbol: 'XLK' }],
        });
        mockGetSectorSignalsStatic.mockResolvedValue({
            computedAt: '2026-06-04T14',
            stocks: [{ symbol: 'AAPL' }],
        });
        const { MarketRouteBody } = await import('../MarketRouteBody');
        const { collectJsonLdData } =
            await import('@/__tests__/utils/collectJsonLdData');
        return (
            collectJsonLdData(
                await MarketRouteBody({ locale: 'ko', scope })
            ).find(d => d['@type'] === 'ItemList') as {
                itemListElement: Array<{ name: string; url?: string }>;
            }
        ).itemListElement;
    }

    it.each([
        ['us', US_DASHBOARD_SCOPE],
        ['kr', KR_DASHBOARD_SCOPE],
    ])(
        '%s: 큐레이션 항목만 /{symbol} url을 갖고 나머지는 url이 없다',
        async (_id, scope) => {
            const { isPopularSymbol } =
                await import('@/entities/ticker/lib/searchRelevance');
            const items = await itemListFor(scope);

            expect(items).toHaveLength(scope.sectorEtfs.length);
            scope.sectorEtfs.forEach((sector, i) => {
                const url = items[i]?.url;
                if (isPopularSymbol(sector.symbol)) {
                    expect(url).toBe(`https://siglens.io/${sector.symbol}`);
                } else {
                    expect(items[i]).not.toHaveProperty('url');
                }
            });
        }
    );

    it('us: XLK는 큐레이션이라 url을 갖는다', async () => {
        const items = await itemListFor(US_DASHBOARD_SCOPE);

        expect(items.find(i => i.name.includes('XLK'))?.url).toBe(
            'https://siglens.io/XLK'
        );
    });
});

describe('/market/kr 가시 브레드크럼', () => {
    /**
     * 종목 디렉터리 링크는 이 페이지의 **크롤 경로**다. `/market`은 신호가 잡힌
     * 종목만 보여주므로 조용한 장에는 목록이 짧아지는데, 그때도 다른 종목으로
     * 가는 길이 남아야 한다(2026-09-18 실측: sitemap 심볼 416개 중 147개가 홈에서
     * 3클릭 밖). 지워져도 아무 테스트가 깨지지 않으면 그 경로가 조용히 사라진다.
     */
    it.each([
        ['us', US_DASHBOARD_SCOPE],
        ['kr', KR_DASHBOARD_SCOPE],
    ])(
        '%s 본문이 /symbols 디렉터리로 가는 링크를 그린다',
        async (_id, scope) => {
            const { MarketRouteBody } = await import('../MarketRouteBody');
            const { koMessage } = await import('@/shared/test-utils/koMessage');

            const tree = await MarketRouteBody({ locale: 'ko', scope });
            const html = JSON.stringify(tree);

            expect(html).toContain('/symbols');
            expect(html).toContain(
                koMessage('widgets.layout.Footer.symbolsLink')
            );
        }
    );

    it.each([
        ['us', US_DASHBOARD_SCOPE, '/market'],
        ['kr', KR_DASHBOARD_SCOPE, '/market/kr'],
    ])(
        '%s 구역 칩은 앱 라우터 링크(LocaleLink)로 각 구역 앵커를 가리킨다',
        async (_id, scope, path) => {
            const { MarketRouteBody } = await import('../MarketRouteBody');
            const { LocaleLink } = await import('@/shared/ui/LocaleLink');

            const tree = await MarketRouteBody({ locale: 'ko', scope });
            const hrefs: string[] = [];
            const walk = (node: unknown): void => {
                if (Array.isArray(node)) return node.forEach(walk);
                if (typeof node !== 'object' || node === null) return;
                const el = node as {
                    type?: unknown;
                    props?: { href?: unknown; children?: unknown };
                };
                if (
                    el.type === LocaleLink &&
                    typeof el.props?.href === 'string' &&
                    el.props.href.includes('#')
                ) {
                    hrefs.push(el.props.href);
                }
                walk(el.props?.children);
            };
            walk(tree);

            expect(hrefs).toEqual([
                `${path}#market-indices`,
                `${path}#market-briefing`,
                `${path}#market-signals`,
            ]);
            // 네이티브 `<a href="#…">`는 라우터 표식 없는 히스토리 항목을 만든다.
            expect(JSON.stringify(tree)).not.toMatch(/"href":"#market-/);
        }
    );

    it('BreadcrumbList와 같은 마디를 그린다', async () => {
        const { buildBreadcrumbJsonLd } = await import('@/shared/lib/seo');
        const { MarketRouteBody } = await import('../MarketRouteBody');
        const { expectVisibleBreadcrumbLabels } =
            await import('@/__tests__/utils/expectVisibleBreadcrumb');
        const { koMessage } = await import('@/shared/test-utils/koMessage');
        vi.mocked(buildBreadcrumbJsonLd).mockClear();

        const tree = await MarketRouteBody({
            locale: 'ko',
            scope: KR_DASHBOARD_SCOPE,
        });

        const expected = koMessage('shared.seo.market.kr.breadcrumb');
        expect(buildBreadcrumbJsonLd).toHaveBeenCalledWith(
            [expect.objectContaining({ name: expected })],
            'ko'
        );
        expectVisibleBreadcrumbLabels(tree, [expected]);
    });
});

/**
 * `/market`은 미국 장 마감 글(`/market/daily`), `/market/kr`은 한국 장 마감 글(`/market/daily/kr`)로 가는 입구다
 * (고아 페이지 금지, `src/app/CLAUDE.md#AP-4`). 글을 읽지 못해도 화면은 그대로 그려진다.
 */
describe('/market 가장 최근 마감 시황 카드', () => {
    const LATEST = {
        slug: '2026-12-09',
        title: '12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승',
        summary: '9일 미국 증시는 대형주가 보합권에서 마감했어요.',
    };

    async function cardProps(scope: typeof US_DASHBOARD_SCOPE) {
        const { MarketRouteBody } = await import('../MarketRouteBody');
        const { LatestMarketArticleCard } =
            await import('@/widgets/market-article/LatestMarketArticleCard');
        const tree = await MarketRouteBody({ locale: 'ko', scope });
        const found: Record<string, unknown>[] = [];
        const walk = (node: unknown): void => {
            if (Array.isArray(node)) return node.forEach(walk);
            if (typeof node !== 'object' || node === null) return;
            const element = node as {
                type?: unknown;
                props?: { children?: unknown } & Record<string, unknown>;
            };
            if (element.type === LatestMarketArticleCard && element.props)
                found.push(element.props);
            walk(element.props?.children);
            // 카드는 패널 안(브리핑 자리)에 놓이도록 `MarketContent`의 prop으로 넘어간다.
            walk(
                (element.props?.closeArticle as { card?: unknown } | undefined)
                    ?.card
            );
        };
        walk(tree);
        return found;
    }

    const KR_LATEST = {
        slug: '2026-12-18',
        title: '12월 18일 한국 증시 마감: 코스피 1.2% 상승',
        summary: '18일 코스피는 반도체 강세로 올랐어요.',
        kind: 'close' as const,
        market: 'kr' as const,
    };

    beforeEach(() => {
        mockLoadLatestIndexableArticle.mockReset();
        mockLoadLatestIndexableArticle.mockResolvedValue(null);
        mockLoadLatestIndexableKrArticle.mockReset();
        mockLoadLatestIndexableKrArticle.mockResolvedValue(null);
    });

    it('미국 화면: 가장 최근 색인 대상 글이 있으면 카드로 글 주소에 잇는다', async () => {
        mockLoadLatestIndexableArticle.mockResolvedValue(LATEST);

        const cards = await cardProps(US_DASHBOARD_SCOPE);

        expect(cards).toHaveLength(1);
        expect(cards[0]).toMatchObject({ article: LATEST, variant: 'card' });
    });

    it('글이 없거나 읽지 못했으면 카드를 그리지 않고 나머지 화면은 그대로다', async () => {
        expect(await cardProps(US_DASHBOARD_SCOPE)).toEqual([]);
    });

    it('한국 화면: 가장 최근 한국 마감 글을 같은 카드로 잇고 미국 글은 읽지 않는다', async () => {
        mockLoadLatestIndexableArticle.mockResolvedValue(LATEST);
        mockLoadLatestIndexableKrArticle.mockResolvedValue(KR_LATEST);

        const cards = await cardProps(KR_DASHBOARD_SCOPE);

        expect(cards).toHaveLength(1);
        expect(cards[0]).toMatchObject({
            article: KR_LATEST,
            variant: 'card',
        });
        expect(mockLoadLatestIndexableArticle).not.toHaveBeenCalled();
    });

    it('미국 화면은 한국 글을 읽지 않는다', async () => {
        mockLoadLatestIndexableKrArticle.mockResolvedValue(KR_LATEST);

        expect(await cardProps(US_DASHBOARD_SCOPE)).toEqual([]);
        expect(mockLoadLatestIndexableKrArticle).not.toHaveBeenCalled();
    });

    it('한국 화면: 글이 없거나 읽지 못했으면 카드가 없다', async () => {
        expect(await cardProps(KR_DASHBOARD_SCOPE)).toEqual([]);
    });
});

/**
 * 마감 뒤 구간(정규장 마감 ~ 다음 개장)에는 브리핑 자리에 마감 글 카드를 올린다. 이 라우트는 ISR(`revalidate = 300`)이라
 * **서버가 시각으로 가르면 경계가 캐시에 굳는다.** 그래서 서버는 재생성 시각의 판정을 초기값으로만 넘기고 카드 노드를 한 번만 만든다. 어느 쪽이 보일지는 클라이언트
 * 시계가 정한다(`useIsClosedSessionDate`, 경계 동작은 `usCloseWindow`·`MarketSummaryPanel` 테스트가 본다).
 */
describe('/market 마감 글 카드 전환 (브리핑 자리)', () => {
    const LATEST = {
        slug: '2026-12-09',
        title: '12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승',
        summary: '9일 미국 증시는 대형주가 보합권에서 마감했어요.',
    };

    async function bodyTree(
        scope: typeof US_DASHBOARD_SCOPE = US_DASHBOARD_SCOPE
    ) {
        const { MarketRouteBody } = await import('../MarketRouteBody');
        return MarketRouteBody({ locale: 'ko', scope });
    }

    /** 트리에서 `type` 요소의 props를 모두 모은다(서버 컴포넌트는 호출되지 않은 요소로 남아 있다). */
    function propsOf(tree: unknown, type: unknown): Record<string, unknown>[] {
        const found: Record<string, unknown>[] = [];
        const walk = (node: unknown): void => {
            if (Array.isArray(node)) return node.forEach(walk);
            if (typeof node !== 'object' || node === null) return;
            const element = node as {
                type?: unknown;
                props?: { children?: unknown } & Record<string, unknown>;
            };
            if (element.type === type && element.props)
                found.push(element.props);
            walk(element.props?.children);
        };
        walk(tree);
        return found;
    }

    beforeEach(() => {
        mockLoadLatestIndexableArticle.mockReset();
        mockLoadLatestIndexableArticle.mockResolvedValue(LATEST);
        mockLoadLatestIndexableKrArticle.mockReset();
        mockLoadLatestIndexableKrArticle.mockResolvedValue(null);
    });

    afterEach(() => {
        vi.useRealTimers();
        mockLoadLatestIndexableKrArticle.mockReset();
        mockLoadLatestIndexableKrArticle.mockResolvedValue(null);
    });

    interface CloseArticleProp {
        sessionDate: string | null;
        initialClosed: boolean;
        card: { type: unknown; props: Record<string, unknown> };
    }

    async function closeArticleAt(at: string): Promise<CloseArticleProp> {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(at));
        const [content] = propsOf(await bodyTree(), MarketContent);
        return content.closeArticle as CloseArticleProp;
    }

    it('본문에 글 카드 노드를 한 번만 넘기고, 세션 날짜는 글 슬러그다', async () => {
        const [content] = propsOf(await bodyTree(), MarketContent);
        const { LatestMarketArticleCard } =
            await import('@/widgets/market-article/LatestMarketArticleCard');

        const closeArticle = content.closeArticle as CloseArticleProp;
        expect({
            sessionDate: closeArticle.sessionDate,
            isCard: closeArticle.card.type === LatestMarketArticleCard,
            props: closeArticle.card.props,
        }).toEqual({
            sessionDate: '2026-12-09',
            isCard: true,
            props: expect.objectContaining({
                article: LATEST,
                variant: 'card',
                headingLevel: 'h3',
                headingId: 'market-latest-article-heading',
            }),
        });
    });

    it('카드는 트리 전체에서 한 번만 나온다(RSC 페이로드·제목 id 중복 없음)', async () => {
        const tree = await bodyTree();
        const { LatestMarketArticleCard } =
            await import('@/widgets/market-article/LatestMarketArticleCard');

        // MarketContent의 prop 안 카드는 children 탐색에 잡히지 않으므로 트리 직계 카드가 0이어야 한다.
        expect(propsOf(tree, LatestMarketArticleCard)).toEqual([]);
    });

    it('글이 없으면 카드를 넘기지 않고 브리핑이 그대로다', async () => {
        mockLoadLatestIndexableArticle.mockResolvedValue(null);
        const tree = await bodyTree();

        expect(propsOf(tree, MarketContent)[0].closeArticle).toBeUndefined();
    });

    it('한국 화면은 자리를 바꾸지 않는 카드(세션 날짜 없음)를 넘긴다 — 마감 구간 판정은 미국 장 시계다', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        // 미국 글 세션의 마감 직후. 같은 날짜의 한국 글이어도 브리핑 자리로 올라가면 안 된다.
        vi.setSystemTime(new Date('2026-12-09T21:00:00Z'));
        mockLoadLatestIndexableKrArticle.mockResolvedValue({
            ...LATEST,
            market: 'kr',
        });
        const tree = await bodyTree(KR_DASHBOARD_SCOPE);

        const closeArticle = propsOf(tree, MarketContent)[0]
            .closeArticle as CloseArticleProp;
        expect({
            sessionDate: closeArticle.sessionDate,
            initialClosed: closeArticle.initialClosed,
            article: closeArticle.card.props.article,
        }).toEqual({
            sessionDate: null,
            initialClosed: false,
            article: { ...LATEST, market: 'kr' },
        });
        expect(mockLoadLatestIndexableArticle).not.toHaveBeenCalled();
    });

    /*
     * 서버는 재생성 시각의 판정을 **초기값**으로만 넘긴다. 확정은 클라이언트 시계다(`useIsClosedSessionDate`). 그래서
     * 경계가 캐시에 굳어도 마운트 뒤 한 번 맞춰진다. 카드 노드의 모양은 시각과 무관하다.
     */
    it.each([
        ['장중', '2026-12-10T18:00:00Z', false],
        ['마감 직전', '2026-12-10T20:59:59Z', false],
        // 12-09 글의 구간은 12-09 마감 ~ 12-10 개장이라 12-10 마감 뒤에는 이 글의 구간이 아니다.
        ['마감 직후(다음 세션 글이 아직 없음)', '2026-12-10T21:00:00Z', false],
        ['글 세션의 마감 직후', '2026-12-09T21:00:00Z', true],
        ['글 세션 다음 개장 직전', '2026-12-10T14:29:59Z', true],
        ['글 세션 다음 개장 직후', '2026-12-10T14:30:00Z', false],
    ])(
        'initialClosed는 재생성 시각으로 정해진다(%s)',
        async (_l, at, expected) => {
            const closeArticle = await closeArticleAt(at);

            expect({
                sessionDate: closeArticle.sessionDate,
                initialClosed: closeArticle.initialClosed,
                card: closeArticle.card.props.article,
            }).toEqual({
                sessionDate: '2026-12-09',
                initialClosed: expected,
                card: LATEST,
            });
        }
    );

    it('revalidate는 300초 ISR 리터럴(발행이 엣지를 비우지 못해 새 글 카드가 몇 분 안에 보여야 한다)이고 요청 데이터(headers·cookies)를 읽지 않는다', () => {
        expect(pageModule.revalidate).toBe(300);
        const source = blankComments(
            readFileSync('src/app/[locale]/market/MarketRouteBody.tsx', 'utf8')
        );
        // 시계(`new Date()`)는 `MarketContent`의 dateHour처럼 ISR에서 허용된다. 요청 의존 API만 동적으로 뒤집는다.
        expect(source).not.toMatch(/\b(headers|cookies|connection)\(/);
    });
});

/**
 * 활성 이슈 띠(`ActiveIssuesStrip`)는 `/market`(미국)에만 놓인다. 서버가 HTML에 담는 보강이라 비면 아무것도 그리지 않는다.
 * 트리를 문자열로 보지 않고 요소를 찾는다 — 컴포넌트 함수를 렌더하지 않고도 props를 그대로 볼 수 있다.
 */
describe('/market 활성 이슈 띠', () => {
    const ISSUES = [
        {
            slug: 'us-ppi-2026-11-20261210',
            titleKo: '미국 도매물가 급등',
            summaryKo: '도매물가가 올랐어요.',
            lastSeen: '2026-12-10T15:40:00.000Z',
            indexable: true,
        },
    ];

    function findStrip(node: unknown): { issues: unknown[] } | undefined {
        if (Array.isArray(node)) {
            for (const child of node) {
                const found = findStrip(child);
                if (found !== undefined) return found;
            }
            return undefined;
        }
        if (typeof node !== 'object' || node === null) return undefined;
        const element = node as {
            type?: unknown;
            props?: { children?: unknown; issues?: unknown[] };
        };
        if (
            typeof element.type === 'function' &&
            element.type.name === 'ActiveIssuesStrip'
        ) {
            return { issues: element.props?.issues ?? [] };
        }
        return findStrip(element.props?.children);
    }

    async function body(scope: typeof US_DASHBOARD_SCOPE) {
        const { MarketRouteBody } = await import('../MarketRouteBody');
        return MarketRouteBody({ locale: 'ko', scope });
    }

    beforeEach(() => {
        mockLoadActiveIssueSummaries.mockReset().mockResolvedValue([]);
    });

    it('미국 화면은 활성 이슈를 띠에 넘긴다', async () => {
        mockLoadActiveIssueSummaries.mockResolvedValue(ISSUES);

        const strip = findStrip(await body(US_DASHBOARD_SCOPE));

        expect(strip?.issues).toEqual(ISSUES);
        expect(mockLoadActiveIssueSummaries).toHaveBeenCalledWith('us');
    });

    it('띠는 시장 본문(MarketContent) 아래에 놓인다: 첫 화면의 지수 카드를 밀어내지 않는다', async () => {
        mockLoadActiveIssueSummaries.mockResolvedValue(ISSUES);
        const tree = (await body(US_DASHBOARD_SCOPE)) as {
            props: { children: unknown };
        };

        // `<> JsonLd… <main>…</main> </>` 안의 main 자식들을 순서대로 본다.
        const find = (node: unknown): unknown[] | undefined => {
            if (Array.isArray(node)) {
                for (const child of node) {
                    const found = find(child);
                    if (found !== undefined) return found;
                }
                return undefined;
            }
            if (typeof node !== 'object' || node === null) return undefined;
            const element = node as {
                type?: unknown;
                props?: { children?: unknown };
            };
            if (element.type === 'main') {
                return [element.props?.children].flat();
            }
            return find(element.props?.children);
        };
        const kinds = (find(tree.props.children) ?? []).flatMap(child => {
            if (findStrip(child) !== undefined) return ['strip'];
            const type = (child as { type?: { name?: string } } | null)?.type;
            return type?.name === 'MarketContent' ? ['content'] : [];
        });

        expect(kinds).toEqual(['content', 'strip']);
    });

    it('이슈가 없으면 띠를 아예 두지 않는다(빈 자리를 만들지 않는다)', async () => {
        const strip = findStrip(await body(US_DASHBOARD_SCOPE));

        expect(strip).toBeUndefined();
    });

    describe('주요 이슈 인덱스 링크', () => {
        function countAllIssuesLinks(node: unknown): number {
            if (Array.isArray(node))
                return node.reduce<number>(
                    (sum, child) => sum + countAllIssuesLinks(child),
                    0
                );
            if (typeof node !== 'object' || node === null) return 0;
            const element = node as {
                type?: unknown;
                props?: { children?: unknown };
            };
            const self =
                typeof element.type === 'function' &&
                element.type.name === 'AllIssuesLink'
                    ? 1
                    : 0;
            return self + countAllIssuesLinks(element.props?.children);
        }

        it('이슈가 없는 날에도 미국 화면은 인덱스로 가는 링크를 둔다(고아 페이지 금지)', async () => {
            expect(countAllIssuesLinks(await body(US_DASHBOARD_SCOPE))).toBe(1);
        });

        it('이슈 띠가 있으면 띠 안의 링크로 갈음해 따로 두지 않는다', async () => {
            mockLoadActiveIssueSummaries.mockResolvedValue(ISSUES);

            expect(countAllIssuesLinks(await body(US_DASHBOARD_SCOPE))).toBe(0);
        });

        it('이슈가 없는 날에도 한국 화면은 인덱스로 가는 링크를 둔다(인덱스가 두 시장을 모두 싣는다)', async () => {
            expect(countAllIssuesLinks(await body(KR_DASHBOARD_SCOPE))).toBe(1);
        });

        it('한국 화면도 이슈 띠가 있으면 띠 안의 링크로 갈음한다', async () => {
            mockLoadActiveIssueSummaries.mockResolvedValue(ISSUES);

            expect(countAllIssuesLinks(await body(KR_DASHBOARD_SCOPE))).toBe(0);
        });
    });

    it('한국 화면은 한국 시장 이슈만 읽어 띠에 넘긴다(미국 이슈를 읽지 않는다)', async () => {
        mockLoadActiveIssueSummaries.mockResolvedValue(ISSUES);

        const strip = findStrip(await body(KR_DASHBOARD_SCOPE));

        expect(strip?.issues).toEqual(ISSUES);
        expect(mockLoadActiveIssueSummaries).toHaveBeenCalledTimes(1);
        expect(mockLoadActiveIssueSummaries).toHaveBeenCalledWith('kr');
    });

    it('한국 이슈가 없으면 한국 화면에도 띠를 두지 않는다', async () => {
        const strip = findStrip(await body(KR_DASHBOARD_SCOPE));

        expect(strip).toBeUndefined();
    });
});

/**
 * 시장 구역 줄과 신호 종목 앵커. 트리를 렌더하지 않고 요소를 찾아 props를 본다(위 활성 이슈 띠와 같은 방식).
 */
describe('/market 시장 구역 줄과 신호 종목 앵커', () => {
    function findByName(
        node: unknown,
        name: string
    ): { type: unknown; props: Record<string, unknown> } | undefined {
        if (Array.isArray(node)) {
            for (const child of node) {
                const found = findByName(child, name);
                if (found !== undefined) return found;
            }
            return undefined;
        }
        if (typeof node !== 'object' || node === null) return undefined;
        const element = node as {
            type?: unknown;
            props?: Record<string, unknown> & { children?: unknown };
        };
        if (typeof element.type === 'function' && element.type.name === name) {
            return { type: element.type, props: element.props ?? {} };
        }
        return findByName(element.props?.children, name);
    }

    async function body(
        scope: typeof US_DASHBOARD_SCOPE | typeof KR_DASHBOARD_SCOPE
    ) {
        const { MarketRouteBody } = await import('../MarketRouteBody');
        return MarketRouteBody({ locale: 'ko', scope });
    }

    it('시장 구역 줄에 요약 항목과 그 화면의 시장·주소를 넘긴다', async () => {
        expect(
            findByName(await body(US_DASHBOARD_SCOPE), 'MarketSectionNav')
                ?.props
        ).toMatchObject({
            item: 'summary',
            region: 'us',
            currentPath: '/market',
        });
        expect(
            findByName(await body(KR_DASHBOARD_SCOPE), 'MarketSectionNav')
                ?.props
        ).toMatchObject({
            item: 'summary',
            region: 'kr',
            currentPath: '/market/kr',
        });
    });

    it('신호별 종목 묶음은 /market#signals 링크의 도착점이다', async () => {
        const hub = findByName(
            await body(US_DASHBOARD_SCOPE),
            'MarketSignalHubLinks'
        );
        const rendered = (await (
            hub?.type as () => Promise<{ props: { id?: string } }>
        )()) as { props: { id?: string } };

        expect(rendered.props.id).toBe('signals');
    });

    it('한국 화면의 주요 이슈 링크는 한국 시장을 넘긴다', async () => {
        mockLoadActiveIssueSummaries.mockReset().mockResolvedValue([]);

        expect(
            findByName(await body(KR_DASHBOARD_SCOPE), 'AllIssuesLink')?.props
        ).toMatchObject({ market: 'kr' });
        expect(
            findByName(await body(US_DASHBOARD_SCOPE), 'AllIssuesLink')?.props
        ).toMatchObject({ market: 'us' });
    });
});
