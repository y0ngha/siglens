const mocks = vi.hoisted(() => ({
    loadRecentMarketArticlesStatic: vi.fn(),
    loadRecentPreopenArticlesStatic: vi.fn(),
    loadRecentKrArticlesStatic: vi.fn(),
    loadRecentKrPreopenArticlesStatic: vi.fn(),
    shortenRevalidateForRuntimeDegrade: vi.fn(),
}));

vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    MARKET_ARTICLE_LIST_LIMIT: 60,
    loadRecentMarketArticlesStatic: mocks.loadRecentMarketArticlesStatic,
    loadRecentPreopenArticlesStatic: mocks.loadRecentPreopenArticlesStatic,
    loadRecentKrArticlesStatic: mocks.loadRecentKrArticlesStatic,
    loadRecentKrPreopenArticlesStatic: mocks.loadRecentKrPreopenArticlesStatic,
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade:
        mocks.shortenRevalidateForRuntimeDegrade,
}));
vi.mock('@/views/market-daily/MarketDailyHubPage', () => ({
    MarketDailyHubPage: () => null,
}));

import type { Metadata } from 'next';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import {
    krCloseArticleDbRow,
    krPreopenArticleDbRow,
    marketArticleListItem,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { collectJsonLdData } from '@/__tests__/utils/collectJsonLdData';
import { toArticleListItem } from '@/entities/market-article/lib/mapArticleRow';
import { MARKET_RSS_FEED_URL } from '@/shared/config/rssFeed';
import { SITE_URL } from '@/shared/lib/seo';
import { MarketDailyHubPage } from '@/views/market-daily/MarketDailyHubPage';
import MarketDailyHubRoute, { generateMetadata } from '../page';

const HUB_URL = `${SITE_URL}/market/daily`;
const params = (locale = 'ko') => ({ params: Promise.resolve({ locale }) });
const robotsOf = (metadata: Metadata) =>
    metadata.robots as { index: boolean; follow: boolean };

function find(node: ReactNode, type: unknown): ReactElement | undefined {
    if (Array.isArray(node)) {
        for (const child of node) {
            const found = find(child, type);
            if (found !== undefined) return found;
        }
        return undefined;
    }
    if (!isValidElement(node)) return undefined;
    if (node.type === type) return node;
    return find((node.props as { children?: ReactNode }).children, type);
}

const PUBLISHED = marketArticleListItem();
const TABLES_ONLY = marketArticleListItem({
    slug: '2026-12-08',
    sessionDate: '2026-12-08',
    status: 'data_only',
    narrative: null,
    summary: null,
    indexable: false,
    publishedAt: null,
});

function load(status: 'found' | 'missing' | 'degraded', value?: unknown) {
    mocks.loadRecentMarketArticlesStatic.mockResolvedValue(
        status === 'found' ? { status, value } : { status }
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    // 픽스처 세션 날짜(2026-12-09)가 사이트맵 창 안에 있도록 시계를 고정한다.
    vi.useFakeTimers({
        toFake: ['Date'],
        now: new Date('2026-12-10T00:00:00Z'),
    });
    load('found', [PUBLISHED, TABLES_ONLY]);
    // 장 시작 전 글은 기본으로 없다(스위치가 꺼져 있는 운영 상태).
    mocks.loadRecentPreopenArticlesStatic.mockResolvedValue({
        status: 'missing',
    });
    // 한국 글도 기본으로 없다(스위치가 꺼져 있는 운영 상태).
    mocks.loadRecentKrArticlesStatic.mockResolvedValue({ status: 'missing' });
    mocks.loadRecentKrPreopenArticlesStatic.mockResolvedValue({
        status: 'missing',
    });
});

afterEach(() => {
    vi.useRealTimers();
});

describe('시장 글 허브 라우트', () => {
    it('색인 대상 글이 있으면 index이고 canonical·RSS 발견 링크가 있다', async () => {
        const metadata = await generateMetadata(params());

        expect(robotsOf(metadata)).toMatchObject({ index: true, follow: true });
        expect(metadata.alternates?.canonical).toBe(HUB_URL);
        expect(metadata.alternates?.types).toMatchObject({
            'application/rss+xml': MARKET_RSS_FEED_URL,
        });
        expect(metadata.title).toBe('한국과 미국 증시 시황');
        expect(metadata.description).toBeTruthy();
    });

    it('공유 카드는 공용 이미지가 아니라 허브 자기 opengraph-image다', async () => {
        const metadata = await generateMetadata(params());

        expect(metadata.twitter?.images).toEqual([
            `${SITE_URL}/ko/market/daily/opengraph-image`,
        ]);
    });

    it.each([
        ['글이 하나도 없다', () => load('missing')],
        ['읽지 못했다', () => load('degraded')],
        ['표만 있는 글뿐이다', () => load('found', [TABLES_ONLY])],
    ])('%s: noindex이고 RSS 링크도 없다', async (_label, arrange) => {
        arrange();

        const metadata = await generateMetadata(params());

        expect(robotsOf(metadata)).toMatchObject({
            index: false,
            follow: true,
        });
        expect(metadata.alternates).not.toHaveProperty('types');
        expect(metadata.alternates?.canonical).toBe(HUB_URL);
    });

    it('마감 글이 하나도 없고 색인 대상 장 시작 전 글만 있어도 index이고 canonical·RSS 발견 링크가 있다', async () => {
        load('missing');
        mocks.loadRecentPreopenArticlesStatic.mockResolvedValue({
            status: 'found',
            value: [marketArticleListItem({ kind: 'preopen' })],
        });

        const metadata = await generateMetadata(params());

        expect(robotsOf(metadata)).toMatchObject({ index: true, follow: true });
        expect(metadata.alternates?.canonical).toBe(HUB_URL);
        expect(metadata.alternates?.types).toMatchObject({
            'application/rss+xml': MARKET_RSS_FEED_URL,
        });
    });

    it('사이트맵 창(60일) 밖의 옛 글만 색인 대상이면 noindex다(사이트맵에 없는 허브를 색인하라고 하지 않는다)', async () => {
        load('found', [
            marketArticleListItem({
                slug: '2026-10-10',
                sessionDate: '2026-10-10',
            }),
        ]);

        const metadata = await generateMetadata(params());
        const tree = await MarketDailyHubRoute(params());

        expect(robotsOf(metadata)).toMatchObject({ index: false });
        expect(collectJsonLdData(tree)).toEqual([]);
    });

    it('다른 로케일은 noindex이고 canonical은 한국어 허브다', async () => {
        const metadata = await generateMetadata(params('en'));

        expect(robotsOf(metadata)).toMatchObject({ index: false });
        expect(metadata.alternates?.canonical).toBe(HUB_URL);
    });

    it('본문과 구조화 데이터가 같은 술어를 본다: 색인 대상 글이 있으면 CollectionPage와 BreadcrumbList', async () => {
        const tree = await MarketDailyHubRoute(params());

        const data = collectJsonLdData(tree);
        expect(data.map(d => d['@type'])).toEqual([
            'CollectionPage',
            'BreadcrumbList',
        ]);
        const list = data[0]?.mainEntity as { numberOfItems: number };
        expect(list.numberOfItems).toBe(1);
        expect(
            (find(tree, MarketDailyHubPage)?.props as { items: unknown[] })
                .items
        ).toHaveLength(2);
        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });

    it.each(['ko', 'en'])(
        '화면 로케일(%s)을 뷰에 넘긴다(아침 메일 카드는 ko에서만 둔다)',
        async locale => {
            load('found', []);

            const tree = await MarketDailyHubRoute(params(locale));

            expect(
                (find(tree, MarketDailyHubPage)?.props as { locale: string })
                    .locale
            ).toBe(locale);
        }
    );

    it('색인 대상이 없으면 구조화 데이터 없이 빈 화면(items=[])을 그린다', async () => {
        load('missing');

        const tree = await MarketDailyHubRoute(params());

        expect(collectJsonLdData(tree)).toEqual([]);
        expect(
            (find(tree, MarketDailyHubPage)?.props as { items: unknown[] })
                .items
        ).toEqual([]);
        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });

    it('읽지 못했으면 빈 화면이 1시간 굳지 않게 재생성 주기를 낮춘다', async () => {
        load('degraded');

        await MarketDailyHubRoute(params());

        expect(mocks.shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(
            1
        );
    });

    it('장 시작 전 글을 마감 글과 합쳐 같은 날짜면 마감 글이 먼저 오게 넘긴다', async () => {
        const preopen = marketArticleListItem({ kind: 'preopen' });
        mocks.loadRecentPreopenArticlesStatic.mockResolvedValue({
            status: 'found',
            value: [preopen],
        });

        const tree = await MarketDailyHubRoute(params());

        const items = (
            find(tree, MarketDailyHubPage)?.props as {
                items: { kind: string; sessionDate: string }[];
            }
        ).items;
        expect(items.map(item => `${item.sessionDate}:${item.kind}`)).toEqual([
            '2026-12-09:close',
            '2026-12-09:preopen',
            '2026-12-08:close',
        ]);
    });

    it('구조화 데이터 목록은 장 시작 전 글을 /preopen 주소로 싣는다', async () => {
        mocks.loadRecentPreopenArticlesStatic.mockResolvedValue({
            status: 'found',
            value: [marketArticleListItem({ kind: 'preopen' })],
        });

        const tree = await MarketDailyHubRoute(params());

        const list = collectJsonLdData(tree)[0]?.mainEntity as {
            itemListElement: { url: string }[];
        };
        expect(list.itemListElement.map(entry => entry.url)).toEqual([
            `${SITE_URL}/market/daily/us/2026-12-09`,
            `${SITE_URL}/market/daily/us/2026-12-09/preopen`,
        ]);
    });

    describe('한국 글', () => {
        const KR_CLOSE = toArticleListItem(
            krCloseArticleDbRow({
                slug: '2026-12-10',
                sessionDate: '2026-12-10',
            })
        );
        const KR_PREOPEN = toArticleListItem(
            krPreopenArticleDbRow({
                slug: '2026-12-10',
                sessionDate: '2026-12-10',
            })
        );

        it('한국 마감·개장 전 글을 미국 글과 합쳐 날짜순으로 넘기고, 같은 날짜·종류면 한국 글이 먼저다', async () => {
            mocks.loadRecentKrArticlesStatic.mockResolvedValue({
                status: 'found',
                value: [KR_CLOSE],
            });
            mocks.loadRecentKrPreopenArticlesStatic.mockResolvedValue({
                status: 'found',
                value: [KR_PREOPEN],
            });

            const tree = await MarketDailyHubRoute(params());

            const items = (
                find(tree, MarketDailyHubPage)?.props as {
                    items: {
                        kind: string;
                        market: string;
                        sessionDate: string;
                    }[];
                }
            ).items;
            expect(
                items.map(
                    item => `${item.sessionDate}:${item.market}:${item.kind}`
                )
            ).toEqual([
                '2026-12-10:kr:close',
                '2026-12-10:kr:preopen',
                '2026-12-09:us:close',
                '2026-12-08:us:close',
            ]);
        });

        it('미국 마감 글이 없어도 색인 대상 한국 글만으로 허브는 index다', async () => {
            load('missing');
            mocks.loadRecentKrArticlesStatic.mockResolvedValue({
                status: 'found',
                value: [KR_CLOSE],
            });

            const metadata = await generateMetadata(params());

            expect(robotsOf(metadata)).toMatchObject({ index: true });
        });

        it('구조화 데이터 목록은 한국 글을 /kr/ 주소로 싣는다', async () => {
            mocks.loadRecentKrArticlesStatic.mockResolvedValue({
                status: 'found',
                value: [KR_CLOSE],
            });
            mocks.loadRecentKrPreopenArticlesStatic.mockResolvedValue({
                status: 'found',
                value: [KR_PREOPEN],
            });

            const tree = await MarketDailyHubRoute(params());

            const list = collectJsonLdData(tree)[0]?.mainEntity as {
                itemListElement: { url: string }[];
            };
            expect(list.itemListElement.map(entry => entry.url)).toEqual([
                `${SITE_URL}/market/daily/kr/2026-12-10`,
                `${SITE_URL}/market/daily/kr/2026-12-10/preopen`,
                `${SITE_URL}/market/daily/us/2026-12-09`,
            ]);
        });

        it.each([
            ['미국 장 시작 전', 'loadRecentPreopenArticlesStatic'],
            ['한국 마감', 'loadRecentKrArticlesStatic'],
            ['한국 장 시작 전', 'loadRecentKrPreopenArticlesStatic'],
        ] as const)(
            '%s 목록만 못 읽어도 허브 재생성 주기를 낮춘다',
            async (_label, loader) => {
                load('found', [marketArticleListItem({})]);
                mocks[loader].mockResolvedValue({ status: 'degraded' });

                await MarketDailyHubRoute(params());

                expect(
                    mocks.shortenRevalidateForRuntimeDegrade
                ).toHaveBeenCalledTimes(1);
            }
        );

        it('목록이 없을 뿐(missing) 못 읽은 것이 아니면 재생성 주기를 그대로 둔다', async () => {
            load('found', [marketArticleListItem({})]);

            await MarketDailyHubRoute(params());

            expect(
                mocks.shortenRevalidateForRuntimeDegrade
            ).not.toHaveBeenCalled();
        });

        it('한국 글 목록을 못 읽어도 미국 글로 허브가 선다', async () => {
            mocks.loadRecentKrArticlesStatic.mockResolvedValue({
                status: 'degraded',
            });

            const tree = await MarketDailyHubRoute(params());

            expect(
                (find(tree, MarketDailyHubPage)?.props as { items: unknown[] })
                    .items
            ).toHaveLength(2);
        });
    });
});
