vi.mock('server-only', () => ({}));

// 분석은 core `peekAnalysisCache`(Redis 읽기만)로 읽는다. 새 분석을 만드는 진입점(`runAnalysis`)이 불리지 않는지도 본다.
const peek = vi.hoisted(() => vi.fn());
const generation = vi.hoisted(() => ({ runAnalysis: vi.fn() }));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    peekAnalysisCache: peek,
    runAnalysis: generation.runAnalysis,
}));

const resolveCallerTier = vi.hoisted(() => vi.fn());
vi.mock('@/entities/auth/server/resolveCallerTier', () => ({
    resolveCallerTier,
}));

const readName = vi.hoisted(() => vi.fn());
vi.mock('@/entities/ticker/server/assetInfoPersistence', () => ({
    readFromDatabase: readName,
}));

const cryptoMembership = vi.hoisted(() => vi.fn());
vi.mock('@/entities/ticker/server/fmpCryptoMembership', () => ({
    fmpCryptoMembership: cryptoMembership,
}));

// 시장 기대 맥락은 진짜 `resolvePeekMarketOptions`를 거친다 — 시장을 넘기지 않으면 그 안에서 프로필 캐시
// (`getAssetInfoStatic`, `unstable_cache`)를 읽게 되므로, 아래 `unstable_cache` 단언이 그것까지 잡는다.
const MARKET_CONTEXT = vi.hoisted(() => ({ marker: 'market-context' }));
vi.mock('@/shared/api/analysisMarketContextEnabled', () => ({
    isAnalysisMarketContextEnabled: () => true,
}));
vi.mock(
    '@/entities/market-expectations/api/resolveAnalysisMarketContext',
    () => ({ resolveAnalysisMarketContext: vi.fn(async () => MARKET_CONTEXT) })
);

// 심볼마다 Next 캐시 항목을 만드는 읽기는 하나도 불리면 안 된다.
const cachedReaders = vi.hoisted(() => ({
    unstableCache: vi.fn(),
    peekAnalysisStatic: vi.fn(),
    isCryptoSymbolStatic: vi.fn(),
    getAssetInfoStatic: vi.fn(),
    getPeekMarketContextStatic: vi.fn(),
}));
vi.mock('next/cache', async importOriginal => ({
    ...(await importOriginal<typeof import('next/cache')>()),
    unstable_cache: cachedReaders.unstableCache,
}));
vi.mock('@/entities/analysis/server/peekAnalysisStaticCache', () => ({
    peekAnalysisStatic: cachedReaders.peekAnalysisStatic,
}));
vi.mock('@/entities/ticker/server/isCryptoSymbolStatic', () => ({
    isCryptoSymbolStatic: cachedReaders.isCryptoSymbolStatic,
}));
vi.mock('@/entities/ticker/server/getAssetInfoStatic', () => ({
    getAssetInfoStatic: cachedReaders.getAssetInfoStatic,
}));
vi.mock(
    '@/entities/market-expectations/api/getPeekMarketContextStatic',
    () => ({
        getPeekMarketContextStatic: cachedReaders.getPeekMarketContextStatic,
    })
);

import {
    DEEPSEEK_V4_1_FLASH_MODEL,
    type FilteredAnalysisResult,
    type Trend,
} from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { peekCachedTrendsAction } from '@/entities/analysis/actions/peekCachedTrendsAction';
import { buildFallbackAnalysis } from '@/entities/analysis/lib/fallbackAnalysis';
import { DEFAULT_TIMEFRAME } from '@/shared/config/market';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import {
    HOME_WATCHLIST_DESKTOP_COUNT,
    HOME_WATCHLIST_MOBILE_COUNT,
} from '@/shared/config/watchlist';

function hit(trend: Trend): FilteredAnalysisResult {
    return {
        result: { ...buildFallbackAnalysis(''), trend },
        lockedInfoDepth: [],
    };
}

/** 가격대가 없는(가려진) 결과. */
const trendOnly = (trend: Trend) => ({
    trend,
    support: null,
    resistance: null,
});

/** 심볼별 peek 결과. 없는 심볼은 캐시 미스. */
function peekReturns(
    bySymbol: Readonly<Record<string, FilteredAnalysisResult | Error>>
): void {
    peek.mockImplementation(async (symbol: string) => {
        const value = bySymbol[symbol];
        if (value instanceof Error) throw value;
        return value ?? null;
    });
}

const peekedSymbols = (): string[] =>
    peek.mock.calls.map(([symbol]) => String(symbol));

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    peek.mockReset();
    resolveCallerTier.mockReset().mockResolvedValue('free');
    cryptoMembership.mockReset().mockResolvedValue(null);
    readName.mockReset().mockResolvedValue(null);
    generation.runAnalysis.mockReset();
    for (const reader of Object.values(cachedReaders)) reader.mockReset();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
    warn.mockRestore();
    vi.useRealTimers();
});

describe('peekCachedTrendsAction', () => {
    it('캐시가 있는 종목만 추세를 돌려주고 없는 종목은 뺀다', async () => {
        peekReturns({ AAPL: hit('bullish'), MSFT: hit('bearish') });

        expect(
            await peekCachedTrendsAction(['AAPL', 'MSFT', 'NVDA'], 'ko')
        ).toEqual({ AAPL: trendOnly('bullish'), MSFT: trendOnly('bearish') });
    });

    it('차트 탭과 같은 키 입력(기본 시간대, 기본 모델, 추론 끔, 무료 등급, 보유 구간 없음, 요청 로케일, 비교 지수, 시장 맥락)으로 읽는다', async () => {
        peekReturns({});

        await peekCachedTrendsAction(['AAPL'], 'en');

        expect(peek).toHaveBeenCalledWith(
            'AAPL',
            DEFAULT_TIMEFRAME,
            undefined,
            DEEPSEEK_V4_1_FLASH_MODEL,
            false,
            'free',
            undefined,
            undefined,
            'en',
            {
                benchmarkSymbol: 'SPY',
                marketContext: MARKET_CONTEXT,
                assetClass: getDescriptor('us-equity').assetClass,
            }
        );
    });

    it('시장마다 그 시장의 비교 지수로 읽는다(한국 KOSPI, KOSDAQ, 크립토는 FMP 전체 목록에 있으면 지수 없음)', async () => {
        peekReturns({});
        cryptoMembership.mockImplementation(async (symbol: string) =>
            symbol === 'BTCUSD' ? { name: 'Bitcoin USD' } : null
        );

        await peekCachedTrendsAction(
            ['005930.KS', '035720.KQ', 'BTCUSD'],
            'ko'
        );

        const optionsOf = (symbol: string) =>
            peek.mock.calls.find(([s]) => s === symbol)?.[9];
        expect(optionsOf('005930.KS')?.benchmarkSymbol).toBe('KS11');
        expect(optionsOf('035720.KQ')?.benchmarkSymbol).toBe('KQ11');
        expect(optionsOf('BTCUSD')?.benchmarkSymbol).toBeUndefined();
        expect(optionsOf('BTCUSD')?.assetClass).toBe(
            getDescriptor('crypto').assetClass
        );
    });

    it('저장된 이름으로 정한 상품 종류를 캐시 키 입력으로 넘긴다', async () => {
        peekReturns({});
        cryptoMembership.mockImplementation(async (symbol: string) =>
            symbol === 'BTCUSD' ? { symbol } : null
        );
        readName.mockImplementation(async (symbol: string) =>
            symbol === 'SOXL'
                ? {
                      symbol,
                      name: 'Direxion Daily Semiconductor Bull 3X Shares',
                  }
                : null
        );

        await peekCachedTrendsAction(['SOXL', 'BTCUSD', 'ZZZT'], 'ko');

        const kinds = peek.mock.calls.map(call => [
            call[0],
            call[9].instrumentKind,
        ]);
        expect(Object.fromEntries(kinds)).toEqual({
            SOXL: 'leveraged_etf',
            BTCUSD: 'crypto',
            ZZZT: undefined,
        });
    });

    it('심볼마다 Next 캐시 항목을 만드는 읽기(unstable_cache와 그 래퍼)를 부르지 않는다', async () => {
        peekReturns({ AAPL: hit('bullish') });

        await peekCachedTrendsAction(['AAPL', 'BTCUSD', '005930.KS'], 'ko');

        expect(peek).toHaveBeenCalledTimes(3);
        for (const [name, reader] of Object.entries(cachedReaders)) {
            expect(reader, name).not.toHaveBeenCalled();
        }
    });

    it('카드 최대 행 수까지만 읽는다', async () => {
        peekReturns({});
        const max = Math.max(
            HOME_WATCHLIST_DESKTOP_COUNT,
            HOME_WATCHLIST_MOBILE_COUNT
        );
        const symbols = [
            'AAPL',
            'MSFT',
            'NVDA',
            'TSLA',
            'AMZN',
            'META',
            'GOOGL',
        ];

        await peekCachedTrendsAction(symbols, 'ko');

        expect(peekedSymbols()).toEqual(symbols.slice(0, max));
    });

    it('종목 형상이 아닌 값은 버리고, 대문자로 겹침 없이 읽는다', async () => {
        peekReturns({});

        await peekCachedTrendsAction(
            ['aapl', 'AAPL', '../etc', 42, '', 'msft'] as unknown as string[],
            'ko'
        );

        expect(peekedSymbols()).toEqual(['AAPL', 'MSFT']);
    });

    it('목록이 배열이 아니면 아무것도 읽지 않고 빈 결과다', async () => {
        expect(
            await peekCachedTrendsAction('AAPL' as unknown as string[], 'ko')
        ).toEqual({});
        expect(peek).not.toHaveBeenCalled();
    });

    it('목록이 배열이 아니어도 예외 경로(오류 로그)를 타지 않고 조용히 빈 결과다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        try {
            await peekCachedTrendsAction('AAPL' as unknown as string[], 'ko');
            expect(error).not.toHaveBeenCalled();
        } finally {
            error.mockRestore();
        }
    });

    it('알 수 없는 로케일은 기본 로케일로 읽는다', async () => {
        peekReturns({});

        await peekCachedTrendsAction(['AAPL'], 'xx');

        expect(peek.mock.calls.find(([s]) => s === 'AAPL')?.[8]).toBe('ko');
    });

    it('추세 값이 알 수 없는 문자열이면 그 종목을 뺀다', async () => {
        peekReturns({ AAPL: hit('sideways' as Trend), MSFT: hit('neutral') });

        expect(await peekCachedTrendsAction(['AAPL', 'MSFT'], 'ko')).toEqual({
            MSFT: trendOnly('neutral'),
        });
    });

    it('한 종목 읽기가 던져도 다른 종목은 돌려주고 액션은 던지지 않는다', async () => {
        peekReturns({ AAPL: new Error('redis down'), MSFT: hit('bullish') });

        expect(await peekCachedTrendsAction(['AAPL', 'MSFT'], 'ko')).toEqual({
            MSFT: trendOnly('bullish'),
        });
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('시간 안에 끝나지 않은 종목은 흐름을 비운다', async () => {
        vi.useFakeTimers();
        peek.mockImplementation(async (symbol: string) =>
            symbol === 'AAPL' ? new Promise(() => {}) : hit('bearish')
        );

        const pending = peekCachedTrendsAction(['AAPL', 'MSFT'], 'ko');
        await vi.advanceTimersByTimeAsync(2_000);

        expect(await pending).toEqual({ MSFT: trendOnly('bearish') });
    });

    it('새 분석을 만들지 않는다(캐시 읽기만 한다)', async () => {
        peekReturns({});

        await peekCachedTrendsAction(['AAPL', 'MSFT'], 'ko');

        expect(generation.runAnalysis).not.toHaveBeenCalled();
    });

    it('회원은 자기 등급 키를 먼저 읽고 없으면 비회원 키로 내려간다', async () => {
        resolveCallerTier.mockResolvedValue('member');
        peek.mockImplementation(async (...args: unknown[]) =>
            args[5] === 'free' ? hit('bullish') : null
        );

        expect(await peekCachedTrendsAction(['AAPL'], 'ko')).toEqual({
            AAPL: trendOnly('bullish'),
        });
        expect(peek.mock.calls.map(args => args[5])).toEqual([
            'member',
            'free',
        ]);
    });
});
