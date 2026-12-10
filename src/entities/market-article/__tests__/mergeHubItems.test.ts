import { describe, expect, it } from 'vitest';
import { mergeHubItems } from '../lib/mergeHubItems';
import type { MarketArticleListItem } from '../model';

const item = (
    kind: MarketArticleListItem['kind'],
    sessionDate: string
): MarketArticleListItem => ({
    id: `${kind}-${sessionDate}`,
    kind,
    market: 'us',
    slug: sessionDate,
    sessionDate,
    locale: 'ko',
    title: `${kind} ${sessionDate}`,
    summary: null,
    narrative: null,
    status: 'published',
    model: null,
    promptVersion: null,
    indexable: true,
    attempts: 1,
    publishedAt: null,
    updatedAt: '2026-12-10T00:00:00.000Z',
});

const ids = (items: readonly MarketArticleListItem[]) =>
    items.map(entry => entry.id);

describe('mergeHubItems', () => {
    it('세션 날짜 역순으로 섞고 같은 날짜는 마감 글이 먼저다', () => {
        const merged = mergeHubItems(
            [item('close', '2026-12-09'), item('close', '2026-12-08')],
            [item('preopen', '2026-12-10'), item('preopen', '2026-12-09')]
        );

        expect(ids(merged)).toEqual([
            'preopen-2026-12-10',
            'close-2026-12-09',
            'preopen-2026-12-09',
            'close-2026-12-08',
        ]);
    });

    it('한쪽이 비어도 다른 쪽 순서를 지킨다', () => {
        const close = [
            item('close', '2026-12-09'),
            item('close', '2026-12-08'),
        ];

        expect(ids(mergeHubItems(close, []))).toEqual(ids(close));
        expect(ids(mergeHubItems([], close))).toEqual(ids(close));
        expect(mergeHubItems([], [])).toEqual([]);
    });

    it('입력 배열을 바꾸지 않는다', () => {
        const close = [
            item('close', '2026-12-08'),
            item('close', '2026-12-09'),
        ];
        const before = ids(close);

        mergeHubItems(close, []);

        expect(ids(close)).toEqual(before);
    });
});
