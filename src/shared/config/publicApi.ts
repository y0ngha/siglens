/**
 * SigLens public API (`/api/v1/*`) 상수의 단일 출처.
 *
 * 한도 숫자는 출발값이다 — 운영 지표를 본 뒤 여기 한 곳만 고친다.
 * SKILL.md 생성기와 `/api/v1/me`, 테스트가 모두 이 값을 읽으므로 문구에 숫자를
 * 따로 적지 않는다.
 */

/** 경로 접두. 라우트 폴더(`src/app/api/v1`)와 SKILL.md의 curl 예시가 같은 값을 쓴다. */
export const PUBLIC_API_BASE_PATH = '/api/v1';

/**
 * 문서 경로(`PUBLIC_API_BASE_PATH` 아래). 전체 출시 상태에서는 인증 없이 받고, 지정 회원 전용 상태에서는 그 회원만 받는다. 라우트 폴더, OpenAPI 문서의 `paths`,
 * `/developers`의 내려받기 링크가 같은 값을 쓴다.
 */
export const PUBLIC_API_DOC_PATHS = {
    skill: '/skill',
    openapiJson: '/openapi.json',
    openapiYaml: '/openapi.yaml',
} as const;

/** 키를 담는 환경 변수 이름. SKILL.md·계정 화면 시작 가이드·`/developers`·curl 예시가 같은 이름을 쓴다. */
export const API_KEY_ENV_NAME = 'SIGLENS_API_KEY';

/**
 * 문서에 적는 로케일 헤더 이름(SKILL.md와 같은 표기). 라우트가 읽는 값(`ANALYSIS_LOCALE_HEADER`)은 소문자
 * 정규형이라 HTTP 헤더 이름의 대소문자 무시로만 같다 — 테스트가 둘이 같은 헤더를 가리킴을 고정한다.
 */
export const LOCALE_HEADER_DOC_NAME = 'X-Siglens-Locale';

/** 개발자 포털(`/developers`)의 로케일 접두사 없는 경로. */
export const DEVELOPERS_PATH = '/developers';

/**
 * `/developers` 본문 마지막 갱신일 — 본문(`messages/*.json`의 `views.developers`)이나 문서 구성을 고치면
 * 함께 올린다. 화면 하단 "마지막 업데이트", JSON-LD `dateModified`, 정적 sitemap `lastmod`가 이 값 하나를 읽는다
 * (배포 시각을 쓰면 본문을 안 고친 배포까지 "갱신됨"으로 나간다). 도구 목록은 코어에서 와서 따로 올릴 필요가 없다.
 */
export const DEVELOPERS_UPDATED_AT = new Date('2026-10-29T00:00:00+09:00');

/** 키 원문 접두. 이 접두로 시작하지 않는 Bearer 값은 DB를 보기 전에 거절한다. */
export const API_KEY_PREFIX = 'slk_';

/** 접두 뒤 base62 무작위 문자 수 (≈238 bit). */
export const API_KEY_RANDOM_LENGTH = 40;

/** 목록에 보여 줄 접두 길이: `slk_` + 무작위 6자. */
export const API_KEY_DISPLAY_PREFIX_LENGTH = API_KEY_PREFIX.length + 6;

/** 회원당 활성(폐기되지 않은) 키 상한. */
export const API_KEY_MAX_ACTIVE_PER_USER = 5;

export const API_KEY_NAME_MAX_LENGTH = 64;

/**
 * 인증 조회 결과(키 해시 → 주체)의 Redis 캐시 TTL.
 * 폐기와 탈퇴는 묘비 키(`siglens-api:revoked:{hash}`)로 즉시 반영된다 — 캐시 적중에서도
 * 묘비를 함께 읽는다. 이 TTL은 등급·이메일 인증 상태 변화가 반영되는 최대 지연이다.
 */
export const API_KEY_AUTH_CACHE_TTL_SECONDS = 60;

/** `last_used_at`을 갱신하는 최소 간격(쓰기 폭주 방지). */
export const API_KEY_LAST_USED_THROTTLE_SECONDS = 60;

/** 요청 본문 상한(바이트 근사: 문자 수). 도구 인자는 심볼 몇 개 수준이라 넉넉하다. */
export const PUBLIC_API_MAX_BODY_CHARS = 8_192;

export const PUBLIC_API_RATE_BUCKETS = ['data', 'ai'] as const;
export type PublicApiRateBucket = (typeof PUBLIC_API_RATE_BUCKETS)[number];

export interface PublicApiRateLimit {
    readonly perMinute: number;
    readonly perDay: number;
}

/**
 * 회원(userId) 단위 고정 창 한도 — 키를 폐기·재발급해도 카운터가 이어진다. `data`는 데이터 도구 전부, `ai`는 캐시 미스로 LLM을 부르는
 * 분석 생성 시도(`run_fresh_analysis`가 캐시 미스로 사용자 키 LLM을 부를 때만 소비; 캐시 적중은 `data`만 쓴다). 회원 tier와 무관하게 같다(1차).
 */
export const PUBLIC_API_RATE_LIMITS: Readonly<
    Record<PublicApiRateBucket, PublicApiRateLimit>
> = {
    data: { perMinute: 60, perDay: 3_000 },
    ai: { perMinute: 10, perDay: 200 },
};

/**
 * 폐기한 키 해시의 묘비(tombstone) TTL. 인증 캐시 TTL보다 길어야 한다: 폐기 직전에 DB를
 * 읽은 진행 중 요청이 폐기 뒤에 캐시를 다시 써도(최대 요청 시간 + 캐시 TTL 동안 살아 있다)
 * 그 항목이 만료될 때까지 묘비가 인증을 막는다. 2배 = 캐시 TTL + 요청 시간 여유.
 */
export const API_KEY_REVOKED_TOMBSTONE_TTL_SECONDS =
    API_KEY_AUTH_CACHE_TTL_SECONDS * 2;

/**
 * 공개 API의 도구 결과 크기 상한(문자 수). 에이전트의 상한(4,000 / 6,000 / 16,000)은 여러
 * 단계가 쌓이는 LLM 컨텍스트를 지키려는 값이지만, API는 요청 하나가 도구 하나라 컨텍스트가
 * 자라지 않는다. 그래서 같은 형태의 결과를 덜 자르도록 올린다:
 * - `standard` 16,000: 에이전트 기본값의 4배. 잘리는 일을 드물게 하되 응답이 ~16KB를 넘지 않는다.
 * - `aggregate`/`economy`/`investorFlows`/`guide` 24,000: 시장·경제 종합·수급 요약과 가이드 본문은 에이전트에서 6,000~20,000으로
 *   접히던 값이다.
 * - `cachedAnalysis` 32,000: 에이전트 상한(16,000)의 2배. 2026-09 실측 가장 큰 기술 분석
 *   (~8,300자)에 쉬운 말 재작성이 붙어도 여유가 있다. 예산도 같은 값(요청당 분석 도구 1회).
 * - `bars` 9,200: 에이전트의 `BARS_RESULT_MAX_CHARS`와 같은 값이다(값을 맞춰 두려고 같게 했을 뿐 둘은 독립이다).
 *   `get_bars_indicators`는 실행기가 `ToolRuntime.barsResultMaxChars`로 넘기는 이 값(에서 `annotate` 몫을 뺀 것)에 맞춰
 *   오래된 봉부터 줄이므로 결과가 이 상한을 넘어 `{ truncated, preview }`로 무너지지 않는다. 기본 요청(30봉)이 봉을 잃지
 *   않는 크기다. 2027-01-01에 계산된 관계 값(이동평균 위치, 세션 합계, RSI 다이버전스 등)이 결과에 더해져 에이전트 상한과 함께 올렸고, 근거는
 *   `BARS_RESULT_MAX_CHARS`의 주석에 있다.
 * `get_news`는 자체 예산(8,000)으로 요약·항목을 줄이며, `news` 칸은 실행기가 그 결과를 다시 자르지 않게 같은 값을 둔 것이다.
 */
export const PUBLIC_API_RESULT_CAPS = {
    standard: 16_000,
    bars: 9_200,
    aggregate: 24_000,
    economy: 24_000,
    investorFlows: 24_000,
    guide: 24_000,
    // `get_macro_quotes`는 지정 회원 전용 상태의 MCP에서만 쓰인다(`ownerOnlyTools.ts`).
    macroQuotes: 24_000,
    // `get_company_filings`는 공개 API에도 나간다. 에이전트 상한(실측 최악 + 여유)보다 넉넉한 값을 둬 잘리지 않게 한다.
    companyFilings: 24_000,
    // `get_x_posts`는 공개 API에서 제외된 도구라 쓰이지 않는다 — 타입이 요구하는 칸이라 임의 값(24,000)을 둔다.
    xPosts: 24_000,
    // `get_index_history_stats`는 지정 회원 전용 상태의 MCP에서만 쓰인다(`ownerOnlyTools.ts`).
    indexHistory: 24_000,
    // `get_swing_history`는 지정 회원 전용 상태의 MCP에서만 쓰인다(`ownerOnlyTools.ts`).
    swingHistory: 24_000,
    // `get_price_stats`는 지정 회원 전용 상태의 MCP에서만 쓰인다(`ownerOnlyTools.ts`).
    priceStats: 24_000,
    // `get_analyst_views`는 지정 회원 전용 상태의 MCP에서만 쓰인다(`ownerOnlyTools.ts`).
    analystViews: 24_000,
    // `get_news`는 이 상한이 아니라 자체 예산(에이전트와 같은 8,000자)으로 요약·항목을 줄인다 — 같은 값을 둬 실행기가 다시 자르지 않게 한다.
    news: 8_000,
    // `get_fundamentals`는 공개 API에서 `standard`와 같은 값이다 — 에이전트 쪽 자체 상한(6,500)이 공개 응답을 줄이지 않게 한다.
    fundamentals: 16_000,
    // `web_search`는 공개 API에서 제외된 도구라 쓰이지 않는다 — 타입이 요구하는 칸이라 임의 값(24,000)을 둔다.
    webSearch: 24_000,
    // `get_my_watchlist`는 지정 회원 전용 상태의 MCP에서만 쓰인다(`ownerOnlyTools.ts`).
    watchlist: 24_000,
    cachedAnalysis: 32_000,
    cachedAnalysisBudget: 32_000,
} as const;

/**
 * `get_chart_data`(봉 + 전 지표 시계열, 공개 API 전용)의 상수. 봉 수 한도는 스키마(`minimum`/`maximum`)와 SKILL.md가
 * 같은 값을 읽는다.
 *
 * `maxResponseChars`는 응답 JSON 전체(라우트의 `{ data, meta }` 봉투와 `data.meta`까지)의 문자 수 안전 상한이다. 모든 지표를 요청했을 때의 실측 크기는 아래
 * `PUBLIC_API_CHART_DATA_MEASURED_SIZES`에 한 곳으로 모았고 모두 이 상한 안이라 정상 요청은 닿지 않는다 —
 * 예상 밖으로 숫자가 긴 자산을 위한 마지막 방어선이다.
 * 넘으면 최신 봉부터 남기고 오래된 봉을 줄이며 `data.meta.barsLimitedBySize`가 알린다.
 * 다른 도구의 16,000~32,000자 상한(`PUBLIC_API_RESULT_CAPS`)은 LLM 컨텍스트를 지키려는 값이라 이 도구에 맞지 않고,
 * 잘린 `{ truncated, preview }` 봉투는 시계열에는 쓸모가 없어서 봉 수를 줄이는 쪽을 택했다.
 */
export const PUBLIC_API_CHART_DATA = {
    tool: 'get_chart_data',
    defaultBars: 100,
    minBars: 1,
    maxBars: 500,
    maxResponseChars: 500_000,
} as const;

/**
 * MCP 엔드포인트(`/api/v1/mcp`)의 상수.
 *
 * `maxResultChars`: MCP 결과는 클라이언트 모델의 컨텍스트에 통째로 들어간다. `PUBLIC_API_RESULT_CAPS`의 가장 큰 도구
 * 상한(32,000자)은 그대로 통과하고, 지표 전부를 담은 `get_chart_data`(기본 봉 수에서
 * `PUBLIC_API_CHART_DATA_MEASURED_SIZES.equity.short`)는 넘는 값으로 잡았다. 넘으면
 * 자르지 않고 줄여서 다시 부르라는 오류를 준다.
 * `maxRequestChars`: JSON-RPC 봉투까지 포함한 요청 본문 상한. 가장 큰 요청은 분석 답변을 통째로 싣는 `submit_analysis`라, core가
 * 받는 답변 상한(100,000자)에 봉투와 JSON 이스케이프 여유를 더했다.
 */
export const PUBLIC_API_MCP = {
    serverName: 'siglens',
    version: '1.0.0',
    maxResultChars: 50_000,
    maxRequestChars: 120_000,
} as const;

/**
 * 클라이언트 모델이 쓰는 분석(MCP의 `prepare_analysis` → `submit_analysis`)의 상수.
 *
 * `stateTtlSeconds`: 프롬프트를 받은 뒤 답변을 낼 수 있는 시간. 모델이 긴 답을 쓰고 고쳐 내기에 넉넉하고, 그보다 오래된 봉으로
 * 쓴 분석은 받지 않는다.
 * `resultTtlSeconds`: 회원이 만든 기술·펀더멘털·뉴스·옵션 분석을 그 회원의 종합 분석이 재료로 쓸 수 있는 시간.
 * `intradayResultTtlSeconds`: 그중 분봉의 기술적 분석에 쓰는 더 짧은 시간.
 * `maxPromptChars`: `prepare_analysis` 결과가 이만큼 길 수 있다고 클라이언트에 알리는 값(도구 목록의 `_meta`). 서버가 자르는
 * 상한은 아니다. Claude Code는 5만 자를 넘는 결과를 파일로 돌리므로 알려야 통째로 읽는다. 시스템 지시문, 프롬프트, 응답 스키마를
 * 더한 실제 크기는 가장 긴 기술적 분석이 12만 자 안팎이고, 나머지 종류는 1만~3만 자다(2026-12, 실제 종목).
 */
export const PUBLIC_API_CLIENT_ANALYSIS = {
    stateTtlSeconds: 3_600,
    resultTtlSeconds: 86_400,
    intradayResultTtlSeconds: 3_600,
    maxPromptChars: 300_000,
} as const;

/**
 * `get_chart_data`에 **모든 지표**를 요청했을 때의 응답 JSON 문자 수(2026-10, 결정적 합성 일봉 1,000개를 실제
 * `calculateIndicators` → `roundIndicators` → `buildChartData`에 통과시켜 잼; 실제 FMP 데이터가 아니다). 문서
 * (SKILL.md·OpenAPI)와 `maxResponseChars` 근거가 모두 이 값을 읽는다. 측정한 봉 수는 `shortBars`·`longBars`
 * 리터럴이며 `defaultBars`·`maxBars`와 같아야 한다(테스트가 고정한다) — 그래야 문서의 "N봉일 때 약 M자"가 맞다.
 * 값은 백 자리로 반올림했다. `lowPricedCrypto`는 가격이 $0.00002 수준이라 숫자가 길다.
 */
export const PUBLIC_API_CHART_DATA_MEASURED_SIZES = {
    shortBars: 100,
    longBars: 500,
    equity: { short: 64_800, long: 316_000 },
    lowPricedCrypto: { short: 84_300, long: 414_500 },
} as const;
