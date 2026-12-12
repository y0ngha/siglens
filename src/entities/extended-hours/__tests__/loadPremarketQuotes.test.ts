vi.mock('@/entities/extended-hours/api', () => ({
    loadExtendedHoursQuote: vi.fn(),
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadExtendedHoursQuote } from '@/entities/extended-hours/api';
import type { ExtendedHoursQuote } from '@/entities/extended-hours/model';
import {
    loadAfterHoursChangePct,
    loadPremarketQuotes,
} from '@/entities/extended-hours/server/loadPremarketQuotes';

const mockedLoad = vi.mocked(loadExtendedHoursQuote);
const NOW = new Date('2026-12-10T13:20:00Z');

const quote = (
    overrides: Partial<ExtendedHoursQuote> = {}
): ExtendedHoursQuote => ({
    session: 'pre-market',
    price: 105,
    referenceClose: 100,
    change: 5,
    changePercent: 5,
    tradedAtMs: Date.parse('2026-12-10T13:15:00Z'),
    ...overrides,
});

describe('loadPremarketQuotes', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('프리마켓 체결을 가격·등락률·체결 시각으로 옮긴다', async () => {
        mockedLoad.mockResolvedValue(quote());

        const result = await loadPremarketQuotes(['AAPL'], NOW);

        expect(result.get('AAPL')).toEqual({
            price: 105,
            changePct: 5,
            tradedAt: '2026-12-10T13:15:00.000Z',
        });
        expect(mockedLoad).toHaveBeenCalledWith('AAPL', NOW);
    });

    it('애프터마켓 세션의 시세는 프리마켓으로 싣지 않는다', async () => {
        mockedLoad.mockResolvedValue(quote({ session: 'after-hours' }));

        const result = await loadPremarketQuotes(['AAPL'], NOW);

        expect(result.get('AAPL')).toBeNull();
    });

    it('한 심볼이 던지거나 시세가 없어도 나머지는 산다', async () => {
        mockedLoad.mockImplementation(async symbol => {
            if (symbol === 'BAD') throw new Error('boom');
            if (symbol === 'NONE') return null;
            return quote({ changePercent: -2.5 });
        });

        const result = await loadPremarketQuotes(['BAD', 'NONE', 'MSFT'], NOW);

        expect(result.get('BAD')).toBeNull();
        expect(result.get('NONE')).toBeNull();
        expect(result.get('MSFT')?.changePct).toBe(-2.5);
    });

    it('중복 심볼은 한 번만 부른다', async () => {
        mockedLoad.mockResolvedValue(quote());

        await loadPremarketQuotes(['AAPL', 'AAPL', 'MSFT'], NOW);

        expect(mockedLoad).toHaveBeenCalledTimes(2);
    });
});

describe('loadAfterHoursChangePct', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('애프터마켓 세션의 등락률만 낸다', async () => {
        mockedLoad.mockResolvedValue(
            quote({ session: 'after-hours', changePercent: -4.2 })
        );

        const result = await loadAfterHoursChangePct(['ORCL'], NOW);

        expect(result.get('ORCL')).toBe(-4.2);
    });

    it('프리마켓 시세는 시간외로 싣지 않고, 던지거나 없으면 null이다', async () => {
        mockedLoad.mockImplementation(async symbol => {
            if (symbol === 'BAD') throw new Error('boom');
            if (symbol === 'NONE') return null;
            return quote({ session: 'pre-market' });
        });

        const result = await loadAfterHoursChangePct(
            ['PRE', 'BAD', 'NONE'],
            NOW
        );

        expect([...result.entries()]).toEqual([
            ['PRE', null],
            ['BAD', null],
            ['NONE', null],
        ]);
    });
});
