vi.mock('@/widgets/home/HeroIllustration', () => ({
    HeroIllustration: () => null,
}));
vi.mock('@/widgets/home/SkillsShowcase', () => ({
    SkillsShowcase: () => null,
}));
vi.mock('@/widgets/home/StatsBar', () => ({
    StatsBar: function StatsBar() {
        return null;
    },
}));
vi.mock('@/features/watchlist/ui/HomeWatchlistCard', () => ({
    HomeWatchlistCard: function HomeWatchlistCard() {
        return null;
    },
}));
vi.mock('@/widgets/home/PopularTickers', () => ({
    PopularTickers: () => null,
}));
vi.mock('@/features/ticker-search/ui/SymbolSearchPanel', () => ({
    SymbolSearchPanel: () => null,
}));
vi.mock('@/shared/ui/JsonLd', () => ({ JsonLd: () => null }));
// 종목 카드 로더는 이력과 봉을 읽는다 — 이 파일의 관심사가 아니라 카드 없음으로 둔다.
vi.mock('@/app/[locale]/(home)/_lib/loadHomeAnalysisCards', () => ({
    loadHomeAnalysisCards: vi.fn(async () => []),
}));
// "오늘의 시장" 로더는 FMP·DB 캐시를 읽는다 — 이 파일의 관심사(메타·마크업)와 무관하니 빈 값으로 둔다.
vi.mock('@/app/[locale]/(home)/_lib/loadHomeTodayMarket', () => ({
    loadHomeTodayMarket: vi.fn(async () => ({
        fearGreed: { us: null, kr: null, crypto: null },
        signals: {
            us: { rows: [], computedAt: null },
            kr: { rows: [], computedAt: null },
        },
    })),
}));
vi.mock('@/entities/skill/api', () => ({
    countSkillFiles: vi.fn().mockResolvedValue({
        indicators: 13,
        candlesticks: 30,
        patterns: 5,
        strategies: 4,
        supportResistance: 3,
    }),
    loadShowcaseSkills: vi.fn().mockResolvedValue([]),
}));
/**
 * **부분 목이다.** 통째로 갈아끼우면 이 모듈에 새 export가 생길 때마다
 * `No "x" export is defined on the mock`으로 깨지고, 더 나쁘게는 URL을 만드는
 * 로직 자체가 스텁으로 대체돼 테스트가 아무것도 검증하지 못한다.
 * 상수 세 개만 고정하고 나머지는 진짜를 쓴다.
 */
vi.mock('@/shared/lib/seo', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/lib/seo')>()),
    SITE_DESCRIPTION: 'test description',
    SITE_URL: 'https://siglens.io',
}));
vi.mock('next/link', () => ({ default: () => null }));

// 무거운 페이지 모듈을 파일 로드 때 한 번 불러온다 — 첫 테스트 안에서 동적으로 불러오면 그 import 비용이
// 테스트 제한 시간(5초)에 들어가 느린 CI 러너에서 시간 초과가 난다.
import { generateMetadata } from '@/app/[locale]/(home)/page';

/**
 * 홈 메타데이터 회귀.
 *
 * 두 번 연속 여기서 깨졌다:
 *  1. `alternates`만 돌려줘서 title·description이 루트 레이아웃의 **한국어
 *     상수**로 떨어졌다 — `/en`의 탭 제목과 공유 카드가 통째로 한국어.
 *  2. 그걸 고치며 `openGraph`/`twitter`를 선언하자 부모 것을 **교체**해
 *     `images`·`type`·`url`·`card`가 사라졌다 — 루트를 공유하면 미리보기
 *     이미지가 안 나온다(Next는 최상위 키 단위로 교체하지 병합하지 않는다).
 */
describe('홈 generateMetadata', () => {
    const load = (locale: string) =>
        generateMetadata({ params: Promise.resolve({ locale }) });

    it.each(['ko', 'en', 'ja', 'zh'])(
        '%s: 제목·설명이 그 로케일이다',
        async locale => {
            const meta = await load(locale);

            // `absolute`여야 한다 — 문자열로 돌려주면 루트 레이아웃의
            // `title.template`(ko `%s | 시그렌즈`)이 먹는다. 마스터의 홈은 title을
            // 아예 반환하지 않아 레이아웃 `default`가 그대로 나갔고(템플릿
            // 미적용), 카탈로그로 옮기며 문자열을 돌려주는 순간 v0.48.0에서
            // 일부러 뗀 접미사가 조용히 돌아왔다.
            const title = meta.title as { absolute?: string } | string;
            expect(typeof title).toBe('object');
            const absolute = (title as { absolute?: string }).absolute;
            expect(absolute).toBeTruthy();
            expect(absolute).not.toContain('| SIGLENS');
            expect(meta.description).toBeTruthy();
            if (locale !== 'ko') {
                expect(String(absolute)).not.toMatch(/[가-힣]/);
                expect(String(meta.description)).not.toMatch(/[가-힣]/);
            }
        }
    );

    /**
     * `og:url`이 전 로케일에서 ko 루트를 가리키면 어느 언어의 공유 카드를
     * 눌러도 한국어 페이지로 간다.
     */
    it.each([
        ['ko', 'https://siglens.io'],
        ['en', 'https://siglens.io/en'],
        ['ja', 'https://siglens.io/ja'],
        ['zh', 'https://siglens.io/zh'],
    ])('%s: og:url이 그 로케일 주소다', async (locale, expected) => {
        const meta = await load(locale);
        const og = meta.openGraph as Record<string, unknown>;
        expect(og['url']).toBe(expected);
    });

    /**
     * RSS 발견 링크(`<link rel="alternate" type="application/rss+xml">`).
     *
     * 루트 레이아웃이 아니라 **홈 페이지**가 선언해야 한다 — Next는 `alternates`를
     * 최상위 키 단위로 교체하므로, 홈이 `alternates: { canonical }`을 선언하는 순간
     * 레이아웃의 `types`는 사라진다(레이아웃은 alternates를 선언하지 않는다 —
     * `layout.test.ts`). 홈이 canonical·hreflang을 잃지 않는지도 함께 못박는다.
     * 색인되지 않는 로케일(en·ja·zh)의 head는 그대로 둔다.
     */
    it('ko: RSS 발견 링크를 내고 canonical은 그대로다', async () => {
        const meta = await load('ko');
        const alternates = meta.alternates as Record<string, unknown>;

        expect(alternates['types']).toEqual({
            'application/rss+xml': 'https://siglens.io/rss.xml',
        });
        expect(alternates['canonical']).toBe('https://siglens.io/');
    });

    it.each(['en', 'ja', 'zh'])(
        '%s: 색인 로케일이 아니므로 RSS 발견 링크를 내지 않는다',
        async locale => {
            const meta = await load(locale);
            const alternates = meta.alternates as Record<string, unknown>;

            expect(alternates['types']).toBeUndefined();
            expect(alternates['canonical']).toBeDefined();
        }
    );

    it.each(['ko', 'en'])(
        '%s: og·twitter 메타를 유지하고 이미지는 파일 컨벤션에 맡긴다',
        async locale => {
            const meta = await load(locale);
            const og = meta.openGraph as Record<string, unknown> | undefined;
            const twitter = meta.twitter as Record<string, unknown> | undefined;

            // 이미지는 `(home)/opengraph-image.tsx`·`twitter-image.tsx` 파일 컨벤션이
            // 채운다 — 공용 `/og-image.png`를 다시 박으면 카드가 이중이 된다.
            expect(og?.['images']).toBeUndefined();
            expect(og?.['type']).toBe('website');
            expect(og?.['url']).toBeTruthy();
            expect(twitter?.['card']).toBe('summary_large_image');
            expect(twitter?.['images']).toBeUndefined();
        }
    );
});

/** jsdom에는 이 규칙들의 캐스케이드가 없어 globals.css의 규칙 문자열을 고정한다. 공백은 한 칸으로 접는다. */
async function readGlobalsCss(): Promise<string> {
    const { readFileSync } = await import('node:fs');
    return readFileSync(
        new URL('../../globals.css', import.meta.url),
        'utf8'
    ).replace(/\s+/g, ' ');
}

describe('홈 관심종목 카드 배치', () => {
    it('관심종목 카드는 한 번만, 오늘의 시장과 같은 flex 열에 data-home-watchlist로 들어간다(다시 온 사람 자리는 CSS가 옮긴다)', async () => {
        const { default: Home } = await import('../(home)/page');
        const { HomeWatchlistCard } =
            await import('@/features/watchlist/ui/HomeWatchlistCard');
        const { findAllElementsByType } =
            await import('@/__tests__/utils/findElementByType');
        const tree = await Home({ params: Promise.resolve({ locale: 'ko' }) });
        expect(findAllElementsByType(tree, HomeWatchlistCard)).toHaveLength(1);
        const flat = JSON.stringify(tree, (_key, value) =>
            typeof value === 'function' ? value.name : value
        );
        // DOM 순서(크롤러·비회원): 히어로 → 관심종목 → 가격대 띠.
        const slot = flat.indexOf('"data-home-watchlist"');
        expect(flat.indexOf('HomeHero')).toBeLessThan(slot);
        expect(slot).toBeLessThan(flat.indexOf('HomeWatchlistCard'));
        expect(flat.indexOf('HomeWatchlistCard')).toBeLessThan(
            flat.indexOf('HomeMethodBand')
        );
        expect(flat).toContain('"className":"flex flex-col"');
    });

    it('종목 카드는 있을 때 히어로 바로 다음, 관심종목 카드와 같은 열 맨 앞에 들어간다', async () => {
        const { default: Home } = await import('../(home)/page');
        const { loadHomeAnalysisCards } =
            await import('@/app/[locale]/(home)/_lib/loadHomeAnalysisCards');
        vi.mocked(loadHomeAnalysisCards).mockResolvedValueOnce([
            { symbol: 'MSFT' },
        ] as never);
        const tree = await Home({ params: Promise.resolve({ locale: 'ko' }) });
        const flat = JSON.stringify(tree, (_key, value) =>
            typeof value === 'function' ? value.name : value
        );
        const sample = flat.indexOf('"HomeAnalysisCards"');
        expect(sample).toBeGreaterThan(-1);
        expect(flat.indexOf('HomeHero')).toBeLessThan(sample);
        expect(sample).toBeLessThan(flat.indexOf('"data-home-watchlist"'));
    });

    it('카드가 없으면 종목 카드 구역을 두지 않는다', async () => {
        const { default: Home } = await import('../(home)/page');
        const tree = await Home({ params: Promise.resolve({ locale: 'ko' }) });
        const flat = JSON.stringify(tree, (_key, value) =>
            typeof value === 'function' ? value.name : value
        );
        expect(flat).not.toContain('"HomeAnalysisCards"');
    });

    // 회원의 관심종목은 서버에만 있어 첫 페인트 전에 있는지 모른다. 새 기기에서도 자기 종목이 먼저 보이게 회원은 늘 올린다.
    it('globals.css가 회원과 본 종목이 있는 비회원의 관심종목 카드를 맨 앞으로 올린다', async () => {
        const css = await readGlobalsCss();
        expect(css).toContain(
            ":root[data-auth-hint='member'] [data-home-watchlist], :root[data-home-symbols] [data-home-watchlist] { order: -1; }"
        );
    });

    it('globals.css가 lg 미만 회원과 다시 온 사람 화면에서 히어로 소개 블록을 감춰 관심종목을 첫 화면에 올린다', async () => {
        const css = await readGlobalsCss();
        expect(css).toContain(
            "@media (width < 64rem) { :root[data-auth-hint='member'] [data-home-hero-guest-only], :root[data-home-symbols] [data-home-hero-guest-only] { display: none; } }"
        );
    });

    it('globals.css가 회원과 다시 온 사람 자리의 자리표시자 높이를 잡는다', async () => {
        const css = await readGlobalsCss();
        expect(css).toContain(
            ":root[data-auth-hint='member'] [data-home-watchlist-skeleton], :root[data-home-symbols] [data-home-watchlist-skeleton] { min-height: 11.625rem; }"
        );
        expect(css).toContain(
            "@media (width >= 40rem) { :root[data-auth-hint='member'] [data-home-watchlist-skeleton], :root[data-home-symbols] [data-home-watchlist-skeleton] { min-height: 9.25rem; } }"
        );
        expect(css).toContain(
            "@media (width >= 64rem) { :root[data-auth-hint='member'] [data-home-watchlist-skeleton], :root[data-home-symbols] [data-home-watchlist-skeleton] { min-height: 16.125rem; } }"
        );
    });
});

describe('홈 카드의 시간', () => {
    it('한 화면에 읽을 카드가 많을수록 오래 머문다', async () => {
        const css = await readGlobalsCss();
        expect(css).toContain(
            '.home-card-timer, .home-card-ring { --home-card-time: 6s; }'
        );
        expect(css).toContain(
            '@media (width >= 40rem) { .home-card-ring { --home-card-time: 10s; } }'
        );
        expect(css).toContain(
            '@media (width >= 64rem) { .home-card-ring { --home-card-time: 12s; } }'
        );
    });

    // 전역 규칙이 시간을 0.01ms로 줄이면 카드가 쉬지 않고 넘어간다.
    it('움직임 줄이기 설정에서도 시간은 그대로다', async () => {
        expect(await readGlobalsCss()).toContain(
            '@media (prefers-reduced-motion: reduce) { .home-card-timer, .home-card-ring { animation-duration: var(--home-card-time) !important; } }'
        );
    });
});
