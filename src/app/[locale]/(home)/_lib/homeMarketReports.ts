import type { MarketArticleListItem } from '@/entities/market-article/model';
import type { MarketArticleKindValue } from '@/shared/db/constants';

/** 홈에 보일 시장별 시황 글. */
export interface HomeMarketReportsData {
    readonly us: readonly MarketArticleListItem[];
    readonly kr: readonly MarketArticleListItem[];
}

/** 홈 시황 구역이 시장마다 보이는 최근 세션 수. 세션마다 장 시작 전·장 마감 글이 모두 보여 시장당 최대 줄 수는 이 값의 두 배다. */
export const HOME_REPORT_SESSION_LIMIT = 3;

/**
 * 한 세션 안의 글 순서: 장 마감 글이 먼저다. 같은 세션이면 마감 글이 장 시작 전 글보다 나중에 나오므로, 전체가 "가장 최근에 나온
 * 글부터"가 된다(허브 목록의 최신순과 같은 방향).
 */
const KIND_ORDER: readonly MarketArticleKindValue[] = ['close', 'preopen'];

/**
 * 한 시장의 허브 목록(최신순)에서 홈에 보일 글을 고른다: 발행된 글(`published`)만 남기고, 세션 날짜가 가장 최근인 세션
 * `HOME_REPORT_SESSION_LIMIT`개의 글을 모두 돌려준다. 세션은 입력 순서(최신 세션 먼저)를 따르고, 한 세션 안에서는 장 마감 글,
 * 장 시작 전 글 순이다. 표만 있는 글(`data_only`)은 읽을 글이 없어 빼고 세션 수에도 세지 않는다. 발행 시각이 아직 오지 않은
 * 글은 목록 로더(`PUBLISHED_BY_NOW`)가 이미 뺀 상태다.
 */
export function selectRecentSessionReports(
    items: readonly MarketArticleListItem[]
): MarketArticleListItem[] {
    const published = items.filter(item => item.status === 'published');
    const sessions = [
        ...new Set(published.map(item => item.sessionDate)),
    ].slice(0, HOME_REPORT_SESSION_LIMIT);
    return sessions.flatMap(session =>
        KIND_ORDER.flatMap(kind =>
            published.filter(
                item => item.sessionDate === session && item.kind === kind
            )
        )
    );
}

export interface HomeReportsSplit {
    /** "오늘의 시장" 첫 줄에 올릴 글 — 시장마다 가장 새 글 하나(미국, 한국 순). */
    readonly lead: readonly MarketArticleListItem[];
    /** 접힌 시황 줄에 남길 글. */
    readonly rest: HomeMarketReportsData;
}

/** 시장마다 가장 새 글 하나를 첫 줄로 떼고 나머지를 돌려준다. 첫 줄을 쓰지 않는 화면(`useLead` 거짓)은 모두 나머지로 둔다. */
export function splitLeadReports(
    reports: HomeMarketReportsData,
    useLead: boolean
): HomeReportsSplit {
    if (!useLead) return { lead: [], rest: reports };
    return {
        lead: [...reports.us.slice(0, 1), ...reports.kr.slice(0, 1)],
        rest: { us: reports.us.slice(1), kr: reports.kr.slice(1) },
    };
}
