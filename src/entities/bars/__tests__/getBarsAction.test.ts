vi.mock('server-only', () => ({}));
vi.mock('@upstash/redis', () => ({
    Redis: vi.fn().mockImplementation(() => ({ get: vi.fn(), set: vi.fn() })),
}));

vi.mock('@/shared/lib/sleep', () => ({
    sleep: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@y0ngha/siglens-core', async () => ({
    ...(await vi.importActual('@y0ngha/siglens-core')),
    fetchBarsWithIndicators: vi.fn(),
    isTimeframeAllowed: vi.fn(
        (tier: string, timeframe: string) =>
            tier !== 'free' || timeframe === '1Day'
    ),
}));

vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: vi.fn(),
}));

vi.mock('@/shared/lib/byokGate', () => ({
    resolveTierOnly: vi.fn(),
}));

vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: vi.fn(() => mockMarketProvider),
}));

vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: vi.fn().mockResolvedValue('us-equity'),
}));

vi.mock('@/entities/ticker/lib/resolveMarketProfileStatic', () => ({
    resolveMarketProfileStatic: vi.fn().mockResolvedValue('us-equity'),
}));

vi.mock('@/shared/api/market/sessionSpecFor', async importOriginal => {
    const { US_EQUITY_SESSION, CRYPTO_SESSION } = await vi.importActual<
        typeof import('@y0ngha/siglens-core')
    >('@y0ngha/siglens-core');
    return {
        ...(await importOriginal<
            typeof import('@/shared/api/market/sessionSpecFor')
        >()),
        sessionSpecFor: vi.fn((profile: string) =>
            profile === 'crypto' ? CRYPTO_SESSION : US_EQUITY_SESSION
        ),
    };
});

import {
    EMPTY_SMC_RESULT,
    fetchBarsWithIndicators,
    CRYPTO_SESSION,
    US_EQUITY_SESSION,
} from '@y0ngha/siglens-core';
import type { BarsData } from '@y0ngha/siglens-core';
import type { MockedFunction } from 'vitest';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import { resolveMarketProfileStatic } from '@/entities/ticker/lib/resolveMarketProfileStatic';
import { getCachedMarketDataProvider } from '@/shared/api/market/getCachedMarketDataProvider';
import { resolveTierOnly } from '@/shared/lib/byokGate';
import { sleep } from '@/shared/lib/sleep';
import koMessages from '../../../../messages/ko.json';
import { getBarsAction } from '../actions/getBarsAction';
import { __resetBarsMemoryForTests } from '../server/barsDataCache';

delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;

/**
 * 액션은 이제 **키가 아니라 번역된 문구**를 던진다(`translateFmpError`).
 * 키 상수를 그대로 단언하면 번역 배선이 빠져도 통과한다.
 */
const FMP_UNAVAILABLE_TEXT = koMessages.shared.api.fmpUnavailable;
const FMP_BUSY_TEXT = koMessages.shared.api.fmpBusy;

const mockMarketProvider =
    {} as import('@y0ngha/siglens-core').MarketDataProvider;

const mockFetchBarsWithIndicators = fetchBarsWithIndicators as MockedFunction<
    typeof fetchBarsWithIndicators
>;
const sleepMock = sleep as MockedFunction<typeof sleep>;
const mockGetCachedMarketDataProvider =
    getCachedMarketDataProvider as MockedFunction<
        typeof getCachedMarketDataProvider
    >;
const mockResolveMarketProfileStatic =
    resolveMarketProfileStatic as MockedFunction<
        typeof resolveMarketProfileStatic
    >;
const mockResolveMarketProfile = resolveMarketProfile as MockedFunction<
    typeof resolveMarketProfile
>;
const mockGetCurrentUser = getCurrentUser as MockedFunction<
    typeof getCurrentUser
>;
const mockResolveTierOnly = resolveTierOnly as MockedFunction<
    typeof resolveTierOnly
>;

const mockBarsData: BarsData = {
    bars: [
        {
            time: 1705312200,
            open: 100,
            high: 105,
            low: 99,
            close: 103,
            volume: 1000000,
        },
    ],
    indicators: {
        macd: [],
        bollinger: [],
        dmi: [],
        stochastic: [],
        stochRsi: [],
        rsi: [],
        cci: [],
        vwap: [],
        ma: {},
        ema: {},
        volumeProfile: null,
        ichimoku: [],
        atr: [],
        obv: [],
        parabolicSar: [],
        williamsR: [],
        supertrend: [],
        mfi: [],
        keltnerChannel: [],
        cmf: [],
        donchianChannel: [],
        squeezeMomentum: [],
        macdV: [],
        connorsRsi: [],
        forceIndex: [],
        elderRay: [],
        elderImpulse: [],
        bollingerDerived: [],
        chandelierExit: [],
        yangZhang: [],
        ewmaVolatility: [],
        hurst: [],
        varianceRatio: [],
        regression: [],
        buySellVolume: [],
        smc: EMPTY_SMC_RESULT,
    },
};

describe('getBarsAction 함수는', () => {
    beforeEach(() => {
        // 파생 봉 데이터는 인스턴스 메모리에 남는다 — 케이스마다 비워야 앞 케이스의
        // 결과가 다음 케이스의 fetch를 가리지 않는다.
        __resetBarsMemoryForTests();
        mockFetchBarsWithIndicators.mockReset();
        mockGetCurrentUser.mockResolvedValue(null);
        mockResolveTierOnly.mockResolvedValue('free');
        sleepMock.mockClear();
        vi.spyOn(Math, 'random').mockReturnValue(0);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });
    describe('정상 응답일 때', () => {
        // 반환 객체는 더 이상 캐시가 준 참조가 아니다 — 직렬화 경계에서
        // `roundIndicators`가 지표를 새 객체로 다시 만든다(페이로드 -34%).
        // 값은 동등해야 하므로 `toStrictEqual`로 검증한다.
        it('fetchBarsWithIndicators에 올바른 인자를 전달하고 동등한 결과를 반환한다', async () => {
            mockFetchBarsWithIndicators.mockResolvedValueOnce(mockBarsData);

            const result = await getBarsAction('AAPL', '1Day');

            expect(mockFetchBarsWithIndicators).toHaveBeenCalledWith(
                mockMarketProvider,
                'AAPL',
                '1Day',
                undefined
            );
            expect(result).toStrictEqual({
                ...mockBarsData,
                earlySessionEnd: null,
            });
        });

        it('분봉이 마감 전에 끝난다는 판정을 봉과 함께 내려보낸다', async () => {
            // 2024-01-08~11의 미국 30분봉 네 세션이 15:30에 끝난다(마감 16:00).
            const bars = [8, 9, 10, 11].flatMap(day =>
                Array.from({ length: 12 }, (_, i) => ({
                    ...mockBarsData.bars[0],
                    time: Date.UTC(2024, 0, day, 14, 30 + i * 30) / 1000,
                }))
            );
            mockFetchBarsWithIndicators.mockResolvedValueOnce({
                ...mockBarsData,
                bars,
            });
            mockGetCurrentUser.mockResolvedValueOnce({
                id: 'member-1',
            } as never);
            mockResolveTierOnly.mockResolvedValueOnce('member');

            const result = await getBarsAction('TSLA', '30Min');

            expect(result.earlySessionEnd).toMatchObject({
                lastBarEndTime: '15:30',
                closeTime: '16:00',
                sessions: 4,
            });
        });

        it('지표 실수를 유효숫자 6자리로 줄여 내려보낸다 (bars는 그대로)', async () => {
            mockFetchBarsWithIndicators.mockResolvedValueOnce({
                ...mockBarsData,
                indicators: {
                    ...mockBarsData.indicators,
                    rsi: [78.09897109260167, null],
                },
            });

            const result = await getBarsAction('AAPL', '1Day');

            expect(result.indicators.rsi).toEqual([78.099, null]);
            expect(result.bars).toStrictEqual(mockBarsData.bars);
        });

        /**
         * 5년 일봉은 서버 전용이다. 이 액션은 브라우저로 나가는 경계라 그 필드를 떼야
         * 한다 — 그대로 두면 차트·공포탐욕 탭 응답이 약 2.5배가 된다.
         */
        it('공포·탐욕용 5년 일봉(fearGreedBars)은 클라이언트로 보내지 않는다', async () => {
            mockFetchBarsWithIndicators.mockResolvedValueOnce({
                ...mockBarsData,
                fearGreedBars: [...mockBarsData.bars, ...mockBarsData.bars],
            });

            const result = await getBarsAction('AAPL', '1Day');

            expect('fearGreedBars' in result).toBe(false);
            expect(result.bars).toStrictEqual(mockBarsData.bars);
        });

        it('member는 분봉도 올바르게 위임한다', async () => {
            mockFetchBarsWithIndicators.mockResolvedValueOnce(mockBarsData);
            mockGetCurrentUser.mockResolvedValueOnce({
                id: 'member-1',
            } as never);
            mockResolveTierOnly.mockResolvedValueOnce('member');

            await getBarsAction('TSLA', '5Min');

            expect(mockFetchBarsWithIndicators).toHaveBeenCalledWith(
                mockMarketProvider,
                'TSLA',
                '5Min',
                undefined
            );
        });

        it('free는 서버 액션으로 직접 요청한 분봉을 거부한다', async () => {
            await expect(getBarsAction('TSLA', '5Min')).rejects.toThrow(
                'Timeframe 5Min is not available for free tier.'
            );
            expect(mockFetchBarsWithIndicators).not.toHaveBeenCalled();
        });

        it('member는 주봉(1Week)도 그대로 위임한다', async () => {
            mockFetchBarsWithIndicators.mockResolvedValueOnce(mockBarsData);
            mockGetCurrentUser.mockResolvedValueOnce({
                id: 'member-1',
            } as never);
            mockResolveTierOnly.mockResolvedValueOnce('member');

            await getBarsAction('AAPL', '1Week');

            expect(mockFetchBarsWithIndicators).toHaveBeenCalledWith(
                mockMarketProvider,
                'AAPL',
                '1Week',
                undefined
            );
        });

        it('free는 서버 액션으로 직접 요청한 주봉(1Week)을 거부한다', async () => {
            await expect(getBarsAction('AAPL', '1Week')).rejects.toThrow(
                'Timeframe 1Week is not available for free tier.'
            );
            expect(mockFetchBarsWithIndicators).not.toHaveBeenCalled();
        });

        it('siglens TIMEFRAMES 밖의 값(2Week)은 등급 오류가 아니라 Invalid timeframe으로 거부한다', async () => {
            await expect(
                getBarsAction('AAPL', '2Week' as never)
            ).rejects.toThrow('Invalid timeframe: 2Week');
            expect(mockFetchBarsWithIndicators).not.toHaveBeenCalled();
        });

        it('tier resolution fails closed to free for intraday requests', async () => {
            mockGetCurrentUser.mockRejectedValueOnce(new Error('auth down'));

            await expect(getBarsAction('TSLA', '5Min')).rejects.toThrow(
                'Timeframe 5Min is not available for free tier.'
            );
            expect(mockFetchBarsWithIndicators).not.toHaveBeenCalled();
        });

        it('fmpSymbol이 주어지면 fetchBarsWithIndicators에 그대로 전달한다', async () => {
            mockFetchBarsWithIndicators.mockResolvedValueOnce(mockBarsData);

            await getBarsAction('SPX', '1Day', '^SPX');

            expect(mockFetchBarsWithIndicators).toHaveBeenCalledWith(
                mockMarketProvider,
                'SPX',
                '1Day',
                '^SPX'
            );
        });

        it('Phase 3 프로 보조지표 12개 필드를 그대로 반환한다', async () => {
            mockFetchBarsWithIndicators.mockResolvedValueOnce(mockBarsData);

            const result = await getBarsAction('AAPL', '1Day');

            expect(result.indicators).toMatchObject({
                macdV: expect.any(Array),
                connorsRsi: expect.any(Array),
                forceIndex: expect.any(Array),
                elderRay: expect.any(Array),
                elderImpulse: expect.any(Array),
                bollingerDerived: expect.any(Array),
                chandelierExit: expect.any(Array),
                yangZhang: expect.any(Array),
                ewmaVolatility: expect.any(Array),
                hurst: expect.any(Array),
                varianceRatio: expect.any(Array),
                regression: expect.any(Array),
            });
        });
    });

    describe('crypto symbol — session spec routing', () => {
        it('캐시된 resolveMarketProfileStatic으로 프로필을 해석한다 — 캐시 없는 조회를 부르지 않는다', async () => {
            mockFetchBarsWithIndicators.mockResolvedValueOnce(mockBarsData);

            await getBarsAction('AAPL', '1Day');

            expect(mockResolveMarketProfileStatic).toHaveBeenCalledWith('AAPL');
            expect(mockResolveMarketProfile).not.toHaveBeenCalled();
        });

        it('resolveMarketProfileStatic가 "crypto"이면 getCachedMarketDataProvider를 CRYPTO_SESSION으로 호출한다', async () => {
            mockResolveMarketProfileStatic.mockResolvedValueOnce('crypto');
            mockFetchBarsWithIndicators.mockResolvedValueOnce(mockBarsData);

            await getBarsAction('BTCUSD', '1Day');

            expect(mockGetCachedMarketDataProvider).toHaveBeenCalledWith(
                CRYPTO_SESSION
            );
        });

        it('resolveMarketProfileStatic가 "us-equity"이면 getCachedMarketDataProvider를 US_EQUITY_SESSION으로 호출한다', async () => {
            mockResolveMarketProfileStatic.mockResolvedValueOnce('us-equity');
            mockFetchBarsWithIndicators.mockResolvedValueOnce(mockBarsData);

            await getBarsAction('AAPL', '1Day');

            expect(mockGetCachedMarketDataProvider).toHaveBeenCalledWith(
                US_EQUITY_SESSION
            );
        });
    });

    describe('fetchBarsWithIndicators가 에러를 던질 때', () => {
        it('에러를 전파한다', async () => {
            mockFetchBarsWithIndicators.mockRejectedValueOnce(
                new Error('Fetch failed')
            );

            await expect(getBarsAction('AAPL', '1Day')).rejects.toThrow(
                'Fetch failed'
            );
            expect(mockFetchBarsWithIndicators).toHaveBeenCalledTimes(1);
            expect(sleepMock).not.toHaveBeenCalled();
        });

        it('FMP 402는 사용자 안내 문구로 변환해 전파하되 원본 에러를 cause로 보존한다', async () => {
            mockFetchBarsWithIndicators.mockRejectedValueOnce(
                new Error('FMP API error: 402 Payment Required')
            );

            const err = await getBarsAction('AAPL', '1Day').catch(
                (e: unknown) => e
            );

            expect(err).toBeInstanceOf(Error);
            expect((err as Error).message).toBe(FMP_UNAVAILABLE_TEXT);
            // 사용자에겐 친화 문구를 보이되, 원본 FMP 에러는 진단용으로 cause에 남긴다.
            expect((err as Error).cause).toBeInstanceOf(Error);
            expect(((err as Error).cause as Error).message).toBe(
                'FMP API error: 402 Payment Required'
            );
            expect(mockFetchBarsWithIndicators).toHaveBeenCalledTimes(1);
            expect(sleepMock).not.toHaveBeenCalled();
        });

        it('FMP 일시 오류(429)는 사용자 문구로 변환해 전파한다', async () => {
            mockFetchBarsWithIndicators.mockRejectedValueOnce(
                new Error('FMP API error: 429 Too Many Requests')
            );

            await expect(getBarsAction('AAPL', '1Day')).rejects.toThrow(
                FMP_BUSY_TEXT
            );
            expect(mockFetchBarsWithIndicators).toHaveBeenCalledTimes(1);
            expect(sleepMock).not.toHaveBeenCalled();
        });
    });
});
