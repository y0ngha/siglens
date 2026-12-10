const mocks = vi.hoisted(() => ({
    fetchEarningsCalendar: vi.fn(),
    fetchDividendsCalendar: vi.fn(),
    getOrSetCache: vi.fn(),
    loadEarningsHintBounded: vi.fn(),
    getTickerDisplayNames: vi.fn(),
}));
vi.mock('server-only', () => ({}));
// 매핑 함수(normalize*)는 실물을 쓴다 — 픽스처를 실제 매핑 계층에 통과시키려는 것이다.
vi.mock('@/shared/api/fmp/marketCalendarClient', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/api/fmp/marketCalendarClient')
    >()),
    fetchEarningsCalendar: mocks.fetchEarningsCalendar,
    fetchDividendsCalendar: mocks.fetchDividendsCalendar,
}));
vi.mock('@/shared/cache/getOrSetCache', () => ({
    getOrSetCache: mocks.getOrSetCache,
}));
vi.mock('@/entities/analyst-views/server/loadEarningsHint', () => ({
    loadEarningsHintBounded: mocks.loadEarningsHintBounded,
}));
vi.mock('@/entities/ticker/server/koreanNameStore', () => ({
    getTickerDisplayNames: mocks.getTickerDisplayNames,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    normalizeDividendsCalendar,
    normalizeEarningsCalendar,
} from '@/shared/api/fmp/marketCalendarClient';
import {
    CURATED_KOREAN_NAMES,
    POPULAR_TICKERS,
} from '@/shared/config/popular-tickers';
import { SECONDS_PER_HOUR } from '@/shared/config/time';
import {
    NEXT_SESSION_CALENDAR_TTL_SECONDS,
    loadNextSessionCalendar,
    loadNextSessionEarnings,
    loadNextSessionExDividends,
} from '../api/loadNextSessionCalendar';
import {
    EARNINGS_TIMING_LOOKUP_LIMIT,
    isNotableSymbol,
} from '../lib/selectNotable';
import dividendsFixture from './fixtures/dividendsCalendar.2026-12-10.json';
import earningsFixture from './fixtures/earningsCalendar.2026-12-10.json';

/**
 * 캐시는 통과시키되(`fetcher`를 그대로 실행) 인자를 기록해 TTL·키·저장 가드를 확인한다.
 * 가져오기 함수는 실제 응답을 매핑 계층에 통과시킨 행을 준다.
 */
beforeEach(() => {
    vi.clearAllMocks();
    mocks.getOrSetCache.mockImplementation(
        async (_key: string, _ttl: number, fetcher: () => Promise<unknown>) =>
            fetcher()
    );
    mocks.fetchEarningsCalendar.mockResolvedValue(
        normalizeEarningsCalendar(earningsFixture)
    );
    mocks.fetchDividendsCalendar.mockResolvedValue(
        normalizeDividendsCalendar(dividendsFixture)
    );
    mocks.getTickerDisplayNames.mockResolvedValue({
        COST: { koreanName: '코스트코', name: 'Costco Wholesale' },
    });
    mocks.loadEarningsHintBounded.mockResolvedValue(null);
});

describe('loadNextSessionEarnings', () => {
    it('해당 날짜의 주요 종목을 한글명·예상치와 함께 돌려준다', async () => {
        const rows = await loadNextSessionEarnings('2026-12-10');
        expect(rows.map(row => row.symbol)).toEqual(['PL', 'COST']);
        expect(rows.find(row => row.symbol === 'COST')).toEqual({
            symbol: 'COST',
            nameKo: '코스트코',
            timing: null,
            epsEstimated: 4.95,
        });
    });

    describe('한글명 우선순위', () => {
        const uncurated =
            POPULAR_TICKERS.find(
                symbol =>
                    isNotableSymbol(symbol) && !CURATED_KOREAN_NAMES.has(symbol)
            ) ?? '';
        const base = normalizeEarningsCalendar(earningsFixture)[0];

        beforeEach(() => {
            mocks.fetchEarningsCalendar.mockResolvedValue(
                ['AAPL', uncurated].map(symbol => ({
                    ...base,
                    symbol,
                    date: '2026-12-10',
                }))
            );
        });

        it('저장된 한글명이 큐레이션 이름보다 앞선다', async () => {
            mocks.getTickerDisplayNames.mockResolvedValue({
                AAPL: { koreanName: '저장된 애플', name: 'Apple Inc.' },
            });
            const rows = await loadNextSessionEarnings('2026-12-10');
            expect(rows.find(row => row.symbol === 'AAPL')?.nameKo).toBe(
                '저장된 애플'
            );
        });

        it('저장된 이름이 없거나 비어 있으면 큐레이션 이름을 쓴다', async () => {
            mocks.getTickerDisplayNames.mockResolvedValue({
                AAPL: { koreanName: '', name: 'Apple Inc.' },
            });
            const rows = await loadNextSessionEarnings('2026-12-10');
            expect(rows.find(row => row.symbol === 'AAPL')?.nameKo).toBe(
                '애플'
            );
        });

        it('둘 다 없으면 심볼을 쓴다', async () => {
            mocks.getTickerDisplayNames.mockResolvedValue({});
            const rows = await loadNextSessionEarnings('2026-12-10');
            expect(uncurated).not.toBe('');
            expect(rows.find(row => row.symbol === uncurated)?.nameKo).toBe(
                uncurated
            );
        });
    });

    it('FMP는 조회 날짜 하나로만 부르고 캐시 키·TTL은 6시간·날짜별이다', async () => {
        await loadNextSessionEarnings('2026-12-10');
        expect(mocks.fetchEarningsCalendar).toHaveBeenCalledWith(
            '2026-12-10',
            '2026-12-10'
        );
        const [key, ttl] = mocks.getOrSetCache.mock.calls.find(([cacheKey]) =>
            String(cacheKey).includes(':earnings:')
        ) ?? [undefined, undefined];
        expect(key).toContain('2026-12-10');
        expect(ttl).toBe(NEXT_SESSION_CALENDAR_TTL_SECONDS);
        expect(NEXT_SESSION_CALENDAR_TTL_SECONDS).toBe(6 * SECONDS_PER_HOUR);
    });

    it('빈 목록은 캐시에 쓰지 않는다', async () => {
        await loadNextSessionEarnings('2026-12-10');
        const call = mocks.getOrSetCache.mock.calls.find(([cacheKey]) =>
            String(cacheKey).includes(':earnings:')
        );
        const shouldCache = call?.[3] as (value: unknown[]) => boolean;
        expect(shouldCache([])).toBe(false);
        expect(shouldCache([{}])).toBe(true);
    });

    it('확정된 힌트가 있으면 장전·장후를 채우고 없으면 null이다', async () => {
        mocks.loadEarningsHintBounded.mockImplementation(
            async (symbol: string) =>
                symbol === 'COST'
                    ? {
                          date: '2026-12-10',
                          isEstimate: false,
                          session: 'after_market',
                          callAt: null,
                      }
                    : null
        );
        const rows = await loadNextSessionEarnings('2026-12-10');
        expect(rows.find(row => row.symbol === 'COST')?.timing).toBe('amc');
        expect(rows.find(row => row.symbol === 'PL')?.timing).toBeNull();
    });

    it('장전·장후 조회는 앞쪽 10종목까지만 하고 나머지는 null이다', async () => {
        const universe = POPULAR_TICKERS.filter(isNotableSymbol).slice(0, 15);
        const base = normalizeEarningsCalendar(earningsFixture)[0];
        mocks.fetchEarningsCalendar.mockResolvedValue(
            universe.map(symbol => ({ ...base, symbol, date: '2026-12-10' }))
        );
        mocks.loadEarningsHintBounded.mockResolvedValue({
            date: '2026-12-10',
            isEstimate: false,
            session: 'before_market',
            callAt: null,
        });
        const rows = await loadNextSessionEarnings('2026-12-10');
        expect(rows).toHaveLength(15);
        expect(mocks.loadEarningsHintBounded).toHaveBeenCalledTimes(
            EARNINGS_TIMING_LOOKUP_LIMIT
        );
        expect(
            rows
                .slice(0, EARNINGS_TIMING_LOOKUP_LIMIT)
                .every(row => row.timing === 'bmo')
        ).toBe(true);
        expect(
            rows
                .slice(EARNINGS_TIMING_LOOKUP_LIMIT)
                .every(row => row.timing === null)
        ).toBe(true);
    });

    it('원본이 빈 목록이면 던지고(일정 없음이 아니라 실패), 행은 있는데 주요 종목이 없으면 []다', async () => {
        mocks.fetchEarningsCalendar.mockResolvedValue([]);
        await expect(loadNextSessionEarnings('2026-12-10')).rejects.toThrow(
            'empty response'
        );
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar(earningsFixture)
        );
        await expect(loadNextSessionEarnings('2026-12-11')).resolves.toEqual(
            []
        );
    });

    it('FMP 실패는 던진다', async () => {
        mocks.fetchEarningsCalendar.mockRejectedValue(new Error('FMP 429'));
        await expect(loadNextSessionEarnings('2026-12-10')).rejects.toThrow(
            'FMP 429'
        );
    });
});

describe('loadNextSessionExDividends', () => {
    it('배당락일이 그날인 주요 종목을 금액과 함께 돌려준다', async () => {
        const rows = await loadNextSessionExDividends('2026-12-11');
        expect(rows.map(row => row.symbol)).toEqual([
            'BKNG',
            'WMT',
            'WMB',
            'ADP',
        ]);
        const wmt = rows.find(row => row.symbol === 'WMT');
        expect(wmt?.amount).toBe(
            normalizeDividendsCalendar(dividendsFixture).find(
                row => row.symbol === 'WMT'
            )?.amount
        );
        expect(Object.keys(wmt ?? {}).toSorted()).toEqual([
            'amount',
            'nameKo',
            'symbol',
        ]);
    });
});

describe('loadNextSessionCalendar', () => {
    it('원본이 빈 목록인 쪽은 null이다(missing으로 적힌다)', async () => {
        const errorLog = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);
        mocks.fetchEarningsCalendar.mockResolvedValue([]);
        mocks.fetchDividendsCalendar.mockResolvedValue([]);
        const calendar = await loadNextSessionCalendar('2026-12-10');
        expect(calendar.earnings).toBeNull();
        expect(calendar.exDividends).toBeNull();
        errorLog.mockRestore();
    });

    it('두 목록과 날짜를 함께 돌려준다', async () => {
        const calendar = await loadNextSessionCalendar('2026-12-11');
        expect(calendar.date).toBe('2026-12-11');
        expect(calendar.earnings).toEqual([]);
        expect(calendar.exDividends?.map(row => row.symbol)).toContain('WMT');
    });

    it('실적만 실패하면 그 목록만 null이다', async () => {
        const errorLog = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);
        mocks.fetchEarningsCalendar.mockRejectedValue(new Error('boom'));
        const calendar = await loadNextSessionCalendar('2026-12-11');
        expect(calendar.earnings).toBeNull();
        expect(calendar.exDividends).not.toBeNull();
        expect(errorLog).toHaveBeenCalledTimes(1);
        errorLog.mockRestore();
    });

    it('배당락만 실패하면 그 목록만 null이다', async () => {
        const errorLog = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);
        mocks.fetchDividendsCalendar.mockRejectedValue(new Error('boom'));
        const calendar = await loadNextSessionCalendar('2026-12-10');
        expect(calendar.exDividends).toBeNull();
        expect(calendar.earnings?.map(row => row.symbol)).toEqual([
            'PL',
            'COST',
        ]);
        errorLog.mockRestore();
    });
});
