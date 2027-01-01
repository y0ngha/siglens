import {
    peekBriefingCache,
    runBriefing,
    type MarketSummaryData,
    type RunBriefingResult,
} from '@y0ngha/siglens-core';
import { headers } from 'next/headers';
import type { MockedFunction } from 'vitest';
import { readHubSsrSeed, writeHubSsrSeed } from '@/shared/cache/hubSsrSeed';
import {
    KR_DASHBOARD_SCOPE,
    US_DASHBOARD_SCOPE,
} from '@/shared/config/dashboardScope';
import { slotRedis } from '@/shared/test-utils/fakeSlotRedis';
import { submitMarketBriefingAction } from '../actions/submitMarketBriefingAction';
import {
    readLatestMarketBriefing,
    writeLatestMarketBriefing,
} from '../api/latestMarketBriefing';
import { getCachedMarketSummary } from '../api/marketSummaryCache';

vi.mock('server-only', () => ({}));

vi.mock('../api/marketSummaryCache', () => ({
    getCachedMarketSummary: vi.fn(),
}));

vi.mock('@y0ngha/siglens-core', async () => ({
    ...(await vi.importActual('@y0ngha/siglens-core')),
    peekBriefingCache: vi.fn(),
    runBriefing: vi.fn(),
}));

const { mockResolveContext } = vi.hoisted(() => ({
    mockResolveContext: vi.fn(),
}));
vi.mock(
    '@/entities/market-expectations/api/resolveBriefingMarketContext',
    () => ({ resolveBriefingMarketContext: mockResolveContext })
);

// 생성 자리는 실물을 만료가 있는 가짜 Redis 위에서 돌린다.
vi.mock('@/shared/cache/redisClient', async () => {
    const { slotRedis } = await import('@/shared/test-utils/fakeSlotRedis');
    return { getRedisClient: () => slotRedis.client };
});

vi.mock('../api/latestMarketBriefing', () => ({
    readLatestMarketBriefing: vi.fn(),
    writeLatestMarketBriefing: vi.fn(),
}));

vi.mock('@/shared/cache/hubSsrSeed', () => ({
    readHubSsrSeed: vi.fn(),
    writeHubSsrSeed: vi.fn(),
}));

vi.mock('next/headers', () => ({
    headers: vi.fn().mockResolvedValue(new Headers()),
}));

const mockProvider = {} as import('@y0ngha/siglens-core').MarketDataProvider;
vi.mock('@/shared/api/market/getMarketDataProvider', () => ({
    getMarketDataProvider: vi.fn(() => mockProvider),
    // scope 인지 팩토리도 같은 모듈에 있다 — 목에서 빠지면 액션이 import 단계에서
    // 실패해 `server_error`로 조용히 떨어진다.
    marketDataProviderFor: vi.fn(() => mockProvider),
}));

const mockGetCachedMarketSummary = getCachedMarketSummary as MockedFunction<
    typeof getCachedMarketSummary
>;
const mockRunBriefing = runBriefing as MockedFunction<typeof runBriefing>;
const mockPeekBriefingCache = peekBriefingCache as MockedFunction<
    typeof peekBriefingCache
>;
const SLOT_US = 'hub-prewarm:market-briefing-cooldown:us';
/** 자리를 이미 누가 쥔 상태로 만든다. */
const holdSlot = (state: string) => slotRedis.seed(SLOT_US, state, 600);
const mockReadLatest = readLatestMarketBriefing as MockedFunction<
    typeof readLatestMarketBriefing
>;
const mockWriteLatest = writeLatestMarketBriefing as MockedFunction<
    typeof writeLatestMarketBriefing
>;
const mockReadSeed = readHubSsrSeed as MockedFunction<typeof readHubSsrSeed>;
const mockWriteSeed = writeHubSsrSeed as MockedFunction<typeof writeHubSsrSeed>;
const mockHeaders = headers as MockedFunction<typeof headers>;

const summaryData: MarketSummaryData = {
    indices: [
        {
            symbol: 'SPY',
            fmpSymbol: '^GSPC',
            displayName: 'S&P 500',
            koreanName: 'S&P 500',
            price: 5000,
            changesPercentage: 0.5,
        },
        // VIX를 픽스처에 둔다 — 없으면 context가 `volatility: null`이라
        // 쓰기·읽기 두 경로가 같은 값을 만드는지가 자명한 값에서만 고정된다.
        {
            symbol: 'VIX',
            fmpSymbol: '^VIX',
            displayName: 'VIX',
            koreanName: '공포지수',
            price: 18.3,
            changesPercentage: -2.1,
        },
    ],
    sectors: [
        {
            symbol: 'XLK',
            sectorName: 'Technology',
            koreanName: '기술',
            price: 200,
            changesPercentage: 1.2,
        },
    ],
};

const briefingResult: RunBriefingResult = {
    status: 'done',
    briefing: { summary: 'test-briefing' } as never,
    generatedAt: '2025-01-01T00:00:00Z',
};

describe('submitMarketBriefingAction 함수는', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetCachedMarketSummary.mockResolvedValue(summaryData);
        // 기본은 "캐시 miss + 슬롯 획득" — 생성 경로. 쿨다운 분기는 아래 describe에서 바꾼다.
        mockPeekBriefingCache.mockResolvedValue(null);
        slotRedis.reset();
        mockReadLatest.mockResolvedValue(null);
        mockReadSeed.mockResolvedValue(null);
        mockResolveContext.mockResolvedValue({});
    });

    describe('시장 기대 맥락', () => {
        it('peek와 run이 같은 맥락 값을 받는다', async () => {
            const option = { marketContext: { events: [] } };
            mockResolveContext.mockResolvedValue(option);
            mockRunBriefing.mockResolvedValue(briefingResult);

            await submitMarketBriefingAction('us');

            expect(mockPeekBriefingCache.mock.lastCall?.[3]).toBe(option);
            expect(mockRunBriefing.mock.lastCall?.[2]).toMatchObject({
                marketContext: option.marketContext,
            });
            expect(mockResolveContext).toHaveBeenCalledTimes(1);
        });

        it('맥락이 없으면 run 옵션에 marketContext 키를 만들지 않는다', async () => {
            mockRunBriefing.mockResolvedValue(briefingResult);

            await submitMarketBriefingAction('us');

            expect(mockRunBriefing.mock.lastCall?.[2]).not.toHaveProperty(
                'marketContext'
            );
        });
    });

    describe('일반 요청 시', () => {
        beforeEach(() => {
            mockRunBriefing.mockResolvedValue(briefingResult);
        });

        it('(Happy) runBriefing 결과를 scope와 함께 반환한다', async () => {
            const result = await submitMarketBriefingAction('us');

            expect(result).toEqual({
                briefing: briefingResult,
                scope: 'us',
            });
        });

        it('(Happy) getCachedMarketSummary와 runBriefing(summary, context)를 호출한다', async () => {
            await submitMarketBriefingAction('us');

            expect(mockGetCachedMarketSummary).toHaveBeenCalledWith(
                mockProvider,
                US_DASHBOARD_SCOPE
            );
            // context는 core 캐시 키에 접힌다 — peek 경로(peekBriefingStatic)와
            // 같은 헬퍼로 조립되지 않으면 두 키가 갈려 peek이 영원히 미스한다.
            expect(mockRunBriefing).toHaveBeenCalledWith(
                summaryData,
                {
                    marketLabel: 'US market',
                    volatility: { label: 'VIX', level: 18.3 },
                },
                { signal: undefined }
            );
        });
    });

    /** 캐시 전용(봇 스트림 요청) — 라우트가 `cacheOnly`를 넘긴다. 저장된 것이 있으면 runBriefing을 부르지 않는다. */
    describe('cacheOnly 요청 시', () => {
        const readOnly = () =>
            submitMarketBriefingAction('kr', undefined, true);

        const expectNoGeneration = () => {
            expect(mockRunBriefing).not.toHaveBeenCalled();
            expect(
                slotRedis.stateOf('hub-prewarm:market-briefing-cooldown:kr')
            ).toBeNull();
        };

        it('캐시 적중이면 그 본문을 시각 없이 돌려준다', async () => {
            const briefing = { summary: 'cached' } as never;
            mockPeekBriefingCache.mockResolvedValue(briefing);

            await expect(readOnly()).resolves.toEqual({
                briefing: { status: 'cached', briefing, generatedAt: '' },
                scope: 'kr',
            });
            expect(mockReadLatest).not.toHaveBeenCalled();
            expectNoGeneration();
        });

        it('미스면 마지막 생성본을 돌려준다', async () => {
            const latest = {
                briefing: { summary: 'latest' } as never,
                generatedAt: '2026-10-06T14:00:00Z',
            };
            mockReadLatest.mockResolvedValue(latest);

            await expect(readOnly()).resolves.toEqual({
                briefing: { status: 'cached', ...latest },
                scope: 'kr',
            });
            expectNoGeneration();
        });

        it('SSR seed만 있으면 그 본문을 돌려준다', async () => {
            const briefing = { summary: 'seed' };
            mockReadSeed.mockResolvedValue(briefing);

            await expect(readOnly()).resolves.toEqual({
                briefing: { status: 'cached', briefing, generatedAt: '' },
                scope: 'kr',
            });
            expectNoGeneration();
        });

        it('저장된 것이 하나도 없으면 일반 경로로 슬롯을 잡고 한 번 만든다', async () => {
            mockRunBriefing.mockResolvedValue(briefingResult);

            await expect(readOnly()).resolves.toEqual({
                briefing: briefingResult,
                scope: 'kr',
            });
            expect(
                slotRedis.stateOf('hub-prewarm:market-briefing-cooldown:kr')
            ).toBe('cooldown');
            expect(mockRunBriefing).toHaveBeenCalledTimes(1);
        });
    });

    // UA로 가르지 않는다 — Googlebot 렌더가 `/market`에서 브리핑 대신 차단
    // 안내문을 색인하던 회귀를 막는다(2026-09-17 운영 렌더 감사).
    describe('봇 요청 시', () => {
        beforeEach(() => {
            // `isBot`은 목하지 않는다 — 진짜 판정기에 Googlebot UA를 넘겨, 누가 UA
            // 분기를 되살리면 이 테스트가 실패하게 한다.
            mockHeaders.mockResolvedValueOnce(
                new Headers({
                    'user-agent':
                        'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
                }) as never
            );
            mockRunBriefing.mockResolvedValue(briefingResult);
        });

        it('(Happy) 사람과 같은 브리핑 결과를 반환한다', async () => {
            const result = await submitMarketBriefingAction('us');

            expect(result).toEqual({ briefing: briefingResult, scope: 'us' });
            expect(mockRunBriefing).toHaveBeenCalledTimes(1);
        });
    });

    describe('에러 발생 시', () => {
        it('(Worst) runBriefing이 throw하면 에러 결과를 반환한다', async () => {
            mockRunBriefing.mockRejectedValueOnce(new Error('briefing failed'));

            const result = await submitMarketBriefingAction('us');

            expect(result).toEqual({ ok: false, error: 'server_error' });
        });

        it('(Worst) getCachedMarketSummary throw 시 에러 결과를 반환한다', async () => {
            mockGetCachedMarketSummary.mockRejectedValueOnce(
                new Error('redis down')
            );

            const result = await submitMarketBriefingAction('us');

            expect(result).toEqual({ ok: false, error: 'server_error' });
        });
    });

    describe('scope 배선', () => {
        afterEach(() => {
            vi.restoreAllMocks();
        });

        it("'kr'이면 KR 요약으로 브리핑을 만들고 응답에 scope를 실어 준다", async () => {
            mockRunBriefing.mockResolvedValue(briefingResult);
            mockGetCachedMarketSummary.mockResolvedValue(summaryData);

            const result = await submitMarketBriefingAction('kr');

            expect(mockGetCachedMarketSummary).toHaveBeenCalledWith(
                expect.anything(),
                KR_DASHBOARD_SCOPE
            );
            // 픽스처에는 VIX가 들어 있다 — `volatilityIndexSymbol: null`인 시장이
            // 그걸 **무시하는지**가 이 단언의 요점이다. VIX가 새어 들어가면 KR
            // 캐시 키가 쓰기·읽기 사이에서 갈린다.
            expect(mockRunBriefing).toHaveBeenCalledWith(
                summaryData,
                { marketLabel: 'Korean market', volatility: null },
                { signal: undefined }
            );
            expect(result).toEqual({
                briefing: briefingResult,
                scope: 'kr',
            });
        });

        it('알 수 없는 scope는 요약을 읽지 않고 server_error를 반환한다', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            mockGetCachedMarketSummary.mockClear();

            const result = await submitMarketBriefingAction('jp');

            expect(result).toEqual({ ok: false, error: 'server_error' });
            expect(mockGetCachedMarketSummary).not.toHaveBeenCalled();
        });

        it("'crypto'는 isDashboardScopeId는 통과하지만 hasHubPage가 false라 요약을 읽지 않고 server_error를 반환한다", async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            mockGetCachedMarketSummary.mockClear();

            const result = await submitMarketBriefingAction('crypto');

            expect(result).toEqual({ ok: false, error: 'server_error' });
            expect(mockGetCachedMarketSummary).not.toHaveBeenCalled();
        });
    });
    /**
     * 생성 쿨다운(2026-10 비용 감사). core 키가 시세 해시를 담아 장중엔 요약 갱신마다
     * 갈리므로, 키 miss마다 생성하던 때는 방문자가 거의 매분 LLM을 불렀다.
     */
    describe('생성 쿨다운', () => {
        afterEach(() => {
            vi.restoreAllMocks();
        });

        const cachedResult: RunBriefingResult = {
            status: 'cached',
            briefing: { summary: 'cached-briefing' } as never,
            generatedAt: '2025-01-01T00:00:00Z',
        };
        const latest = {
            briefing: { summary: 'latest-briefing' } as never,
            generatedAt: '2025-01-01T01:00:00Z',
        };

        it('캐시 hit이면 슬롯을 잡지 않고 runBriefing의 cached 결과를 반환한다', async () => {
            mockPeekBriefingCache.mockResolvedValue(cachedResult.briefing);
            mockRunBriefing.mockResolvedValue(cachedResult);

            const result = await submitMarketBriefingAction('us');

            expect(result).toEqual({ briefing: cachedResult, scope: 'us' });
            expect(slotRedis.stateOf(SLOT_US)).toBeNull();
            expect(mockWriteLatest).not.toHaveBeenCalled();
        });

        it('캐시 hit은 생성이 아니므로 SSR seed를 다시 쓰지 않는다', async () => {
            mockPeekBriefingCache.mockResolvedValue(cachedResult.briefing);
            mockRunBriefing.mockResolvedValue(cachedResult);

            await submitMarketBriefingAction('us');

            expect(mockWriteSeed).not.toHaveBeenCalled();
        });

        it('miss + 슬롯 획득이면 생성하고 마지막 생성본과 SSR seed를 쓴다', async () => {
            mockRunBriefing.mockResolvedValue(briefingResult);

            const result = await submitMarketBriefingAction('kr');

            expect(mockRunBriefing).toHaveBeenCalledTimes(1);
            expect(result).toEqual({ briefing: briefingResult, scope: 'kr' });
            expect(mockWriteLatest).toHaveBeenCalledWith(KR_DASHBOARD_SCOPE, {
                briefing: briefingResult.briefing,
                generatedAt: briefingResult.generatedAt,
            });
            expect(mockWriteSeed).toHaveBeenCalledWith(
                'market-briefing:kr',
                briefingResult.briefing
            );
            expect(
                slotRedis.stateOf('hub-prewarm:market-briefing-cooldown:kr')
            ).toBe('cooldown');
        });

        it('miss + 슬롯을 못 잡으면 runBriefing 없이 마지막 생성본을 cached로 돌려준다', async () => {
            holdSlot('cooldown');
            mockReadLatest.mockResolvedValue(latest);

            const result = await submitMarketBriefingAction('us');

            expect(mockRunBriefing).not.toHaveBeenCalled();
            expect(mockReadLatest).toHaveBeenCalledWith(US_DASHBOARD_SCOPE);
            expect(result).toEqual({
                briefing: { status: 'cached', ...latest },
                scope: 'us',
            });
        });

        it('마지막 생성본이 없으면 SSR seed를 시각 없이(빈 generatedAt) 돌려준다', async () => {
            holdSlot('cooldown');
            mockReadSeed.mockResolvedValue({ summary: 'seed-briefing' });

            const result = await submitMarketBriefingAction('us');

            expect(mockRunBriefing).not.toHaveBeenCalled();
            expect(mockReadSeed).toHaveBeenCalledWith('market-briefing:us');
            expect(result).toEqual({
                briefing: {
                    status: 'cached',
                    briefing: { summary: 'seed-briefing' },
                    generatedAt: '',
                },
                scope: 'us',
            });
        });

        it('돌려줄 브리핑이 아예 없으면(콜드 스타트) 쿨다운만 남은 슬롯을 넘겨받아 생성한다', async () => {
            holdSlot('cooldown');
            mockRunBriefing.mockResolvedValue(briefingResult);

            const result = await submitMarketBriefingAction('us');

            expect(mockRunBriefing).toHaveBeenCalledTimes(1);
            expect(result).toEqual({ briefing: briefingResult, scope: 'us' });
            expect(mockWriteLatest).toHaveBeenCalled();
        });

        it('슬롯을 잡은 생성이 실패하면 슬롯을 대기로 바꾸고 server_error를 반환한다', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            mockRunBriefing.mockRejectedValueOnce(new Error('llm down'));

            const result = await submitMarketBriefingAction('us');

            expect(result).toEqual({ ok: false, error: 'server_error' });
            expect(slotRedis.stateOf(SLOT_US)).toBe('backoff');
            expect(mockWriteLatest).not.toHaveBeenCalled();
        });

        it('요약이 빈 결과는 실패다 — 저장하지 않고 대기로 정리한다', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            mockRunBriefing.mockResolvedValue({
                status: 'done',
                briefing: { summary: ' ' } as never,
                generatedAt: '2025-01-01T00:00:00Z',
            });

            const result = await submitMarketBriefingAction('us');

            expect(result).toEqual({ ok: false, error: 'server_error' });
            expect(slotRedis.stateOf(SLOT_US)).toBe('backoff');
            expect(mockWriteLatest).not.toHaveBeenCalled();
            expect(mockWriteSeed).not.toHaveBeenCalled();
        });

        it('캐시의 요약이 비었으면 없는 것으로 보고 슬롯을 잡아 다시 만든다', async () => {
            mockPeekBriefingCache.mockResolvedValue({ summary: '' } as never);
            mockRunBriefing.mockResolvedValue(briefingResult);

            const result = await submitMarketBriefingAction('us');

            expect(slotRedis.stateOf(SLOT_US)).toBe('cooldown');
            expect(result).toEqual({ briefing: briefingResult, scope: 'us' });
        });

        it('실패 로그에는 에러 이름만 남기고 메시지는 싣지 않는다', async () => {
            const errSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});
            mockRunBriefing.mockRejectedValueOnce(new Error('secret-detail'));

            await submitMarketBriefingAction('us');

            expect(errSpy).toHaveBeenCalledWith(
                '[submitMarketBriefingAction] failed:',
                { name: 'Error', code: undefined }
            );
        });

        it('대기 중이고 저장된 브리핑도 없으면 모델을 부르지 않고 오류다', async () => {
            holdSlot('backoff');

            await expect(submitMarketBriefingAction('us')).resolves.toEqual({
                ok: false,
                error: 'server_error',
            });
            expect(mockRunBriefing).not.toHaveBeenCalled();
        });

        it.each([
            ['일반', false],
            ['캐시 전용', true],
        ])(
            '콜드 스타트의 %s 방문이 이어져도 빈 답 뒤에는 한 번만 부른다',
            async (_label, cacheOnly) => {
                vi.spyOn(console, 'error').mockImplementation(() => {});
                mockRunBriefing.mockResolvedValue({
                    status: 'done',
                    briefing: { summary: '' } as never,
                    generatedAt: '2025-01-01T00:00:00Z',
                });

                await submitMarketBriefingAction('us', undefined, cacheOnly);
                await submitMarketBriefingAction('us', undefined, cacheOnly);

                expect(mockRunBriefing).toHaveBeenCalledTimes(1);
            }
        );

        it('쓸 수 없는 답이어도 저장된 브리핑이 있으면 그것을 주고, 실패는 한 번 기록한다', async () => {
            const errSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});
            mockRunBriefing.mockRejectedValue(new SyntaxError('bad json'));
            mockReadLatest.mockResolvedValue(latest);

            await expect(submitMarketBriefingAction('us')).resolves.toEqual({
                briefing: { status: 'cached', ...latest },
                scope: 'us',
            });
            expect(slotRedis.stateOf(SLOT_US)).toBe('backoff');
            expect(errSpy.mock.calls).toEqual([
                [
                    '[submitMarketBriefingAction] failed, serving saved briefing:',
                    { name: 'SyntaxError', code: undefined },
                ],
            ]);
        });

        it('요약이 빈 SSR seed는 저장된 것으로 치지 않는다', async () => {
            holdSlot('backoff');
            mockReadSeed.mockResolvedValue({ summary: '' });

            await expect(submitMarketBriefingAction('us')).resolves.toEqual({
                ok: false,
                error: 'server_error',
            });
        });
    });
});
