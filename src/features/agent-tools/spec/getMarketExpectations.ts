import type {
    AgentRoutingRow,
    AgentToolDefinition,
} from '@y0ngha/siglens-core';
import { EXPECTATION_TOPICS } from '@/entities/market-expectations/lib/expectationsToolView';
import { CRYPTO_DERIVS_ENABLED } from '@/shared/config/marketExpectations';

/** 도구 이름 — 실행기 등록·공개 API 제외 목록·라우팅 줄이 같은 값을 쓴다. */
export const GET_MARKET_EXPECTATIONS_TOOL = 'get_market_expectations';

/**
 * 모델에 보이는 주제. `crypto`(DVOL·펀딩비)는 `CRYPTO_DERIVS_ENABLED`가 꺼져 있으면 스키마에서 뺀다 — 약관상 게시할 수
 * 없는 값이라 모델이 그 주제를 고를 수 없게 한다.
 */
export const GET_MARKET_EXPECTATIONS_TOPICS = EXPECTATION_TOPICS.filter(
    topic => CRYPTO_DERIVS_ENABLED || topic !== 'crypto'
);

const TOPIC_DESCRIPTION = `rates, macro (CPI, GDP), prices (index, yield, gold, bitcoin), events (shutdown), bonds (breakeven), positioning${CRYPTO_DERIVS_ENABLED ? ', crypto (volatility)' : ''}`;

/**
 * `get_market_expectations` 도구 명세: 모델이 읽는 설명과 인자 스키마.
 * 결과 필드를 바꾸면 같은 PR에서 이 설명도 고치고 `AGENT_TOOLSET_VERSION`을 올린다.
 *
 * 정직함의 선은 설명에 못 박는다: 금리 선물(`futures`)만 "가격에 반영"이고, 예측시장(`prediction_market`)은 참가자들의
 * 전망이다. 거래처로 보내는 링크는 만들지 않는다(페이지에도 없다).
 */
export const GET_MARKET_EXPECTATIONS_SPEC: AgentToolDefinition = {
    name: GET_MARKET_EXPECTATIONS_TOOL,
    description:
        "What markets expect. Returns {asOf, pageUrl, summary, items, missing}; an item has label, meaning, resolvesAt, sourceKind, source, outcomes ([{label, prob}] percent, steps of 5) or value, weekAgo, reflection, consensus, quality. Only sourceKind 'futures' may be called priced in (선반영, 가격에 반영), `reflection` says how much; for 'prediction_market' say participants expect it (예측시장 참가자들은 …로 본다), never priced in, and never link to the market. Quote `summary` as given and name a number by its `meaning` (breakeven is not CPI). Quote probabilities with asOf and source. Thin items are left out unless `subject` asks. If `available` is false or `missing` is non-empty, that data is unavailable now; never fill it in from memory. Use for rate outlook, priced-in, release expectations, event odds, why the market did not move. Not for prices (get_quote, get_macro_quotes) or the schedule (get_economy).",
    costClass: 'cached',
    inputSchema: {
        type: 'object',
        properties: {
            topic: {
                type: 'string',
                enum: [...GET_MARKET_EXPECTATIONS_TOPICS],
                description: TOPIC_DESCRIPTION,
            },
            subject: {
                type: 'string',
                description: 'e.g. fomc, cpi, spx, btc',
            },
        },
        required: ['topic'],
        additionalProperties: false,
    },
};

/**
 * 도구 선택 표의 줄. 가격 질문과 일정 질문은 기존 줄이 받고, 전망·확률·선반영·반응 없음 질문만 이 도구로 보낸다.
 */
export const GET_MARKET_EXPECTATIONS_ROUTING_ROW: AgentRoutingRow = {
    requires: [GET_MARKET_EXPECTATIONS_TOOL],
    text: available =>
        `Rate outlook, release expectations, whether news is priced in, odds of an event, or why the market did not react (금리 전망, 인상 확률, 선반영됐어?, CPI 예상, 셧다운 가능성, 왜 안 움직여?) → get_market_expectations.${available.has('get_economy') ? ' Add get_economy when the schedule is also asked.' : ''}`,
};
