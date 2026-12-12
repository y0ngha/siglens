import type { MarketArticleListItem } from '@/entities/market-article/model';

/** 홈 시황 구역이 시장마다 보이는 최근 세션 수. 세션마다 글 한 편만 보이므로 시장당 최대 줄 수이기도 하다. */
export const HOME_REPORT_SESSION_LIMIT = 3;

/**
 * 한 시장의 허브 목록(최신순)에서 홈에 보일 글을 고른다: 발행된 글(`published`)만 남기고, 세션 날짜가 가장 최근인 세션
 * `HOME_REPORT_SESSION_LIMIT`개에서 세션마다 한 편씩 돌려준다. 한 세션에 장 시작 전·장 마감 글이 둘 다 있으면 나중에 나온
 * 장 마감 글을 고른다(홈 높이를 줄이려고 줄 수를 시장당 3줄로 묶는다, 둘 다 보려면 허브로 간다). 표만 있는 글(`data_only`)은
 * 읽을 글이 없어 뺀다. 발행 시각이 아직 오지 않은 글은 목록 로더(`PUBLISHED_BY_NOW`)가 이미 뺀 상태다.
 */
export function selectRecentSessionReports(
    items: readonly MarketArticleListItem[]
): MarketArticleListItem[] {
    const published = items.filter(item => item.status === 'published');
    const sessions = [
        ...new Set(published.map(item => item.sessionDate)),
    ].slice(0, HOME_REPORT_SESSION_LIMIT);
    // 세션마다 글 하나: 마감 글이 있으면 마감 글, 없으면 그 세션의 첫 글(장 시작 전).
    return sessions.flatMap(session => {
        const same = published.filter(item => item.sessionDate === session);
        const pick = same.find(item => item.kind === 'close') ?? same[0];
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — 세션 날짜는 published에서 뽑아 same이 비지 않으므로 pick은 늘 있다. 타입 좁히기다
        return pick === undefined ? [] : [pick];
    });
}
