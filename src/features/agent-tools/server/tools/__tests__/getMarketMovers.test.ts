vi.mock('server-only', () => ({}));

const { getFmpMarketMovers } = vi.hoisted(() => ({
    getFmpMarketMovers: vi.fn(),
}));
vi.mock('@/shared/api/fmp/marketMoversClient', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/api/fmp/marketMoversClient')
    >()),
    getFmpMarketMovers,
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOOL_RESULT_MAX_CHARS } from '@/features/agent-tools/lib/truncate';
import { getMarketMoversTool } from '@/features/agent-tools/server/tools/getMarketMovers';
import {
    MARKET_MOVERS_NOTES,
    MOVER_KINDS,
    MOVERS_LIMIT_MAX,
} from '@/features/agent-tools/spec/getMarketMovers';
import {
    MARKET_MOVER_KINDS,
    type FmpMarketMover,
} from '@/shared/api/fmp/marketMoversClient';
import { makeToolRuntime, toolContext } from './fixtures/toolRuntime';

const FETCHED_AT = '2027-01-05T14:58:00.000Z';
const OPEN = '2027-01-05T15:00:00Z';

const mover = (
    symbol: string,
    over: Partial<FmpMarketMover> = {}
): FmpMarketMover => ({
    symbol,
    name: `${symbol} Holdings`,
    price: 12.345,
    changePct: 23.45678,
    exchange: 'NASDAQ',
    ...over,
});

const run = (args: Record<string, unknown>) =>
    getMarketMoversTool(args, toolContext(), makeToolRuntime()) as Promise<
        Record<string, unknown> & { items: { symbol: string }[] }
    >;

const listed = (rows: FmpMarketMover[]) =>
    getFmpMarketMovers.mockResolvedValue({ fetchedAt: FETCHED_AT, rows });

beforeEach(() => {
    getFmpMarketMovers.mockReset();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(OPEN));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.useRealTimers());

describe('getMarketMoversTool', () => {
    it('공급자 순서대로, 등락률은 소수 둘째 자리로 싣고 추천이 아니라고 적는다', async () => {
        listed([mover('AAA'), mover('BBB', { changePct: null, name: null })]);
        await expect(run({ kind: 'gainers', limit: 2 })).resolves.toEqual({
            asOf: FETCHED_AT,
            source: 'market data provider ranking',
            market: 'us',
            kind: 'gainers',
            marketOpen: true,
            lastSessionDate: '2027-01-04',
            items: [
                {
                    symbol: 'AAA',
                    name: 'AAA Holdings',
                    price: 12.345,
                    changePct: 23.46,
                    exchange: 'NASDAQ',
                },
                {
                    symbol: 'BBB',
                    name: null,
                    price: 12.345,
                    changePct: null,
                    exchange: 'NASDAQ',
                },
            ],
            excluded: 0,
            notes: [MARKET_MOVERS_NOTES.screen],
        });
        expect(getFmpMarketMovers).toHaveBeenCalledWith('gainers');
    });

    it('1달러 미만, 가격을 모르는 종목, 장외 종목은 빼고 뺀 수를 알린다', async () => {
        listed([
            mover('DIME', { price: 1 }),
            mover('PENNY', { price: 0.9999 }),
            mover('BLANK', { price: null }),
            mover('OTCQ', { exchange: 'OTCQB' }),
            mover('PINK', { exchange: 'PNK' }),
            mover('NOEX', { exchange: null }),
        ]);
        const result = await run({ kind: 'losers', limit: 2 });
        expect(result.items.map(({ symbol }) => symbol)).toEqual([
            'DIME',
            'NOEX',
        ]);
        expect(result.excluded).toBe(4);
        expect(result.notes).toEqual([MARKET_MOVERS_NOTES.screen]);
    });

    it('includePenny면 아무것도 빼지 않는다', async () => {
        listed([
            mover('PENNY', { price: 0.2 }),
            mover('PINK', { exchange: 'OTC' }),
        ]);
        const result = await run({ kind: 'actives', includePenny: true });
        expect(result.items).toHaveLength(2);
        expect(result.excluded).toBe(0);
    });

    it('기본은 10개이고, 모자라면 그렇다고 알린다', async () => {
        const rows = Array.from({ length: 30 }, (_, i) => mover(`S${i}`));
        listed(rows);
        expect((await run({ kind: 'gainers' })).items).toHaveLength(10);
        listed(rows.slice(0, 9));
        expect((await run({ kind: 'gainers' })).notes).toEqual([
            MARKET_MOVERS_NOTES.screen,
            MARKET_MOVERS_NOTES.shortList,
        ]);
    });

    it('장이 닫혀 있으면 어느 세션의 움직임인지 알린다', async () => {
        vi.setSystemTime(new Date('2027-01-09T15:00:00Z')); // 토요일
        listed(Array.from({ length: 10 }, (_, i) => mover(`S${i}`)));
        const result = await run({ kind: 'gainers' });
        expect(result.marketOpen).toBe(false);
        expect(result.lastSessionDate).toBe('2027-01-08');
        expect(result.notes).toEqual([
            MARKET_MOVERS_NOTES.screen,
            MARKET_MOVERS_NOTES.marketClosed('2027-01-08'),
        ]);
    });

    it('읽지 못하면 빈 목록이 아니라 실패로 답한다', async () => {
        getFmpMarketMovers.mockRejectedValue(new Error('FMP 429'));
        await expect(run({ kind: 'gainers' })).resolves.toEqual({
            market: 'us',
            kind: 'gainers',
            available: false,
            reason: 'provider_failed',
        });
        expect(console.error).toHaveBeenCalledTimes(1);
    });

    it('순위가 늦으면 기다리지 않고 실패로 답한다', async () => {
        vi.useFakeTimers();
        getFmpMarketMovers.mockReturnValue(new Promise(() => undefined));
        const pending = run({ kind: 'gainers' });
        await vi.advanceTimersByTimeAsync(20_000);
        await expect(pending).resolves.toMatchObject({
            available: false,
            reason: 'provider_failed',
        });
    });

    it.each([
        {},
        { kind: 'hot' },
        { kind: 'gainers', limit: 0 },
        { kind: 'gainers', limit: MOVERS_LIMIT_MAX + 1 },
        { kind: 'gainers', limit: 2.5 },
        { kind: 'gainers', includePenny: 'yes' },
    ])('%j는 읽기 전에 거절한다', async args => {
        await expect(run(args)).resolves.toEqual({ error: 'invalid_args' });
        expect(getFmpMarketMovers).not.toHaveBeenCalled();
    });

    it('이름이 긴 20줄도 표준 결과 상한 안이다', async () => {
        listed(
            Array.from({ length: 50 }, (_, i) =>
                mover(`LONG${i}`, {
                    name: 'Very Long Holding Company Name '.repeat(8),
                    price: 1234.5678,
                    changePct: -123.456,
                    exchange: 'NASDAQ Global Select',
                })
            )
        );
        vi.setSystemTime(new Date('2027-01-09T15:00:00Z'));
        const result = await run({ kind: 'actives', limit: MOVERS_LIMIT_MAX });
        expect(result.items).toHaveLength(MOVERS_LIMIT_MAX);
        expect(result.items.at(0)).toMatchObject({
            name: 'Very Long Holding Company Name Very Long Holdin…',
        });
        expect(JSON.stringify(result).length).toBeLessThan(
            TOOL_RESULT_MAX_CHARS
        );
    });

    it('명세의 순위 이름은 FMP 클라이언트가 아는 이름과 같다', () => {
        expect(MOVER_KINDS).toEqual(MARKET_MOVER_KINDS);
    });
});
