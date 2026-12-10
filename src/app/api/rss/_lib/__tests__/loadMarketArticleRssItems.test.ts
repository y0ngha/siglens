const mocks = vi.hoisted(() => ({
    loadRecentMarketArticlesStatic: vi.fn(),
    loadRecentPreopenArticlesStatic: vi.fn(),
}));

vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    MARKET_ARTICLE_LIST_LIMIT: 60,
    loadRecentMarketArticlesStatic: mocks.loadRecentMarketArticlesStatic,
    loadRecentPreopenArticlesStatic: mocks.loadRecentPreopenArticlesStatic,
}));

import { describe, expect, it, beforeEach } from 'vitest';
import {
    ARTICLE_TITLE,
    marketArticleListItem,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { loadMarketArticleRssItems } from '@/app/api/rss/_lib/loadMarketArticleRssItems';
import { FIXTURE_NARRATIVE } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { narrativeText } from '@/entities/market-article/lib/narrativeSimilarity';
import { SITE_URL } from '@/shared/lib/seo';

const LINK_1209 = `${SITE_URL}/market/daily/us/2026-12-09`;
const LINK_1208 = `${SITE_URL}/market/daily/us/2026-12-08`;
const LINK_1209_PREOPEN = `${SITE_URL}/market/daily/us/2026-12-09/preopen`;

function found(...items: ReturnType<typeof marketArticleListItem>[]) {
    mocks.loadRecentMarketArticlesStatic.mockResolvedValue({
        status: 'found',
        value: items,
    });
}

describe('loadMarketArticleRssItems', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        // 장 시작 전 글은 기본으로 없다(스위치가 꺼져 있는 운영 상태).
        mocks.loadRecentPreopenArticlesStatic.mockResolvedValue({
            status: 'missing',
        });
    });

    it('색인 대상 글마다 한 항목: 제목, 링크, 발행 시각, 요약, 단락(요약 + 본문 단락)', async () => {
        found(marketArticleListItem());

        const [item] = await loadMarketArticleRssItems(new Set([LINK_1209]));

        expect(item).toMatchObject({
            title: ARTICLE_TITLE,
            link: LINK_1209,
            pubDate: new Date('2026-12-09T21:41:07.123Z'),
            description: FIXTURE_NARRATIVE.summary,
        });
        expect(item?.paragraphs).toEqual([
            FIXTURE_NARRATIVE.summary,
            ...FIXTURE_NARRATIVE.paragraphs.map(p => p.body),
        ]);
    });

    it('guid는 링크#서술 해시 12자다 — 같은 서술이면 같고 서술이 바뀌면 달라진다', async () => {
        found(marketArticleListItem());
        const [first] = await loadMarketArticleRssItems(new Set([LINK_1209]));
        const [again] = await loadMarketArticleRssItems(new Set([LINK_1209]));
        expect(first?.guid).toMatch(new RegExp(`^${LINK_1209}#[0-9a-f]{12}$`));
        expect(again?.guid).toBe(first?.guid);

        found(
            marketArticleListItem({
                narrative: {
                    ...FIXTURE_NARRATIVE,
                    summary: `${FIXTURE_NARRATIVE.summary} 정정했어요.`,
                },
            })
        );
        const [changed] = await loadMarketArticleRssItems(new Set([LINK_1209]));
        expect(changed?.guid).not.toBe(first?.guid);
        // 해시 입력은 서술 전체다(요약만 바뀌어도 바뀐다).
        expect(narrativeText(FIXTURE_NARRATIVE)).toContain(
            FIXTURE_NARRATIVE.summary
        );
    });

    it('색인 대상이 아닌 글(표만 있는 글, 점검에 걸린 글)과 사이트맵이 선언하지 않은 주소는 싣지 않는다', async () => {
        found(
            marketArticleListItem({
                slug: '2026-12-10',
                sessionDate: '2026-12-10',
                status: 'data_only',
                narrative: null,
                summary: null,
                indexable: false,
                publishedAt: null,
            }),
            marketArticleListItem({ indexable: false }),
            marketArticleListItem({
                slug: '2026-12-08',
                sessionDate: '2026-12-08',
            })
        );

        // 2026-12-08은 색인 대상이지만 사이트맵(60일 창)이 선언하지 않았다.
        const items = await loadMarketArticleRssItems(new Set());

        expect(items).toEqual([]);
    });

    it('최대 30건이고 목록 순서(최신순)를 지킨다', async () => {
        const rows = Array.from({ length: 40 }, (_, index) => {
            const day = String(40 - index).padStart(2, '0');
            return marketArticleListItem({
                slug: `2026-11-${day}`,
                sessionDate: `2026-11-${day}`,
            });
        });
        found(...rows);
        const declared = new Set(
            rows.map(row => `${SITE_URL}/market/daily/us/${row.slug}`)
        );

        const items = await loadMarketArticleRssItems(declared);

        expect(items).toHaveLength(30);
        expect(items[0]?.link).toBe(`${SITE_URL}/market/daily/us/2026-11-40`);
    });

    it('목록을 못 읽거나 비어 있으면 던지지 않고 빈 배열이다', async () => {
        mocks.loadRecentMarketArticlesStatic.mockResolvedValue({
            status: 'degraded',
        });
        await expect(
            loadMarketArticleRssItems(new Set([LINK_1209]))
        ).resolves.toEqual([]);
        mocks.loadRecentMarketArticlesStatic.mockResolvedValue({
            status: 'missing',
        });
        await expect(
            loadMarketArticleRssItems(new Set([LINK_1208]))
        ).resolves.toEqual([]);
    });

    it('장 시작 전 글도 한 항목이고 /preopen 주소이며, 같은 날짜면 마감 글이 먼저다', async () => {
        found(marketArticleListItem());
        mocks.loadRecentPreopenArticlesStatic.mockResolvedValue({
            status: 'found',
            value: [marketArticleListItem({ kind: 'preopen' })],
        });

        const items = await loadMarketArticleRssItems(
            new Set([LINK_1209, LINK_1209_PREOPEN])
        );

        expect(items.map(item => item.link)).toEqual([
            LINK_1209,
            LINK_1209_PREOPEN,
        ]);
    });

    it('장 시작 전 글 목록을 못 읽어도 마감 글 피드는 나간다', async () => {
        found(marketArticleListItem());
        mocks.loadRecentPreopenArticlesStatic.mockResolvedValue({
            status: 'degraded',
        });

        const items = await loadMarketArticleRssItems(new Set([LINK_1209]));

        expect(items.map(item => item.link)).toEqual([LINK_1209]);
    });
});
