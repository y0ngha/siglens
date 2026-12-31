import { type AgentToolDefinition } from '@y0ngha/siglens-core';

/** 한 턴에 부르는 횟수. 한 번이 한·영 이름을 모두 찾으므로 서로 다른 개념 세 개까지다. */
const GUIDE_CALLS_PER_TURN = 3;

/**
 * `get_guide` 도구 명세: 모델이 읽는 설명과 인자 스키마.
 * 결과 필드를 바꾸면 같은 PR에서 이 설명도 고치고 `AGENT_TOOLSET_VERSION`을 올린다.
 */
export const GET_GUIDE_SPEC: AgentToolDefinition = {
    name: 'get_guide',
    description:
        "SIGLENS's own guide: explainers for a technical-analysis concept (a candlestick pattern, chart pattern, indicator or strategy/theory, e.g. 망치형, double bottom, RSI, 엘리어트 파동), step-by-step how-to articles (e.g. RSI 보는 법), and a glossary of the terms on SIGLENS screens (e.g. 무효화 기준, 청산점). Returns the best match's article (how it looks or is calculated, what it means, how SIGLENS detects it, caveats) plus up to two other matches, each with a page url to link in your answer. `screenTerm` (`best` when `kind` is 'glossary') is what that label means on a SIGLENS screen or mail: use it when the user asks about something they saw there. Call when the user asks what a concept or a screen term is, or how to read it on a chart, without needing a symbol. One call searches Korean and English names; follow `notes`." +
        ` At most ${GUIDE_CALLS_PER_TURN} per turn: explain further concepts from general knowledge without mentioning a limit.`,
    costClass: 'free',
    inputSchema: {
        type: 'object',
        properties: {
            query: {
                type: 'string',
                description:
                    'Concept or how-to topic in any language (e.g. "이중바닥", "MACD", "hammer", "주식 차트 보는 법")',
            },
        },
        required: ['query'],
        additionalProperties: false,
    },
    perTurn: { max: GUIDE_CALLS_PER_TURN },
};
