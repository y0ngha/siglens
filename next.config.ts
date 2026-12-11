import bundleAnalyzer from '@next/bundle-analyzer';
import { createRequire } from 'module';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';
import { CDN_CACHE_TAG_HEADER_RULES } from './src/shared/config/cdnCacheTags';
import { FEAR_GREED_DATA_REWRITES } from './src/shared/config/fearGreedData';

const require = createRequire(import.meta.url);

const withBundleAnalyzer = bundleAnalyzer({
    enabled: process.env.ANALYZE === 'true',
});

// TypeScript 7 + Next 16.3: 빌드타임 타입체크는 TypeScript CLI(`tsc`)로 돈다.
// Next 16.3부터 `experimental.useTypeScriptCli` 기본값이 true라 레거시 JS API
// (`typescript/lib/typescript.js`, TS 7에는 없음) 대신 `tsc`를 실행한다 — `next build`의
// "Running TypeScript" 단계가 이것이다(TS 7이라 수 초).
// 16.2까지는 JS API가 없어서 `@typescript/native-preview`를 "네이티브 컴파일러" 신호로 두고
// 타입체크를 건너뛰게 했는데, CLI 모드에서는 그 신호를 보지 않는다. 패키지는 에디터의
// 네이티브 언어 서버(tsgo)용으로만 남아 있다(docs/conventions/TOOLCHAIN.md).
// 타입 안전성의 기준은 여전히 `yarn typecheck`(tsc --noEmit, TS7)다 — pre-push + CI.
const nextConfig: NextConfig = {
    // self-host: Docker 최소 번들(.next/standalone + server.js)
    output: 'standalone',

    // Next 16.3부터 `next dev`가 AGENTS.md(없으면 CLAUDE.md)에 버전별 "agent rules" 블록을
    // 자동으로 써넣는다(`next/dist/server/lib/generate-agent-files.js`, 기본 true). 이 저장소의
    // AGENTS.md·CLAUDE.md는 직접 관리하는 문서라 `yarn dev`만 돌려도 워킹트리가 더러워지고,
    // 에이전트가 그 블록을 무심코 커밋하거나 Next 버전을 올릴 때마다 문서가 흔들린다. 끈다.
    agentRules: false,

    // ISR/fetch 캐시를 S3로 외부화(디스크풀 방지). production + 버킷 설정 시에만 등록.
    // dev/E2E(버킷 없음)는 기본 파일시스템 캐시로 동작.
    // offline build(SIGLENS_OFFLINE_BUILD=1)는 핸들러를 끈다 — prerender 중 S3 +
    // Upstash tag store에 접근하므로 프로덕션 credential 없는 로컬 pre-push 빌드와 맞지 않는다.
    cacheHandler:
        process.env.NODE_ENV === 'production' &&
        process.env.ISR_CACHE_BUCKET &&
        process.env.SIGLENS_OFFLINE_BUILD !== '1'
            ? require.resolve('./cache-handler/index.mjs')
            : undefined,
    // 인스턴스 로컬 L1을 끄고 모든 read/write를 핸들러로 보낸다는 의도.
    // ⚠️ 실제로는 이 값을 Next 기본 `FileSystemCache`만 소비한다(next/dist/server/lib/
    // incremental-cache/file-system-cache.js). 위 `cacheHandler`가 등록된 프로덕션에서는
    // 애초에 끌 L1이 없어 **no-op**이고, 핸들러가 없는 dev/E2E에서만 실효가 있다.
    // 남겨두는 이유는 그 dev/E2E 경로와, 핸들러가 비활성일 때의 명시적 의도 표명이다.
    cacheMaxMemorySize: 0,

    // ⚠️ next/image 최적화 캐시(IMAGE kind)는 디스크에 유지한다(정적 에셋이라 작음, ~8KB).
    // images.customCacheHandler를 true로 켜지 말 것 — IMAGE까지 S3로 보내면 불필요한
    // 비용/복잡도만 늘고 디스크풀과 무관하다(외부화 대상에서 의도적 제외, spec §4.2).

    // serverExternalPackages 부재는 의도된 것(L3) — 다시 추가하지 말 것.
    // 과거 'postgres'를 serverExternalPackages에 넣었다가 E2E prod build가 깨졌다:
    // 정적 페이지 prerender 중 DB 클라이언트(postgres)가 실제 실행되는데 external 처리로
    // 번들에서 빠져 빌드가 실패(MEMORY: e2e_prerender_executes_clienttest 참고).
    // 프로덕션 DB도 이제 같은 postgres-js 드라이버(src/shared/db/client.ts)를 쓴다 —
    // E2E/prod 모두 번들에 들어가는 순수 JS라 external로 분리할 이유가 없다.
    // external 후보가 생기면 반드시 `E2E_TEST=1 yarn build`로 검증한 뒤에만 추가한다.

    /*
     * 오리진에서 gzip을 건다.
     *
     * 원래는 "CloudFlare가 엣지에서 brotli로 압축하니 이중압축을 피하자"는 이유로
     * 껐는데, 프로덕션 실측 결과 **그 전제가 성립하지 않았다**:
     *
     *   - `/_next/static/**`(CSS·JS) → `content-encoding: br` ✅
     *   - HTML 문서(`/`, `/AAPL`, `/market` …) → `content-encoding` 헤더 자체가 없음 ❌
     *     (`Accept-Encoding: br, gzip`으로 요청해도 바이트 수가 동일하고,
     *      `cf-cache-status: MISS`로 강제해도 마찬가지)
     *
     * 그래서 홈이 998KB, `/AAPL`이 728KB짜리 **비압축** HTML로 나갔고 Lighthouse가
     * 이를 그대로 집어냈다(`document-latency-insight`: 669KiB 절감 가능,
     * 데스크톱 LCP 4.2s / FCP 3.0s / 성능 63점).
     *
     * **대가가 있다 — 정적 자산은 brotli를 잃는다.** Next의 압축 미들웨어는
     * gzip/deflate만 협상하고 라우트별로 끌 수 없다(all-or-nothing). 그래서 켜는
     * 순간 `/_next/static/**`도 오리진에서 gzip이 붙고, CloudFlare는 이미
     * `content-encoding`이 있는 응답을 재압축하지 않으므로 지금 받고 있는 `br`이
     * gzip으로 내려앉는다. 홈 기준 실측 손익:
     *
     *   HTML   비압축 1,021KB → gzip 201KB   =  **-820KB** (매 요청)
     *   정적   brotli 439KB  → gzip 496KB   =  **+57KB**  (1년 immutable 캐시라 첫 방문만)
     *   ────────────────────────────────────────────────
     *   순이득 763KB
     *
     * **더 나은 해법이 있다면 그쪽이 맞다**: CloudFlare에서 `text/html`에 Compression
     * Rule을 걸면 HTML은 brotli(173KB, gzip보다 28KB 더 작음)로 나가고 정적 자산의
     * brotli도 지켜지며 오리진 CPU는 0이다. 엣지가 HTML만 압축하지 않던 원인은
     * 2026-09-26에 규명됐다 — Next가 붙이는 **강한 ETag**다(아래 `generateEtags` 주석).
     * 그래도 이 플래그는 유지한다: 롱테일은 엣지 MISS가 대부분이라 서울 오리진 →
     * 미국 엣지(Googlebot) 구간을 건너는데, 그 구간은 gzip(~40KB)이 비압축(~210KB)보다 싸다.
     *
     * CPU 비용은 과소평가하지 말 것: CF HTML 히트율은 실측 36.7%라
     * 나머지는 오리진까지 오고, RSC 페이로드도
     * 압축 대상이다. t4g는 버스터블이라 배포 후 `CPUUtilization`과
     * `CPUCreditBalance`를 한 트래픽 주기 동안 지켜본 뒤 전체 롤아웃할 것.
     *
     * SSE는 영향 없다 — `/api/analysis/stream`과 `/api/sse-probe`가 보내는
     * `Cache-Control: no-transform`에서 압축 미들웨어가 빠진다(실측 확인).
     */
    compress: true,

    /*
     * HTML/RSC 응답에 ETag를 붙이지 않는다. **CloudFlare가 강한 ETag 응답을 압축하지 않기 때문이다.**
     *
     * 2026-09-26 프로덕션 실측(같은 캐시 키에 첫 요청의 Accept-Encoding만 바꿔 재현):
     *
     *   - 첫 요청이 `Accept-Encoding: identity`(압축 미지원 봇 등)면 엣지는 비압축 본문 +
     *     강한 ETag를 캐시하고, **이후 gzip/br 요청에도 그 비압축 본문을 그대로** 낸다.
     *     `/NRICX` 오리진 gzip 39KB → 엣지 HIT 209KB, `/MSFT/options` 565KB.
     *   - ETag가 없는 응답(`/sitemap-popular.xml`, `robots.txt`)은 똑같이 identity로 채워도
     *     이후 요청에 엣지가 br로 압축한다(436KB → 9.7KB).
     *   - 엣지가 인코딩을 **바꿔** 압축하면(오리진 gzip → zstd/br) ETag가 벗겨진다(`/MSFT`).
     *     오리진 gzip을 그대로 넘길 때는 강한 ETag가 남는다(`/AAPL`, `/NVDA/news` — 크롬 헤더 실측).
     *
     * 잃는 것은 조건부 요청(`If-None-Match` → 304)이다:
     *   - Googlebot: 실익이 없었다. GSC 크롤 통계 응답 분포에 304가 없다(200 98%). HTML은
     *     ISR 6h마다 가격이 바뀌어 본문 해시가 달라지고, 롱테일은 며칠~몇 주 간격으로 온다.
     *   - 실사용자 재방문: **실제로 잃는다.** 브라우저에 줄 freshness가 없어(`s-maxage`만,
     *     `max-age`·`Last-Modified` 없음) 재방문마다 조건부 GET을 보내는데, 위처럼 gzip이
     *     그대로 나간 페이지는 지금 304를 받고 있다. 끄면 같은 ISR 주기 안의 재방문도
     *     압축 본문 전체(종목 페이지 ~40~60KB)를 다시 받는다. 오염된 객체의 비압축 209~565KB를
     *     매번 받던 것보다는 싸다고 보고 감수한다 — 배포 후 재방문 트래픽을 관찰할 것.
     *   - 엣지 → 오리진 재검증은 서울 리전 터널 왕복 ~16ms라 304로 아낄 게 거의 없다.
     *   - 대시보드 쪽 원인은 캐시 룰의 "Respect strong ETags"였다. 2026-09-26 전 룰에서 OFF로
     *     바꾼 직후 실측: 새 캐시 키·기존 오염 객체 모두 즉시 압축됐다(`/NRICX` 209KB → br 35KB,
     *     `/MSFT/options` 565KB → zstd 84KB). 단 CloudFlare는 ETag를 약한 ETag(`W/`)로 바꾸지
     *     않고 **아예 벗겼다**(gzip·zstd·identity 전부) — 즉 토글만 꺼도 재방문 304는 없다.
     *     그래서 이 플래그의 추가 비용은 0이고, 누가 그 토글을 다시 켜도 오염이 재발하지
     *     않게 하는 가드로 남긴다.
     *   - `Last-Modified`도 내지 않으므로 재검증 수단은 없다. 304를 되살리려면 이 플래그와
     *     토글을 함께 봐야 하고, 되살린 뒤에는 위 재현(identity로 채우고 gzip/br 요청)으로
     *     엣지 압축이 유지되는지 반드시 다시 실측할 것.
     */
    generateEtags: false,

    allowedDevOrigins: ['172.30.1.26'],

    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'lh3.googleusercontent.com',
            },
        ],
    },

    // React Compiler (Next.js 16 stable)
    reactCompiler: true,

    // streaming metadata 비활성화. Next.js 16은 generateMetadata가 async이고 layout/page에
    // async work(자산 정보·봉 읽기 등)가 있으면 shell을 먼저 flush한 뒤 metadata를 body 끝에
    // streaming inject한다. Googlebot 등 default htmlLimitedBots 매치 UA는 head로 받지만
    // Naver Yeti, KakaoTalk 등 매치되지 않는 봇은 body에서 OG/canonical을 못 읽어 SNS
    // 미리보기·검색 시그널이 깨진다. /.*/로 모든 UA를 blocking 경로로 강제해 metadata가 항상
    // head에 박히도록 보장한다 — 의도된 설정이고 바꾸지 않는다.
    //
    // 비용(2026-10 서버 성능 감사로 재확인): generateMetadata는 더 이상 "캐시된 자산 정보 +
    // 문자열 빌드"만이 아니다. 차트(`/[symbol]`)·공포탐욕 탭 메타는 봉 캐시(`bars-static`/세션 봉)를,
    // options 탭 메타는 Yahoo 옵션 시장 여부(`options:has`)를, 뉴스 카테고리 메타는 목록을 기다린다.
    // 그래도 이 플래그 때문에 늘어나는 지연은 사실상 없다:
    //   - ISR 캐시 hit은 저장된 HTML을 그대로 서빙한다(메타 재계산 없음).
    //   - 캐시 miss 렌더는 prerender 경로라 어차피 전체를 버퍼링한 뒤 보낸다 — 스트리밍으로
    //     shell을 먼저 보내는 이득이 원래 없다.
    //   - 메타와 본문은 같은 캐시 엔트리(`unstable_cache`·`React.cache`)를 공유해 같은 읽기를
    //     두 번 하지 않는다.
    // 다시 볼 때: cacheComponents/PPR을 켜서 miss 렌더가 실제로 스트리밍되게 되면, 그때는 메타의
    // 느린 읽기가 TTFB에 그대로 얹히므로 이 값을 재검토한다.
    htmlLimitedBots: /.*/,

    // skills/ 디렉토리는 fs.readdir로 동적 접근하므로 Vercel이 자동 추적하지 못한다.
    // 명시적으로 포함시켜 Server Actions에서 파일을 읽을 수 있도록 한다.
    //
    // 참고: ISR cache-handler(cache-handler/**/*.mjs)는 여기 없다 — 의도적이다.
    // 핸들러는 Dockerfile의 명시적 COPY + require.resolve 게이트로 결정적으로 번들된다
    // (tracing 휴리스틱보다 강함). 따라서 outputFileTracingIncludes에 없어도 누락이 아니다.
    outputFileTracingIncludes: {
        '/**': ['./skills/**/*'],
    },

    // cacheComponents (Next.js 16 PPR + 'use cache' directive)는 임시 비활성.
    // 활성 상태에서 모든 [symbol] 라우트가 "Couldn't find all resumable slots"
    // 에러로 client fallback rendering으로 떨어져 SEO bot이 metadata를 못 보는
    // 문제가 발생했음(이슈 #439 참조). 표준 SSR로 임시 회귀 후 root cause
    // 진단 + 안전한 fix가 마련되면 재활성화. 재활성화 시 options-market-open
    // (stale 1m / revalidate 5m / expire 30m), options-market-closed
    // (5m / 30m / 2h), options-weekend (1h / 6h / 1d) cacheLife profile도
    // 함께 부활시킬 것.

    // Next 16.3에서 기본 ON이 된 클라이언트 라우터 플래그(`validateRSCRequestHeaders`,
    // `prefetchInlining`, `varyParams`, `optimisticRouting`, `appNewScrollHandler`)는 기본값 그대로 둔다
    // (`appNewScrollHandler`는 16.4에서 플래그가 아니라 기본 동작이 됐다).
    // CDN 캐시 규칙이 기대는 계약 — "RSC 요청은 항상
    // `RSC` 헤더와 `_rsc` 쿼리를 함께 달고, `_rsc` URL은 `text/x-component`만 받는다" — 을 16.3.6
    // 프로덕션 빌드에서 실제 클라이언트 내비게이션으로 확인했다(2026-09-24, 위반 0, 307 0).
    // 16.3.8은 `next/dist/client`가 버전 문자열 외에 16.3.6과 같아 실측을 다시 하지 않았다.
    // 16.4.2(2026-10-23)는 `next/dist/client`가 바뀌었지만 요청을 만드는 부분 — `createFetch`
    // (fetch-server-response.js), `set-cache-busting-search-param.js`, `app-router-headers.js` —
    // 과 base-server의 `validateRSCRequestHeaders` 분기는 16.3.8과 같음을 소스로 확인했다.
    // 16.4.6(2026-11-29)도 위 세 파일이 16.4.2와 같고, base-server 변경은 dev 서버 HMR뿐이다.
    // 브라우저 실측은 이 컨테이너에서 못 했으므로 배포 뒤 같은 방법으로 다시 잴 것.
    // 16.4에서 새로 기본 ON인 `strictRouteMatching`·`explicitParallelRouteChildren`은 parallel
    // route(`@slot`)가 없어 영향이 없고, `turbopackSharedRuntime`(공용 runtime.js + HTML 인라인
    // 부트스트랩)은 CSP에 `script-src`가 없어 막히지 않는다. 나머지(`collapseAdapterRoutes`는
    // adapter 전용, `imgOptMozjpeg`, `reactBrowserBailout`)도 기본값 그대로 둔다.
    // `validateRSCRequestHeaders`는 `_rsc`가 헤더 해시와 다르면 올바른 URL로 307을 보내므로
    // URL만 키로 쓰는 CF 캐시에 다른 변종이 섞이는 것을 오히려 막는다. 전역 링크는
    // `prefetch={false}`라 `prefetchInlining` 경로는 실측상 발생하지 않았다(7개 페이지 0건).
    // 플래그를 바꾸거나 Next를 올릴 때는 같은 계약을 다시 확인할 것.

    // Turbopack (Next.js 16 기본값이나 명시)
    turbopack: {
        root: import.meta.dirname,
    },

    // /sitemap.xml을 API Route Handler로 리라이트.
    // app/sitemap.ts 메타데이터 파일이 [symbol] 다이나믹 라우트에 우선순위를 뺏기는
    // Next.js 16 버그 회피 — 리라이트는 라우팅보다 먼저 실행되어 [symbol] 간섭 불가.
    //
    // sitemap index 분할로 sub-sitemap도 일관된 외부 경로(/sitemap-*.xml)로
    // 노출한다 — sitemap index에서 노출하는 sub-sitemap URL과 실제 라우트가
    // 일치해야 crawler가 정상 fetch.
    rewrites: async () => [
        // RSS 피드. sitemap과 같은 이유로 rewrite다 — 루트의 라우트 파일은 `[symbol]`
        // 동적 라우트에 진다. `.xml`이라 프록시 matcher를 타지 않고, ai 호스트는 라우트가
        // 404로 거른다. 경로 상수는 `shared/config/rssFeed.ts`(RSS_FEED_PATH)와 같아야 한다.
        { source: '/rss.xml', destination: '/api/rss' },
        // 시장 전용 RSS 피드(시장 글, 주요 이슈, 시장 용어 해설)와 시장별 두 피드(`/rss/market-us.xml`, `/rss/market-kr.xml`). 경로
        // 상수는 `shared/config/rssFeed.ts`(MARKET_RSS_FEED_PATH 등)와 같아야 한다.
        { source: '/rss/market.xml', destination: '/api/rss/market' },
        {
            source: '/rss/market-:market.xml',
            destination: '/api/rss/market/:market',
        },
        // 답변 엔진용 안내 파일. RSS와 같은 이유로 rewrite다(루트 라우트 파일은 `[symbol]`에 진다). `.txt`라 프록시
        // matcher를 타지 않아 두 호스트 모두 이 rewrite에 닿고, 라우트가 Host로 본문을 고른다. 경로 상수는
        // `shared/config/llmsTxt.ts`(LLMS_TXT_PATH)와 같아야 한다. `public/llms.txt`를 만들면 이 rewrite를 가린다.
        { source: '/llms.txt', destination: '/api/llms' },
        // 공포·탐욕 기록 내려받기 여섯 개(`/fear-greed/data.csv` 등). RSS와 같은 이유로 rewrite다
        // — 루트 쪽 파일은 `[locale]/[symbol]`에 진다. `.csv`는 프록시 matcher의 확장자 제외
        // 목록에 있어 rewrite가 로케일·심볼 정규화가 붙지 않은 원래 경로를 본다(`.json`도 마찬가지).
        ...FEAR_GREED_DATA_REWRITES,
        { source: '/sitemap.xml', destination: '/api/sitemap' },
        { source: '/sitemap-static.xml', destination: '/api/sitemap/static' },
        { source: '/sitemap-popular.xml', destination: '/api/sitemap/popular' },
        { source: '/sitemap-crypto.xml', destination: '/api/sitemap/crypto' },
        { source: '/sitemap-market.xml', destination: '/api/sitemap/market' },
        {
            source: '/sitemap-removal-:kind.xml',
            destination: '/api/sitemap/removal/:kind',
        },
        {
            source: '/sitemap-longtail-:page.xml',
            destination: '/api/sitemap/longtail/:page',
        },
    ],

    headers: async () => [
        {
            source: '/(.*)',
            headers: [
                {
                    key: 'X-Content-Type-Options',
                    value: 'nosniff',
                },
                {
                    key: 'X-Frame-Options',
                    value: 'DENY',
                },
                {
                    // X-Frame-Options의 현대적 대체(레거시 브라우저용으로 둘 다 보낸다).
                    // 우리 페이지를 iframe에 넣는 경로는 없고, 클릭재킹으로 로그인/설정
                    // 같은 인증 화면을 감싸는 공격을 CSP 레벨에서 차단한다.
                    key: 'Content-Security-Policy',
                    value: "frame-ancestors 'none'",
                },
                {
                    key: 'Referrer-Policy',
                    value: 'strict-origin-when-cross-origin',
                },
                {
                    key: 'Strict-Transport-Security',
                    value: 'max-age=63072000; includeSubDomains; preload',
                },
            ],
        },
        // OpenTimestamps 증명(`.ots`)은 확장자 때문에 OpenDocument 템플릿 MIME으로 나간다.
        // 벤치마크 공개 파일(바이트 동결)이라 응답 헤더만 바로잡는다.
        {
            source: '/benchmark/:path*.ots',
            headers: [
                {
                    key: 'Content-Type',
                    value: 'application/octet-stream',
                },
            ],
        },
        // 배포가 HTML만 골라 퍼지하도록 응답마다 Cloudflare `Cache-Tag`를 단다. 규칙 순서가
        // 의미이므로(뒤가 이긴다) 펼친 그대로 둔다 — `src/shared/config/cdnCacheTags.ts` 참고.
        ...CDN_CACHE_TAG_HEADER_RULES,
    ],
};

// next-intl은 `i18n/request.ts`의 위치를 컴파일 타임에 알아야 한다. 이 레포는
// FSD 레이어링을 따르므로 기본 경로(`./i18n/request.ts`)가 아니라 shared 레이어에 둔다.
const withNextIntl = createNextIntlPlugin('./src/shared/i18n/request.ts');

export default withBundleAnalyzer(withNextIntl(nextConfig));
