import { describe, expect, it } from 'vitest';
import { mergeHubItems } from '../lib/mergeHubItems';
import type { MarketArticleListItem } from '../model';

const item = (
    kind: MarketArticleListItem['kind'],
    sessionDate: string,
    market: MarketArticleListItem['market'] = 'us',
    publishedAt: string | null = null
): MarketArticleListItem => ({
    id: `${market === 'us' ? '' : `${market}-`}${kind}-${sessionDate}`,
    kind,
    market,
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
    publishedAt,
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

    it('두 목록이 아니라 여러 목록(미국·한국의 마감·개장 전)을 받아 합친다', () => {
        const merged = mergeHubItems(
            [item('close', '2026-12-10')],
            [item('preopen', '2026-12-10')],
            [item('close', '2026-12-11', 'kr')],
            [item('preopen', '2026-12-11', 'kr')]
        );

        expect(ids(merged)).toEqual([
            'kr-close-2026-12-11',
            'kr-preopen-2026-12-11',
            'close-2026-12-10',
            'preopen-2026-12-10',
        ]);
    });

    it('세션 날짜와 종류가 같으면 한국 글이 미국 글보다 먼저다', () => {
        const merged = mergeHubItems(
            [item('close', '2026-12-10')],
            [item('close', '2026-12-10', 'kr')]
        );

        expect(ids(merged)).toEqual([
            'kr-close-2026-12-10',
            'close-2026-12-10',
        ]);
    });

    it('세션 날짜와 종류가 같고 발행 시각이 다르면 늦게 발행된 글이 먼저다', () => {
        const merged = mergeHubItems(
            [item('close', '2026-12-10', 'kr', '2026-12-10T06:55:00.000Z')],
            [item('close', '2026-12-10', 'us', '2026-12-11T21:30:00.000Z')]
        );

        expect(ids(merged)).toEqual([
            'close-2026-12-10',
            'kr-close-2026-12-10',
        ]);
    });

    it('발행 시각이 없는 글은 같은 날짜·종류의 발행된 글보다 뒤다', () => {
        const merged = mergeHubItems(
            [item('close', '2026-12-10', 'kr', null)],
            [item('close', '2026-12-10', 'us', '2026-12-11T21:30:00.000Z')]
        );

        expect(ids(merged)).toEqual([
            'close-2026-12-10',
            'kr-close-2026-12-10',
        ]);
    });

    it('발행 시각이 같으면 한국 글이 먼저다', () => {
        const at = '2026-12-11T00:00:00.000Z';
        const merged = mergeHubItems(
            [item('close', '2026-12-10', 'us', at)],
            [item('close', '2026-12-10', 'kr', at)]
        );

        expect(ids(merged)).toEqual([
            'kr-close-2026-12-10',
            'close-2026-12-10',
        ]);
    });

    it('세션 날짜가 다르면 시장보다 날짜가 먼저다', () => {
        const merged = mergeHubItems(
            [item('close', '2026-12-11')],
            [item('close', '2026-12-10', 'kr')]
        );

        expect(ids(merged)).toEqual([
            'close-2026-12-11',
            'kr-close-2026-12-10',
        ]);
    });

    describe('비교 방향은 입력 순서와 무관하다', () => {
        const expectOrder = (
            first: MarketArticleListItem,
            second: MarketArticleListItem
        ) => {
            expect(ids(mergeHubItems([first], [second]))).toEqual([
                first.id,
                second.id,
            ]);
            expect(ids(mergeHubItems([second], [first]))).toEqual([
                first.id,
                second.id,
            ]);
        };

        it('세션 날짜가 늦은 글이 먼저다', () => {
            expectOrder(
                item('close', '2026-12-11'),
                item('close', '2026-12-10')
            );
        });

        it('같은 날이면 마감 글이 개장 전 글보다 먼저다', () => {
            expectOrder(
                item('close', '2026-12-10'),
                item('preopen', '2026-12-10')
            );
        });

        it('발행 시각이 늦은 글이 먼저다', () => {
            expectOrder(
                item('close', '2026-12-10', 'us', '2026-12-11T00:00:02.000Z'),
                item('close', '2026-12-10', 'kr', '2026-12-11T00:00:01.000Z')
            );
        });

        it('발행 시각이 없는 글은 발행된 글보다 뒤다', () => {
            expectOrder(
                item('close', '2026-12-10', 'us', '2026-12-11T00:00:01.000Z'),
                item('close', '2026-12-10', 'kr', null)
            );
        });

        it('발행 시각이 같으면 한국 글이 먼저다', () => {
            const at = '2026-12-11T00:00:00.000Z';

            expectOrder(
                item('close', '2026-12-10', 'kr', at),
                item('close', '2026-12-10', 'us', at)
            );
        });
    });

    it.each(['us', 'kr'] as const)(
        '기준이 모두 같은 %s 글끼리는 입력 순서를 지킨다',
        market => {
            const first = {
                ...item('close', '2026-12-10', market),
                id: 'first',
            };
            const second = { ...first, id: 'second' };

            expect(ids(mergeHubItems([first, second]))).toEqual([
                'first',
                'second',
            ]);
        }
    );

    it('입력이 없으면 빈 목록이다', () => {
        expect(mergeHubItems()).toEqual([]);
    });
});
