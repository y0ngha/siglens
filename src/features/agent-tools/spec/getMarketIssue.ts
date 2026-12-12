import type {
    AgentRoutingRow,
    AgentToolDefinition,
} from '@y0ngha/siglens-core';

/** 도구 이름 — 실행기 등록·공개 API 제외 목록·라우팅 줄이 같은 값을 쓴다. */
export const GET_MARKET_ISSUE_TOOL = 'get_market_issue';

/** 질의어 길이 상한(문자). 이슈 제목 키워드 몇 개면 충분하다. */
export const MARKET_ISSUE_QUERY_MAX_CHARS = 60;

/**
 * `get_market_issue` 도구 명세: 모델이 읽는 설명과 인자 스키마.
 * 결과 필드를 바꾸면 같은 PR에서 이 설명도 고치고 `AGENT_TOOLSET_VERSION`을 올린다.
 *
 * 공개된 주요 이슈(`/market/issues`)만 읽는다. 시장 개요 도구의 `activeIssues`는 한 줄 요약 세 건뿐이라, 이슈의 반응 표와
 * 해설, 한국 투자자에게 주는 의미, 관련 기사는 이 도구가 돌려준다.
 */
export const GET_MARKET_ISSUE_SPEC: AgentToolDefinition = {
    name: GET_MARKET_ISSUE_TOOL,
    description:
        "SIGLENS's market issue pages (주요 이슈): news clusters that moved markets. With no `slug` or `query` it returns `issues`, the active ones. With a `slug` or a `query` it returns `issue`: slug, market, title, summary, stage, status, topic, firstSeen, lastSeen, url, `reaction` ([{metric, change}]: the market move within an hour of the first report), `koreaImplication` (what it means for Korean investors; only some US issues), `explainer` (a background write-up from official documents: title, summary, sections, sources) and `articles` (recent news items); `others` lists other matches. Returns {asOf, found, mode, issue or issues, others, notes}. A field is absent when the issue has none: absent never means no reaction or no news. found:false with reason 'not_found' means no such public issue; 'no_match' means the query matched none (retry once with a shorter keyword); 'unavailable' means it cannot be read now, so never say there is none. Quote reaction figures, summary and explainer as returned, link `issue.url`, and never add causes, numbers or a forecast beyond them. `notes` (when present) say why a field is absent in this result and what to do instead. Use for what issues are moving the market or a named issue in detail. Not for a session recap (get_market_report) or a concept's meaning (get_guide).",
    costClass: 'cached',
    inputSchema: {
        type: 'object',
        properties: {
            slug: {
                type: 'string',
                description:
                    'Issue slug from an earlier result (get_market_report activeIssues, get_market_overview activeIssues url, or this tool)',
            },
            query: {
                type: 'string',
                description: `Keywords from the issue title (max ${MARKET_ISSUE_QUERY_MAX_CHARS} chars)`,
            },
            market: {
                type: 'string',
                enum: ['us', 'kr'],
                description:
                    "Narrows the active list or the query to one market; omit for both ('kr' for Korean market issues)",
            },
        },
        additionalProperties: false,
    },
};

/**
 * 도구 선택 표의 줄. 이슈 질문만 이 도구로 보낸다: 세션 요약은 시황 글 줄이, 용어 뜻은 가이드 줄이 받는다.
 */
export const GET_MARKET_ISSUE_ROUTING_ROW: AgentRoutingRow = {
    requires: [GET_MARKET_ISSUE_TOOL],
    text: available =>
        `What issues are moving the market, or one named issue in detail — reaction, background, Korea angle (요즘 시장 이슈가 뭐야, 연준 금리 인상 이슈 자세히) → get_market_issue: no arguments for the active list, then \`slug\` or \`query\` for one issue ('kr' for Korean market issues).${available.has('get_market_report') ? ' A recap of a whole session is the get_market_report row.' : ''}`,
};
