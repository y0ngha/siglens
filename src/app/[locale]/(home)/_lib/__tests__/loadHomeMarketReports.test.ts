vi.mock('server-only', () => ({}));

const hubItems = vi.hoisted(() => vi.fn());
vi.mock('@/entities/market-article/api/loadMarketHubItems', () => ({
    loadMarketHubItemsStatic: hubItems,
}));

const offline = vi.hoisted(() => ({ value: false }));
vi.mock('@/shared/api/offlineBuild', () => ({
    isOfflineBuild: () => offline.value,
}));

const runtimePin = vi.hoisted(() => vi.fn(async () => {}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade: runtimePin,
}));

import { marketArticleListItem } from '@/__tests__/fixtures/marketArticleFixtures';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import { loadHomeMarketReports } from '../loadHomeMarketReports';

function item(market: 'us' | 'kr', sessionDate: string): MarketArticleListItem {
    return marketArticleListItem({
        market,
        sessionDate,
        slug: sessionDate,
        title: `${market} ${sessionDate}`,
    });
}

function mockHubs(
    us: { status: string; items: MarketArticleListItem[] },
    kr: { status: string; items: MarketArticleListItem[] }
) {
    hubItems.mockImplementation(async (market: 'us' | 'kr') =>
        market === 'us' ? us : kr
    );
}

describe('loadHomeMarketReports', () => {
    beforeEach(() => {
        offline.value = false;
        hubItems.mockReset();
        runtimePin.mockClear();
    });

    it('시장마다 허브 캐시 목록을 읽어 최근 3세션으로 줄인다', async () => {
        mockHubs(
            {
                status: 'found',
                items: [
                    item('us', '2026-12-11'),
                    item('us', '2026-12-10'),
                    item('us', '2026-12-09'),
                    item('us', '2026-12-08'),
                ],
            },
            { status: 'found', items: [item('kr', '2026-12-11')] }
        );

        const result = await loadHomeMarketReports();

        expect(hubItems).toHaveBeenCalledWith('us');
        expect(hubItems).toHaveBeenCalledWith('kr');
        expect(result.us.map(i => i.sessionDate)).toEqual([
            '2026-12-11',
            '2026-12-10',
            '2026-12-09',
        ]);
        expect(result.kr.map(i => i.title)).toEqual(['kr 2026-12-11']);
        expect(runtimePin).not.toHaveBeenCalled();
    });

    it('한쪽 목록을 못 읽으면 읽은 만큼으로 서고 재생성 주기를 짧게 건다', async () => {
        mockHubs(
            { status: 'degraded', items: [] },
            { status: 'found', items: [item('kr', '2026-12-11')] }
        );

        const result = await loadHomeMarketReports();

        expect(result.us).toEqual([]);
        expect(result.kr).toHaveLength(1);
        expect(runtimePin).toHaveBeenCalledTimes(1);
    });

    it('한국 목록만 못 읽어도 재생성 주기를 짧게 건다', async () => {
        mockHubs(
            { status: 'found', items: [item('us', '2026-12-11')] },
            { status: 'degraded', items: [] }
        );

        const result = await loadHomeMarketReports();

        expect(result.us).toHaveLength(1);
        expect(result.kr).toEqual([]);
        expect(runtimePin).toHaveBeenCalledTimes(1);
    });

    it('두 목록 모두 못 읽어도 재생성 주기는 한 번만 건다', async () => {
        mockHubs(
            { status: 'degraded', items: [] },
            { status: 'degraded', items: [] }
        );

        await loadHomeMarketReports();

        expect(runtimePin).toHaveBeenCalledTimes(1);
    });

    it('글이 아직 없는 시장(missing)은 재생성 주기를 건드리지 않는다', async () => {
        mockHubs(
            { status: 'missing', items: [] },
            { status: 'missing', items: [] }
        );

        const result = await loadHomeMarketReports();

        expect(result).toEqual({ us: [], kr: [] });
        expect(runtimePin).not.toHaveBeenCalled();
    });

    it('오프라인 빌드는 DB를 건드리지 않고 빈 값이다', async () => {
        offline.value = true;

        expect(await loadHomeMarketReports()).toEqual({ us: [], kr: [] });
        expect(hubItems).not.toHaveBeenCalled();
    });
});
