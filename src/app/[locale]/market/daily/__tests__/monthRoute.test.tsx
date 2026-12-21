const mocks = vi.hoisted(() => ({
    loadMonthArticlesStatic: vi.fn(),
    shortenRevalidateForRuntimeDegrade: vi.fn(),
    shortenRevalidateForMissingPage: vi.fn(),
}));

vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    loadMonthArticlesStatic: mocks.loadMonthArticlesStatic,
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade:
        mocks.shortenRevalidateForRuntimeDegrade,
    shortenRevalidateForMissingPage: mocks.shortenRevalidateForMissingPage,
}));
vi.mock('next/navigation', () => ({
    notFound: vi.fn(() => {
        throw new Error('NEXT_NOT_FOUND');
    }),
}));
/** 뷰는 `views/market-daily` 스위트가 검사한다. 여기서는 라우트가 넘기는 props와 구조화 데이터만 본다. */
vi.mock('@/views/market-daily/MarketDailyMonthPage', () => ({
    MarketDailyMonthPage: () => null,
}));
vi.mock('@/views/market-daily/MarketArticleUnavailablePage', () => ({
    MarketArticleUnavailablePage: () => null,
}));

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import {
    krCloseArticleDbRow,
    marketArticleListItem,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { collectJsonLdData } from '@/__tests__/utils/collectJsonLdData';
import { toArticleListItem } from '@/entities/market-article/lib/mapArticleRow';
import { MARKET_RSS_FEED_URL } from '@/shared/config/rssFeed';
import { SITE_URL } from '@/shared/lib/seo';
import { MarketArticleUnavailablePage } from '@/views/market-daily/MarketArticleUnavailablePage';
import { MarketDailyMonthPage } from '@/views/market-daily/MarketDailyMonthPage';
import MarketDailyKrMonthRoute, * as krPage from '../kr/[date]/[month]/page';
import MarketDailyUsMonthRoute, * as usPage from '../us/[date]/[month]/page';

const params = (year: string, month: string, locale = 'ko') => ({
    params: Promise.resolve({ locale, date: year, month }),
});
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

const DATA_ONLY = (
    overrides: Parameters<typeof marketArticleListItem>[0] = {}
) =>
    marketArticleListItem({
        slug: '2026-12-08',
        sessionDate: '2026-12-08',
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
        route: MarketDailyUsMonthRoute,
        page: usPage,
        title: '2026년 12월 미국 증시 마감 시황',
        monthUrl: `${SITE_URL}/market/daily/us/2026/12`,
        hubUrl: `${SITE_URL}/market/daily/us`,
        published: marketArticleListItem(),
        articleUrl: `${SITE_URL}/market/daily/us/2026-12-09`,
        name: '미국 증시',
    },
    {
        market: 'kr' as const,
        route: MarketDailyKrMonthRoute,
        page: krPage,
        title: '2026년 12월 코스피 마감 시황',
        monthUrl: `${SITE_URL}/market/daily/kr/2026/12`,
        hubUrl: `${SITE_URL}/market/daily/kr`,
        published: toArticleListItem(
            krCloseArticleDbRow({
                slug: '2026-12-09',
                sessionDate: '2026-12-09',
            })
        ),
        articleUrl: `${SITE_URL}/market/daily/kr/2026-12-09`,
        name: '코스피',
    },
];

function month(status: 'found' | 'missing' | 'degraded', value?: unknown) {
    mocks.loadMonthArticlesStatic.mockResolvedValue(
        status === 'found' ? { status, value } : { status }
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    // 2027년 2월 15일 정오(UTC). 한국은 같은 날 21시다.
    vi.useFakeTimers({
        toFake: ['Date'],
        now: new Date('2027-02-15T12:00:00Z'),
    });
});

afterEach(() => {
    vi.useRealTimers();
});

describe.each(CASES)('월별 보관함 라우트: $market', testCase => {
    it('재검증 주기는 1시간 리터럴이고 정적 파라미터는 비어 있다(온디맨드 ISR)', async () => {
        expect(testCase.page.revalidate).toBe(3600);
        await expect(testCase.page.generateStaticParams()).resolves.toEqual([]);
    });

    describe('주소 검증은 DB를 읽기 전에 한다', () => {
        it.each([
            ['한 자리 월', '2026', '1'],
            ['범위 밖 월', '2026', '13'],
            ['0월', '2026', '00'],
            ['두 자리 연', '26', '12'],
            ['숫자가 아닌 값', 'abcd', '12'],
            ['가장 이른 달보다 앞(출시 전)', '2026', '11'],
            ['미래의 달', '2027', '03'],
            ['날짜(글 주소)를 연 자리에 넣은 값', '2026-12-09', '12'],
        ])('%s는 404이고 글을 읽지 않는다', async (_label, year, mon) => {
            await expect(
                testCase.page.generateMetadata(params(year, mon))
            ).rejects.toThrow('NEXT_NOT_FOUND');
            await expect(testCase.route(params(year, mon))).rejects.toThrow(
                'NEXT_NOT_FOUND'
            );

            expect(notFound).toHaveBeenCalled();
            expect(mocks.loadMonthArticlesStatic).not.toHaveBeenCalled();
        });
    });

    it('글이 하나도 없는 달은 메타데이터도 페이지도 404다(빈 화면 200이 아니다)', async () => {
        month('missing');

        await expect(
            testCase.page.generateMetadata(params('2026', '12'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
        const result = await testCase
            .route(params('2026', '12'))
            .catch((error: unknown) => error);

        expect(result).toBeInstanceOf(Error);
        expect(isValidElement(result)).toBe(false);
        // 새 달의 첫 글이 나온 뒤에도 엣지에 404가 남지 않게 짧은 수명을 건다.
        expect(mocks.shortenRevalidateForMissingPage).toHaveBeenCalled();
    });

    it('연·월·시장으로 그 달의 글을 읽는다', async () => {
        month('found', [testCase.published]);

        await testCase.route(params('2026', '12'));

        expect(mocks.loadMonthArticlesStatic).toHaveBeenCalledWith(
            testCase.market,
            2026,
            12
        );
    });

    it('색인 대상 글이 있는 달은 index이고 자기 주소 canonical, 연월 제목, 시장 RSS 발견 링크가 있다', async () => {
        month('found', [testCase.published]);

        const metadata = await testCase.page.generateMetadata(
            params('2026', '12')
        );

        expect(robotsOf(metadata)).toMatchObject({ index: true, follow: true });
        expect(metadata.alternates?.canonical).toBe(testCase.monthUrl);
        expect(metadata.alternates?.types).toEqual({
            'application/rss+xml': MARKET_RSS_FEED_URL,
        });
        expect(metadata.title).toBe(testCase.title);
        expect(metadata.description).toContain('2026년 12월');
        expect(metadata.description).toContain(testCase.name);
    });

    it('표만 있는 글뿐인 달은 noindex이고 RSS 링크도 없다(페이지는 열린다)', async () => {
        month('found', [DATA_ONLY()]);

        const metadata = await testCase.page.generateMetadata(
            params('2026', '12')
        );

        expect(robotsOf(metadata)).toMatchObject({
            index: false,
            follow: true,
        });
        expect(metadata.alternates).not.toHaveProperty('types');
        expect(metadata.alternates?.canonical).toBe(testCase.monthUrl);
    });

    it('색인 대상 글이 하나라도 섞여 있으면 index다(표만 있는 글이 달을 noindex로 만들지 않는다)', async () => {
        month('found', [DATA_ONLY(), testCase.published]);

        expect(
            robotsOf(await testCase.page.generateMetadata(params('2026', '12')))
        ).toMatchObject({ index: true });
    });

    it.each(['en', 'ja', 'zh'])(
        '%s 주소: 같은 한국어 목록이지만 noindex이고 canonical은 한국어 주소다',
        async locale => {
            month('found', [testCase.published]);

            const metadata = await testCase.page.generateMetadata(
                params('2026', '12', locale)
            );

            expect(robotsOf(metadata)).toMatchObject({ index: false });
            expect(metadata.alternates?.canonical).toBe(testCase.monthUrl);
            expect(metadata.alternates).not.toHaveProperty('types');
        }
    );

    it('읽지 못했으면 noindex 메타데이터이고 안내 화면과 짧은 재생성 주기로 내린다', async () => {
        month('degraded');

        const metadata = await testCase.page.generateMetadata(
            params('2026', '12')
        );
        const tree = await testCase.route(params('2026', '12'));

        expect(robotsOf(metadata)).toMatchObject({ index: false });
        expect(isValidElement(tree)).toBe(true);
        expect((tree as ReactElement).type).toBe(MarketArticleUnavailablePage);
        expect(mocks.shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(
            1
        );
    });

    it('본문: 뷰에 시장, 달, 글을 넘기고 재생성 주기는 낮추지 않는다', async () => {
        month('found', [testCase.published]);

        const tree = await testCase.route(params('2026', '12'));

        expect(find(tree, MarketDailyMonthPage)?.props).toMatchObject({
            market: testCase.market,
            archive: { year: 2026, month: 12 },
            items: [testCase.published],
        });
        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });

    it('색인 대상 글이 있으면 CollectionPage(색인 대상 글만 ItemList)와 BreadcrumbList(홈, 시장 허브, 이 달)를 낸다', async () => {
        month('found', [
            testCase.published,
            DATA_ONLY({ market: testCase.published.market }),
        ]);

        const data = collectJsonLdData(
            await testCase.route(params('2026', '12'))
        );

        expect(data.map(item => item['@type'])).toEqual([
            'CollectionPage',
            'BreadcrumbList',
        ]);
        expect(data[0]).toMatchObject({
            url: testCase.monthUrl,
            name: testCase.title,
        });
        expect(data[0]?.mainEntity).toMatchObject({
            numberOfItems: 1,
            itemListElement: [
                {
                    name: testCase.published.title,
                    url: testCase.articleUrl,
                },
            ],
        });
        expect(
            (data[1]?.itemListElement as { item: string }[]).map(
                crumb => crumb.item
            )
        ).toEqual([
            SITE_URL,
            // 그 시장의 허브를 한 번만 거친다(한국 달이 미국 허브로 가지 않고, 같은 주소를 두 번 싣지 않는다).
            testCase.hubUrl,
            testCase.monthUrl,
        ]);
    });

    it('noindex 달과 다른 로케일 화면은 구조화 데이터를 내지 않는다', async () => {
        month('found', [DATA_ONLY()]);
        expect(
            collectJsonLdData(await testCase.route(params('2026', '12')))
        ).toEqual([]);

        month('found', [testCase.published]);
        expect(
            collectJsonLdData(await testCase.route(params('2026', '12', 'en')))
        ).toEqual([]);
    });
});

describe('한국 시장의 "이번 달" 판정은 KST 날짜다', () => {
    it('UTC로는 아직 1월 31일인 저녁이 한국에서는 2월이라 2월 보관함을 연다', async () => {
        vi.setSystemTime(new Date('2027-01-31T20:00:00Z'));
        month('found', [DATA_ONLY()]);

        await expect(
            krPage.generateMetadata(params('2027', '02'))
        ).resolves.toBeDefined();
        await expect(
            usPage.generateMetadata(params('2027', '02'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
    });
});
