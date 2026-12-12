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
    it('최근 세션 3개의 글을 모두 남기고 세션은 최신부터, 세션 안은 마감 다음 장 시작 전 순이다', () => {
        const result = selectRecentSessionReports([
            item('2026-12-11', 'close'),
            item('2026-12-11', 'preopen'),
            item('2026-12-10', 'close'),
            item('2026-12-10', 'preopen'),
            item('2026-12-09', 'close'),
            item('2026-12-09', 'preopen'),
            item('2026-12-08', 'close'),
            item('2026-12-08', 'preopen'),
        ]);

        expect(HOME_REPORT_SESSION_LIMIT).toBe(3);
        expect(keys(result)).toEqual([
            '2026-12-11:close',
            '2026-12-11:preopen',
            '2026-12-10:close',
            '2026-12-10:preopen',
            '2026-12-09:close',
            '2026-12-09:preopen',
        ]);
    });

    it('입력에서 장 시작 전 글이 앞서도 세션 안에서는 마감 글이 먼저 온다', () => {
        expect(
            keys(
                selectRecentSessionReports([
                    item('2026-12-11', 'preopen'),
                    item('2026-12-11', 'close'),
                    item('2026-12-10', 'preopen'),
                    item('2026-12-10', 'close'),
                ])
            )
        ).toEqual([
            '2026-12-11:close',
            '2026-12-11:preopen',
            '2026-12-10:close',
            '2026-12-10:preopen',
        ]);
    });

    it('한 종류만 있는 세션은 그 글 하나만 남기고 세션 수에는 센다', () => {
        expect(
            keys(
                selectRecentSessionReports([
                    item('2026-12-11', 'preopen'),
                    item('2026-12-10', 'close'),
                    item('2026-12-09', 'preopen'),
                    item('2026-12-08', 'close'),
                ])
            )
        ).toEqual([
            '2026-12-11:preopen',
            '2026-12-10:close',
            '2026-12-09:preopen',
        ]);
    });

    it('표만 있는 글(data_only)은 빼고, 그 세션은 세션 수에도 세지 않는다', () => {
        const result = selectRecentSessionReports([
            item('2026-12-11', 'close', 'data_only'),
            item('2026-12-11', 'preopen', 'data_only'),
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

    it('한 세션의 한 종류만 표만 있는 글이면 나머지 종류만 남는다', () => {
        expect(
            keys(
                selectRecentSessionReports([
                    item('2026-12-11', 'close'),
                    item('2026-12-11', 'preopen', 'data_only'),
                ])
            )
        ).toEqual(['2026-12-11:close']);
    });

    it('세션이 3개보다 적으면 있는 글만 돌려준다', () => {
        expect(
            keys(
                selectRecentSessionReports([
                    item('2026-12-11', 'close'),
                    item('2026-12-11', 'preopen'),
                ])
            )
        ).toEqual(['2026-12-11:close', '2026-12-11:preopen']);
    });

    it('글이 없으면 빈 배열이다', () => {
        expect(selectRecentSessionReports([])).toEqual([]);
    });
});
