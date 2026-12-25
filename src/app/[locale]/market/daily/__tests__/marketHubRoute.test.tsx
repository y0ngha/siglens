const mocks = vi.hoisted(() => ({
    loadMarketHubItemsStatic: vi.fn(),
    loadMonthCountsStatic: vi.fn(),
    shortenRevalidateForRuntimeDegrade: vi.fn(),
}));

vi.mock('@/entities/market-article/api/loadMarketHubItems', () => ({
    loadMarketHubItemsStatic: mocks.loadMarketHubItemsStatic,
}));
vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    loadMonthCountsStatic: mocks.loadMonthCountsStatic,
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade:
        mocks.shortenRevalidateForRuntimeDegrade,
}));
/** 뷰는 `views/market-daily` 스위트가 검사한다. 여기서는 라우트가 넘기는 props와 구조화 데이터만 본다. */
vi.mock('@/views/market-daily/MarketDailyMarketHubPage', () => ({
    MarketDailyMarketHubPage: () => null,
}));

import type { Metadata } from 'next';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import {
    krCloseArticleDbRow,
    marketArticleListItem,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { collectJsonLdData } from '@/__tests__/utils/collectJsonLdData';
import { toArticleListItem } from '@/entities/market-article/lib/mapArticleRow';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import { MARKET_RSS_FEED_URL } from '@/shared/config/rssFeed';
import { SITE_URL } from '@/shared/lib/seo';
import { MarketDailyMarketHubPage } from '@/views/market-daily/MarketDailyMarketHubPage';
import ko from '../../../../../../messages/ko.json';
import MarketDailyKrHubRoute, * as krPage from '../kr/page';
import MarketDailyUsHubRoute, * as usPage from '../us/page';

const params = (locale = 'ko') => ({ params: Promise.resolve({ locale }) });
const robotsOf = (metadata: Metadata) =>
    metadata.robots as { index: boolean; follow: boolean };

function find(node: ReactNode, type: unknown): ReactElement | undefined {
    if (Array.isArray(node)) {
        for (const child of node) {
            const hit = find(child, type);
            if (hit !== undefined) return hit;
        }
        return undefined;
    }
    if (!isValidElement(node)) return undefined;
    if (node.type === type) return node;
    return find((node.props as { children?: ReactNode }).children, type);
}

const DATA_ONLY = (overrides: Parameters<typeof marketArticleListItem>[0]) =>
    marketArticleListItem({
        status: 'data_only',
        narrative: null,
        summary: null,
        indexable: false,
        publishedAt: null,
        ...overrides,
    });

const CASES = [
    {
        market: 'us' as const,
        route: MarketDailyUsHubRoute,
        page: usPage,
        title: '미국 증시 마감 시황 모음',
        description: ko.app.market.daily.marketHubDescriptionUs,
        hubUrl: `${SITE_URL}/market/daily/us`,
        published: marketArticleListItem(),
        articleUrl: `${SITE_URL}/market/daily/us/2026-12-09`,
        monthPrefix: '/market/daily/us',
    },
    {
        market: 'kr' as const,
        route: MarketDailyKrHubRoute,
        page: krPage,
        title: '코스피 마감 시황 모음',
        description: ko.app.market.daily.marketHubDescriptionKr,
        hubUrl: `${SITE_URL}/market/daily/kr`,
        published: toArticleListItem(
            krCloseArticleDbRow({
                slug: '2026-12-09',
                sessionDate: '2026-12-09',
            })
        ),
        articleUrl: `${SITE_URL}/market/daily/kr/2026-12-09`,
        monthPrefix: '/market/daily/kr',
    },
];

function hub(
    status: 'found' | 'missing' | 'degraded',
    items: MarketArticleListItem[] = []
) {
    mocks.loadMarketHubItemsStatic.mockResolvedValue({ status, items });
}

beforeEach(() => {
    vi.clearAllMocks();
    // 픽스처 세션 날짜(2026-12-09)가 사이트맵 창 안에 있도록 시계를 고정한다.
    vi.useFakeTimers({
        toFake: ['Date'],
        now: new Date('2026-12-10T00:00:00Z'),
    });
    mocks.loadMonthCountsStatic.mockResolvedValue({
        status: 'found',
        value: [
            { month: '2026-12', total: 2, indexable: 2, lastChangedAt: null },
        ],
    });
});

afterEach(() => {
    vi.useRealTimers();
});

describe.each(CASES)('시장 허브 라우트: $market', testCase => {
    it('재검증 주기는 300초 리터럴이다(발행이 엣지를 비우지 못해 새 글이 몇 분 안에 보여야 한다)', () => {
        expect(testCase.page.revalidate).toBe(300);
    });

    it('색인 대상 글이 있으면 index이고 시장 허브 canonical, 시장 RSS 발견 링크, 시장 이름이 든 제목이다', async () => {
        hub('found', [testCase.published]);

        const metadata = await testCase.page.generateMetadata(params());

        expect(robotsOf(metadata)).toMatchObject({ index: true, follow: true });
        expect(metadata.alternates?.canonical).toBe(testCase.hubUrl);
        expect(metadata.alternates?.types).toEqual({
            'application/rss+xml': MARKET_RSS_FEED_URL,
        });
        expect(metadata.title).toBe(testCase.title);
        expect(metadata.description).toBeTruthy();
        expect(metadata.openGraph).toMatchObject({ url: testCase.hubUrl });
    });

    it('공유 카드는 공용 이미지가 아니라 시장 허브 자기 opengraph-image다', async () => {
        hub('found', [testCase.published]);

        const metadata = await testCase.page.generateMetadata(params());

        expect(metadata.twitter?.images).toEqual([
            `${testCase.hubUrl.replace(SITE_URL, `${SITE_URL}/ko`)}/opengraph-image`,
        ]);
    });

    it.each([
        ['글이 하나도 없다', () => hub('missing')],
        ['읽지 못했다', () => hub('degraded')],
        ['표만 있는 글뿐이다', () => hub('found', [DATA_ONLY({})])],
    ])('%s: noindex이고 RSS 링크도 없다', async (_label, arrange) => {
        arrange();

        const metadata = await testCase.page.generateMetadata(params());

        expect(robotsOf(metadata)).toMatchObject({
            index: false,
            follow: true,
        });
        expect(metadata.alternates).not.toHaveProperty('types');
        expect(metadata.alternates?.canonical).toBe(testCase.hubUrl);
    });

    it('설명은 그 시장의 문구이고 다른 시장의 문구가 아니다', async () => {
        hub('found', [testCase.published]);

        const metadata = await testCase.page.generateMetadata(params());

        expect(metadata.description).toBe(testCase.description);
    });

    it('사이트맵 창(60일) 밖의 옛 글만 색인 대상이면 noindex다(사이트맵에 없는 허브를 색인하라고 하지 않는다)', async () => {
        hub('found', [
            {
                ...testCase.published,
                sessionDate: '2026-10-10',
                slug: '2026-10-10',
            },
        ]);

        expect(
            robotsOf(await testCase.page.generateMetadata(params()))
        ).toMatchObject({ index: false });
    });

    it.each(['en', 'ja', 'zh'])(
        '%s 주소: 같은 한국어 허브지만 noindex이고 canonical은 한국어 주소다',
        async locale => {
            hub('found', [testCase.published]);

            const metadata = await testCase.page.generateMetadata(
                params(locale)
            );

            expect(robotsOf(metadata)).toMatchObject({ index: false });
            expect(metadata.alternates?.canonical).toBe(testCase.hubUrl);
            expect(metadata.alternates).not.toHaveProperty('types');
            expect(metadata.alternates).not.toHaveProperty('languages');
        }
    );

    it('본문: 뷰에 시장, 글, 글이 있는 달(최근 달이 먼저)을 넘긴다', async () => {
        hub('found', [testCase.published]);
        mocks.loadMonthCountsStatic.mockResolvedValue({
            status: 'found',
            value: [
                {
                    month: '2027-01',
                    total: 1,
                    indexable: 1,
                    lastChangedAt: null,
                },
                {
                    month: '2026-12',
                    total: 2,
                    indexable: 2,
                    lastChangedAt: null,
                },
            ],
        });

        const tree = await testCase.route(params());

        expect(find(tree, MarketDailyMarketHubPage)?.props).toMatchObject({
            market: testCase.market,
            items: [testCase.published],
            months: [
                { year: 2027, month: 1 },
                { year: 2026, month: 12 },
            ],
        });
        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });

    it('색인 대상 글이 있으면 CollectionPage(색인 대상 글만 ItemList)와 BreadcrumbList를 낸다', async () => {
        hub('found', [
            testCase.published,
            DATA_ONLY({
                market: testCase.published.market,
                slug: '2026-12-08',
                sessionDate: '2026-12-08',
            }),
        ]);

        const data = collectJsonLdData(await testCase.route(params()));

        expect(data.map(item => item['@type'])).toEqual([
            'CollectionPage',
            'BreadcrumbList',
        ]);
        expect(data[0]).toMatchObject({
            url: testCase.hubUrl,
            name: testCase.title,
        });
        expect(data[0]?.mainEntity).toMatchObject({
            numberOfItems: 1,
            itemListElement: [
                {
                    position: 1,
                    name: testCase.published.title,
                    url: testCase.articleUrl,
                },
            ],
        });
        const crumbs = (
            data[1]?.itemListElement as { name: string; item: string }[]
        ).map(crumb => [crumb.name, crumb.item]);
        expect(crumbs).toEqual([
            // 화면 브레드크럼과 같이 홈 다음에 이 허브 하나다(같은 주소를 두 번 싣지 않는다).
            ['시그렌즈', SITE_URL],
            [testCase.title, testCase.hubUrl],
        ]);
    });

    it('CollectionPage 설명도 그 시장의 문구다', async () => {
        hub('found', [testCase.published]);

        const data = collectJsonLdData(await testCase.route(params()));

        expect(data[0]).toMatchObject({ description: testCase.description });
    });

    it('noindex 허브와 다른 로케일 화면은 구조화 데이터를 내지 않는다', async () => {
        hub('found', [DATA_ONLY({})]);
        expect(collectJsonLdData(await testCase.route(params()))).toEqual([]);

        hub('found', [testCase.published]);
        expect(collectJsonLdData(await testCase.route(params('en')))).toEqual(
            []
        );
    });

    it('목록을 못 읽었으면(degraded) 그래도 그리되 이 렌더의 재생성 주기를 짧게 건다', async () => {
        hub('degraded', [testCase.published]);

        const tree = await testCase.route(params());

        expect(find(tree, MarketDailyMarketHubPage)).toBeDefined();
        expect(mocks.shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(
            1
        );
    });

    it('읽을 수 없는 월 키는 달 링크에서 뺀다', async () => {
        hub('found', [testCase.published]);
        mocks.loadMonthCountsStatic.mockResolvedValue({
            status: 'found',
            value: [
                {
                    month: 'not-a-month',
                    total: 1,
                    indexable: 1,
                    lastChangedAt: null,
                },
                {
                    month: '2026-12',
                    total: 2,
                    indexable: 2,
                    lastChangedAt: null,
                },
            ],
        });

        const tree = await testCase.route(params());

        expect(find(tree, MarketDailyMarketHubPage)?.props).toMatchObject({
            months: [{ year: 2026, month: 12 }],
        });
    });

    it('월 목록을 못 읽어도 달 링크만 빠진다(재생성 주기를 낮추지 않는다)', async () => {
        hub('found', [testCase.published]);
        mocks.loadMonthCountsStatic.mockResolvedValue({ status: 'degraded' });

        const tree = await testCase.route(params());

        expect(find(tree, MarketDailyMarketHubPage)?.props).toMatchObject({
            months: [],
        });
        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });
});
