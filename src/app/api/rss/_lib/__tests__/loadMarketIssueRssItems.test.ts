const mocks = vi.hoisted(() => ({
    loadAllPublicIssueListStatic: vi.fn(),
    loadPublicIssueListStatic: vi.fn(),
}));

vi.mock('@/entities/market-issue/api/marketIssueStaticCache', () => ({
    loadAllPublicIssueListStatic: mocks.loadAllPublicIssueListStatic,
    loadPublicIssueListStatic: mocks.loadPublicIssueListStatic,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    MARKET_ISSUE_RSS_LIMIT,
    loadMarketIssueRssItems,
} from '@/app/api/rss/_lib/loadMarketIssueRssItems';
import type { IssueListItem } from '@/entities/market-issue/lib/issueSummaries';
import { SITE_URL } from '@/shared/lib/seo';

function issue(
    slug: string,
    overrides: Partial<IssueListItem> = {}
): IssueListItem {
    return {
        market: 'us',
        slug,
        titleKo: `${slug} 제목`,
        summaryKo: '첫 문장이에요.\n둘째 문장이에요.',
        firstSeen: '2026-12-10T13:20:00.000Z',
        lastSeen: '2026-12-10T15:40:00.000Z',
        modifiedAt: overrides.lastSeen ?? '2026-12-10T15:40:00.000Z',
        publishedAt: '2026-12-10T14:00:00.000Z',
        indexable: true,
        ...overrides,
    };
}

const linkOf = (slug: string) => `${SITE_URL}/market/issues/${slug}`;

function listed(items: IssueListItem[]) {
    mocks.loadAllPublicIssueListStatic.mockResolvedValue({
        status: 'found',
        value: items,
    });
    // 시장을 지정한 읽기는 그 시장의 목록만 돌려준다(저장소가 시장으로 거른다).
    mocks.loadPublicIssueListStatic.mockImplementation(
        async (market: string) => ({
            status: 'found',
            value: items.filter(item => item.market === market),
        })
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('loadMarketIssueRssItems', () => {
    it('이슈마다 한 항목이고 guid는 이슈 주소, pubDate는 브리프가 열린 시각이다', async () => {
        listed([issue('us-ppi-20261210')]);

        const [item] = await loadMarketIssueRssItems(
            new Set([linkOf('us-ppi-20261210')])
        );

        expect(item).toMatchObject({
            title: 'us-ppi-20261210 제목',
            link: linkOf('us-ppi-20261210'),
            guid: linkOf('us-ppi-20261210'),
            pubDate: new Date('2026-12-10T14:00:00.000Z'),
            categories: ['미국 증시', '주요 이슈'],
            creator: '시그렌즈',
        });
        expect(item?.description).toContain('첫 문장이에요.');
        expect(item?.paragraphs).toEqual([
            '첫 문장이에요.',
            '둘째 문장이에요.',
        ]);
    });

    it('이슈가 이어져 마지막 기사 시각이 바뀌어도 guid와 pubDate는 그대로다', async () => {
        const declared = new Set([linkOf('a-20261210')]);
        listed([issue('a-20261210')]);
        const [before] = await loadMarketIssueRssItems(declared);
        listed([issue('a-20261210', { lastSeen: '2026-12-12T09:00:00.000Z' })]);
        const [after] = await loadMarketIssueRssItems(declared);

        expect(after?.guid).toBe(before?.guid);
        expect(after?.pubDate).toEqual(before?.pubDate);
    });

    it('색인 대상이 아닌 이슈와 사이트맵이 선언하지 않은 주소는 싣지 않는다', async () => {
        listed([
            issue('thin-20261210', { indexable: false }),
            issue('undeclared-20261210'),
            issue('ok-20261210'),
        ]);

        const items = await loadMarketIssueRssItems(
            new Set([linkOf('thin-20261210'), linkOf('ok-20261210')])
        );

        expect(items.map(item => item.link)).toEqual([linkOf('ok-20261210')]);
    });

    it('열린 시각을 읽을 수 없거나 요약이 비면 싣지 않는다', async () => {
        listed([
            issue('bad-date-20261210', { publishedAt: 'not-a-date' }),
            issue('empty-20261210', { summaryKo: '  ' }),
        ]);

        await expect(
            loadMarketIssueRssItems(
                new Set([linkOf('bad-date-20261210'), linkOf('empty-20261210')])
            )
        ).resolves.toEqual([]);
    });

    it('열린 시각이 늦은 이슈가 먼저이고 최대 30건이다', async () => {
        const rows = Array.from({ length: 35 }, (_, index) =>
            issue(`i${index}-20261210`, {
                publishedAt: new Date(
                    Date.UTC(2026, 11, 1, index)
                ).toISOString(),
            })
        );
        listed(rows);

        const items = await loadMarketIssueRssItems(
            new Set(rows.map(row => linkOf(row.slug)))
        );

        expect(items).toHaveLength(MARKET_ISSUE_RSS_LIMIT);
        expect(items[0]?.link).toBe(linkOf('i34-20261210'));
    });

    describe('시장', () => {
        const rows = [
            issue('us-a-20261210', {
                publishedAt: '2026-12-10T14:00:00.000Z',
            }),
            issue('kr-a-20261210', {
                market: 'kr',
                publishedAt: '2026-12-10T08:00:00.000Z',
            }),
        ];
        const declared = new Set(rows.map(row => linkOf(row.slug)));

        it('시장을 생략하면 두 시장의 이슈를 싣고 항목마다 그 시장의 분류가 붙는다', async () => {
            listed(rows);

            const items = await loadMarketIssueRssItems(declared);

            expect(items.map(item => [item.link, item.categories])).toEqual([
                [linkOf('us-a-20261210'), ['미국 증시', '주요 이슈']],
                [linkOf('kr-a-20261210'), ['한국 증시', '주요 이슈']],
            ]);
        });

        it('시장을 주면 그 시장의 이슈만 싣는다', async () => {
            listed(rows);

            const kr = await loadMarketIssueRssItems(declared, 'kr');
            const us = await loadMarketIssueRssItems(declared, 'us');

            expect(kr.map(item => item.link)).toEqual([
                linkOf('kr-a-20261210'),
            ]);
            expect(us.map(item => item.link)).toEqual([
                linkOf('us-a-20261210'),
            ]);
            expect(mocks.loadPublicIssueListStatic).toHaveBeenCalledWith('kr');
            expect(mocks.loadPublicIssueListStatic).toHaveBeenCalledWith('us');
        });
    });

    it('목록을 못 읽거나 던져도 빈 배열이다', async () => {
        mocks.loadAllPublicIssueListStatic.mockResolvedValueOnce({
            status: 'degraded',
        });
        await expect(loadMarketIssueRssItems(new Set())).resolves.toEqual([]);
        // 못 읽은 것은 정상 분기라 던져 잡힌 것이 아니다(오류 로그가 없다).
        expect(console.error).not.toHaveBeenCalled();

        mocks.loadAllPublicIssueListStatic.mockRejectedValueOnce(
            new Error('cache down')
        );
        await expect(loadMarketIssueRssItems(new Set())).resolves.toEqual([]);

        mocks.loadPublicIssueListStatic.mockRejectedValueOnce(
            new Error('cache down')
        );
        await expect(loadMarketIssueRssItems(new Set(), 'kr')).resolves.toEqual(
            []
        );
    });
});
