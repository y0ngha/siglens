import { userAgent } from 'next/server';

/**
 * Next의 `userAgent().isBot`이 놓치는 봇 토큰.
 *
 * Next 내장 정규식은 Googlebot·Bingbot·소셜 카드 크롤러 + GPTBot 정도만 잡는다.
 * AI 크롤러 대부분과 기생 SEO 크롤러, 스크립트 클라이언트가 전부 통과한다 —
 * 그 구멍이 방문자 집계(`/api/presence`)를 부풀리고 AI 잡 큐를 낭비시킨다.
 *
 * 토큰 목록은 `src/app/_lib/robotsRules.ts`의 목록들과 의도적으로 겹친다. 그쪽은 크롤러에게
 * 보내는 *요청*이고 여기는 우리 쪽 *판정*이라 준수 여부와 무관하게 동작해야 한다.
 * robots.txt에 토큰을 추가할 때 여기도 같이 보는 것을 권한다.
 *
 * ⚠️ 이 함수 자체는 콘텐츠를 감추지 않는다 — 반환값만 준다.
 *
 * **2026-12-17부터 분석 스트림과 뉴스 카드 분석은 모든 봇(검색 크롤러 포함)을 캐시 전용으로 다룬다.**
 * 2026-09-27에 한 번 반대로 풀었다 — 검색 색인 봇(Googlebot·Bingbot·Yeti·Daumoa)이 캐시가 빈 종목 페이지를
 * 크롤하면 생성이 트리거되지 않아 "봇 트래픽으로 보여 표시하지 않았어요" 안내문이 색인됐기 때문이다. 지금은
 * 캐시 적중이면 사람과 같은 본문을 받고, 미스면 생성 없이 `miss_no_trigger`로 끝나 클라이언트가 평범한
 * "AI 분석 시작" 대기 화면을 그린다(`src/app/api/analysis/stream/route.ts` 상단 불변식). 비용 결정이다 —
 * technical 프리웜을 멈췄으므로 크롤러 렌더가 생성을 일으키면 피크 요금으로 되살아난다. 그 라우트의
 * 동시성 상한은 이 값을 쓰지 않는다(2026-09-27 — `canAcceptAnalysisStream`의 봇 배수 제거, 근거는 그쪽 주석
 * 참고). 이 함수의 호출부:
 * - `src/app/api/analysis/stream/route.ts` — 봇 요청을 캐시 전용 본문으로 바꾼다(`_lib/botCacheOnly.ts`)
 * - `src/entities/news-article/actions/ensureNewsCardsAnalyzedAction.ts`,
 *   `src/entities/market-news/actions/ensureMarketNewsCardsAnalyzedAction.ts` — 봇은 뉴스 카드 LLM 분석을 건너뛴다
 * - `src/entities/economy/actions/ensureEconomicEventsAnalyzedAction.ts`,
 *   `src/entities/economy/actions/ensureIndicatorTranslatedAction.ts` — 봇은 발표 이벤트 분석과 지표명 번역을 건너뛴다
 * - `src/app/api/presence/route.ts`, `src/app/api/presence/symbol/route.ts` — 방문자/조회수 집계 제외
 * - `src/app/api/ai/chat/stream/route.ts` — 에이전트 챗을 봇에게 아예 막는다(403)
 * - `src/app/ai/[locale]/_lib/handoffRedirect.ts` — 봇은 인증 핸드오프 리디렉트를 건너뛴다
 *
 * 시장·거시 브리핑과 시장 뉴스 다이제스트(`submitMarketBriefingAction`·`generateMacroBriefing`·
 * `submitMarketNewsDigestAction`)는 이 값을 직접 읽지 않고 스트림 라우트가 넘기는 `cacheOnly`를 따른다. 저장된 것이
 * 있으면 봇은 다시 만들지 않고, 아무것도 없을 때만 일반 경로로 만든다. 봇에게
 * 차단 안내문을 돌려주지 않는다 — 예전에 그 문구가 `/market`·`/economy` 렌더에 색인됐다(2026-09-17 운영 점검).
 */
const BOT_UA_RE = new RegExp(
    [
        // AI 검색·인용·학습 크롤러
        'GPTBot',
        'OAI-SearchBot',
        'ChatGPT-User',
        'ClaudeBot',
        'Claude-User',
        'Claude-SearchBot',
        'Claude-Web',
        'anthropic-ai',
        'PerplexityBot',
        'Perplexity-User',
        'Google-CloudVertexBot',
        'Gemini-Deep-Research',
        'Google-Extended',
        'GoogleOther',
        'DuckAssistBot',
        'MistralAI-User',
        'cohere-ai',
        'Bytespider',
        'Amazonbot',
        'Applebot',
        'Meta-External',
        // 메타 AI 색인 봇 — 2026-12-03부터 종목 페이지를 대량 렌더하며 분석 생성을 일으켰다
        'meta-webindexer',
        'CCBot',
        'Diffbot',
        'ImagesiftBot',
        'omgili',
        'Timpibot',
        'Webzio',
        'YouBot',
        'PetalBot',
        'magpie-crawler',
        // 기생 SEO / 백링크 크롤러
        'AhrefsBot',
        'SemrushBot',
        'MJ12bot',
        'DotBot',
        'BLEXBot',
        'DataForSeoBot',
        'Barkrowler',
        'ZoominfoBot',
        'Screaming Frog',
        // 국내 검색 봇 — Next 정규식에 없다
        'Yeti',
        'Daumoa',
        'NaverBot',
        // Next 정규식(`baiduspider`)과 겹치지만 `Baiduspider-render` 같은 변형까지 명시해 둔다
        'Baiduspider',
        // 브라우저가 아닌 클라이언트. 사람이면 이런 UA가 나올 수 없다.
        'HeadlessChrome',
        'Chrome-Lighthouse',
        'PhantomJS',
        'Scrapy',
        'python-requests',
        'aiohttp',
        'httpx',
        'curl/',
        'Wget/',
        'Go-http-client',
        'node-fetch',
        'axios/',
        'okhttp',
        'Java/',
        'PostmanRuntime',
        'HeadlessFirefox',
        // 가동 감시 서비스
        'UptimeRobot',
        'Pingdom',
        'StatusCake',
        'Better Uptime',
        'Site24x7',
    ]
        .map(token => token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('|'),
    'i'
);

/**
 * Determines whether the incoming request is a bot/crawler based on the
 * `User-Agent` header. Wraps Next.js' official `userAgent` helper so call
 * sites stay simple and so the detection can be swapped out later if needed.
 *
 * Current callers:
 * - `src/app/api/presence/route.ts` and `src/app/api/presence/symbol/route.ts` — exclude bots from visitor/view counting
 * - `src/app/api/ai/chat/stream/route.ts` — blocks bots from the agent chat entirely (403)
 * - `src/app/ai/[locale]/_lib/handoffRedirect.ts` — skips the auth handoff redirect bounce for bots
 * - `src/app/api/analysis/stream/route.ts` and
 *   `src/entities/news-article/actions/ensureNewsCardsAnalyzedAction.ts` — every bot is
 *   served stored content first: symbol analyses never trigger generation (2026-12-17), and the
 *   three hub handlers (market briefing, macro briefing, market-news digest) generate through the
 *   normal path only when nothing is stored. News-card analysis is skipped
 * - `src/entities/market-news/actions/ensureMarketNewsCardsAnalyzedAction.ts` and
 *   `src/entities/economy/actions/ensureEconomicEventsAnalyzedAction.ts` and
 *   `src/entities/economy/actions/ensureIndicatorTranslatedAction.ts` — skip the market-news card
 *   analysis, economic-event analysis and indicator-name translation the same way
 *
 * Not used for the analysis-stream concurrency-cap ceiling (removed 2026-09-27 — see the
 * long comment above and `canAcceptAnalysisStream` in `shared/lib/sse/activeStreams.ts`).
 */
export function isBot(headers: Headers): boolean {
    const userAgentHeader = headers.get('user-agent') ?? '';
    if (BOT_UA_RE.test(userAgentHeader)) return true;
    const ua = userAgent({ headers });
    return Boolean(ua.isBot);
}
