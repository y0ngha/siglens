import type {
    AgentRoutingRow,
    AgentToolDefinition,
} from '@y0ngha/siglens-core';
import { SCAN_SYMBOLS_TOOL } from './scanSymbols';

/** 도구 이름 — 실행기 등록·공개 API 제외 목록·라우팅 줄이 같은 값을 쓴다. */
export const GET_MARKET_MOVERS_TOOL = 'get_market_movers';

/** 모델이 고르는 순위(상승, 하락, 거래량). FMP 클라이언트(`marketMoversClient.ts`)의 목록과 같다(테스트가 견준다). */
export const MOVER_KINDS = ['gainers', 'losers', 'actives'] as const;

/** `limit`을 주지 않았을 때의 줄 수. */
export const MOVERS_LIMIT_DEFAULT = 10;
/** `limit`의 상한. */
export const MOVERS_LIMIT_MAX = 20;

/**
 * `get_market_movers` 도구 명세: 모델이 읽는 설명과 인자 스키마.
 * 결과 필드를 바꾸면 같은 PR에서 이 설명도 고치고 `AGENT_TOOLSET_VERSION`을 올린다.
 */
export const GET_MARKET_MOVERS_SPEC: AgentToolDefinition = {
    name: GET_MARKET_MOVERS_TOOL,
    description:
        "The US stocks and ETFs moving most, as ranked by the data provider: `kind` gainers, losers or actives (most traded). Returns {asOf (when the list was read), market, kind, marketOpen, lastSessionDate, items [{symbol, name, price (USD), changePct, exchange}] in the provider's order, excluded (rows left out), notes}. Rows under 1 dollar and over-the-counter rows are left out unless `includePenny` is true. `actives` carries no volume figure: never state one. It is a screen, not a recommendation: say that once in a short clause, and never call a row a pick or worth buying. No row says why it moved: never infer a reason; look up the news of a name when the user asks. US market only. available false with reason provider_failed: say the ranking could not be read now.",
    costClass: 'cached',
    inputSchema: {
        type: 'object',
        properties: {
            kind: {
                type: 'string',
                enum: MOVER_KINDS,
                description:
                    'gainers (급등), losers (급락) or actives (거래량 상위)',
            },
            limit: {
                type: 'integer',
                minimum: 1,
                maximum: MOVERS_LIMIT_MAX,
                description: `Rows to return, default ${MOVERS_LIMIT_DEFAULT}`,
            },
            includePenny: {
                type: 'boolean',
                description:
                    'true only when the user asks for penny or OTC stocks',
            },
        },
        required: ['kind'],
        additionalProperties: false,
    },
};

/** `get_market_movers` 결과의 `notes`. */
export const MARKET_MOVERS_NOTES = {
    screen: 'A list of symbols by price change or volume at asOf, not a recommendation. It is not filtered by company size: the top rows are usually very small companies whose prices jump easily, so say that when presenting them.',
    /** 정규장이 닫혀 있다. */
    marketClosed: (sessionDate: string): string =>
        `The US regular session is closed, so these are the moves of a finished session (the last one was ${sessionDate}), not of trading now. Name that session instead of calling them today's live moves.`,
    /** 거르고 나니 상한보다 적게 남았다. */
    shortList:
        'The list is shorter than the limit: the provider ranks only so many rows, and `excluded` of them were left out.',
} as const;

/** 도구 선택 표의 줄. 한국 급등주는 목록이 없어 시장 개요·뉴스·검색으로, 이름 붙은 묶음 안의 조건은 스캔 줄로 보낸다. */
export const GET_MARKET_MOVERS_ROUTING_ROW: AgentRoutingRow = {
    requires: [GET_MARKET_MOVERS_TOOL],
    text: available => {
        const korean = [
            available.has('get_market_overview') &&
                "get_market_overview with market 'kr'",
            available.has('get_news') && 'get_news',
            available.has('web_search') && 'then web_search',
        ].filter(name => name !== false);
        const koreanRoute =
            korean.length === 0
                ? 'say SIGLENS has no such list'
                : `use ${korean.join(', ')}`;
        return `Which US stocks are up, down or traded the most now, with no group named (오늘 급등주 뭐야?, 급락한 종목 있어?, 지금 거래량 많은 종목) → get_market_movers. It has no Korean stocks: for 코스피 급등주 ${koreanRoute}.${available.has(SCAN_SYMBOLS_TOOL) ? ' A condition within a group (인기 종목 중, 내 관심종목 중) is the scan row.' : ''}`;
    },
};
