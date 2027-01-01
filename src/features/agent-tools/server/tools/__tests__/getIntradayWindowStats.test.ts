vi.mock('server-only', () => ({}));

const mocks = vi.hoisted(() => ({
    getAssetInfo: vi.fn(),
    getBars: vi.fn(),
    providerFor: vi.fn(),
}));
vi.mock('@/entities/ticker/server/getAssetInfo', () => ({
    getAssetInfo: mocks.getAssetInfo,
}));
vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: (session: unknown) => {
        mocks.providerFor(session);
        return { getBars: mocks.getBars };
    },
}));

import {
    CRYPTO_SESSION,
    US_EQUITY_SESSION,
    type Bar,
    type GetBarsOptions,
} from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AGGREGATE_RESULT_MAX_CHARS } from '@/features/agent-tools/lib/truncate';
import { getIntradayWindowStatsTool } from '@/features/agent-tools/server/tools/getIntradayWindowStats';
import { INTRADAY_WINDOW_NOTES as NOTES } from '@/features/agent-tools/spec/getIntradayWindowStats';
import { earlySessionEndNote } from '@/features/agent-tools/spec/resultNotes';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import { MS_PER_SECOND } from '@/shared/config/time';
import { zonedWallClockToUtc } from '@/shared/lib/marketSessionDate';
import { makeToolRuntime, toolContext } from './fixtures/toolRuntime';

const US = { open: 570, close: 960, zone: 'America/New_York' };
const KR = { open: 540, close: 930, zone: 'Asia/Seoul' };
/** 공급자의 실제 한국 분봉 모양: 15:30에 닫는 장의 봉이 15:00에 끝난다. */
const KR_RECORDED_SHAPE = { ...KR, close: 900 };
const KR_DATES = [
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
    '2027-01-04',
    '2027-01-05',
    '2027-01-06',
    '2027-01-07',
    '2027-01-08',
];
/** 진행 중인 1월 8일을 뺀, 끝난 일곱 세션의 판정. */
const KR_NOTE = earlySessionEndNote({
    timeZone: 'Asia/Seoul',
    lastBarEndMinute: 900,
    lastBarEndTime: '15:00',
    closeMinute: 930,
    closeTime: '15:30',
    closesDiffer: false,
    sessions: 7,
    finishedSessions: 7,
    closingPointLoaded: false,
});

function dayBars(date: string, market = US, minutes = 5): Bar[] {
    return Array.from(
        { length: (market.close - market.open) / minutes },
        (_, i) => ({
            time:
                zonedWallClockToUtc(
                    date,
                    market.open + i * minutes,
                    market.zone
                ).getTime() / MS_PER_SECOND,
            open: 187.123456789,
            high: 188.123456789 + i / 1000,
            low: 186.123456789,
            close: 187.523456789,
            volume: 1_234_567,
        })
    );
}
/** 2026-12-21부터 2027-01-08까지의 미국 거래일(성탄 전날은 반장, 성탄과 신정은 휴장). */
const US_DATES = [
    '2026-12-21',
    '2026-12-22',
    '2026-12-23',
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-04',
    '2027-01-05',
    '2027-01-06',
    '2027-01-07',
    '2027-01-08',
];

const run = (
    args: Record<string, unknown>,
    context = toolContext(),
    runtime = makeToolRuntime()
) =>
    getIntradayWindowStatsTool(args, context, runtime) as Promise<
        Record<string, unknown> & {
            sessions: { date: string }[];
            notes: string[];
        }
    >;
const OPENING = {
    symbol: 'nvda',
    from: '09:30',
    to: '10:00',
    timeZone: 'exchange',
};

beforeEach(() => {
    vi.resetAllMocks();
    mocks.getAssetInfo.mockResolvedValue({
        symbol: 'NVDA',
        name: 'NVIDIA Corporation',
    });
    mocks.getBars.mockResolvedValue(US_DATES.flatMap(date => dayBars(date)));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-08T22:00:00Z'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.useRealTimers());

const requested = (): GetBarsOptions[] =>
    mocks.getBars.mock.calls.map(([options]) => options as GetBarsOptions);

describe('getIntradayWindowStatsTool', () => {
    it('5분봉을 넉넉히 앞에서부터 읽어 구간별 합계와 비교를 돌려준다', async () => {
        const result = await run(OPENING);
        expect(result).toMatchObject({
            asOf: '2027-01-08T22:00:00.000Z',
            symbol: 'NVDA',
            resolvedName: 'NVIDIA Corporation',
            currency: 'USD',
            timeframe: '5Min',
            window: {
                from: '09:30',
                to: '10:00',
                timeZone: 'America/New_York',
            },
            latestSessionDate: '2027-01-08',
            dataThrough: '2027-01-08T21:00:00.000Z',
            comparison: { volumeVsAverage: 1, sessionsCompared: 4 },
            notes: [NOTES.regularSessionOnly],
        });
        expect(result.sessions).toHaveLength(5);
        expect(result.sessions.at(-1)).toMatchObject({
            volume: 7_407_402,
            open: 187.123456789,
            expectedBars: 6,
        });
        expect(requested()).toEqual([
            { symbol: 'NVDA', timeframe: '5Min', from: '2026-12-24' },
        ]);
        expect(mocks.providerFor).toHaveBeenCalledWith(US_EQUITY_SESSION);
    });

    it('여섯 구간 이상이나 특정 날짜를 물으면 더 먼 과거부터 읽는다', async () => {
        const many = await run({ ...OPENING, sessions: 10 });
        await run({ ...OPENING, dates: ['2027-01-04'] });
        expect(requested().map(({ from }) => from)).toEqual([
            '2026-12-16',
            '2026-12-16',
        ]);
        expect(many.sessions).toHaveLength(10);
        expect(JSON.stringify(many).length).toBeLessThan(
            AGGREGATE_RESULT_MAX_CHARS
        );
    });

    it('기본 시간대는 사용자의 것이고, 모르면 로케일의 것이다', async () => {
        const zoneOf = async (
            userTimeZone: string | undefined,
            locale: 'ko' | 'en'
        ) => {
            const { window } = await run(
                { symbol: 'NVDA', from: '15:00', to: '15:30' },
                toolContext({ locale }),
                makeToolRuntime({ userTimeZone })
            );
            return window;
        };
        await expect(zoneOf('Europe/London', 'ko')).resolves.toMatchObject({
            timeZone: 'Europe/London',
        });
        await expect(zoneOf(undefined, 'ko')).resolves.toMatchObject({
            timeZone: 'Asia/Seoul',
        });
        await expect(zoneOf('Nope/Zone', 'en')).resolves.toMatchObject({
            timeZone: 'America/New_York',
        });
    });

    it('한국 종목은 KRX 세션과 20분 지연을 쓴다', async () => {
        mocks.getAssetInfo.mockResolvedValue({
            symbol: '005930.KS',
            name: 'Samsung Electronics',
        });
        mocks.getBars.mockResolvedValue(
            KR_DATES.flatMap(date => dayBars(date, KR_RECORDED_SHAPE))
        );
        // 10:15 KST. 자료는 09:54까지 왔다고 본다.
        vi.setSystemTime(new Date('2027-01-08T01:15:00Z'));
        const result = await run({
            symbol: '005930.KS',
            from: '09:00',
            to: '10:00',
            sessions: 3,
            timeZone: 'exchange',
        });
        expect(result).toMatchObject({
            currency: 'KRW',
            window: { timeZone: 'Asia/Seoul' },
            dataThrough: '2027-01-08T00:54:00.000Z',
        });
        expect(result.sessions.at(-1)).toMatchObject({ complete: false });
        expect(result.notes).toEqual([
            NOTES.regularSessionOnly,
            KR_NOTE,
            NOTES.delayed(20),
            NOTES.inProgress,
        ]);
        expect(mocks.providerFor).toHaveBeenCalledWith(KR_EQUITY_SESSION);
    });

    it.each([
        ['마감까지 온 한국 분봉에는 붙지 않는다', KR, '5Min', false],
        ['15분봉으로 답해도 붙는다', KR_RECORDED_SHAPE, '15Min', true],
    ])(
        '마감 전에 끝난다는 안내: %s',
        async (_label, shape, timeframe, noted) => {
            mocks.getAssetInfo.mockResolvedValue({
                symbol: '005930.KS',
                name: 'Samsung Electronics',
            });
            mocks.getBars.mockImplementation(async (options: GetBarsOptions) =>
                options.timeframe === '15Min'
                    ? KR_DATES.flatMap(date => dayBars(date, shape, 15))
                    : (timeframe === '15Min'
                          ? KR_DATES.slice(-2)
                          : KR_DATES
                      ).flatMap(date => dayBars(date, shape))
            );
            vi.setSystemTime(new Date('2027-01-08T09:00:00Z'));
            const result = await run({
                symbol: '005930.KS',
                from: '09:00',
                to: '10:00',
                timeZone: 'exchange',
            });
            expect(result.timeframe).toBe(timeframe);
            expect(
                result.notes.some(note => note.includes('15:30 close'))
            ).toBe(noted);
        }
    );

    it('코인은 24시간 세션으로 UTC 거래소 시각을 쓰고 공급자 심볼로 읽는다', async () => {
        mocks.getAssetInfo.mockResolvedValue({
            symbol: 'BTCUSD',
            name: 'Bitcoin',
            fmpSymbol: 'BTCUSDX',
            marketProfile: 'crypto',
        });
        mocks.getBars.mockResolvedValue(
            dayBars('2027-01-08', { open: 0, close: 1320, zone: 'UTC' })
        );
        const result = await run({
            symbol: 'BTCUSD',
            from: '10:00',
            to: '11:00',
            sessions: 1,
            timeZone: 'exchange',
        });
        expect(result).toMatchObject({
            window: { timeZone: 'UTC' },
            latestSessionDate: null,
            notes: [NOTES.alwaysOpen],
        });
        expect(requested()).toEqual([
            { symbol: 'BTCUSDX', timeframe: '5Min', from: '2027-01-01' },
        ]);
        expect(mocks.providerFor).toHaveBeenCalledWith(CRYPTO_SESSION);
    });
});

describe('getIntradayWindowStatsTool: 15분봉', () => {
    const recentOnly = ['2027-01-07', '2027-01-08'];
    const byTimeframe = (coarse: Bar[] | Error) =>
        mocks.getBars.mockImplementation(async (options: GetBarsOptions) => {
            if (options.timeframe === '5Min')
                return recentOnly.flatMap(date => dayBars(date));
            if (coarse instanceof Error) throw coarse;
            return coarse;
        });

    it('5분봉이 과거까지 오지 않으면 15분봉으로 한 번 더 읽는다', async () => {
        byTimeframe(US_DATES.flatMap(date => dayBars(date, US, 15)));
        const result = await run(OPENING);
        expect(result.timeframe).toBe('15Min');
        expect(result.sessions).toHaveLength(5);
        expect(result.notes).toContain(NOTES.coarser('15Min'));
        expect(requested().map(({ timeframe }) => timeframe)).toEqual([
            '5Min',
            '15Min',
        ]);
    });

    it.each([
        ['실패하면', new Error('FMP 429')],
        ['비었으면', []],
        ['더 나을 게 없으면', recentOnly.flatMap(d => dayBars(d, US, 15))],
    ])('15분봉이 %s 5분봉 결과를 그대로 낸다', async (_label, coarse) => {
        byTimeframe(coarse);
        const result = await run(OPENING);
        expect(result.timeframe).toBe('5Min');
        expect(result.notes).toContain(NOTES.fewerSessions(2, 5));
    });

    it('구간이 15분 경계가 아니면 다시 읽지 않는다', async () => {
        byTimeframe([]);
        await run({ ...OPENING, to: '09:50' });
        expect(mocks.getBars).toHaveBeenCalledTimes(1);
    });
});

describe('getIntradayWindowStatsTool: 실패', () => {
    it('인자 오류는 읽기 전에 거절한다', async () => {
        await expect(run({ ...OPENING, from: '9시' })).resolves.toMatchObject({
            error: 'invalid_args',
            argument: 'from',
        });
        expect(mocks.getAssetInfo).not.toHaveBeenCalled();
        expect(mocks.getBars).not.toHaveBeenCalled();
    });

    it('봉을 못 읽으면 실패, 봉이 없으면 없음으로 답한다', async () => {
        mocks.getBars.mockRejectedValue(new Error('FMP 429'));
        await expect(run(OPENING)).resolves.toEqual({
            symbol: 'NVDA',
            available: false,
            reason: 'provider_failed',
        });
        mocks.getBars.mockResolvedValue([]);
        await expect(run(OPENING)).resolves.toEqual({
            symbol: 'NVDA',
            found: false,
        });
    });

    it('봉이 늦으면 기다리지 않고 실패로 답한다', async () => {
        vi.useFakeTimers();
        mocks.getBars.mockReturnValue(new Promise(() => undefined));
        const pending = run(OPENING);
        await vi.advanceTimersByTimeAsync(12_000);
        await expect(pending).resolves.toMatchObject({
            available: false,
            reason: 'provider_failed',
        });
    });

    const COIN = {
        symbol: 'BTCUSD',
        from: '09:00',
        to: '10:00',
        timeZone: 'exchange',
    };
    const UNREADABLE = {
        symbol: 'BTCUSD',
        available: false,
        reason: 'provider_failed',
    };

    it('자산 조회가 멈추면 4초 뒤 시장을 짐작하지 않고 실패로 답한다', async () => {
        vi.useFakeTimers();
        mocks.getAssetInfo.mockReturnValue(new Promise(() => undefined));
        const pending = run(COIN);
        await vi.advanceTimersByTimeAsync(4_000);
        await expect(pending).resolves.toEqual(UNREADABLE);
        expect(mocks.getBars).not.toHaveBeenCalled();
        expect(console.error).toHaveBeenCalledWith(
            '[AgentTool]',
            'get_intraday_window_stats',
            'asset lookup failed, degrading',
            expect.objectContaining({ errorName: 'TimeoutError' })
        );
    });

    it('자산 조회가 실패해도 시장을 짐작하지 않는다', async () => {
        mocks.getAssetInfo.mockRejectedValue(new Error('db'));
        await expect(run(COIN)).resolves.toEqual(UNREADABLE);
        expect(mocks.getBars).not.toHaveBeenCalled();
    });

    it('조회가 모르는 심볼에 봉이 있으면 코인일 수 있어 뉴욕 시각으로 집계하지 않는다', async () => {
        mocks.getAssetInfo.mockResolvedValue(null);
        await expect(run(COIN)).resolves.toEqual(UNREADABLE);
        mocks.getBars.mockResolvedValue([]);
        await expect(run(COIN)).resolves.toEqual({
            symbol: 'BTCUSD',
            found: false,
        });
    });

    it.each([
        ['생략하면 사용자 시간대', undefined, undefined, 'Asia/Seoul'],
        ['실행기의 기본값이 거래소', 'exchange', undefined, US.zone],
        ['인자가 기본값을 이긴다', 'exchange', 'user', 'Asia/Seoul'],
    ] as const)(
        'timeZone 인자가 없을 때의 기준: %s',
        async (_name, defaultWindowTimeZone, timeZone, expected) => {
            const result = await run(
                { symbol: 'nvda', from: '09:30', to: '10:00', timeZone },
                toolContext(),
                { ...makeToolRuntime(), defaultWindowTimeZone }
            );
            expect(result.window).toMatchObject({ timeZone: expected });
        }
    );

    it('조회가 모르는 한국 상장은 심볼 모양대로 서울 시각으로 집계한다', async () => {
        mocks.getAssetInfo.mockResolvedValue(null);
        mocks.getBars.mockResolvedValue(dayBars('2027-01-08', KR));
        await expect(
            run({ ...OPENING, symbol: '005930.KS', sessions: 1 })
        ).resolves.toMatchObject({
            window: { timeZone: 'Asia/Seoul' },
            currency: 'KRW',
        });
    });

    it('거래가 멈춘 한국 상장은 묵은 봉으로 답하지 않는다', async () => {
        mocks.getAssetInfo.mockResolvedValue({
            symbol: '253450.KS',
            name: 'old',
        });
        mocks.getBars.mockResolvedValue(dayBars('2026-11-02', KR));
        await expect(run({ ...OPENING, symbol: '253450.KS' })).resolves.toEqual(
            {
                symbol: '253450.KS',
                found: false,
                error: 'stale_listing',
                lastTradeDate: '2026-11-02',
            }
        );
    });
});
