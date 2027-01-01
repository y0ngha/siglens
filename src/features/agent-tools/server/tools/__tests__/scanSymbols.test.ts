vi.mock('server-only', () => ({}));

const { fetchBars, asset, watchlist, db, flight } = vi.hoisted(() => ({
    fetchBars: vi.fn(),
    asset: { info: vi.fn() },
    watchlist: { findByUser: vi.fn() },
    db: { client: vi.fn() },
    flight: { active: 0, peak: 0 },
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    fetchBarsWithIndicators: fetchBars,
}));
vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: () => ({}),
}));
vi.mock('@/entities/ticker/server/resolveAssetInfo', () => ({
    // 거절된 조회는 실패(`lookupFailed`), null로 끝난 조회는 "모르는 심볼"이다.
    resolveAssetLookup: (symbol: string) =>
        asset.info(symbol).then(
            (found: unknown) => ({ asset: found, lookupFailed: false }),
            () => ({ asset: null, lookupFailed: true })
        ),
}));
vi.mock('@/entities/watchlist/api', () => ({
    DrizzleWatchlistRepository: class {
        findByUser = watchlist.findByUser;
    },
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: db.client,
}));

import { calculateIndicators, type Bar } from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AGGREGATE_RESULT_MAX_CHARS } from '@/features/agent-tools/lib/truncate';
import { scanSymbolsTool } from '@/features/agent-tools/server/tools/scanSymbols';
import { CRYPTO_TRACKED_SYMBOLS } from '@/shared/config/dashboard-tickers-crypto';
import { POPULAR_TICKERS } from '@/shared/config/popular-tickers';
import { guestSubject } from '@/shared/lib/guestSubject';
import { isRecord } from '@/shared/lib/isRecord';

const member = {
    userId: '6f1d2c3b-4a59-4e7d-9c10-2b3a4c5d6e7f',
    tier: 'member' as const,
    locale: 'ko' as const,
    signal: new AbortController().signal,
};
const guest = { ...member, userId: guestSubject('scan-test-guest') };
const rt = {
    analysisModel: 'deepseek-v4.1-flash' as const,
    ensureSymbolData: async (): Promise<void> => {},
};
const run = (
    args: Record<string, unknown>,
    ctx: Parameters<typeof scanSymbolsTool>[1] = member
) => scanSymbolsTool(args, ctx, rt);

const DAY = 86_400;
/** 80개 일봉: 마지막 종가가 prev보다 `lastMovePct`% 다르고 마지막 거래량이 평균의 `volume`배. */
function series(lastMovePct: number, volume: number) {
    const bars: Bar[] = Array.from({ length: 80 }, (_, i) => {
        const close =
            i === 79 ? 150 * (1 + lastMovePct / 100) : 150 + (i % 2 ? 0.5 : 0);
        return {
            time: 1_760_000_000 + i * DAY,
            open: close,
            high: close,
            low: close,
            close,
            volume: i === 79 ? 100 * volume : 100,
        };
    });
    return { bars, indicators: calculateIndicators(bars) };
}

/** 심볼별 시리즈를 돌려주는 fetch 구현. 없는 심볼은 빈 봉이다. */
function serveSeries(bySymbol: Record<string, ReturnType<typeof series>>) {
    fetchBars.mockImplementation(async (_provider, symbol: string) => {
        flight.active += 1;
        flight.peak = Math.max(flight.peak, flight.active);
        try {
            await Promise.resolve();
            return (
                bySymbol[symbol] ?? {
                    bars: [],
                    indicators: calculateIndicators([]),
                }
            );
        } finally {
            flight.active -= 1;
        }
    });
}

function result(value: unknown): Record<string, unknown> {
    if (!isRecord(value))
        throw new Error(`expected an object: ${JSON.stringify(value)}`);
    return value;
}

function linesOf(value: unknown): string[] {
    const lines = result(value).lines;
    if (!Array.isArray(lines)) throw new Error('expected lines');
    return lines.map(String);
}

beforeEach(() => {
    vi.resetAllMocks();
    flight.active = 0;
    flight.peak = 0;
    asset.info.mockImplementation(async (symbol: string) => ({ symbol }));
    db.client.mockReturnValue({ db: {} });
    watchlist.findByUser.mockResolvedValue([]);
});

describe('scan_symbols — 인자 검증', () => {
    it.each([
        ['모르는 묶음', { universe: 'sp500', timeframe: '1Day' }],
        ['묶음 없음', { timeframe: '1Day' }],
        ['봉 주기 없음', { universe: 'popular' }],
        ['지원하지 않는 봉 주기', { universe: 'popular', timeframe: '1Month' }],
        [
            '모르는 정렬',
            { universe: 'popular', timeframe: '1Day', sortBy: 'price' },
        ],
        ['custom인데 symbols 없음', { universe: 'custom', timeframe: '1Day' }],
        [
            'custom인데 symbols가 비어 있음',
            { universe: 'custom', symbols: [], timeframe: '1Day' },
        ],
    ])('%s → invalid_args이고 아무것도 읽지 않는다', async (_label, args) => {
        expect(await run(args)).toEqual({ error: 'invalid_args' });
        expect(fetchBars).not.toHaveBeenCalled();
        expect(watchlist.findByUser).not.toHaveBeenCalled();
    });
});

describe('scan_symbols — 직접 지정', () => {
    it('신호를 요청한 봉 주기로 판정한다(지지·저항 근접은 분봉과 일봉의 기준이 다르다)', async () => {
        // 천천히 오르다 마지막 봉만 내린다: 종가가 이동평균의 2% 안이지만 0.5 ATR보다는 멀다.
        const bars = series(0, 1).bars.map((bar, i) => {
            const close = 100 + i * 0.05 - (i === 79 ? 0.45 : 0);
            return { ...bar, open: close, high: close, low: close, close };
        });
        serveSeries({ AAA: { bars, indicators: calculateIndicators(bars) } });
        const bullishOn = async (timeframe: string): Promise<number> => {
            const [line = ''] = linesOf(
                await run({ universe: 'custom', symbols: ['AAA'], timeframe })
            );
            return Number(/sig \+(\d+)/.exec(line)?.[1]);
        };
        const daily = await bullishOn('1Day');
        expect(daily).toBeGreaterThan(0);
        expect(await bullishOn('5Min')).toBe(daily - 1);
    });

    it('종목당 한 줄과 순위 기준 헤더를 싣고, 기준대로 큰 값이 먼저다', async () => {
        serveSeries({
            AAA: series(1, 1),
            BBB: series(5, 1),
            CCC: series(-3, 1),
        });
        const out = result(
            await run({
                universe: 'custom',
                symbols: ['aaa', 'BBB', 'ccc', 'AAA'],
                timeframe: '1Day',
                sortBy: 'change',
            })
        );
        expect(out.header).toBe(
            'Ranked by change vs the previous bar, highest first. 3 of 3 symbols read on 1Day bars. A list of symbols as measured, not a recommendation.'
        );
        expect(out.universe).toBe('custom');
        expect(out.timeframe).toBe('1Day');
        expect(linesOf(out).map(l => l.split(' | ')[0])).toEqual([
            'BBB',
            'AAA',
            'CCC',
        ]);
        expect(linesOf(out)[0]).toMatch(
            /^BBB \| \w+ \| RSI [\d.]+ \| sig \+\d+\/-\d+ \| vol 1x \| chg \+\d/
        );
        expect(out).not.toHaveProperty('errors');
        expect(out).not.toHaveProperty('notes');
        // 같은 심볼은 한 번만 읽고, 대문자로 읽는다.
        expect(fetchBars.mock.calls.map(c => c[1]).toSorted()).toEqual([
            'AAA',
            'BBB',
            'CCC',
        ]);
    });

    it('순위의 양 끝과 값이 없는 종목을 싣고, 읽은 종목이 하나면 싣지 않는다', async () => {
        const one = series(0, 1).bars.slice(-1);
        serveSeries({
            AAA: series(1, 1),
            BBB: series(5, 1),
            CCC: series(-3, 1),
            NEW: { bars: one, indicators: calculateIndicators(one) },
        });
        const args = { universe: 'custom', timeframe: '1Day' };
        expect(
            await run({ ...args, symbols: ['AAA', 'NEW', 'BBB', 'CCC'] })
        ).toMatchObject({
            ranking: {
                byChangePct: {
                    highest: ['BBB', 'AAA', 'CCC'],
                    lowest: ['CCC', 'AAA', 'BBB'],
                },
                unranked: ['NEW'],
            },
        });
        expect(await run({ ...args, symbols: ['AAA'] })).not.toHaveProperty(
            'ranking'
        );
    });

    it('차는 중인 봉의 거래량은 세지 않는다. 지연 시세는 마감 뒤에도 지연만큼 그렇다', async () => {
        asset.info.mockResolvedValue({
            symbol: '900110.KS',
            name: 'Hanbit',
            exchange: 'KRX',
            exchangeFullName: 'KRX',
            marketProfile: 'kr-equity',
        });
        const last = Date.parse('2026-12-30T00:00:00Z') / 1000;
        const bars = series(0, 1).bars.map((bar, i) => ({
            ...bar,
            time: last - (79 - i) * DAY,
            volume: { 78: 250, 79: 3 }[i] ?? 100,
        }));
        serveSeries({
            '900110.KS': { bars, indicators: calculateIndicators(bars) },
        });
        vi.useFakeTimers({ toFake: ['Date'] });
        try {
            const ratioAt = async (now: string) => {
                vi.setSystemTime(new Date(now));
                const [line = ''] = linesOf(
                    await run({
                        universe: 'custom',
                        symbols: ['900110.KS'],
                        timeframe: '1Day',
                    })
                );
                return /vol (\S+)/.exec(line)?.[1];
            };
            // 15:30 KST(06:30Z) 마감 + 20분 지연.
            expect(await ratioAt('2026-12-30T03:00:00Z')).toBe('2.5x');
            expect(await ratioAt('2026-12-30T06:49:00Z')).toBe('2.5x');
            expect(await ratioAt('2026-12-30T06:50:00Z')).toBe('0.03x');
        } finally {
            vi.useRealTimers();
        }
    });

    it('크기: 긴 이름의 관심종목 50개도 상한 안에 든다', async () => {
        const symbols = Array.from({ length: 50 }, (_, i) => `LONG${i + 10}.B`);
        watchlist.findByUser.mockResolvedValue(
            symbols.map((symbol, i) => ({
                symbol,
                createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
            }))
        );
        asset.info.mockImplementation(async (symbol: string) => ({
            symbol,
            name: 'A Very Long Company Name Holdings Incorporated',
            exchange: 'NASDAQ',
            exchangeFullName: 'NASDAQ',
        }));
        // 모두 같은 값이면 순위 필드가 가장 길다.
        serveSeries(
            Object.fromEntries(
                symbols.map(symbol => [symbol, series(-11.11, 1.23)])
            )
        );
        const out = await run({ universe: 'watchlist', timeframe: '1Day' });
        expect(linesOf(out)).toHaveLength(50);
        expect(out).toMatchObject({
            ranking: { tiedMore: { highest: 44, lowest: 44 } },
        });
        expect(JSON.stringify(out).length).toBeLessThan(
            AGGREGATE_RESULT_MAX_CHARS
        );
    });

    it('sortBy를 생략하면 변화율 순이고, volume_ratio는 거래량 배수 순이다', async () => {
        serveSeries({ LOW: series(0.5, 3), HIGH: series(0.1, 6) });
        const args = {
            universe: 'custom',
            symbols: ['LOW', 'HIGH'],
            timeframe: '1Day',
        };
        expect(linesOf(await run(args)).map(l => l.split(' ')[0])).toEqual([
            'LOW',
            'HIGH',
        ]);
        const byVolume = result(await run({ ...args, sortBy: 'volume_ratio' }));
        expect(byVolume.header).toContain(
            'Ranked by volume multiple vs the prior 20-bar average'
        );
        expect(linesOf(byVolume).map(l => l.split(' ')[0])).toEqual([
            'HIGH',
            'LOW',
        ]);
        expect(linesOf(byVolume)[0]).toContain('vol 6x');
    });

    it('읽지 못한 종목은 symbol:reason으로 한 줄에 모아 싣는다(빈 봉 no_data, 던짐 failed)', async () => {
        serveSeries({ OK: series(1, 1) });
        fetchBars.mockImplementationOnce(async () => {
            throw new Error('boom: secret');
        });
        const out = result(
            await run({
                universe: 'custom',
                symbols: ['BAD', 'OK', 'NONE'],
                timeframe: '1Day',
            })
        );
        expect(out.header).toContain('1 of 3 symbols read');
        expect(out.errors).toEqual(['BAD:failed', 'NONE:no_data']);
        expect(JSON.stringify(out)).not.toContain('secret');
        expect(linesOf(out)).toHaveLength(1);
    });

    it('실패 종목이 많으면 15개까지만 나열하고 나머지는 개수만 싣는다', async () => {
        serveSeries({});
        const symbols = Array.from({ length: 20 }, (_, i) => `N${i}`);
        const out = result(
            await run({ universe: 'custom', symbols, timeframe: '1Day' })
        );
        expect(out.errors).toHaveLength(15);
        expect(out.errorsOmitted).toBe(5);
        expect(linesOf(out)).toEqual([]);
    });

    it('30개를 넘는 목록은 앞에서부터 30개만 읽고 나머지를 notes에 알린다', async () => {
        serveSeries({});
        const symbols = Array.from({ length: 34 }, (_, i) => `S${i}`);
        const out = result(
            await run({ universe: 'custom', symbols, timeframe: '1Day' })
        );
        expect(fetchBars).toHaveBeenCalledTimes(30);
        expect(out.header).toContain('0 of 30 symbols read');
        expect(out.notes).toEqual([
            expect.stringContaining('4 symbols beyond the first 30'),
        ]);
    });

    it.each([
        ['조회가 실패하면 봉을 읽지 않고', 'reject', 0],
        ['조회가 모른다고 답했는데 봉이 있으면', 'null', 1],
    ])(
        '시장을 확정하지 못한 코인 모양 심볼: %s failed로 돌린다',
        async (_, lookup, reads) => {
            asset.info.mockImplementation(async (symbol: string) => {
                if (symbol !== 'BTCUSD') return { symbol };
                if (lookup === 'reject') throw new Error('db down');
                return null;
            });
            serveSeries({ OK: series(1, 1), BTCUSD: series(2, 1) });
            const out = result(
                await run({
                    universe: 'custom',
                    symbols: ['BTCUSD', 'OK'],
                    timeframe: '1Day',
                })
            );
            expect(out.errors).toEqual(['BTCUSD:failed']);
            expect(linesOf(out)).toHaveLength(1);
            expect(
                fetchBars.mock.calls.filter(([, symbol]) => symbol === 'BTCUSD')
            ).toHaveLength(reads);
        }
    );

    it('조회가 모른다고 답했고 봉도 없으면 no_data다', async () => {
        asset.info.mockResolvedValue(null);
        serveSeries({});
        const out = result(
            await run({
                universe: 'custom',
                symbols: ['ZZZZ'],
                timeframe: '1Day',
            })
        );
        expect(out.errors).toEqual(['ZZZZ:no_data']);
    });

    it('한국 죽은 리스팅은 묵은 봉을 내보내지 않고 stale_listing으로 돌린다', async () => {
        asset.info.mockResolvedValue({
            symbol: '900110.KS',
            name: 'Hanbit',
            koreanName: '한빛정밀',
            exchange: 'KRX',
            exchangeFullName: 'KRX',
            marketProfile: 'kr-equity',
        });
        serveSeries({ '900110.KS': series(1, 1) });
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2027-06-01T00:00:00Z'));
        try {
            const out = result(
                await run({
                    universe: 'custom',
                    symbols: ['900110.KS'],
                    timeframe: '1Day',
                })
            );
            expect(out.errors).toEqual(['900110.KS:stale_listing']);
            expect(linesOf(out)).toEqual([]);
        } finally {
            vi.useRealTimers();
        }
    });

    it('이름이 있으면 한글명을 우선해 줄에 싣는다', async () => {
        asset.info.mockResolvedValue({
            symbol: 'AAA',
            name: 'Alpha Inc.',
            koreanName: '알파',
            exchange: 'NASDAQ',
            exchangeFullName: 'NASDAQ',
        });
        serveSeries({ AAA: series(1, 1) });
        const out = await run({
            universe: 'custom',
            symbols: ['AAA'],
            timeframe: '1Day',
        });
        expect(linesOf(out)[0]).toMatch(/^AAA 알파 \| /);
    });
});

describe('scan_symbols — 고정 묶음', () => {
    it('crypto_tracked는 시장 개요와 같은 추적 코인 목록을 읽는다', async () => {
        serveSeries({});
        const out = result(
            await run({ universe: 'crypto_tracked', timeframe: '1Day' })
        );
        expect(fetchBars.mock.calls.map(c => c[1])).toEqual([
            ...CRYPTO_TRACKED_SYMBOLS,
        ]);
        expect(CRYPTO_TRACKED_SYMBOLS.length).toBeGreaterThan(10);
        expect(out.universe).toBe('crypto_tracked');
    });

    it('popular는 인기 목록 앞쪽 40개를 읽는다', async () => {
        serveSeries({});
        await run({ universe: 'popular', timeframe: '1Hour' });
        expect(fetchBars.mock.calls.map(c => c[1])).toEqual(
            POPULAR_TICKERS.slice(0, 40)
        );
        expect(new Set(fetchBars.mock.calls.map(c => c[2]))).toEqual(
            new Set(['1Hour'])
        );
    });

    it('동시에 읽는 종목은 6개를 넘지 않는다', async () => {
        serveSeries({});
        await run({ universe: 'popular', timeframe: '1Day' });
        expect(flight.peak).toBeLessThanOrEqual(6);
        expect(flight.peak).toBeGreaterThan(1);
    });
});

describe('scan_symbols — 관심종목', () => {
    it('게스트는 DB를 읽지 않고 로그인 안내를 받는다', async () => {
        expect(
            await run({ universe: 'watchlist', timeframe: '1Day' }, guest)
        ).toEqual({
            universe: 'watchlist',
            available: false,
            reason: 'login_required',
            note: expect.stringContaining('needs logging in'),
        });
        expect(watchlist.findByUser).not.toHaveBeenCalled();
        expect(fetchBars).not.toHaveBeenCalled();
    });

    it('회원은 자기 관심종목을 최근에 담은 순서로 읽는다', async () => {
        const row = (symbol: string, day: number) => ({
            symbol,
            createdAt: new Date(Date.UTC(2026, 9, day)),
        });
        watchlist.findByUser.mockResolvedValue([
            row('OLD', 1),
            row('NEW', 20),
            row('MID', 10),
        ]);
        serveSeries({});
        const out = result(
            await run({ universe: 'watchlist', timeframe: '1Day' })
        );
        expect(watchlist.findByUser).toHaveBeenCalledWith(member.userId);
        expect(fetchBars.mock.calls.map(c => c[1])).toEqual([
            'NEW',
            'MID',
            'OLD',
        ]);
        expect(out.header).toContain('0 of 3 symbols read');
    });

    it('50개를 넘는 관심종목은 최근 50개만 읽고 notes에 알린다', async () => {
        watchlist.findByUser.mockResolvedValue(
            Array.from({ length: 53 }, (_, i) => ({
                symbol: `W${i}`,
                createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
            }))
        );
        serveSeries({});
        const out = result(
            await run({ universe: 'watchlist', timeframe: '1Day' })
        );
        expect(fetchBars).toHaveBeenCalledTimes(50);
        expect(out.notes).toEqual([
            expect.stringContaining('3 more symbols than the 50 read'),
        ]);
    });

    it('비어 있으면 empty_watchlist, 읽기 실패면 provider_failed(DB 오류 본문은 새지 않는다)', async () => {
        expect(await run({ universe: 'watchlist', timeframe: '1Day' })).toEqual(
            {
                universe: 'watchlist',
                available: false,
                reason: 'empty_watchlist',
            }
        );
        watchlist.findByUser.mockRejectedValue(
            Object.assign(new Error('select ... where user_id = $1'), {
                name: 'DrizzleQueryError',
            })
        );
        const failed = await run({ universe: 'watchlist', timeframe: '1Day' });
        expect(failed).toEqual({
            universe: 'watchlist',
            available: false,
            reason: 'provider_failed',
        });
        expect(JSON.stringify(failed)).not.toContain('user_id');
    });

    it('읽기가 멈추면 3초 뒤 읽지 못했다고 답하고, 스캔을 시작하지 않는다', async () => {
        vi.useFakeTimers();
        const logged = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);
        try {
            watchlist.findByUser.mockReturnValue(new Promise(() => undefined));
            const settled = vi.fn();
            const pending = run({
                universe: 'watchlist',
                timeframe: '1Day',
            }).then(value => {
                settled();
                return value;
            });
            await vi.advanceTimersByTimeAsync(2_999);
            expect(settled).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(1);
            await expect(pending).resolves.toEqual({
                universe: 'watchlist',
                available: false,
                reason: 'provider_failed',
            });
            expect(fetchBars).not.toHaveBeenCalled();
            expect(logged).toHaveBeenCalledWith(
                '[AgentTool]',
                'scan_symbols',
                'watchlist read failed, degrading',
                expect.objectContaining({ errorName: 'TimeoutError' })
            );
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('scan_symbols — 시간 예산', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const hang = () => new Promise<never>(() => {});

    it('멈춘 종목은 종목당 10초에 timeout으로 돌리고 나머지 결과는 살린다', async () => {
        serveSeries({ OK: series(1, 1) });
        fetchBars.mockImplementation(async (_p, symbol: string) => {
            if (symbol === 'STUCK') return hang();
            return series(1, 1);
        });
        const pending = run({
            universe: 'custom',
            symbols: ['STUCK', 'OK'],
            timeframe: '1Day',
        });
        await vi.advanceTimersByTimeAsync(10_000);
        const out = result(await pending);
        expect(out.errors).toEqual(['STUCK:timeout']);
        expect(linesOf(out)).toHaveLength(1);
    });

    it('전체는 24초 안에 끝난다 — 예산이 지난 뒤 시작할 종목은 읽지 않고 timeout이다', async () => {
        fetchBars.mockImplementation(() => hang());
        // 6개씩 묶음: 10초, 20초, 그리고 세 번째 묶음은 남은 4초에서 끊긴다 → 24초.
        const symbols = Array.from({ length: 24 }, (_, i) => `H${i}`);
        let settledAt: number | null = null;
        const pending = run({
            universe: 'custom',
            symbols,
            timeframe: '1Day',
        }).then(value => {
            settledAt = Date.now();
            return value;
        });
        const startedAt = Date.now();
        await vi.advanceTimersByTimeAsync(24_000);
        const out = result(await pending);
        expect(settledAt).not.toBeNull();
        expect((settledAt ?? 0) - startedAt).toBeLessThanOrEqual(24_000);
        expect(out.errors).toHaveLength(15);
        expect(out.errorsOmitted).toBe(9);
        expect(out.header).toContain('0 of 24 symbols read');
        // 네 번째 묶음(18~23번)은 예산이 끝나 읽기를 시작하지 않았다.
        expect(fetchBars).toHaveBeenCalledTimes(18);
    });

    it('이미 중단된 턴(signal aborted)은 종목을 읽지 않는다', async () => {
        const controller = new AbortController();
        controller.abort();
        const out = result(
            await run(
                { universe: 'custom', symbols: ['AAA'], timeframe: '1Day' },
                { ...member, signal: controller.signal }
            )
        );
        expect(fetchBars).not.toHaveBeenCalled();
        expect(out.errors).toEqual(['AAA:timeout']);
    });
});
