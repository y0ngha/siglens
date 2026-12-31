import type {
    AgentRoutingRow,
    AgentToolDefinition,
} from '@y0ngha/siglens-core';
import {
    SCAN_SORT_KEYS,
    SCAN_DEFAULT_SORT,
} from '@/features/agent-tools/lib/scanRows';
import {
    SCAN_CUSTOM_MAX,
    SCAN_UNIVERSES,
    SCAN_WATCHLIST_MAX,
} from '@/features/agent-tools/lib/scanUniverse';
import { CRYPTO_TRACKED_APPROX_COUNT } from '@/shared/config/dashboard-tickers-crypto';
import { RANKING_TIE_RULE, TIMEFRAME_ENUM } from './toolSchema';

/** 도구 이름 — 실행기 등록·공개 API 제외 목록·라우팅 줄이 같은 값을 쓴다. */
export const SCAN_SYMBOLS_TOOL = 'scan_symbols';

/** 한 턴에 스캔을 부를 수 있는 횟수. 한 번이 종목 수십 개를 읽으므로 되묻는 재스캔(다른 묶음·봉)까지만 허용한다. */
const SCANS_PER_TURN = 2;

/**
 * `scan_symbols` 도구 명세: 모델이 읽는 설명과 인자 스키마.
 * 결과 필드를 바꾸면 같은 PR에서 이 설명도 고치고 `AGENT_TOOLSET_VERSION`을 올린다.
 *
 * 스캔은 목록 하나를 도구 호출 한 번으로 읽는다. 그래서 턴의 도구 호출 수(`maxToolCalls`)는 한 번만 쓰고, `symbols`의
 * 종목은 `distinctSymbols: 'uncounted'`로 턴의 서로 다른 종목 상한(`maxDistinctSymbols`)에 세지 않는다. 세면 그 상한을
 * 넘는 목록이 실행 전에 거부되고, 스캔 뒤에 몇 종목만 깊게 보는 호출의 몫도 줄어든다. core는 목록 길이를 제한하지 않으므로
 * 크기는 도구가 `SCAN_CUSTOM_MAX`로 자르고, 스캔 횟수는 `perTurn`이 묶는다.
 */
export const SCAN_SYMBOLS_SPEC: AgentToolDefinition = {
    name: SCAN_SYMBOLS_TOOL,
    description: `Scan a whole group of symbols in one call: one line per symbol with trend, RSI(14), bullish and bearish signal counts, volume multiple versus the prior 20-bar average and change versus the previous bar, ordered by \`sortBy\`. \`universe\`: crypto_tracked (SIGLENS's tracked major and popular coins: a fixed curated list, not a live market-cap ranking, about ${CRYPTO_TRACKED_APPROX_COUNT} coins), popular (popular US stocks and ETFs on SIGLENS), watchlist (the signed-in user's own watchlist, newest saved first, up to ${SCAN_WATCHLIST_MAX}; a guest gets available:false with reason login_required: say a watchlist scan needs logging in and offer a custom list), custom (the \`symbols\` the user listed, up to ${SCAN_CUSTOM_MAX}; extra entries are not read). Result: \`header\` (the ranking basis and how many symbols were read), \`columns\`, \`lines\` (already ordered; quote them as given, never recompute), \`ranking\` (the highest and lowest few on that basis; unranked: no value; tiedMore: how many more share the last listed value), \`errors\` (symbol:reason for symbols that could not be read: say so in one clause, never guess their values), \`notes\` (follow them). The lines are the whole scanned set: for a condition (RSI below 30, a volume surge, more bullish than bearish signals) read it off the lines yourself and name the basis you used; \`sortBy\` only orders them. ${RANKING_TIE_RULE} Use it for more than 3 symbols at once, not for one to three named symbols. At most ${SCANS_PER_TURN} per turn.`,
    costClass: 'cached',
    inputSchema: {
        type: 'object',
        properties: {
            universe: {
                type: 'string',
                enum: SCAN_UNIVERSES,
                description:
                    "Which group to scan: crypto_tracked, popular, watchlist (the signed-in user's own) or custom (use with `symbols`)",
            },
            symbols: {
                type: 'array',
                description: `Only for universe custom: up to ${SCAN_CUSTOM_MAX} ticker symbols as used on SIGLENS (e.g. AAPL, 005930.KS, BTCUSD). Use search_ticker first for a name you cannot map to a symbol.`,
                items: { type: 'string' },
            },
            timeframe: {
                type: 'string',
                enum: TIMEFRAME_ENUM,
                description:
                    'Bar interval; 1Day for most questions (the scan reads the same bars as get_bars_indicators on that timeframe)',
            },
            sortBy: {
                type: 'string',
                enum: SCAN_SORT_KEYS,
                description: `Order of the lines, highest first: rsi, volume_ratio, signals (bullish minus bearish count) or change (default ${SCAN_DEFAULT_SORT})`,
            },
        },
        required: ['universe', 'timeframe'],
        additionalProperties: false,
    },
    perTurn: { max: SCANS_PER_TURN },
    distinctSymbols: 'uncounted',
};

/**
 * 도구 선택 표의 줄. 한 종목·두세 종목은 기존 줄(`get_bars_indicators`, 여러 종목 비교)이 받고, 여러 종목을
 * 훑거나 조건에 맞는 종목을 찾는 질문만 이 도구로 보낸다. 관심종목 전체의 시세·알림 질문은 관심종목 도구의 줄이 그대로 받는다.
 */
export const SCAN_SYMBOLS_ROUTING_ROW: AgentRoutingRow = {
    requires: [SCAN_SYMBOLS_TOOL],
    text: available =>
        `Scanning many symbols at once or finding the symbols that meet a condition across a group (코인 중에서 RSI 낮은 거, 추세 좋은 코인 찾아줘, 인기 종목 훑어줘, 상위 10개 중 롱 하기 좋은 건?, 내 관심종목 중 신호 나온 거, 인기 종목 중 거래량 터진 거; more than 3 symbols) → scan_symbols with the group that fits (crypto_tracked for SIGLENS's tracked coins, popular, watchlist for 내 관심종목, custom for symbols the user listed), not one call per symbol. Asked for a wider range than the group holds (모든 코인, 상위 100개), scan it once and state in one line the range you scanned.${available.has('get_bars_indicators') ? ' Go deeper with get_bars_indicators only on the few symbols the answer needs.' : ''}`,
};

/** 도구별 규칙 줄: 결과를 조건 목록으로만 다루고 개인 맞춤 추천으로 넘기지 않는다. */
export const SCAN_SYMBOLS_RULE_LINE =
    '- Scan results: a list of symbols that meet a condition at the scan time, never a recommendation. State the basis you used (the header ranking, or the condition you filtered on, and the timeframe); do say which symbol ranks first on the basis the user chose, but never call a symbol the best pick or worth buying, never rule one out, and never use the user’s holdings or profit to choose among the lines.';
