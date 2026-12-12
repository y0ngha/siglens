import type { MarketArticleListItem } from '@/entities/market-article/model';

/** 홈 시황 구역이 시장마다 보이는 최근 세션 수. 한 세션에는 장 시작 전·장 마감 글이 둘 다 들어갈 수 있다. */
export const HOME_REPORT_SESSION_LIMIT = 3;

/**
 * 한 시장의 허브 목록(최신순)에서 홈에 보일 글을 고른다: 발행된 글(`published`)만 남기고, 세션 날짜가 가장 최근인 세션
 * `HOME_REPORT_SESSION_LIMIT`개에 속한 글(장 마감·장 시작 전)을 입력 순서 그대로 돌려준다. 표만 있는 글(`data_only`)은
 * 읽을 글이 없어 뺀다. 발행 시각이 아직 오지 않은 글은 목록 로더(`PUBLISHED_BY_NOW`)가 이미 뺀 상태다.
 */
export function selectRecentSessionReports(
    items: readonly MarketArticleListItem[]
): MarketArticleListItem[] {
    const published = items.filter(item => item.status === 'published');
    const sessions = new Set<string>();
    for (const { sessionDate } of published) {
        if (sessions.size >= HOME_REPORT_SESSION_LIMIT) break;
        sessions.add(sessionDate);
    }
    return published.filter(item => sessions.has(item.sessionDate));
}
