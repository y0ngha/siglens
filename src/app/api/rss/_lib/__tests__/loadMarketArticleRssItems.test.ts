const mocks = vi.hoisted(() => ({
    loadRecentMarketArticlesStatic: vi.fn(),
    loadRecentPreopenArticlesStatic: vi.fn(),
    loadRecentKrArticlesStatic: vi.fn(),
    loadRecentKrPreopenArticlesStatic: vi.fn(),
}));

vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    MARKET_ARTICLE_LIST_LIMIT: 60,
    loadRecentMarketArticlesStatic: mocks.loadRecentMarketArticlesStatic,
    loadRecentPreopenArticlesStatic: mocks.loadRecentPreopenArticlesStatic,
    loadRecentKrArticlesStatic: mocks.loadRecentKrArticlesStatic,
    loadRecentKrPreopenArticlesStatic: mocks.loadRecentKrPreopenArticlesStatic,
}));

import { describe, expect, it, beforeEach } from 'vitest';
import {
    ARTICLE_TITLE,
    KR_ARTICLE_TITLE,
    krCloseArticleDbRow,
    krPreopenArticleDbRow,
    marketArticleListItem,
    preopenArticleDbRow,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { loadMarketArticleRssItems } from '@/app/api/rss/_lib/loadMarketArticleRssItems';
import { FIXTURE_NARRATIVE } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { toArticleListItem } from '@/entities/market-article/lib/mapArticleRow';
import { narrativeText } from '@/entities/market-article/lib/narrativeSimilarity';
import { SITE_URL } from '@/shared/lib/seo';

const LINK_1209 = `${SITE_URL}/market/daily/us/2026-12-09`;
const LINK_1208 = `${SITE_URL}/market/daily/us/2026-12-08`;
const LINK_1209_PREOPEN = `${SITE_URL}/market/daily/us/2026-12-09/preopen`;
const LINK_1210_PREOPEN = `${SITE_URL}/market/daily/us/2026-12-10/preopen`;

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
        // 한국 글도 기본으로 없다(스위치가 꺼져 있는 운영 상태).
        mocks.loadRecentKrArticlesStatic.mockResolvedValue({
            status: 'missing',
        });
        mocks.loadRecentKrPreopenArticlesStatic.mockResolvedValue({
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

    describe('한국 글', () => {
        const LINK_KR = `${SITE_URL}/market/daily/kr/2026-12-11`;
        const LINK_KR_PREOPEN = `${SITE_URL}/market/daily/kr/2026-12-11/preopen`;

        it('한국 마감 글은 /kr/ 주소의 한 항목이다', async () => {
            found(marketArticleListItem());
            mocks.loadRecentKrArticlesStatic.mockResolvedValue({
                status: 'found',
                value: [toArticleListItem(krCloseArticleDbRow())],
            });

            const items = await loadMarketArticleRssItems(
                new Set([LINK_1209, LINK_KR])
            );

            expect(items.map(item => [item.title, item.link])).toEqual([
                [KR_ARTICLE_TITLE, LINK_KR],
                [ARTICLE_TITLE, LINK_1209],
            ]);
        });

        it('한국 개장 전 글은 한국 마감 글 뒤에 /kr/…/preopen 주소로 싣는다', async () => {
            mocks.loadRecentKrArticlesStatic.mockResolvedValue({
                status: 'found',
                value: [toArticleListItem(krCloseArticleDbRow())],
            });
            mocks.loadRecentKrPreopenArticlesStatic.mockResolvedValue({
                status: 'found',
                value: [toArticleListItem(krPreopenArticleDbRow())],
            });

            const items = await loadMarketArticleRssItems(
                new Set([LINK_KR, LINK_KR_PREOPEN])
            );

            expect(items.map(item => item.link)).toEqual([
                LINK_KR,
                LINK_KR_PREOPEN,
            ]);
        });

        it('사이트맵이 선언하지 않은 한국 글 주소는 싣지 않는다', async () => {
            mocks.loadRecentKrArticlesStatic.mockResolvedValue({
                status: 'found',
                value: [toArticleListItem(krCloseArticleDbRow())],
            });

            expect(await loadMarketArticleRssItems(new Set())).toEqual([]);
        });

        it('한국 글 목록을 못 읽어도 미국 글 피드는 나간다', async () => {
            found(marketArticleListItem());
            mocks.loadRecentKrArticlesStatic.mockResolvedValue({
                status: 'degraded',
            });

            const items = await loadMarketArticleRssItems(new Set([LINK_1209]));

            expect(items.map(item => item.link)).toEqual([LINK_1209]);
        });
    });

    describe('시장 전용 피드 옵션', () => {
        const LINK_KR = `${SITE_URL}/market/daily/kr/2026-12-11`;
        const LINK_KR_PREOPEN = `${SITE_URL}/market/daily/kr/2026-12-11/preopen`;

        function wireAll() {
            found(
                marketArticleListItem(),
                marketArticleListItem({
                    slug: '2026-12-08',
                    sessionDate: '2026-12-08',
                })
            );
            mocks.loadRecentPreopenArticlesStatic.mockResolvedValue({
                status: 'found',
                value: [toArticleListItem(preopenArticleDbRow())],
            });
            mocks.loadRecentKrArticlesStatic.mockResolvedValue({
                status: 'found',
                value: [toArticleListItem(krCloseArticleDbRow())],
            });
            mocks.loadRecentKrPreopenArticlesStatic.mockResolvedValue({
                status: 'found',
                value: [toArticleListItem(krPreopenArticleDbRow())],
            });
        }

        const DECLARED = new Set([
            LINK_1209,
            LINK_1208,
            LINK_1210_PREOPEN,
            LINK_KR,
            LINK_KR_PREOPEN,
        ]);

        it('분류와 글쓴이는 withMeta일 때만 붙는다(/rss.xml 항목은 그대로다)', async () => {
            found(marketArticleListItem());

            const [plain] = await loadMarketArticleRssItems(
                new Set([LINK_1209])
            );
            const [withMeta] = await loadMarketArticleRssItems(
                new Set([LINK_1209]),
                { withMeta: true }
            );

            expect(plain).not.toHaveProperty('categories');
            expect(plain).not.toHaveProperty('creator');
            expect(withMeta?.categories).toEqual(['미국 증시', '마감']);
            expect(withMeta?.creator).toBe('시그렌즈');
        });

        it('분류는 시장과 종류를 따른다(한국 개장 전은 한국 증시, 개장 전)', async () => {
            wireAll();

            const items = await loadMarketArticleRssItems(DECLARED, {
                withMeta: true,
            });
            const byLink = new Map(items.map(item => [item.link, item]));

            expect(byLink.get(LINK_1210_PREOPEN)?.categories).toEqual([
                '미국 증시',
                '개장 전',
            ]);
            expect(byLink.get(LINK_KR)?.categories).toEqual([
                '한국 증시',
                '마감',
            ]);
            expect(byLink.get(LINK_KR_PREOPEN)?.categories).toEqual([
                '한국 증시',
                '개장 전',
            ]);
        });

        it('market을 주면 그 시장의 글만 싣는다', async () => {
            wireAll();

            const kr = await loadMarketArticleRssItems(DECLARED, {
                market: 'kr',
            });
            const us = await loadMarketArticleRssItems(DECLARED, {
                market: 'us',
            });

            expect(kr.map(item => item.link).toSorted()).toEqual(
                [LINK_KR, LINK_KR_PREOPEN].toSorted()
            );
            expect(us.every(item => item.link.includes('/daily/us/'))).toBe(
                true
            );
            expect(us).toHaveLength(3);
        });

        it('limit을 주면 시장을 거른 뒤에 그 수로 자른다', async () => {
            wireAll();

            const items = await loadMarketArticleRssItems(DECLARED, {
                market: 'us',
                limit: 2,
            });

            expect(items).toHaveLength(2);
        });
    });
});
