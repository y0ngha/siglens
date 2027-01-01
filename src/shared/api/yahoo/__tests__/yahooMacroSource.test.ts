const { quote, chart, getOrSetCache, isE2E } = vi.hoisted(() => ({
    quote: vi.fn(),
    chart: vi.fn(),
    getOrSetCache: vi.fn(),
    isE2E: vi.fn(),
}));
vi.mock('@/shared/api/yahoo/createYahooClient', () => ({
    getYahooClient: () => ({ quote, chart }),
}));
vi.mock('@/shared/cache/getOrSetCache', () => ({ getOrSetCache }));
vi.mock('@/shared/api/e2eEnv', () => ({
    isE2EFakeMode: () => isE2E() && process.env.AGENT_REAL_PROVIDER !== '1',
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    getYahooMacroDailyCloses,
    getYahooMacroQuotes,
    mapDailyCloses,
    mapMacroQuote,
} from '@/shared/api/yahoo/yahooMacroSource';
import { SECONDS_PER_HOUR, SECONDS_PER_MINUTE } from '@/shared/config/time';
import macroQuotes from './fixtures/macroQuotesCmeAndOthers.json';

type Fetcher = () => Promise<unknown>;

/** 2026-11-15 `CL=F` 실측. */
const CL = {
    shortName: 'Crude Oil Dec 26',
    regularMarketPrice: 88.56,
    regularMarketChangePercent: -0.2,
    regularMarketPreviousClose: 88.74,
    currency: 'USD',
    exchangeDataDelayedBy: 10,
    regularMarketTime: new Date('2026-11-14T21:59:00Z'),
    quoteType: 'FUTURE',
    expireIsoDate: new Date('2026-11-20T00:00:00.000Z'),
    underlyingSymbol: 'CLZ26.NYM',
};
/** 2026-11-15 `KRW=X` 실측(만기 없음, 지연 0). */
const KRW = {
    shortName: 'USD/KRW',
    regularMarketPrice: 1336.2,
    regularMarketChangePercent: 0.1,
    currency: 'KRW',
    exchangeDataDelayedBy: 0,
    regularMarketTime: new Date('2026-11-14T22:00:00Z'),
    quoteType: 'CURRENCY',
};

describe('mapMacroQuote', () => {
    it('선물: 이름·지연·만기를 옮기고 Date를 ISO로 바꾼다', () => {
        expect(mapMacroQuote(CL)).toEqual({
            name: 'Crude Oil Dec 26',
            price: 88.56,
            changePct: -0.2,
            previousClose: 88.74,
            currency: 'USD',
            delayMinutes: 10,
            timeIso: '2026-11-14T21:59:00.000Z',
            quoteType: 'FUTURE',
            contractExpiryIso: '2026-11-20T00:00:00.000Z',
            contractSymbol: 'CLZ26.NYM',
        });
    });

    it('환율: 만기 없음은 null', () => {
        expect(mapMacroQuote(KRW)).toMatchObject({
            currency: 'KRW',
            delayMinutes: 0,
            quoteType: 'CURRENCY',
            contractExpiryIso: null,
            contractSymbol: null,
        });
    });

    it('가격이 유한한 숫자가 아니면 시세 없음(null)', () => {
        expect(
            mapMacroQuote({ ...CL, regularMarketPrice: undefined })
        ).toBeNull();
        expect(mapMacroQuote({ ...CL, regularMarketPrice: NaN })).toBeNull();
        expect(mapMacroQuote(null)).toBeNull();
    });
});

describe('mapMacroQuote 당일 등락률 (2027-01-01 실응답)', () => {
    const rawOf = (symbol: string) => {
        const raw = macroQuotes.find(quote => quote.symbol === symbol);
        if (raw === undefined) throw new Error(`no fixture for ${symbol}`);
        return raw;
    };
    const changeFromPreviousClose = (symbol: string) => {
        const { regularMarketPrice: price, regularMarketPreviousClose: prev } =
            rawOf(symbol);
        return ((price - prev) / prev) * 100;
    };

    it.each([
        ['ES=F', -1.1567],
        ['CL=F', 5.605],
        ['NG=F', -1.8559],
    ])(
        '%s: Yahoo의 등락률이 없으면 전 거래일 종가로 계산한다',
        (symbol, expected) => {
            expect(rawOf(symbol)).not.toHaveProperty(
                'regularMarketChangePercent'
            );
            const changePct = mapMacroQuote(rawOf(symbol))?.changePct;

            expect(changePct).toBeCloseTo(expected, 4);
            expect(changePct).toBeCloseTo(changeFromPreviousClose(symbol), 4);
        }
    );

    it.each([
        ['KC=F', -0.19503114],
        ['^GSPC', -0.8979147],
        ['KRW=X', -0.26309854],
    ])(
        '%s: Yahoo의 등락률을 그대로 쓰고, 계산식과 같은 정의다',
        (symbol, given) => {
            const mapped = mapMacroQuote(rawOf(symbol));

            expect(mapped?.changePct).toBe(given);
            expect(mapped?.previousClose).toBe(
                rawOf(symbol).regularMarketPreviousClose
            );
            expect(changeFromPreviousClose(symbol)).toBeCloseTo(given, 4);
        }
    );

    it('Yahoo의 등락률 0은 값이 있는 것이라 계산하지 않는다', () => {
        expect(
            mapMacroQuote({ ...rawOf('ES=F'), regularMarketChangePercent: 0 })
                ?.changePct
        ).toBe(0);
    });

    it.each([undefined, NaN, 0, -7391.5])(
        '등락률이 없고 전 거래일 종가가 %s이면 둘 다 null이다',
        regularMarketPreviousClose => {
            const mapped = mapMacroQuote({
                ...rawOf('ES=F'),
                regularMarketPreviousClose,
            });

            expect(mapped?.price).toBe(7306);
            expect(mapped?.changePct).toBeNull();
            expect(mapped?.previousClose).toBeNull();
        }
    );
});

describe('mapDailyCloses', () => {
    it('종가 없는 행과 객체가 아닌 행을 버리고 오래된 순으로 정렬하며 high/low는 없으면 null이다', () => {
        const { rows, timeZone } = mapDailyCloses({
            meta: { exchangeTimezoneName: 'America/New_York' },
            quotes: [
                null,
                'x',
                {
                    date: new Date('2026-11-13T05:00:00Z'),
                    close: 90,
                    high: 91,
                    low: 89,
                },
                {
                    date: new Date('2026-11-12T05:00:00Z'),
                    close: null,
                    high: 1,
                    low: 1,
                },
                {
                    date: new Date('2026-11-11T05:00:00Z'),
                    close: 88,
                    high: null,
                    low: undefined,
                },
                { date: 'bad', close: 1 },
            ],
        });
        expect(timeZone).toBe('America/New_York');
        expect(rows).toEqual([
            { date: '2026-11-11', close: 88, high: null, low: null },
            { date: '2026-11-13', close: 90, high: 91, low: 89 },
        ]);
    });

    it('FX 일봉(런던 자정, 서머타임엔 전날 23:00 UTC)은 거래소 현지 날짜로 읽는다', () => {
        const { rows } = mapDailyCloses({
            meta: { exchangeTimezoneName: 'Europe/London' },
            quotes: [
                { date: new Date('2025-06-30T23:00:00Z'), close: 1336.2 }, // BST 7/1 00:00
                { date: new Date('2025-12-01T00:00:00Z'), close: 1400 }, // GMT 12/1 00:00
            ],
        });
        expect(rows.map(r => r.date)).toEqual(['2025-07-01', '2025-12-01']);
    });

    describe('통화쌍의 종가는 다음 봉의 시가다', () => {
        // 2026-12 KRW=X 모양: 각 봉의 close는 자기 open 근처(전날의 끝)다.
        const fxBar = (day: string, open: number | null, close: number) => ({
            date: new Date(`2026-12-${day}T00:00:00Z`),
            open,
            close,
            high: close + 5,
            low: close - 5,
        });
        const bars = [
            fxBar('16', 1343.95, 1340.89),
            fxBar('17', 1350.25, 1353.2),
            fxBar('18', 1338.79, 1338.8),
            fxBar('21', 1339.75, 1342.4),
        ];
        const map = (instrumentType: string, quotes: unknown[]) =>
            mapDailyCloses({
                meta: {
                    exchangeTimezoneName: 'Europe/London',
                    instrumentType,
                },
                quotes,
            }).rows;
        const closes = (rows: ReturnType<typeof map>) =>
            rows.map(r => [r.date, r.close]);

        it('마지막 봉만 자기 종가를 쓰고 고저는 그날 것이다', () => {
            const rows = map('CURRENCY', bars);
            expect(closes(rows)).toEqual([
                ['2026-12-16', 1350.25],
                ['2026-12-17', 1338.79],
                ['2026-12-18', 1339.75],
                ['2026-12-21', 1342.4],
            ]);
            expect(rows[1]).toMatchObject({ high: 1358.2, low: 1348.2 });
        });

        it('빈 봉은 건너뛰어 시가가 있는 다음 봉을 쓰고, 행과 고저를 잃지 않는다', () => {
            const rows = map('CURRENCY', [
                bars[0],
                bars[1],
                fxBar('18', null, 1338.8),
                bars[3],
            ]);
            expect(closes(rows)).toEqual([
                ['2026-12-16', 1350.25],
                ['2026-12-17', 1339.75],
                ['2026-12-18', 1339.75],
                ['2026-12-21', 1342.4],
            ]);
            expect(rows[1]).toMatchObject({ high: 1358.2, low: 1348.2 });
        });

        it('통화쌍이 아니면 자기 종가 그대로다', () => {
            expect(closes(map('INDEX', bars))).toEqual([
                ['2026-12-16', 1340.89],
                ['2026-12-17', 1353.2],
                ['2026-12-18', 1338.8],
                ['2026-12-21', 1342.4],
            ]);
        });
    });

    it('선물 일봉(뉴욕, 여름 04:00Z)은 UTC 날짜와 같은 날로 남는다', () => {
        const { rows } = mapDailyCloses({
            meta: { exchangeTimezoneName: 'America/New_York' },
            quotes: [{ date: new Date('2025-06-30T04:00:00Z'), close: 88 }],
        });
        expect(rows[0]!.date).toBe('2025-06-30');
    });

    it('시간대가 없거나 알 수 없으면 UTC로 읽는다', () => {
        const quotes = [{ date: new Date('2025-06-30T23:00:00Z'), close: 1 }];
        expect(mapDailyCloses({ quotes }).timeZone).toBe('UTC');
        expect(mapDailyCloses({ quotes }).rows[0]!.date).toBe('2025-06-30');
        expect(
            mapDailyCloses({
                meta: { exchangeTimezoneName: 'Mars/Base' },
                quotes,
            }).timeZone
        ).toBe('UTC');
    });

    it('quotes가 없으면 빈 행', () => {
        expect(mapDailyCloses({}).rows).toEqual([]);
        expect(mapDailyCloses(null).rows).toEqual([]);
    });
});

describe('getYahooMacroQuote / getYahooMacroDailyCloses', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        isE2E.mockReturnValue(false);
        quote.mockRejectedValue(new Error('unexpected network call'));
        chart.mockRejectedValue(new Error('unexpected network call'));
        getOrSetCache.mockImplementation(
            async (_k: string, _t: number, fetcher: Fetcher) => fetcher()
        );
    });

    it('E2E에서는 네트워크 없이 null', async () => {
        isE2E.mockReturnValue(true);
        expect([...(await getYahooMacroQuotes(['CL=F'])).values()]).toEqual([
            null,
        ]);
        expect(await getYahooMacroDailyCloses('CL=F')).toBeNull();
        expect(quote).not.toHaveBeenCalled();
        expect(chart).not.toHaveBeenCalled();
    });

    const sym = (symbol: string, over: Record<string, unknown> = {}) => ({
        ...(symbol === 'KRW=X' ? KRW : CL),
        symbol,
        ...over,
    });

    it('E2E여도 AGENT_REAL_PROVIDER=1이면 실제로 부른다', async () => {
        isE2E.mockReturnValue(true);
        vi.stubEnv('AGENT_REAL_PROVIDER', '1');
        quote.mockResolvedValue([sym('CL=F')]);
        expect((await getYahooMacroQuotes(['CL=F'])).get('CL=F')?.price).toBe(
            88.56
        );
        vi.unstubAllEnvs();
    });

    it('여러 심볼은 quote 한 번으로 묶어 받고 심볼별 60초 키로 캐시한다', async () => {
        quote.mockResolvedValue([sym('CL=F'), sym('KRW=X')]);
        const r = await getYahooMacroQuotes(['CL=F', 'KRW=X', 'CL=F']);
        expect(quote).toHaveBeenCalledTimes(1);
        // 인덱스가 아니라 인자로 호출을 찾는다(앞 테스트의 늦은 호출이 0번을 차지할 수 있다).
        expect(quote).toHaveBeenCalledWith(
            expect.arrayContaining(['CL=F', 'KRW=X']),
            {},
            { validateResult: false }
        );
        const batch = quote.mock.calls.find(([symbols]) =>
            (symbols as string[]).includes('KRW=X')
        );
        expect([...(batch?.[0] as string[])].sort()).toEqual(['CL=F', 'KRW=X']);
        expect(r.get('CL=F')?.price).toBe(88.56);
        expect(r.get('KRW=X')?.delayMinutes).toBe(0);
        const keys = getOrSetCache.mock.calls.map(c => c[0]).sort();
        expect(keys).toEqual([
            'yahoo:macro-quote:v3:CL=F',
            'yahoo:macro-quote:v3:KRW=X',
        ]);
        expect(
            getOrSetCache.mock.calls.every(c => c[1] === SECONDS_PER_MINUTE)
        ).toBe(true);
    });

    it('캐시 hit인 심볼은 묶음에서 빠지고 miss만 요청한다', async () => {
        getOrSetCache.mockImplementation(
            async (key: string, _t: number, fetcher: Fetcher) =>
                key.endsWith(':CL=F') ? mapMacroQuote(CL) : fetcher()
        );
        quote.mockResolvedValue([sym('KRW=X')]);
        const r = await getYahooMacroQuotes(['CL=F', 'KRW=X']);
        expect(quote).toHaveBeenCalledTimes(1);
        expect(quote).toHaveBeenCalledWith(['KRW=X'], {}, expect.anything());
        expect(r.get('CL=F')?.price).toBe(88.56);
    });

    it('응답에 없는 심볼만 null이고 나머지는 살아 있다(실패는 캐시되지 않는다)', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const threw: string[] = [];
        getOrSetCache.mockImplementation(
            async (key: string, _t: number, fetcher: Fetcher) => {
                try {
                    return await fetcher();
                } catch (error) {
                    threw.push(key);
                    throw error;
                }
            }
        );
        quote.mockResolvedValue([sym('CL=F')]);
        const r = await getYahooMacroQuotes(['CL=F', 'KRW=X']);
        expect(r.get('CL=F')?.price).toBe(88.56);
        expect(r.get('KRW=X')).toBeNull();
        expect(threw).toEqual(['yahoo:macro-quote:v3:KRW=X']);
        warn.mockRestore();
    });

    it('가격이 없는 항목도 그 심볼만 null', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        quote.mockResolvedValue([
            sym('CL=F'),
            sym('KRW=X', { regularMarketPrice: undefined }),
        ]);
        const r = await getYahooMacroQuotes(['CL=F', 'KRW=X']);
        expect(r.get('CL=F')).not.toBeNull();
        expect(r.get('KRW=X')).toBeNull();
        warn.mockRestore();
    });

    it('묶음 호출 자체가 실패하면 캐시 miss였던 전부 null', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        quote.mockRejectedValue(new Error('429'));
        const r = await getYahooMacroQuotes(['CL=F', 'KRW=X']);
        expect([...r.values()]).toEqual([null, null]);
        warn.mockRestore();
    });

    it('단일 심볼 응답이 배열이 아니어도 읽는다', async () => {
        quote.mockResolvedValue(sym('CL=F'));
        expect((await getYahooMacroQuotes(['CL=F'])).get('CL=F')?.price).toBe(
            88.56
        );
    });

    it('일봉: 1d 간격·약 400일 창·1시간 캐시, 종가 없는 행은 버린다', async () => {
        chart.mockResolvedValue({
            quotes: [
                {
                    date: new Date('2026-11-12T05:00:00Z'),
                    close: 88,
                    high: 89,
                    low: 87,
                },
                { date: new Date('2026-11-13T05:00:00Z'), close: null },
            ],
        });
        const r = await getYahooMacroDailyCloses('GC=F');
        expect(r).toEqual({
            timeZone: 'UTC',
            rows: [{ date: '2026-11-12', close: 88, high: 89, low: 87 }],
        });
        const [symbol, opts, mod] = chart.mock.calls.find(
            ([s]) => s === 'GC=F'
        )!;
        expect(symbol).toBe('GC=F');
        expect(opts.interval).toBe('1d');
        const spanDays =
            (opts.period2.getTime() - opts.period1.getTime()) / 86_400_000;
        expect(spanDays).toBeGreaterThanOrEqual(395);
        expect(spanDays).toBeLessThanOrEqual(405);
        expect(mod).toEqual({ validateResult: false });
        expect(getOrSetCache).toHaveBeenCalledWith(
            'yahoo:macro-daily:v3:GC=F',
            SECONDS_PER_HOUR,
            expect.any(Function)
        );
    });

    it('일봉이 비었거나 실패하면 캐시 없이 null', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        chart.mockResolvedValueOnce({ quotes: [] });
        expect(await getYahooMacroDailyCloses('GC=F')).toBeNull();
        chart.mockRejectedValueOnce(new Error('timeout'));
        expect(await getYahooMacroDailyCloses('GC=F')).toBeNull();
        warn.mockRestore();
    });
});
