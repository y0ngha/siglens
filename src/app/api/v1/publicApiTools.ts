import 'server-only';
import {
    selectToolSetSpecs,
    type AgentToolSpec,
    type JsonSchemaProperty,
} from '@y0ngha/siglens-core';
import { API_KNOWN_MODELS } from '@/entities/siglens-api-key/lib/apiModels';
import { availableToolNames } from '@/features/agent-tools/server/createToolExecutor';
import { SIGLENS_AGENT_TOOL_SET } from '@/features/agent-tools/spec/agentToolSet';
import { CALCULATE_TOOL } from '@/features/agent-tools/spec/calculate';
import { GET_ETF_PROFILE_TOOL } from '@/features/agent-tools/spec/getEtfProfile';
import { GET_INTRADAY_WINDOW_STATS_TOOL } from '@/features/agent-tools/spec/getIntradayWindowStats';
import { GET_MARKET_CALENDAR_TOOL } from '@/features/agent-tools/spec/getMarketCalendar';
import { GET_MARKET_EXPECTATIONS_TOOL } from '@/features/agent-tools/spec/getMarketExpectations';
import { GET_MARKET_ISSUE_TOOL } from '@/features/agent-tools/spec/getMarketIssue';
import { GET_MARKET_MOVERS_TOOL } from '@/features/agent-tools/spec/getMarketMovers';
import { GET_MARKET_REPORT_TOOL } from '@/features/agent-tools/spec/getMarketReport';
import { SCAN_SYMBOLS_TOOL } from '@/features/agent-tools/spec/scanSymbols';
import {
    GET_MY_WATCHLIST_TOOL,
    PROPOSE_PRICE_ALERT_TOOL,
} from '@/features/agent-tools/spec/watchlistAlertTools';
import { TIMEFRAMES } from '@/shared/config/market';
import { CHART_DATA_TOOL_SPEC } from './chartDataToolSpec';
import { PUBLIC_TOOL_TEXTS, type PublicToolText } from './publicToolTexts';

/**
 * 에이전트가 쓰는 도구 중 공개 API에 **내보내지 않는** 것.
 *
 * - `web_search`: 서버의 검색 키(Brave/Naver) 비용이 든다 — "서버 비용 없이 사용자 BYOK 키만"이라는
 *   원칙 위반. (E2E나 검색 키가 없는 환경에서는 실행기 목록에서 이미 빠지고, 키가 있는 운영에서는
 *   허용 목록(`PUBLIC_TOOL_TEXTS`)에 없어서 나가지 않는다.)
 *
 * 공개 API는 **서버 LLM 키를 쓰지 않는다**(서버의 FMP·Yahoo 시장 데이터 키는 쓴다 — 아래). 감사(2026-10):
 *
 * `run_fresh_analysis`는 내보낸다 — 단 에이전트 구현(서버 키로 LLM 호출)이 아니라 사용자 BYOK 키만 쓰는
 * `runByokFreshAnalysis`로 간다(`executePublicTool`).
 * - 분석 생성(기술·종합·뉴스·옵션)은 모두 사용자 키로만 나간다 — 서버 키 env는 읽지 않고, core에
 *   `keyPolicy: 'byok-only'`를 보내 모델 등급·tier와 무관하게 사용자 키만 쓰게 하며, 키 없이 생성하려는
 *   호출은 core를 부르기 전에 거절한다(`resolveCallerKeyOptions`). 캐시 확인도 같은 정책으로, 적중이면
 *   키 없이 돌려주고 미스면 키 게이트 전에 `miss_no_trigger`로 끝난다.
 * - 분석 결과의 쉬운 말 재작성(`rewriteToPlainLanguage`)·언어 번역(`translateAnalysisForLocale`)은 SSE 분석
 *   라우트의 후처리일 뿐 이 경로에 없다 — 생성 언어는 core의 `locale`로 정해진다.
 *
 * 서버 키 LLM이 닿을 수 있는 곳은 두 군데였고 둘 다 막았다:
 * - `get_news`의 `ensureSymbolData`(FMP 적재 + 뉴스 카드 분석)는 `refreshSymbolData: false`로 끈다 —
 *   저장된 기사만 돌려준다.
 * - 회사명 한글 번역(`translateCompanyNames`, 서버 Gemini 키)은 `search_ticker`의 `searchTicker`와
 *   `getAssetInfo`(`resolveMarketProfile`·`resolveAssetInfoOrNull`이 거치는 길 전부, `run_fresh_analysis`의
 *   입력 조립 포함)에서 일어났다. `executePublicTool`이 도구 흐름을 `runWithoutServerLlm`으로 감싸 이 호출을
 *   건너뛴다 — 영문 이름으로 답하고, 번역 없는 결과는 웹이 읽는 캐시·임시 항목이 아니라 API 전용 키(1시간)에만
 *   남겨 웹의 번역을 막지 않으면서 반복 호출이 FMP/Yahoo를 다시 부르지 않게 한다. 번역 함수 자체도 같은 정책을 마지막으로 한 번 더 확인한다(`koreanTranslator`).
 *
 * 아래에서 "공개 API에서 제외"와 "`allowUnofficialSources: false`"는 **전체 출시 상태**(`PUBLIC_API_ENABLED`)의 규칙이다. 지정 회원
 * 전용 상태에서는 재배포가 아니므로 `ownerOnlyTools.ts`의 도구를 MCP에서 열고, 비공식 소스를 읽는 필드도 싣는다
 * (`executePublicTool`). `web_search`·`get_x_posts`·`show_chart`·`propose_price_alert`는 두 상태 모두 SiglensAI 에이전트에서만 쓴다.
 *
 * `get_analyst_views`·`get_macro_quotes`(2026-11): LLM은 부르지 않지만 Yahoo Finance의 비공식 엔드포인트
 *   (`quoteSummary`·선물/환율 `quote`·`chart`)를 읽는다. Yahoo는 재배포 약관이 없어 제3자 개발자에게 그대로
 *   내보내면 라이선스 위험이 커서 **공개 API에서는 제외**한다.
 *   `get_fundamentals`는 공개 API에 남지만, 새 Yahoo 보강 필드(`consensusAnalysts`·`consensusSource`·
 *   `priceTargetSource`·`priceTargetYahoo`·`targetSourcesDisagree`·실적 세션·대체 날짜 등)는
 *   `allowUnofficialSources: false`일 때 도구가 Yahoo를 부르지도 내보내지도 않는다. 미국 종목의 투자의견 건수도
 *   Yahoo 우선인 프로바이더 메서드가 아니라 FMP 자체 값(`getFmpGradesConsensus`, 원래 Redis 키
 *   `fundamental:grades-consensus:<SYM>`)을 읽는다 — 미국 종목의 공개 `get_fundamentals` 출력은 이 변경 전과
 *   같다(FMP 건수, 새 키 없음). 한국 종목은 원래 Yahoo 프로바이더라 그대로다. `consensus`에는 다섯 건수만 싣는다.
 *   `get_quote`의 `dayMarket`(2026-12, 데이장 마지막 체결)도 같은 규칙이다. `allowUnofficialSources: false`면 FMP 체결만 보고
 *   Yahoo는 부르지도 캐시에서 읽지도 않는다(`loadDayMarketTrade`).
 *
 * `get_company_filings`(2026-11): 공개 API에 **노출한다**. LLM을 부르지 않고, SEC EDGAR(공공 자료, 재배포 제한 없음)의
 *   제출 목록·색인·문서와 DB의 CIK 맵(`sec_cik_symbol_map`)만 읽는다. SEC 요청은 `secClient`의 전역 요청 간격과
 *   연락처 User-Agent를 타고, 결과는 에이전트와 같은 공유 캐시(제출 목록 30분, 공시별 제목·본문 30일)를 거쳐
 *   반복 호출이 SEC를 다시 부르지 않는다. 본문 읽기의 턴당 횟수 상한은 core가 세는 에이전트 전용 규칙이고, API는
 *   회원 단위 분당/일 한도(`PUBLIC_API_RATE_LIMITS.data`)가 호출 수를 묶는다.
 *
 * `get_x_posts`(2026-11): **공개 API에서 제외**한다. X 개발자 약관은 X 콘텐츠를 제3자에게 다시 내보내는 것을 제한하고,
 *   X는 읽은 글 수만큼 과금한다 — "서버 비용 없이"라는 API 전제와 맞지 않는다. SiglensAI 에이전트에서만 쓴다.
 *
 * `get_theme_snapshot`·`get_index_history_stats`(2026-11): **공개 API에서 제외**한다. 한국 테마 종목 일봉과 KOSPI·KOSDAQ
 *   월봉이 Yahoo Finance 비공식 엔드포인트를 거친다(재배포 약관 없음). 테마 바스켓은 SIGLENS가 고른 묶음이라
 *   제3자 API 계약으로 고정하기도 이르다.
 *
 * `get_swing_history`(2026-11): **공개 API에서 제외**한다. 한국 종목 일봉 이력이 Yahoo Finance 비공식 엔드포인트를
 *   거치고, 미국 종목은 캐시 미스마다 FMP 일봉 구간 6개를 읽는다.
 *
 * `get_price_stats`(2026-11): **공개 API에서 제외**한다. 한국 종목·KOSPI·KOSDAQ 일봉 이력이 Yahoo Finance 비공식 엔드포인트를
 *   거치고, 미국 종목은 5년 캐시에 닿지 않는 기간(`max`·10년 등)이면 캐시 미스마다 FMP 일봉 구간 6개를 읽는다(미국 지수는 항상).
 *   종가 이력 위의 계산 결과라 제3자 API 계약으로 고정하기도 이르다.
 *
 * `show_chart`(2026-11): **공개 API에서 제외**한다. 답변 아래 그림을 그리는 표시 전용 도구라 결과(`{rendered, kind, summary}`)가
 *   제3자 API 계약에 쓸모가 없고, 그림 데이터는 `emitChart`로만 나가는데 API 실행기에는 그 길이 없다(데이터는 각
 *   데이터 도구가 이미 준다). SiglensAI 에이전트에서만 쓴다.
 *
 * `get_my_watchlist`·`propose_price_alert`(2026-11): **공개 API에서 제외**한다. 관심종목을 API 키로 읽을지는 별도 결정이고,
 *   알림 제안은 카드 블록(`emitChart`)으로만 의미가 있는데 API 실행기에는 그 길이 없다(제안은 아무것도 만들지 않는다).
 *
 * `scan_symbols`(2026-12): **공개 API에서 제외**한다. 한 번의 호출이 종목 수십 개의 봉을 읽어(추적 코인 목록, 직접 지정 30)
 *   회원 단위 분당/일 한도가 "호출 1회 = 요청 1건"이라는 전제를 깨고, `watchlist` 묶음은 회원의 관심종목을 API 키로 읽는 별도 결정이
 *   필요한 길이다. 종목마다 이미 있는 `get_bars_indicators`가 API의 계약이다.
 *
 * `get_market_expectations`(2026-12): **공개 API에서 제외**한다. 값이 예측시장(Kalshi·Polymarket)·연방기금 선물(Yahoo)·CFTC·
 *   Deribit·펀딩비 같은 제3자 출처이고, 예측시장·Yahoo는 재배포 약관이 없거나 제한적이라 제3자 개발자에게 그대로 내보내면
 *   라이선스 위험이 크다. 확률은 5%p로 묶은 표시용 값이고 "무엇을 선반영이라 말할 수 있나"가 출처 종류에 달린 문구 규칙이라
 *   API 계약으로 고정하기도 이르다. 같은 이유로 `get_market_overview`·`get_economy`의 `outlook` 필드도 실행기를
 *   `allowUnofficialSources: false`로 만든 공개 경로에서는 `null`이다(`readOutlookField`).
 *
 * `get_market_report`·`get_market_issue`(2026-12): **공개 API에서 제외**한다. 두 도구는 SIGLENS가 발행한 시장 글과 이슈 페이지를
 *   읽기만 하고 LLM·외부 호출이 없지만(정적 캐시 로더), 글의 표 스냅샷은 FMP·Yahoo 시세와 네이버 증권 매매동향을 담고 있어 그대로
 *   제3자에게 내보내면 재배포가 된다. 이슈 결과는 외부 매체 기사 링크와 AI가 쓴 해설을 함께 싣는다.
 *
 * `get_etf_profile`·`get_market_movers`·`get_market_calendar`·`get_intraday_window_stats`·`calculate`(2026-12): **공개 API에서
 *   제외**한다. LLM은 부르지 않는다. 앞의 넷은 ETF 보유 종목, 장전·장후 구분, 한국 종목 분봉을 Yahoo Finance 비공식 엔드포인트에서,
 *   나머지를 FMP에서 읽어, 공개하면 재배포가 된다. 지정 회원 전용 MCP에는 연다(`ownerOnlyTools.ts`). `calculate`는 데이터 출처가
 *   없는 계산기라 재배포 문제는 없지만, 연결한 모델이 스스로 계산하므로 그 MCP에도 열지 않는다.
 *
 * 나머지 도구의 감사: LLM 호출이 없다.
 * - `get_cached_analysis`·`get_market_overview`·`get_economy`의 AI 산출물은 `peek*`(읽기 전용 캐시/DB)만
 *   읽고 생성하지 않는다.
 * - 시세·봉·재무·옵션·의회 거래·수급(`get_investor_flows`: DB의 13F·FINRA·DART + FMP 내부자·13D/G를 읽어 코드가 계산한
 *   점수표를 압축할 뿐 LLM을 부르지 않는다)·경제 지표는 서버의 **시장 데이터 키**(FMP/Yahoo)를 쓴다.
 *   예외 처리: 한국 종목 `get_investor_flows`의 `krInvestorTrend`(2026-10-24)는 키 없이 네이버 증권의 비공식 모바일 JSON
 *   (`m.stock.naver.com`)을 읽는다. 공식 API·약관이 없는 소스를 제3자 개발자에게 재배포하는 것은 라이선스 위험이 커서
 *   **공개 API에서는 제외**한다 — 실행기를 `allowUnofficialSources: false`로 만들어(`executePublicTool`) 도구가 네이버를
 *   부르지도 않고 `krInvestorTrend`·`trendNote` 키도 응답에서 빠진다. LLM이 아니고
 *   공유 캐시를 거치며, 회원 단위 분당/일 한도(`PUBLIC_API_RATE_LIMITS.data`)가 호출 수를 묶는다.
 *   `get_market_overview`의 지수·섹터 시세(2026-12): 사이트는 마감 뒤 값을 공식 종가로 덮는데 출처가 미국은 Yahoo, 코스피·코스닥은
 *   네이버의 비공식 엔드포인트다. `allowUnofficialSources: false`면 덮기 전의 공급자 값을 싣는다(`getProviderSummaryStatic`).
 * - `get_guide`·`get_my_portfolio`·`get_news`(저장분)는 DB(와 보유종목 시세 캐시)만 읽는다.
 *
 * 실제 노출은 허용 목록(`PUBLIC_TOOL_TEXTS`)이 정하므로 에이전트에 새 도구가 생겨도 API에 저절로 나가지 않는다. 이 목록은
 * 감사를 마치고 빼기로 한 도구의 기록이다. 에이전트의 모든 도구는 두 목록 중 정확히 하나에 있어야 하고(테스트가 고정한다),
 * 새 도구는 위 감사 기준으로 확인한 뒤 한쪽에 올린다.
 */
export const PUBLIC_API_EXCLUDED_TOOLS: ReadonlySet<string> = new Set([
    'web_search',
    'get_analyst_views',
    'get_macro_quotes',
    'get_x_posts',
    'get_theme_snapshot',
    'get_index_history_stats',
    'get_swing_history',
    'get_price_stats',
    'show_chart',
    GET_MY_WATCHLIST_TOOL,
    PROPOSE_PRICE_ALERT_TOOL,
    SCAN_SYMBOLS_TOOL,
    GET_MARKET_EXPECTATIONS_TOOL,
    GET_MARKET_REPORT_TOOL,
    GET_MARKET_ISSUE_TOOL,
    GET_ETF_PROFILE_TOOL,
    GET_MARKET_MOVERS_TOOL,
    GET_MARKET_CALENDAR_TOOL,
    GET_INTRADAY_WINDOW_STATS_TOOL,
    CALCULATE_TOOL,
]);

/** BYOK 분석 생성 도구. 에이전트 스펙에 `model` 인자를 더해 내보낸다. */
export const PUBLIC_API_FRESH_ANALYSIS_TOOL = 'run_fresh_analysis';

/** 분석을 만들거나 읽는 도구. 웹이 여는 시간대(주봉 포함)를 API에서도 받는다. */
const ANALYSIS_TOOLS: ReadonlySet<string> = new Set([
    PUBLIC_API_FRESH_ANALYSIS_TOOL,
    'get_cached_analysis',
]);

/**
 * `run_fresh_analysis`에만 더하는 `model` 인자. 생략하면 계정의 "API 기본 모델"이다. 열거값은 로스터 전체다 — 어느 모델이든
 * 캐시 적중은 키 없이 읽고, 미스면 호출자 자신의 provider 키로 생성한다. core 로스터에서 파생하므로 모델이 바뀌어도 따라온다.
 */
const MODEL_ARGUMENT: JsonSchemaProperty = {
    type: 'string',
    enum: API_KNOWN_MODELS,
    description: `Model to use. Optional: defaults to the API default model set at siglens.io/account, and the request fails with model_required when neither is set. Every model listed here is generated with your own provider key (SIGLENS's own LLM key is never used), so register the key of that model's provider at siglens.io/account.`,
};

/**
 * 에이전트 명세의 `timeframe` 열거에는 주봉이 없다(사이트 챗의 도구 선택 정확도를 평가하기 전까지 열지 않은 것이다).
 * 분석 자체는 웹에서 이미 주봉을 만들므로 API는 웹과 같은 목록을 연다.
 */
function apiEnum(
    toolName: string,
    argument: string,
    prop: JsonSchemaProperty
): JsonSchemaProperty {
    return argument === 'timeframe' && ANALYSIS_TOOLS.has(toolName)
        ? { ...prop, enum: TIMEFRAMES }
        : prop;
}

/** 에이전트 명세를 API 명세로 바꾼다: `texts`의 외부용 설명을 입히고, 분석 도구의 시간대와 `model` 인자를 연다. */
function toApiSpec(
    spec: AgentToolSpec,
    texts: Readonly<Record<string, PublicToolText>>
): AgentToolSpec {
    const text = texts[spec.name];
    if (text === undefined)
        throw new Error(`No public API text for tool: ${spec.name}`);
    const properties = Object.fromEntries(
        Object.entries(spec.inputSchema.properties).map(([name, prop]) => {
            const description = text.arguments?.[name] ?? prop.description;
            return [
                name,
                {
                    ...apiEnum(spec.name, name, prop),
                    ...(description === undefined ? {} : { description }),
                },
            ];
        })
    );
    return {
        ...spec,
        description: text.description,
        inputSchema: {
            ...spec.inputSchema,
            properties:
                spec.name === PUBLIC_API_FRESH_ANALYSIS_TOOL
                    ? { ...properties, model: MODEL_ARGUMENT }
                    : properties,
        },
    };
}

/**
 * 공개 API에만 있는 도구(에이전트 도구 모음에는 없다). 시장 데이터 키만 쓰는 읽기 전용 도구이고 LLM을
 * 부르지 않는다(`executePublicTool`이 `runWithoutServerLlm`으로 감싸 이중으로 막는다) — 감사 기준은 위와 같다.
 * 실행은 `createToolExecutor`가 아니라 `getChartDataTool`로 간다.
 */
export const PUBLIC_API_ONLY_TOOL_SPECS: readonly AgentToolSpec[] = [
    CHART_DATA_TOOL_SPEC,
];

/** 에이전트 실행기를 거치지 않고 공개 API가 직접 구현한 도구인가. */
export function isPublicApiOnlyTool(name: string): boolean {
    return PUBLIC_API_ONLY_TOOL_SPECS.some(spec => spec.name === name);
}

/**
 * `texts`에 설명이 있고 지금 실행할 수 있는 에이전트 도구의 API 명세. 설명 목록이 곧 노출 목록이라, 부르는 쪽이 어떤 목록을
 * 넘기는지가 무엇이 나가는지를 정한다.
 */
export function agentSpecsWithTexts(
    texts: Readonly<Record<string, PublicToolText>>
): AgentToolSpec[] {
    const names = new Set(
        [...availableToolNames()].filter(name => Object.hasOwn(texts, name))
    );
    return selectToolSetSpecs(SIGLENS_AGENT_TOOL_SET, names).map(spec =>
        toApiSpec(spec, texts)
    );
}

/** 공개 API가 노출하는 에이전트 도구 이름 집합: 지금 실행할 수 있고 외부용 설명이 있는 것. */
export function publicApiToolNames(): ReadonlySet<string> {
    return new Set(
        [...availableToolNames()].filter(name =>
            Object.hasOwn(PUBLIC_TOOL_TEXTS, name)
        )
    );
}

/** 노출 도구의 명세(순서는 `SIGLENS_AGENT_TOOL_SET.tools` 그대로, 루프 전용 필드는 뺀다). */
export function publicApiToolSpecs(): AgentToolSpec[] {
    return [
        ...agentSpecsWithTexts(PUBLIC_TOOL_TEXTS),
        ...PUBLIC_API_ONLY_TOOL_SPECS,
    ];
}

/** 노출 도구가 아니면 `undefined` — 제외 목록의 도구도 여기서 걸러진다. */
export function findPublicApiToolSpec(name: string): AgentToolSpec | undefined {
    const apiOnly = PUBLIC_API_ONLY_TOOL_SPECS.find(spec => spec.name === name);
    if (apiOnly !== undefined) return apiOnly;
    if (!publicApiToolNames().has(name)) return undefined;
    const [spec] = selectToolSetSpecs(SIGLENS_AGENT_TOOL_SET, new Set([name]));
    return spec === undefined ? undefined : toApiSpec(spec, PUBLIC_TOOL_TEXTS);
}
