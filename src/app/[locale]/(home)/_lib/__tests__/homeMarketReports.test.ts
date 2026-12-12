import { marketArticleListItem } from '@/__tests__/fixtures/marketArticleFixtures';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import {
    HOME_REPORT_SESSION_LIMIT,
    selectRecentSessionReports,
} from '../homeMarketReports';

function item(
    sessionDate: string,
    kind: 'close' | 'preopen',
    status: 'published' | 'data_only' = 'published'
): MarketArticleListItem {
    return marketArticleListItem({
        sessionDate,
        slug: sessionDate,
        kind,
        status,
        title: `${sessionDate} ${kind}`,
    });
}

const keys = (items: readonly MarketArticleListItem[]) =>
    items.map(({ sessionDate, kind }) => `${sessionDate}:${kind}`);

describe('selectRecentSessionReports', () => {
    it('최근 세션 3개의 글만 입력 순서대로 남긴다(한 세션에 장 시작 전과 마감 둘 다)', () => {
        const result = selectRecentSessionReports([
            item('2026-12-11', 'close'),
            item('2026-12-11', 'preopen'),
            item('2026-12-10', 'close'),
            item('2026-12-09', 'preopen'),
            item('2026-12-08', 'close'),
            item('2026-12-07', 'close'),
        ]);

        expect(HOME_REPORT_SESSION_LIMIT).toBe(3);
        expect(keys(result)).toEqual([
            '2026-12-11:close',
            '2026-12-11:preopen',
            '2026-12-10:close',
            '2026-12-09:preopen',
        ]);
    });

    it('표만 있는 글(data_only)은 빼고, 그 세션은 세션 수에도 세지 않는다', () => {
        const result = selectRecentSessionReports([
            item('2026-12-11', 'close', 'data_only'),
            item('2026-12-10', 'close'),
            item('2026-12-09', 'close'),
            item('2026-12-08', 'close'),
            item('2026-12-07', 'close'),
        ]);

        expect(keys(result)).toEqual([
            '2026-12-10:close',
            '2026-12-09:close',
            '2026-12-08:close',
        ]);
    });

    it('글이 없으면 빈 배열이다', () => {
        expect(selectRecentSessionReports([])).toEqual([]);
    });
});
