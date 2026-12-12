import type {
    AgentRoutingRow,
    AgentToolDefinition,
} from '@y0ngha/siglens-core';
import { MARKET_ARTICLE_EARLIEST_DATE } from '@/entities/market-article/lib/articlePaths';

/** 도구 이름 — 실행기 등록·공개 API 제외 목록·라우팅 줄이 같은 값을 쓴다. */
export const GET_MARKET_REPORT_TOOL = 'get_market_report';

/**
 * `get_market_report` 도구 명세: 모델이 읽는 설명과 인자 스키마.
 * 결과 필드를 바꾸면 같은 PR에서 이 설명도 고치고 `AGENT_TOOLSET_VERSION`을 올린다.
 *
 * 발행된 시장 글(`/market/daily`)만 읽는다. 시장 개요 도구는 최신 글의 제목과 링크만 싣지만, 이 도구는 글의 요약과 저장된 표
 * 스냅샷의 핵심 숫자를 돌려줘 "어제 한국 장 시작 전 요약" 같은 질문에 글 내용으로 답하게 한다. 숫자는 글이 쓴 값 그대로이고
 * 코드가 새로 재지 않는다(금리 변화 bp만 저장된 전일값과의 차이를 코드가 계산해 싣는다).
 */
export const GET_MARKET_REPORT_SPEC: AgentToolDefinition = {
    name: GET_MARKET_REPORT_TOOL,
    description:
        "SIGLENS's published market report (시황 글) for one session of the US or Korean market: the close report (마감) or the pre-open report (장 시작 전). Returns {asOf, found, report, notes}. `report` has market, kind, sessionDate (the session's local date), title, publishedAt, url, `summary` (the report's own summary) and compact tables from its snapshot: indices, assets, rates (US Treasury 2y/10y, change in bp), sectors {leaders, laggards}, fx, futures, premarketMovers, usOvernight and investorFlows (Korean reports; 억원, negative is net selling), released, schedule, newsDigest {currentDriver, keyEvents} and activeIssues ({title, slug, url}). A field is absent when that report did not carry it: absent never means none or zero. Quote only these figures and the summary, name the sessionDate, link `report.url`, and never add causes, numbers or a forecast beyond them. found:false with reason 'not_found' means no published report exists for that request; reason 'unavailable' means it cannot be read now, so never say there was none. `notes` (when present) say why a field is absent in this result and what to do instead. Use for a recap of a market session or a pre-open outlook. Not for live index levels (get_market_overview, get_quote) or one issue in detail (get_market_issue).",
    costClass: 'cached',
    inputSchema: {
        type: 'object',
        properties: {
            market: {
                type: 'string',
                enum: ['us', 'kr'],
                description:
                    "'kr' for Korean market questions (코스피, 코스닥, 한국 증시), 'us' otherwise",
            },
            kind: {
                type: 'string',
                enum: ['close', 'preopen'],
                description:
                    'close = after the session, preopen = before it opens. Omit for the latest published report of either kind',
            },
            date: {
                type: 'string',
                description: `Session date YYYY-MM-DD in the market's own time zone. Omit for the latest published report; reports start on ${MARKET_ARTICLE_EARLIEST_DATE}`,
            },
        },
        required: ['market'],
        additionalProperties: false,
    },
};

/**
 * 도구 선택 표의 줄. 요약·시황 질문만 이 도구로 보내고, 지금의 지수 수준·분위기는 시장 개요 줄이 받는다.
 */
export const GET_MARKET_REPORT_ROUTING_ROW: AgentRoutingRow = {
    requires: [GET_MARKET_REPORT_TOOL],
    text: available =>
        `A recap of a market session — US or Korean close, pre-open or a past one (오늘 미국장 마감 어땠어, 어제 한국 장 시작 전 요약, 지난 금요일 시황) → get_market_report with market ('kr' for the Korean market, 'us' otherwise) and kind close or preopen when named. Omit date for the latest report; pass date (YYYY-MM-DD, the market's own session date) only when the user names a past day.${available.has('get_market_overview') ? ' Index levels and the mood right now stay with get_market_overview.' : ''}`,
};
