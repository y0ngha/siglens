vi.mock('@/shared/cache/redisClient', () => ({ getRedisClient: vi.fn() }));
vi.mock('@/shared/api/fmp/httpClient', () => ({ fmpGet: vi.fn() }));
vi.mock('@/shared/api/yahoo/yahooDayMarketTrade', () => ({
    getYahooDayMarketTrade: vi.fn(),
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    buildDayMarketTradeKey,
    loadDayMarketTrade,
} from '@/entities/extended-hours/server/loadDayMarketTrade';
import { fmpGet } from '@/shared/api/fmp/httpClient';
import { QUOTE_LOOKUP_TIMEOUT_MS } from '@/shared/api/market/quoteTimeout';
import { dayMarketWindowAt } from '@/shared/api/market/usSessionClock';
import { getYahooDayMarketTrade } from '@/shared/api/yahoo/yahooDayMarketTrade';
import { __resetInFlightForTests } from '@/shared/cache/getOrSetCache';
import { getRedisClient } from '@/shared/cache/redisClient';
import {
    DAY_MARKET_TRADE_CACHE_TTL_SECONDS,
    EXTENDED_QUOTE_TIMEOUT_CACHE_TTL_SECONDS,
} from '@/shared/config/time';
import { defined } from '@/shared/test-utils/defined';

const mockedRedis = vi.mocked(getRedisClient);
const mockedFmp = vi.mocked(fmpGet);
const mockedYahoo = vi.mocked(getYahooDayMarketTrade);

/** 2026-12-30 13:41 KST — 수요일 데이장. */
const NOW = new Date('2026-12-30T04:41:00Z');
const WINDOW = defined(dayMarketWindowAt(NOW), 'window');
const IN_SESSION_MS = Date.parse('2026-12-30T04:40:00Z');
/** 전날 애프터마켓의 마지막 체결 — FMP가 데이장을 싣지 않으면 이 값이 그대로 남는다. */
const AFTER_HOURS_MS = Date.parse('2026-12-30T00:59:00Z');

const load = (symbol = 'NVDA', allowYahoo = true) =>
    loadDayMarketTrade(symbol, WINDOW, NOW, allowYahoo);
const fmpTrade = (price: number, timestamp: number) => [
    { price, tradeSize: 10, timestamp },
];

describe('loadDayMarketTrade', () => {
    const store = new Map<string, unknown>();
    const redisSet = vi.fn(
        async (key: string, value: unknown, _options: { ex: number }) => {
            store.set(key, value);
            return 'OK';
        }
    );

    beforeEach(() => {
        vi.clearAllMocks();
        store.clear();
        __resetInFlightForTests();
        vi.spyOn(console, 'info').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        mockedRedis.mockReturnValue({
            get: vi.fn(async (key: string) => store.get(key) ?? null),
            set: redisSet,
        } as never);
        mockedFmp.mockResolvedValue(fmpTrade(180, AFTER_HOURS_MS));
        mockedYahoo.mockResolvedValue(null);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('두 출처가 모두 데이장 체결을 주면 FMP를 쓴다', async () => {
        mockedFmp.mockResolvedValue(fmpTrade(182.5, IN_SESSION_MS));
        mockedYahoo.mockResolvedValue({
            price: 183,
            timestampMs: IN_SESSION_MS,
        });
        await expect(load()).resolves.toEqual({
            price: 182.5,
            timestampMs: IN_SESSION_MS,
            source: 'fmp',
        });
        expect(mockedFmp).toHaveBeenCalledWith('aftermarket-trade', {
            symbol: 'NVDA',
        });
    });

    it('FMP가 전날 애프터마켓 체결을 주면 Yahoo의 데이장 체결을 쓴다', async () => {
        mockedYahoo.mockResolvedValue({
            price: 183,
            timestampMs: IN_SESSION_MS,
        });
        await expect(load()).resolves.toEqual({
            price: 183,
            timestampMs: IN_SESSION_MS,
            source: 'yahoo',
        });
    });

    it('둘 다 데이장 체결이 아니면 null이고 출처별 마지막 체결 시각을 남긴다', async () => {
        await expect(load()).resolves.toBeNull();
        expect(console.info).toHaveBeenCalledWith('[dayMarketTrade]', {
            symbol: 'NVDA',
            source: 'fmp',
            lastTradeAt: '2026-12-30T00:59:00.000Z',
        });
        expect(console.info).toHaveBeenCalledWith('[dayMarketTrade]', {
            symbol: 'NVDA',
            source: 'yahoo',
            lastTradeAt: 'none',
        });
    });

    it('FMP가 실패해도 Yahoo 값을 쓴다', async () => {
        mockedFmp.mockRejectedValue(new Error('429'));
        mockedYahoo.mockResolvedValue({
            price: 183,
            timestampMs: IN_SESSION_MS,
        });
        await expect(load()).resolves.toMatchObject({ source: 'yahoo' });
    });

    it('Yahoo를 쓰지 못하는 호출자는 캐시에 있는 Yahoo 값도 받지 않는다', async () => {
        mockedYahoo.mockResolvedValue({
            price: 183,
            timestampMs: IN_SESSION_MS,
        });
        await expect(load()).resolves.toMatchObject({ source: 'yahoo' });
        mockedYahoo.mockClear();

        await expect(load('NVDA', false)).resolves.toBeNull();
        expect(mockedYahoo).not.toHaveBeenCalled();
    });

    it('캐시에 남은 이전 데이장 체결은 쓰지 않는다', async () => {
        mockedFmp.mockResolvedValue(fmpTrade(182.5, IN_SESSION_MS));
        await load();
        mockedFmp.mockClear();
        const nextDay = new Date('2026-12-31T04:41:00Z');
        const nextWindow = defined(dayMarketWindowAt(nextDay), 'window');

        await expect(
            loadDayMarketTrade('NVDA', nextWindow, nextDay, true)
        ).resolves.toBeNull();
        expect(mockedFmp).not.toHaveBeenCalled();
    });

    it('응답이 없는 출처는 상한에서 포기하고 timeout으로 남기며 짧게만 굳힌다', async () => {
        vi.useFakeTimers();
        mockedFmp.mockReturnValue(new Promise(() => {}));
        const pending = load();
        // 캐시 읽기가 끝나 상한 타이머가 걸린 뒤에 시계를 민다.
        await vi.advanceTimersByTimeAsync(0);
        await vi.advanceTimersByTimeAsync(QUOTE_LOOKUP_TIMEOUT_MS);

        await expect(pending).resolves.toBeNull();
        expect(console.info).toHaveBeenCalledWith('[dayMarketTrade]', {
            symbol: 'NVDA',
            source: 'fmp',
            lastTradeAt: 'timeout',
        });
        const ttlOf = (source: 'fmp' | 'yahoo') =>
            redisSet.mock.calls.find(
                ([key]) => key === buildDayMarketTradeKey(source, 'NVDA')
            )?.[2].ex;
        expect(ttlOf('fmp')).toBe(EXTENDED_QUOTE_TIMEOUT_CACHE_TTL_SECONDS);
        expect(ttlOf('yahoo')).toBe(DAY_MARKET_TRADE_CACHE_TTL_SECONDS);
    });

    it('예상하지 못한 오류도 던지지 않고 null로 접는다', async () => {
        mockedYahoo.mockRejectedValue(new Error('boom'));
        await expect(load()).resolves.toBeNull();
        expect(console.warn).toHaveBeenCalled();
    });

    it('지수는 조회하지 않는다', async () => {
        await expect(load('^GSPC')).resolves.toBeNull();
        expect(mockedFmp).not.toHaveBeenCalled();
        expect(mockedYahoo).not.toHaveBeenCalled();
    });

    it('캐시 키는 출처별로 나뉘고 다른 시세 키와 겹치지 않는다', () => {
        expect(buildDayMarketTradeKey('fmp', 'nvda')).toBe(
            'quote:day:fmp:NVDA'
        );
    });
});
