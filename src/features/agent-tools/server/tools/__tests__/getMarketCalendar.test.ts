vi.mock('server-only', () => ({}));

const mocks = vi.hoisted(() => ({
    loadCalendarRange: vi.fn(),
    loadEarningsHintBounded: vi.fn(),
    getTickerDisplayNames: vi.fn(),
    findByUser: vi.fn(),
}));
vi.mock('@/entities/market-calendar/api/loadCalendarRange', () => ({
    loadCalendarRange: mocks.loadCalendarRange,
}));
vi.mock('@/entities/analyst-views/server/loadEarningsHint', () => ({
    loadEarningsHintBounded: mocks.loadEarningsHintBounded,
}));
vi.mock('@/entities/ticker/server/koreanNameStore', () => ({
    getTickerDisplayNames: mocks.getTickerDisplayNames,
}));
vi.mock('@/entities/watchlist/api', () => ({
    DrizzleWatchlistRepository: class {
        findByUser = mocks.findByUser;
    },
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ECONOMY_RESULT_MAX_CHARS } from '@/features/agent-tools/lib/truncate';
import { getMarketCalendarTool } from '@/features/agent-tools/server/tools/getMarketCalendar';
import {
    CALENDAR_ITEMS_MAX,
    MARKET_CALENDAR_NOTES as NOTES,
} from '@/features/agent-tools/spec/getMarketCalendar';
import type {
    FmpDividendsCalendarRow,
    FmpEarningsCalendarRow,
    FmpIposCalendarRow,
} from '@/shared/api/fmp/marketCalendarClient';
import { POPULAR_TICKERS } from '@/shared/config/popular-tickers';
import { guestSubject } from '@/shared/lib/guestSubject';
import { makeToolRuntime, toolContext } from './fixtures/toolRuntime';

const earning = (
    symbol: string,
    date: string,
    over: Partial<FmpEarningsCalendarRow> = {}
): FmpEarningsCalendarRow => ({
    symbol,
    date,
    epsActual: null,
    epsEstimated: 1.2345,
    revenueActual: null,
    revenueEstimated: 74_897_050_000,
    ...over,
});
const dividend = (
    symbol: string,
    exDate: string,
    over: Partial<FmpDividendsCalendarRow> = {}
): FmpDividendsCalendarRow => ({
    symbol,
    exDate,
    recordDate: exDate,
    paymentDate: '2027-01-29',
    declarationDate: null,
    amount: 0.485,
    adjAmount: 0.485,
    yieldPct: 2.1,
    frequency: 'Quarterly',
    ...over,
});
const ipo = (
    symbol: string,
    date: string,
    over: Partial<FmpIposCalendarRow> = {}
): FmpIposCalendarRow => ({
    symbol,
    date,
    company: 'Newco Robotics, Inc.',
    exchange: 'NASDAQ',
    status: 'Expected',
    priceRange: '14.00 - 16.00',
    shares: 12_500_000,
    ...over,
});

const load = (rows: unknown[], over: Record<string, unknown> = {}) =>
    mocks.loadCalendarRange.mockResolvedValue({
        rows,
        failed: [],
        empty: [],
        ...over,
    });

interface Result extends Record<string, unknown> {
    days: { date: string; count: number; items: Record<string, unknown>[] }[];
    notes: string[];
}
const run = (
    args: Record<string, unknown>,
    context = toolContext(),
    runtime = makeToolRuntime()
) => getMarketCalendarTool(args, context, runtime) as Promise<Result>;

const symbolsOf = (result: Result): unknown[] =>
    result.days.flatMap(({ items }) => items.map(item => item.symbol));

beforeEach(() => {
    vi.resetAllMocks();
    mocks.getTickerDisplayNames.mockResolvedValue({});
    mocks.loadEarningsHintBounded.mockResolvedValue(null);
    vi.useFakeTimers({ toFake: ['Date'] });
    // 서울은 1월 6일 새벽이지만 뉴욕은 아직 5일이다.
    vi.setSystemTime(new Date('2027-01-05T18:00:00Z'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.useRealTimers());

describe('getMarketCalendarTool: 실적', () => {
    it('기본은 뉴욕의 오늘부터 7일, 인기 종목만 날짜별로 묶는다', async () => {
        load([
            earning('MSFT', '2027-01-07'),
            earning('ZZZZ', '2027-01-06'),
            earning('NVDA', '2027-01-06', {
                epsActual: 1.3,
                revenueActual: 75_000_000_000,
            }),
        ]);
        mocks.getTickerDisplayNames.mockResolvedValue({
            NVDA: { koreanName: '엔비디아', name: 'NVIDIA Corporation' },
        });
        mocks.loadEarningsHintBounded.mockResolvedValue({
            date: '2027-01-07',
            isEstimate: false,
            session: 'after_market',
        });
        const result = await run({ kind: 'earnings' });
        expect(mocks.loadCalendarRange).toHaveBeenCalledWith('earnings', {
            from: '2027-01-05',
            to: '2027-01-11',
        });
        expect(result).toEqual({
            asOf: '2027-01-05T18:00:00.000Z',
            source: 'market data provider calendar',
            kind: 'earnings',
            scope: 'popular',
            from: '2027-01-05',
            to: '2027-01-11',
            total: 2,
            trimmed: 0,
            days: [
                {
                    date: '2027-01-06',
                    count: 1,
                    items: [
                        {
                            symbol: 'NVDA',
                            name: '엔비디아',
                            epsEstimated: 1.2345,
                            revenueEstimated: 74_897_050_000,
                            epsActual: 1.3,
                            revenueActual: 75_000_000_000,
                        },
                    ],
                },
                {
                    date: '2027-01-07',
                    count: 1,
                    items: [
                        {
                            symbol: 'MSFT',
                            timing: 'after_market',
                            epsEstimated: 1.2345,
                            revenueEstimated: 74_897_050_000,
                        },
                    ],
                },
            ],
            notes: [],
        });
        // 이미 발표한 종목의 장전·장후는 묻지 않는다.
        expect(mocks.loadEarningsHintBounded.mock.calls).toEqual([['MSFT']]);
    });

    it('장전도 옮기고, 다른 날짜의 힌트는 쓰지 않는다', async () => {
        load([earning('NVDA', '2027-01-06'), earning('MSFT', '2027-01-07')]);
        mocks.loadEarningsHintBounded.mockResolvedValue({
            date: '2027-01-06',
            isEstimate: false,
            session: 'before_market',
        });
        const { days } = await run({ kind: 'earnings' });
        expect(days[0]?.items[0]).toMatchObject({ timing: 'before_market' });
        expect(days[1]?.items[0]).not.toHaveProperty('timing');
    });

    it('장전·장후 조회는 10종목까지이고, 비공식 출처를 막으면 부르지 않는다', async () => {
        load(
            POPULAR_TICKERS.slice(0, 15).map(symbol =>
                earning(symbol, '2027-01-06')
            )
        );
        await run({ kind: 'earnings' });
        expect(mocks.loadEarningsHintBounded).toHaveBeenCalledTimes(10);
        mocks.loadEarningsHintBounded.mockClear();
        await run(
            { kind: 'earnings' },
            toolContext(),
            makeToolRuntime({ allowUnofficialSources: false })
        );
        expect(mocks.loadEarningsHintBounded).not.toHaveBeenCalled();
    });

    it('이름을 못 읽어도 일정은 나간다', async () => {
        load([earning('NVDA', '2027-01-06')]);
        mocks.getTickerDisplayNames.mockRejectedValue(new Error('db'));
        const result = await run({ kind: 'earnings' });
        expect(symbolsOf(result)).toEqual(['NVDA']);
        expect(result.days[0]?.items[0]).not.toHaveProperty('name');
        expect(console.error).toHaveBeenCalledTimes(1);
    });

    it('한국어가 아니면 영문 이름을 쓴다', async () => {
        load([earning('NVDA', '2027-01-06')]);
        mocks.getTickerDisplayNames.mockResolvedValue({
            NVDA: { koreanName: '엔비디아', name: 'NVIDIA Corporation' },
        });
        const { days } = await run(
            { kind: 'earnings' },
            toolContext({ locale: 'en' })
        );
        expect(days[0]?.items[0]?.name).toBe('NVIDIA Corporation');
    });

    it('all은 40건에서 자르고 인기 종목, 큰 회사부터 남긴다', async () => {
        load([
            ...Array.from({ length: 60 }, (_, i) =>
                earning(`ZZ${i}`, '2027-01-06', { revenueEstimated: i })
            ),
            earning('NVDA', '2027-01-07', { revenueEstimated: null }),
        ]);
        const result = await run({ kind: 'earnings', scope: 'all' });
        const symbols = symbolsOf(result);
        expect(symbols).toHaveLength(CALENDAR_ITEMS_MAX);
        expect(symbols).toContain('NVDA');
        expect(symbols).toContain('ZZ59');
        expect(symbols).toContain('ZZ21');
        expect(symbols).not.toContain('ZZ20');
        expect(result).toMatchObject({ total: 61, trimmed: 21 });
        expect(result.notes).toEqual([
            NOTES.trimmed('earnings', 'all', { total: 61, trimmed: 21 }),
        ]);
        expect(result.notes[0]).toContain('Only 40 of 61');
    });

    it('외국 회사의 장외 줄은 추정 매출이 커도 미국 상장 뒤로 간다', async () => {
        load([
            earning('TTBKF', '2027-01-06', { revenueEstimated: 9e12 }),
            earning('BOKF', '2027-01-06', { revenueEstimated: 576_497_300 }),
        ]);
        expect(
            symbolsOf(await run({ kind: 'earnings', scope: 'all' }))
        ).toEqual(['BOKF', 'TTBKF']);
    });

    it('인기 종목이 하나도 없으면 다른 종목은 있다고 알린다', async () => {
        load([earning('ZZZZ', '2027-01-06')]);
        const result = await run({ kind: 'earnings' });
        expect(result).toMatchObject({ total: 0, days: [] });
        expect(result.notes).toEqual([NOTES.noneInScope('popular', 1)]);
    });

    it('빈 구간과 못 읽은 구간은 일정이 없다는 말과 구분된다', async () => {
        load([], {
            empty: [{ from: '2027-01-05', to: '2027-01-10' }],
            failed: [{ from: '2027-01-11', to: '2027-01-11' }],
        });
        const result = await run({ kind: 'earnings' });
        expect(result.notes).toEqual([
            NOTES.rangeFailed('2027-01-11 to 2027-01-11'),
            NOTES.providerEmpty('2027-01-05 to 2027-01-10'),
        ]);
    });

    it('일정이 늦으면 기다리지 않고 실패로 답한다', async () => {
        vi.useFakeTimers();
        mocks.loadCalendarRange.mockReturnValue(new Promise(() => undefined));
        const pending = run({ kind: 'dividends' });
        await vi.advanceTimersByTimeAsync(20_000);
        await expect(pending).resolves.toMatchObject({
            available: false,
            reason: 'provider_failed',
        });
    });

    it('읽지 못하면 실패로 답한다', async () => {
        mocks.loadCalendarRange.mockRejectedValue(new Error('FMP 429'));
        await expect(run({ kind: 'earnings' })).resolves.toEqual({
            kind: 'earnings',
            scope: 'popular',
            available: false,
            reason: 'provider_failed',
        });
        expect(console.error).toHaveBeenCalledTimes(1);
    });
});

describe('getMarketCalendarTool: 배당과 상장', () => {
    it('배당은 배당락일로 묶고 주당 금액과 지급일을 싣는다', async () => {
        load([
            dividend('AAPL', '2027-01-08'),
            dividend('MSFT', '2027-01-07', { paymentDate: null }),
        ]);
        const { days } = await run({ kind: 'dividends' });
        expect(days).toEqual([
            {
                date: '2027-01-07',
                count: 1,
                items: [{ symbol: 'MSFT', amount: 0.485 }],
            },
            {
                date: '2027-01-08',
                count: 1,
                items: [
                    {
                        symbol: 'AAPL',
                        amount: 0.485,
                        paymentDate: '2027-01-29',
                    },
                ],
            },
        ]);
        expect(mocks.loadEarningsHintBounded).not.toHaveBeenCalled();
    });

    it('한 날에 행이 몰려도 다른 날이 비어 보이지 않고, 날마다 전체 수를 준다', async () => {
        load([
            ...Array.from({ length: 100 }, (_, i) =>
                dividend(`AA${i}`, '2027-01-05')
            ),
            ...Array.from({ length: 60 }, (_, i) =>
                dividend(`ZZ${i}`, '2027-01-08')
            ),
        ]);
        const result = await run({ kind: 'dividends', scope: 'all' });
        expect(
            result.days.map(({ date, count, items }) => [
                date,
                count,
                items.length,
            ])
        ).toEqual([
            ['2027-01-05', 100, 20],
            ['2027-01-08', 60, 20],
        ]);
        expect(result.notes).toEqual([
            NOTES.trimmed('dividends', 'all', { total: 160, trimmed: 120 }),
        ]);
    });

    it('새 펀드의 출시는 표시하고 회사 뒤에 둔다', async () => {
        load([
            ipo('CPQL', '2027-01-08', {
                company: 'Counterpoint Quantitative Large Equity ETF',
            }),
            ipo('LGCY', '2027-01-08', { company: 'Legacy Education Inc.' }),
        ]);
        const { days } = await run({ kind: 'ipos' });
        expect(days[0]?.items).toMatchObject([
            { symbol: 'LGCY' },
            { symbol: 'CPQL', fund: true },
        ]);
        expect(days[0]?.items[0]).not.toHaveProperty('fund');
    });

    it('상장은 묶음과 상관없이 전체를 보고, 게스트의 watchlist도 막지 않는다', async () => {
        load([
            ipo('NWCO', '2027-01-08'),
            ipo('BARE', '2027-01-08', {
                company: 'A'.repeat(60),
                exchange: null,
                priceRange: null,
                status: null,
            }),
        ]);
        const result = await run(
            { kind: 'ipos', scope: 'watchlist' },
            toolContext({ userId: guestSubject('guest-1') })
        );
        expect(result.scope).toBe('all');
        expect(result.days).toEqual([
            {
                date: '2027-01-08',
                count: 2,
                items: [
                    { symbol: 'BARE', company: `${'A'.repeat(47)}…` },
                    {
                        symbol: 'NWCO',
                        company: 'Newco Robotics, Inc.',
                        exchange: 'NASDAQ',
                        priceRange: '14.00 - 16.00',
                        status: 'Expected',
                    },
                ],
            },
        ]);
    });
});

describe('getMarketCalendarTool: 관심종목', () => {
    const watch = (...symbols: string[]) =>
        mocks.findByUser.mockResolvedValue(
            symbols.map((symbol, i) => ({ symbol, createdAt: new Date(i) }))
        );

    it('회원의 관심종목만 남기고 한국 종목 수를 알린다', async () => {
        watch('zzzz', '005930.KS', '000660.KS');
        load([earning('ZZZZ', '2027-01-06'), earning('NVDA', '2027-01-06')]);
        const result = await run({ kind: 'earnings', scope: 'watchlist' });
        expect(symbolsOf(result)).toEqual(['ZZZZ']);
        expect(result.notes).toEqual([NOTES.watchlistKorean(2)]);
        expect(mocks.findByUser).toHaveBeenCalledWith('member-1');
    });

    it('일정에 하나도 없으면 관심종목에 없다고 알린다', async () => {
        watch('ZZZZ');
        load([earning('NVDA', '2027-01-06')]);
        const { notes } = await run({ kind: 'earnings', scope: 'watchlist' });
        expect(notes).toEqual([NOTES.noneInScope('watchlist', 1)]);
    });

    it('게스트는 일정을 읽기 전에 로그인 안내를 받는다', async () => {
        await expect(
            run(
                { kind: 'earnings', scope: 'watchlist' },
                toolContext({ userId: guestSubject('guest-1') })
            )
        ).resolves.toEqual({
            kind: 'earnings',
            scope: 'watchlist',
            available: false,
            reason: 'login_required',
            notes: [NOTES.guestWatchlist],
        });
        expect(mocks.findByUser).not.toHaveBeenCalled();
        expect(mocks.loadCalendarRange).not.toHaveBeenCalled();
    });

    it('관심종목 조회가 멈추면 3초 뒤 읽지 못했다고 답하고 시간 초과를 남긴다', async () => {
        vi.useFakeTimers();
        load([earning('NVDA', '2027-01-06')]);
        mocks.findByUser.mockReturnValue(new Promise(() => undefined));
        const pending = run({ kind: 'earnings', scope: 'watchlist' });
        await vi.advanceTimersByTimeAsync(3_000);
        await expect(pending).resolves.toMatchObject({
            available: false,
            reason: 'provider_failed',
        });
        expect(console.error).toHaveBeenCalledWith(
            '[AgentTool]',
            'get_market_calendar',
            'watchlist read failed, degrading',
            expect.objectContaining({ errorName: 'TimeoutError' })
        );
    });

    it('이름 조회가 멈추면 4초 뒤 이름 없이 일정을 돌려준다', async () => {
        vi.useFakeTimers();
        load([earning('NVDA', '2027-01-06')]);
        mocks.getTickerDisplayNames.mockReturnValue(
            new Promise(() => undefined)
        );
        const pending = run({ kind: 'earnings' });
        await vi.advanceTimersByTimeAsync(4_000);
        const result = await pending;
        expect(symbolsOf(result)).toEqual(['NVDA']);
        expect(result.days[0]?.items[0]).not.toHaveProperty('name');
        expect(console.error).toHaveBeenCalledWith(
            '[AgentTool]',
            'get_market_calendar',
            'names read failed, degrading',
            expect.objectContaining({ errorName: 'TimeoutError' })
        );
    });

    it('빈 관심종목과 읽기 실패를 가른다', async () => {
        watch();
        await expect(
            run({ kind: 'earnings', scope: 'watchlist' })
        ).resolves.toMatchObject({
            reason: 'empty_watchlist',
            notes: [NOTES.emptyWatchlist],
        });
        mocks.findByUser.mockRejectedValue(new Error('db'));
        await expect(
            run({ kind: 'earnings', scope: 'watchlist' })
        ).resolves.toMatchObject({ reason: 'provider_failed' });
    });
});

describe('getMarketCalendarTool: 인자와 크기', () => {
    it.each([
        [{}, 'kind'],
        [{ kind: 'splits' }, 'kind'],
        [{ kind: 'earnings', scope: 'mine' }, 'scope'],
        [{ kind: 'earnings', from: '2027-02-30' }, 'from'],
        [{ kind: 'earnings', from: 20270105 }, 'from'],
        [{ kind: 'earnings', to: 'friday' }, 'to'],
        [{ kind: 'earnings', from: '2027-01-08', to: '2027-01-07' }, 'from'],
        [{ kind: 'earnings', from: '2027-01-05', to: '2027-01-19' }, 'to'],
        [{ kind: 'earnings', from: '2028-01-07', to: '2028-01-08' }, 'from'],
        [{ kind: 'earnings', from: '2026-01-03', to: '2026-01-05' }, 'from'],
    ])('%j는 %s를 고치라고 거절한다', async (args, argument) => {
        await expect(run(args)).resolves.toMatchObject({
            error: 'invalid_args',
            argument,
        });
        expect(mocks.loadCalendarRange).not.toHaveBeenCalled();
    });

    it('정확히 14일과 하루짜리 구간은 받는다', async () => {
        load([]);
        await run({ kind: 'ipos', from: '2027-01-05', to: '2027-01-18' });
        await run({ kind: 'ipos', from: '2027-01-05', to: '2027-01-05' });
        expect(mocks.loadCalendarRange).toHaveBeenCalledTimes(2);
    });

    it('이름과 발표치가 모두 찬 40줄이 실행기 상한 안이다', async () => {
        load(
            Array.from({ length: 90 }, (_, i) =>
                earning(
                    `WWW${i}.B`,
                    `2027-01-${String(5 + (i % 7)).padStart(2, '0')}`,
                    {
                        epsActual: -12.3456,
                        epsEstimated: -12.3456,
                        revenueActual: 748_970_500_000,
                    }
                )
            )
        );
        mocks.getTickerDisplayNames.mockImplementation(
            async (symbols: string[]) =>
                Object.fromEntries(
                    symbols.map(symbol => [
                        symbol,
                        { koreanName: '가'.repeat(60), name: null },
                    ])
                )
        );
        const result = await run({ kind: 'earnings', scope: 'all' });
        expect(symbolsOf(result)).toHaveLength(CALENDAR_ITEMS_MAX);
        expect(JSON.stringify(result).length).toBeLessThan(
            ECONOMY_RESULT_MAX_CHARS / 2
        );
    });
});
