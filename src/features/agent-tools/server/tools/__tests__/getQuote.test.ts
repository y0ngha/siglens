const { profile, assetInfo, getQuote, spec, dayTrade } = vi.hoisted(() => ({
    profile: vi.fn(),
    assetInfo: vi.fn(),
    getQuote: vi.fn(),
    spec: vi.fn(),
    dayTrade: vi.fn(),
}));
vi.mock('@/entities/extended-hours/server/loadDayMarketTrade', () => ({
    loadDayMarketTrade: dayTrade,
}));
vi.mock('@/entities/ticker/server/getAssetInfo', () => ({
    getAssetInfo: assetInfo,
}));
vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: profile,
}));
vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: () => ({ getQuote }),
}));
vi.mock('@/shared/api/market/sessionSpecFor', () => ({ sessionSpecFor: spec }));
vi.mock('@/shared/config/marketProfile/registry', () => ({
    getDescriptor: (id: string) => ({
        priceFormat: { currency: id === 'kr-equity' ? 'KRW' : 'USD' },
        quoteDelayMinutes: id === 'kr-equity' ? 20 : 0,
    }),
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getQuoteTool } from '@/features/agent-tools/server/tools/getQuote';
import { QUOTE_MAX_AGE_MS } from '@/shared/config/quoteFreshness';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from '@/shared/config/time';
import { defined } from '@/shared/test-utils/defined';

const ctx = {
    userId: 'u',
    tier: 'member' as const,
    locale: 'ko' as const,
    signal: new AbortController().signal,
};
const rt = {
    analysisModel: 'deepseek-v4.1-flash' as const,
    ensureSymbolData: async (): Promise<void> => {},
};

describe('getQuoteTool', () => {
    beforeEach(() => {
        assetInfo.mockReset();
        assetInfo.mockResolvedValue(null);
        dayTrade.mockReset();
        dayTrade.mockResolvedValue(null);
    });

    it('KR 심볼은 kr-equity 세션 스펙 + KRW + 20분 지연 표기, 3개로 절단', async () => {
        profile.mockImplementation(async (s: string) =>
            s.endsWith('.KS') ? 'kr-equity' : 'us-equity'
        );
        getQuote.mockResolvedValue({
            symbol: 'x',
            price: 71000,
            changesPercentage: 1.2,
        });
        const r = (await getQuoteTool(
            { symbols: ['005930.KS', 'AAPL', 'MSFT', 'NVDA'] },
            ctx,
            rt
        )) as {
            quotes: Array<{ quoteDelayMinutes: number }>;
        };
        expect(r.quotes).toHaveLength(3);
        expect(spec).toHaveBeenCalledWith('kr-equity');
        expect(r.quotes[0]).toMatchObject({
            symbol: '005930.KS',
            currency: 'KRW',
            found: true,
            quoteDelayMinutes: 20,
        });
        expect(r.quotes[1]).toMatchObject({ quoteDelayMinutes: 0 });
    });

    it('fmpSymbol이 있으면 그 값으로 시세를 조회한다', async () => {
        profile.mockResolvedValue('us-equity');
        assetInfo.mockResolvedValue({
            symbol: '^SPX',
            fmpSymbol: '^GSPC',
        });
        getQuote.mockResolvedValue({ price: 5000, changesPercentage: 0.5 });
        await getQuoteTool({ symbols: ['^SPX'] }, ctx, rt);
        expect(getQuote).toHaveBeenCalledWith('^GSPC');
    });

    it('해석된 종목명·공급자 심볼을 시세 행에 싣는다', async () => {
        profile.mockResolvedValue('us-equity');
        assetInfo.mockResolvedValue({
            symbol: 'VIX',
            name: 'VIX',
            fmpSymbol: '^VIX',
        });
        getQuote.mockResolvedValue({ price: 16.68, changesPercentage: 1 });
        const r = (await getQuoteTool({ symbols: ['VIX'] }, ctx, rt)) as {
            quotes: unknown[];
        };
        expect(r.quotes[0]).toMatchObject({
            symbol: 'VIX',
            resolvedName: 'VIX',
            resolvedSymbol: '^VIX',
        });
    });

    it('getAssetInfo가 throw해도 canonical 심볼로 조회를 진행한다', async () => {
        profile.mockResolvedValue('us-equity');
        assetInfo.mockRejectedValue(new Error('db down'));
        getQuote.mockResolvedValue({ price: 100, changesPercentage: 0 });
        const r = (await getQuoteTool({ symbols: ['AAPL'] }, ctx, rt)) as {
            quotes: Array<{ found: boolean }>;
        };
        expect(getQuote).toHaveBeenCalledWith('AAPL');
        expect(r.quotes[0]).toMatchObject({ found: true });
    });

    it('한국 종목의 죽은 리스팅(14일 넘게 거래 없음)은 가격 대신 stale_listing 오류로 돌린다', async () => {
        profile.mockResolvedValue('kr-equity');
        getQuote.mockResolvedValue({
            price: 40100,
            changesPercentage: 0,
            timestamp: Math.floor(Date.UTC(2024, 6, 19, 6, 30) / 1000),
        });
        const r = (await getQuoteTool({ symbols: ['253450.KS'] }, ctx, rt)) as {
            quotes: unknown[];
        };
        expect(r.quotes[0]).toEqual({
            symbol: '253450.KS',
            found: false,
            error: 'stale_listing',
            lastTradeDate: '2024-07-19',
        });
    });

    it('provider가 null을 돌려주면 found:false', async () => {
        profile.mockResolvedValue('us-equity');
        getQuote.mockResolvedValue(null);
        const r = (await getQuoteTool({ symbols: ['AAPL'] }, ctx, rt)) as {
            quotes: Array<{ found: boolean }>;
        };
        expect(r.quotes[0]).toEqual({ symbol: 'AAPL', found: false });
    });

    describe('ranking', () => {
        const run = async (changes: Record<string, number | null>) => {
            profile.mockResolvedValue('us-equity');
            getQuote.mockImplementation(async (symbol: string) =>
                changes[symbol] === null
                    ? null
                    : { price: 100, changesPercentage: changes[symbol] }
            );
            return getQuoteTool({ symbols: Object.keys(changes) }, ctx, rt);
        };

        it('등락률이 큰 종목부터 적고, 시세가 없는 종목은 unranked다', async () => {
            expect(await run({ A: -1, B: null, C: 2 })).toMatchObject({
                ranking: { byChangePct: ['C', 'A'], unranked: ['B'] },
            });
        });

        it('같은 등락률은 물은 순서를 지킨다', async () => {
            expect(await run({ B: 1, A: 1 })).toMatchObject({
                ranking: {
                    byChangePct: ['B', 'A'],
                    tied: [['B', 'A']],
                    unranked: [],
                },
            });
        });

        it('한 종목이거나 시세가 하나도 없으면 싣지 않는다', async () => {
            expect(await run({ A: 1 })).not.toHaveProperty('ranking');
            expect(await run({ A: null, B: null })).not.toHaveProperty(
                'ranking'
            );
        });
    });

    describe('dayMarket — 데이장 시세', () => {
        /** 2026-12-30 13:41 KST: 데이장인데 23:30 개장만 답하던 시각. */
        const DAY_MARKET = '2026-12-30T04:41:00Z';
        const LAST_CLOSE = {
            price: 100,
            changesPercentage: 1,
            timestamp: Date.parse('2026-12-29T21:00:01Z') / 1000,
        };
        const run = async (symbol: string, now: string, runtime = rt) => {
            vi.setSystemTime(new Date(now));
            const r = (await getQuoteTool(
                { symbols: [symbol] },
                ctx,
                runtime
            )) as {
                quotes: Array<Record<string, unknown>>;
            };
            return defined(r.quotes[0], 'quote');
        };

        beforeEach(() => {
            vi.useFakeTimers({ toFake: ['Date'] });
            profile.mockResolvedValue('us-equity');
            getQuote.mockResolvedValue(LAST_CLOSE);
            dayTrade.mockResolvedValue({
                price: 102.5,
                timestampMs: Date.parse('2026-12-30T04:40:00Z'),
                source: 'fmp',
            });
        });

        afterEach(() => vi.useRealTimers());

        it('데이장에는 마지막 체결을 따로 싣고 price는 정규장 시세 그대로다', async () => {
            expect(await run('NVDA', DAY_MARKET)).toMatchObject({
                price: 100,
                dayMarket: {
                    price: 102.5,
                    tradedAt: '2026-12-30T04:40:00.000Z',
                    changePctFromLastClose: 2.5,
                },
            });
        });

        it('공급자 심볼로 조회하고, 공개 API 경로에서는 Yahoo를 쓰지 않게 한다', async () => {
            assetInfo.mockResolvedValue({
                symbol: 'BRK.B',
                name: 'Berkshire',
                fmpSymbol: 'BRK-B',
            });
            const lookupArgs = async (runtime: typeof rt) => {
                dayTrade.mockClear();
                await run('BRK.B', DAY_MARKET, runtime);
                return dayTrade.mock.calls;
            };
            const publicRuntime = { ...rt, allowUnofficialSources: false };
            expect(await lookupArgs(rt)).toEqual([
                ['BRK-B', expect.anything(), new Date(DAY_MARKET), true],
            ]);
            expect(await lookupArgs(publicRuntime)).toEqual([
                ['BRK-B', expect.anything(), new Date(DAY_MARKET), false],
            ]);
        });

        it('체결을 못 찾으면 null로 알린다', async () => {
            dayTrade.mockResolvedValue(null);
            expect((await run('NVDA', DAY_MARKET)).dayMarket).toBeNull();
        });

        it('데이장이 아니면 필드도 조회도 없다', async () => {
            // 2026-12-30 19:00 KST, 프리마켓.
            const quote = await run('NVDA', '2026-12-30T10:00:00Z');
            expect(quote).not.toHaveProperty('dayMarket');
            expect(dayTrade).not.toHaveBeenCalled();
        });

        it.each([
            ['한국 종목', 'kr-equity', '005930.KS'],
            ['코인', 'crypto', 'BTCUSD'],
            ['지수', 'us-equity', '^GSPC'],
        ])('%s에는 붙이지 않는다', async (_name, profileId, symbol) => {
            profile.mockResolvedValue(profileId);
            const quote = await run(symbol, DAY_MARKET);
            expect(quote).not.toHaveProperty('dayMarket');
            expect(dayTrade).not.toHaveBeenCalled();
        });
    });

    describe('asOf/asOfIsFetchTime (spec §3.8, B10)', () => {
        it('provider quote에 timestamp가 없으면 fetch 시각을 쓰고 asOfIsFetchTime:true를 붙인다', async () => {
            profile.mockResolvedValue('us-equity');
            getQuote.mockResolvedValue({ price: 100, changesPercentage: 0 }); // no `timestamp`
            const r = (await getQuoteTool({ symbols: ['AAPL'] }, ctx, rt)) as {
                quotes: Array<{
                    asOf: string;
                    asOfIsFetchTime?: boolean;
                }>;
            };
            expect(r.quotes[0]!.asOfIsFetchTime).toBe(true);
            expect(typeof r.quotes[0]!.asOf).toBe('string');
            expect(Number.isNaN(Date.parse(r.quotes[0]!.asOf))).toBe(false);
        });

        it('provider quote에 timestamp가 있으면 그 시각을 쓰고 asOfIsFetchTime을 붙이지 않는다', async () => {
            profile.mockResolvedValue('us-equity');
            getQuote.mockResolvedValue({
                price: 100,
                changesPercentage: 0,
                timestamp: 1_700_000_000, // Unix seconds
            });
            const r = (await getQuoteTool({ symbols: ['AAPL'] }, ctx, rt)) as {
                quotes: Array<{ asOf: string; asOfIsFetchTime?: boolean }>;
            };
            expect(r.quotes[0]!.asOf).toBe(
                new Date(1_700_000_000 * 1000).toISOString()
            );
            expect(r.quotes[0]!.asOfIsFetchTime).toBeUndefined();
        });

        /**
         * 실측 회귀 가드(2026-09-21): `SQ`가 `XYZ`로 개명된 뒤에도 FMP `quote`가
         * 2025-02-13자 마지막 시세(83.46달러)를 계속 돌려줬고, 우리는 그걸 그대로
         * "현재가"로 제시했다. 값이 정상 범위라 어떤 오류 처리에도 안 걸린다 —
         * 나이를 싣는 것만이 유일한 방어다.
         */
        it('동결된 시세(개명·폐지 티커)는 freshness.stale로 표시한다', async () => {
            profile.mockResolvedValue('us-equity');
            const frozenSeconds = Math.floor(
                Date.UTC(2025, 1, 13, 16, 8, 53) / 1000
            );
            getQuote.mockResolvedValue({
                price: 83.46,
                changesPercentage: 0.57,
                timestamp: frozenSeconds,
            });
            const r = (await getQuoteTool({ symbols: ['SQ'] }, ctx, rt)) as {
                quotes: Array<{ freshness?: { stale: boolean } }>;
            };
            expect(r.quotes[0]!.freshness?.stale).toBe(true);
        });

        it('정상 시세는 stale이 아니다', async () => {
            profile.mockResolvedValue('us-equity');
            getQuote.mockResolvedValue({
                price: 100,
                changesPercentage: 0,
                timestamp: Math.floor(Date.now() / 1000),
            });
            const r = (await getQuoteTool({ symbols: ['AAPL'] }, ctx, rt)) as {
                quotes: Array<{ freshness?: { stale: boolean } }>;
            };
            expect(r.quotes[0]!.freshness?.stale).toBe(false);
        });

        /**
         * 임계값 양쪽 경계를 **상수 자체로부터** 계산해 고정한다. 값을 리터럴로
         * 복제하면 상수를 줄여도(예: 14d → 1d) 테스트가 같이 줄어들어 아무것도
         * 못 잡는다 — 실제로 첫 버전이 그 상태였고, 7d → 1d 변이가 초록으로
         * 통과했다.
         */
        const staleFor = async (
            ageMs: number
        ): Promise<boolean | undefined> => {
            profile.mockResolvedValue('us-equity');
            getQuote.mockResolvedValue({
                price: 100,
                changesPercentage: 0,
                timestamp: Math.floor((Date.now() - ageMs) / 1000),
            });
            const r = (await getQuoteTool({ symbols: ['AAPL'] }, ctx, rt)) as {
                quotes: Array<{ freshness?: { stale: boolean } }>;
            };
            return r.quotes[0]!.freshness?.stale;
        };

        it('임계값 바로 아래는 stale이 아니다', async () => {
            await expect(
                staleFor(QUOTE_MAX_AGE_MS - MS_PER_MINUTE)
            ).resolves.toBe(false);
        });

        it('임계값 바로 위는 stale이다', async () => {
            await expect(
                staleFor(QUOTE_MAX_AGE_MS + MS_PER_MINUTE)
            ).resolves.toBe(true);
        });

        /**
         * 회귀 가드 — 2025 추석·개천절·한글날 클러스터로 KRX가 약 7일 17시간
         * 쉬었다. 임계값이 그보다 짧으면 정상 종가가 전부 stale로 찍힌다.
         */
        /**
         * 상한도 함께 고정한다. 아래 경계 테스트는 입력을 상수에서 파생하므로
         * 값을 키워도(예: 60일) 전부 초록이다 — 그러면 개명·폐지로 몇 주째 동결된
         * 시세가 정상으로 통과한다. 관측된 동결은 월 단위(SQ는 19개월)라 30일이면
         * 충분히 여유롭다.
         */
        it('임계값은 30일보다 짧게 유지한다', () => {
            expect(QUOTE_MAX_AGE_MS).toBeLessThan(30 * MS_PER_DAY);
        });

        it('KRX 최장 연휴(약 7일 17시간)는 stale로 보지 않는다', async () => {
            const krxLongestClosureMs = 7 * MS_PER_DAY + 17 * MS_PER_HOUR;
            await expect(staleFor(krxLongestClosureMs)).resolves.toBe(false);
        });
    });

    it('일부 심볼 조회가 실패해도 나머지는 정상 반환한다 (Promise.allSettled)', async () => {
        profile.mockResolvedValue('us-equity');
        getQuote.mockImplementation(async (symbol: string) => {
            if (symbol === 'BAD') throw new Error('FMP 429');
            return { symbol, price: 200, changesPercentage: -0.5 };
        });
        const r = (await getQuoteTool(
            { symbols: ['AAPL', 'BAD', 'MSFT'] },
            ctx,
            rt
        )) as {
            quotes: Array<{ symbol: string; found: boolean }>;
        };
        expect(r.quotes).toHaveLength(3);
        expect(r.quotes[0]).toMatchObject({ symbol: 'AAPL', found: true });
        expect(r.quotes[1]).toEqual({ symbol: 'BAD', found: false });
        expect(r.quotes[2]).toMatchObject({ symbol: 'MSFT', found: true });
    });
});
