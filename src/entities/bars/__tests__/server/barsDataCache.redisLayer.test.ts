// 생성 자리는 실물을 만료가 있는 가짜 Redis 위에서 돌린다.
vi.mock('@/shared/cache/redisClient', async () => {
    const { slotRedis } = await import('@/shared/test-utils/fakeSlotRedis');
    return { getRedisClient: () => slotRedis.client };
});
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    // 지표 계산은 이 테스트의 관심이 아니다 — provider가 준 봉만 그대로 싣는다.
    fetchBarsWithIndicators: async (
        provider: MarketDataProvider,
        symbol: string,
        timeframe: '5Min'
    ) => ({
        bars: await provider.getBars({ symbol, timeframe, from: '2026-12-10' }),
        indicators: {},
    }),
}));

import type { Bar, MarketDataProvider } from '@y0ngha/siglens-core';
import { CachedMarketDataProvider } from '@/shared/api/market/CachedMarketDataProvider';
import type { SiglensMarketProvider } from '@/shared/api/market/marketProvider.types';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import { slotRedis } from '@/shared/test-utils/fakeSlotRedis';
import {
    __resetBarsMemoryForTests,
    getCachedBarsWithIndicators,
} from '../../server/barsDataCache';

const OFFICIAL_CLOSE = 200;

/** 15:55 KST 전에는 지연된 체결가를, 그 뒤에는 공식 종가를 주는 야후. */
const upstream = {
    getBars: async (): Promise<Bar[]> => [
        {
            time: 1,
            open: 100,
            high: 200,
            low: 100,
            close:
                Date.now() < Date.parse('2026-12-15T06:55:00Z')
                    ? 199
                    : OFFICIAL_CLOSE,
            volume: 1,
        },
    ],
} as unknown as SiglensMarketProvider;

describe('프로세스 메모리 아래의 Redis 항목이 마감 직후 것일 때', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('구간이 끝난 직후 옛 Redis 항목을 읽어도 다음 개장까지 붙들지 않는다', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        slotRedis.reset();
        __resetBarsMemoryForTests();
        const provider = new CachedMarketDataProvider(
            upstream,
            KR_EQUITY_SESSION
        );
        const closeAt = async (kst: string) => {
            vi.setSystemTime(new Date(`2026-12-15T${kst}+09:00`));
            const { bars } = await getCachedBarsWithIndicators(
                provider,
                '005930.KS',
                '5Min',
                undefined,
                KR_EQUITY_SESSION
            );
            return bars[0]?.close;
        };

        // 다른 프로세스가 15:54에 Redis를 채운다(이 프로세스의 메모리는 비어 있다).
        await closeAt('15:54:00');
        __resetBarsMemoryForTests();

        expect(await closeAt('15:55:01')).toBe(199);
        expect(await closeAt('16:00:02')).toBe(OFFICIAL_CLOSE);
        expect(await closeAt('20:00:00')).toBe(OFFICIAL_CLOSE);
    });
});
