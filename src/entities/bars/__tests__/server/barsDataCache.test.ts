vi.mock('server-only', () => ({}));

const { mockFetch, mockTtl, mockRedisGet, mockRedisSet } = vi.hoisted(() => ({
    mockFetch: vi.fn(),
    mockTtl: vi.fn(() => 60),
    mockRedisGet: vi.fn(),
    mockRedisSet: vi.fn(),
}));

vi.mock('@y0ngha/siglens-core', async () => ({
    ...(await vi.importActual('@y0ngha/siglens-core')),
    fetchBarsWithIndicators: mockFetch,
    computeBarsEffectiveTtl: mockTtl,
}));

// 파생 값은 더 이상 Redis에 쓰지 않는다 — 클라이언트가 불리면 그 자체가 회귀다.
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: () => ({ get: mockRedisGet, set: mockRedisSet }),
}));

import {
    CRYPTO_SESSION,
    US_EQUITY_SESSION,
    type BarsData,
    type MarketDataProvider,
    type MarketSessionSpec,
} from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import {
    BARS_MEMORY_MAX_ENTRIES,
    __resetBarsMemoryForTests,
    getCachedBarsWithIndicators,
} from '../../server/barsDataCache';

const mockProvider = {} as MarketDataProvider;

const sampleBars: BarsData = {
    bars: [{ time: 1, open: 1, high: 2, low: 0, close: 1, volume: 10 }],
    indicators: {} as BarsData['indicators'],
};

const T0 = new Date('2026-10-06T15:00:00Z');

describe('getCachedBarsWithIndicators', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(T0);
        vi.clearAllMocks();
        mockTtl.mockReturnValue(60);
        __resetBarsMemoryForTests();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('첫 호출은 core로 계산하고 Redis에는 읽지도 쓰지도 않는다', async () => {
        mockFetch.mockResolvedValue(sampleBars);
        const r = await getCachedBarsWithIndicators(
            mockProvider,
            'AAPL',
            '1Day'
        );
        expect(mockFetch).toHaveBeenCalledWith(
            mockProvider,
            'AAPL',
            '1Day',
            undefined
        );
        expect(r).toBe(sampleBars);
        expect(mockRedisGet).not.toHaveBeenCalled();
        expect(mockRedisSet).not.toHaveBeenCalled();
    });

    it('TTL 안의 재호출은 메모리에서 같은 값을 낸다', async () => {
        mockFetch.mockResolvedValue(sampleBars);
        await getCachedBarsWithIndicators(mockProvider, 'aapl', '1Day');
        const second = await getCachedBarsWithIndicators(
            mockProvider,
            'AAPL',
            '1Day'
        );
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(second).toBe(sampleBars);
    });

    it('computeBarsEffectiveTtl(세션 반영)이 지나면 다시 계산한다', async () => {
        mockFetch.mockResolvedValue(sampleBars);
        await getCachedBarsWithIndicators(
            mockProvider,
            'BTCUSD',
            '1Day',
            undefined,
            CRYPTO_SESSION
        );
        expect(mockTtl).toHaveBeenCalledWith('1Day', T0, CRYPTO_SESSION);

        vi.setSystemTime(T0.getTime() + 59_000);
        await getCachedBarsWithIndicators(
            mockProvider,
            'BTCUSD',
            '1Day',
            undefined,
            CRYPTO_SESSION
        );
        expect(mockFetch).toHaveBeenCalledTimes(1);

        vi.setSystemTime(T0.getTime() + 60_000);
        await getCachedBarsWithIndicators(
            mockProvider,
            'BTCUSD',
            '1Day',
            undefined,
            CRYPTO_SESSION
        );
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('세션을 생략하면 US_EQUITY_SESSION으로 TTL을 잰다', async () => {
        mockFetch.mockResolvedValue(sampleBars);
        await getCachedBarsWithIndicators(mockProvider, 'AAPL', '5Min');
        expect(mockTtl).toHaveBeenCalledWith('5Min', T0, US_EQUITY_SESSION);
    });

    describe('한국 마감 직후', () => {
        /** `at`에 채운 항목이 `seconds`초에 처음 다시 계산되는지 본다. */
        const expectLifetime = async (
            at: string,
            session: MarketSessionSpec,
            seconds: number
        ): Promise<void> => {
            const { computeBarsEffectiveTtl } = await vi.importActual<
                typeof import('@y0ngha/siglens-core')
            >('@y0ngha/siglens-core');
            mockTtl.mockImplementation(computeBarsEffectiveTtl as never);
            mockFetch.mockResolvedValue(sampleBars);
            const start = Date.parse(at);
            const read = () =>
                getCachedBarsWithIndicators(
                    mockProvider,
                    '005930.KS',
                    '5Min',
                    undefined,
                    session
                );

            vi.setSystemTime(start);
            await read();
            vi.setSystemTime(start + seconds * 1000 - 1);
            await read();
            expect(mockFetch).toHaveBeenCalledTimes(1);
            vi.setSystemTime(start + seconds * 1000);
            await read();
            expect(mockFetch).toHaveBeenCalledTimes(2);
        };
        // 2026-12-15(화). 한국의 다음 개장은 12-16T00:00Z, 미국의 그날 개장은 14:30Z다.
        const CLOSED_31 = '2026-12-15T06:31:00Z';
        const CLOSED_56 = '2026-12-15T06:56:00Z';
        const HOUR = 3600;

        it.each([
            ['15:31 KST는 종가 체결을 기다려 5분', CLOSED_31, 300],
            [
                '15:56 KST도 직전에 적힌 Redis 항목을 읽을 수 있어 5분',
                CLOSED_56,
                300,
            ],
            [
                '16:01 KST는 다음 개장까지',
                '2026-12-15T07:01:00Z',
                16 * HOUR + 59 * 60,
            ],
            ['장중(11:00 KST)은 60초', '2026-12-15T02:00:00Z', 60],
        ])('한국: %s', async (_label, at, seconds) => {
            await expectLifetime(at, KR_EQUITY_SESSION, seconds);
        });

        it.each([
            [CLOSED_31, 7 * HOUR + 59 * 60],
            [CLOSED_56, 7 * HOUR + 34 * 60],
        ])('%s에 미국은 개장까지 그대로다', async (at, seconds) => {
            await expectLifetime(at, US_EQUITY_SESSION, seconds);
        });

        it.each([CLOSED_31, CLOSED_56])(
            '%s에 크립토는 60초 그대로다',
            async at => {
                await expectLifetime(at, CRYPTO_SESSION, 60);
            }
        );
    });

    it('fmpSymbol·timeframe이 다르면 다른 항목이다', async () => {
        mockFetch.mockResolvedValue(sampleBars);
        await getCachedBarsWithIndicators(mockProvider, 'SPX', '1Day', '^SPX');
        await getCachedBarsWithIndicators(mockProvider, 'SPX', '1Day');
        await getCachedBarsWithIndicators(mockProvider, 'SPX', '1Hour', '^SPX');
        expect(mockFetch).toHaveBeenCalledTimes(3);
        expect(mockFetch).toHaveBeenNthCalledWith(
            1,
            mockProvider,
            'SPX',
            '1Day',
            '^SPX'
        );
    });

    it('세션이 다르면 다른 항목이다 — 다른 시장으로 읽은 봉을 내지 않는다', async () => {
        const usBars = { ...sampleBars };
        const coinBars = { ...sampleBars };
        const krBars = { ...sampleBars };
        mockFetch
            .mockResolvedValueOnce(usBars)
            .mockResolvedValueOnce(coinBars)
            .mockResolvedValueOnce(krBars);
        const read = (session?: MarketSessionSpec) =>
            getCachedBarsWithIndicators(
                mockProvider,
                'BTCUSD',
                '1Day',
                undefined,
                session
            );
        expect(await read(US_EQUITY_SESSION)).toBe(usBars);
        expect(await read(CRYPTO_SESSION)).toBe(coinBars);
        expect(await read(KR_EQUITY_SESSION)).toBe(krBars);
        // 세션을 생략한 읽기는 미국 세션의 항목을 함께 쓴다.
        expect(await read()).toBe(usBars);
        expect(await read(CRYPTO_SESSION)).toBe(coinBars);
        expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    it('빈 봉은 캐시하지 않는다 — 다음 호출이 다시 계산한다', async () => {
        mockFetch.mockResolvedValue({ ...sampleBars, bars: [] });
        await getCachedBarsWithIndicators(mockProvider, 'AAPL', '1Day');
        await getCachedBarsWithIndicators(mockProvider, 'AAPL', '1Day');
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('에러는 전파하고 캐시하지 않는다', async () => {
        mockFetch.mockRejectedValueOnce(new Error('fmp down'));
        await expect(
            getCachedBarsWithIndicators(mockProvider, 'AAPL', '1Day')
        ).rejects.toThrow('fmp down');
        mockFetch.mockResolvedValue(sampleBars);
        await expect(
            getCachedBarsWithIndicators(mockProvider, 'AAPL', '1Day')
        ).resolves.toBe(sampleBars);
    });

    it('같은 키의 동시 miss는 계산 한 번으로 접힌다', async () => {
        let resolve: (v: BarsData) => void = () => {};
        mockFetch.mockReturnValue(
            new Promise<BarsData>(r => {
                resolve = r;
            })
        );
        const a = getCachedBarsWithIndicators(mockProvider, 'NVDA', '1Day');
        const b = getCachedBarsWithIndicators(mockProvider, 'NVDA', '1Day');
        resolve(sampleBars);
        await expect(Promise.all([a, b])).resolves.toEqual([
            sampleBars,
            sampleBars,
        ]);
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('상한을 넘으면 가장 오래 안 쓴 항목부터 버린다', async () => {
        mockFetch.mockResolvedValue(sampleBars);
        for (let i = 0; i <= BARS_MEMORY_MAX_ENTRIES; i++) {
            await getCachedBarsWithIndicators(mockProvider, `S${i}`, '1Day');
        }
        expect(mockFetch).toHaveBeenCalledTimes(BARS_MEMORY_MAX_ENTRIES + 1);
        // S0이 밀려났다.
        await getCachedBarsWithIndicators(mockProvider, 'S0', '1Day');
        expect(mockFetch).toHaveBeenCalledTimes(BARS_MEMORY_MAX_ENTRIES + 2);
        // 가장 최근 항목은 남아 있다.
        await getCachedBarsWithIndicators(
            mockProvider,
            `S${BARS_MEMORY_MAX_ENTRIES}`,
            '1Day'
        );
        expect(mockFetch).toHaveBeenCalledTimes(BARS_MEMORY_MAX_ENTRIES + 2);
    });
});
