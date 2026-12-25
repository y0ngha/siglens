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
vi.mock('@/views/market-daily/MarketDailyMarketHubPage', () => ({
    MarketDailyMarketHubPage: () => null,
}));

import type { Metadata } from 'next';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { marketArticleListItem } from '@/__tests__/fixtures/marketArticleFixtures';
import { collectJsonLdData } from '@/__tests__/utils/collectJsonLdData';
import { SITE_URL } from '@/shared/lib/seo';
import { MarketDailyMarketHubPage } from '@/views/market-daily/MarketDailyMarketHubPage';
import MarketDailyHubRoute, * as dailyPage from '../page';
import MarketDailyUsHubRoute, * as usPage from '../us/page';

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

beforeEach(() => {
    vi.clearAllMocks();
    // 픽스처 세션 날짜(2026-12-09)가 사이트맵 창 안에 있도록 시계를 고정한다.
    vi.useFakeTimers({
        toFake: ['Date'],
        now: new Date('2026-12-10T00:00:00Z'),
    });
    mocks.loadMarketHubItemsStatic.mockResolvedValue({
        status: 'found',
        items: [PUBLISHED],
    });
    mocks.loadMonthCountsStatic.mockResolvedValue({ status: 'missing' });
});

afterEach(() => {
    vi.useRealTimers();
});

/**
 * `/market/daily`는 기본 탭(미국)과 같은 화면이다. 색인 신호는 `/market/daily/us`로 모은다(canonical).
 */
describe('시장 글 허브 라우트 (/market/daily, 미국 탭의 별칭)', () => {
    it('미국 시장 데이터를 읽고 미국 허브 본문을 그린다', async () => {
        const tree = await MarketDailyHubRoute(params());

        expect(mocks.loadMarketHubItemsStatic).toHaveBeenCalledWith('us');
        expect(mocks.loadMarketHubItemsStatic).not.toHaveBeenCalledWith('kr');
        expect(find(tree, MarketDailyMarketHubPage)?.props).toMatchObject({
            locale: 'ko',
            market: 'us',
            items: [PUBLISHED],
        });
    });

    it('메타데이터는 미국 허브와 같고 canonical은 /market/daily/us다', async () => {
        const alias = await dailyPage.generateMetadata(params());
        const us = await usPage.generateMetadata(params());

        expect(alias).toEqual(us);
        expect(alias.alternates?.canonical).toBe(`${SITE_URL}/market/daily/us`);
        expect(robotsOf(alias)).toMatchObject({ index: true, follow: true });
        expect(alias.title).toBe('미국 증시 마감 시황 모음');
    });

    it('색인 대상 글이 없으면 noindex다(canonical은 그대로 미국 허브)', async () => {
        mocks.loadMarketHubItemsStatic.mockResolvedValue({
            status: 'missing',
            items: [],
        });

        const metadata = await dailyPage.generateMetadata(params());

        expect(robotsOf(metadata)).toMatchObject({ index: false });
        expect(metadata.alternates?.canonical).toBe(
            `${SITE_URL}/market/daily/us`
        );
    });

    it('구조화 데이터의 주소도 미국 허브 한 곳이다', async () => {
        const alias = collectJsonLdData(await MarketDailyHubRoute(params()));
        const us = collectJsonLdData(await MarketDailyUsHubRoute(params()));

        expect(alias).toEqual(us);
        expect(alias[0]?.url).toBe(`${SITE_URL}/market/daily/us`);
    });

    it('읽지 못했으면 빈 화면이 오래 굳지 않게 런타임 degrade 핀을 건다', async () => {
        mocks.loadMarketHubItemsStatic.mockResolvedValue({
            status: 'degraded',
            items: [],
        });

        await MarketDailyHubRoute(params());

        expect(mocks.shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(
            1
        );
    });

    it('revalidate는 300초다 — 발행이 엣지를 비우지 못해 새 글이 몇 분 안에 보여야 하고, 시장 허브와 같은 값이다', () => {
        expect(dailyPage.revalidate).toBe(300);
        expect(usPage.revalidate).toBe(dailyPage.revalidate);
    });
});
