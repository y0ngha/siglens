vi.mock('next/cache', () => ({
    unstable_cache: (
        fn: (
            summary: MarketSummaryData
        ) => Promise<MarketBriefingResponse | null>,
        _keys: unknown,
        opts: unknown
    ) => {
        (globalThis as Record<string, unknown>).__lastUnstableCacheOpts = opts;
        return fn;
    },
}));

const { mockPeekBriefingCache, mockReadHubSsrSeed, mockMarkSsrMiss } =
    vi.hoisted(() => ({
        mockPeekBriefingCache: vi.fn(),
        mockReadHubSsrSeed: vi.fn(),
        mockMarkSsrMiss: vi.fn(),
    }));

vi.mock('@/shared/cache/ssrMissMarker', () => ({
    markSsrMiss: mockMarkSsrMiss,
}));

vi.mock('@/shared/cache/hubSsrSeed', () => ({
    readHubSsrSeed: mockReadHubSsrSeed,
}));

const { mockResolveContext } = vi.hoisted(() => ({
    mockResolveContext: vi.fn(),
}));

vi.mock(
    '@/entities/market-expectations/api/resolveBriefingMarketContext',
    () => ({ resolveBriefingMarketContext: mockResolveContext })
);

vi.mock('@y0ngha/siglens-core', async () => ({
    ...(await vi.importActual('@y0ngha/siglens-core')),
    peekBriefingCache: mockPeekBriefingCache,
}));

import type {
    MarketBriefingResponse,
    MarketSummaryData,
} from '@y0ngha/siglens-core';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
    KR_DASHBOARD_SCOPE,
    US_DASHBOARD_SCOPE,
} from '@/shared/config/dashboardScope';
import { SECONDS_PER_HOUR } from '@/shared/config/time';
import {
    marketBriefingSeedSurface,
    peekBriefingStatic,
} from '../api/briefingStaticCache';

const sampleSummary: MarketSummaryData = {
    indices: [],
    sectors: [],
};

const sampleBriefing: MarketBriefingResponse = {
    summary: 'Markets are looking positive',
    dominantThemes: [],
    sectorAnalysis: {
        leadingSectors: [],
        laggingSectors: [],
        performanceDescription: '',
    },
    volatilityAnalysis: { vixLevel: 15, description: 'calm' },
    riskSentiment: '',
};

describe('peekBriefingStatic', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        delete (globalThis as Record<string, unknown>).__lastUnstableCacheOpts;
        mockReadHubSsrSeed.mockResolvedValue(null);
        mockResolveContext.mockResolvedValue({});
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('(Happy) peekBriefingCache를 summary와 함께 호출하고 결과를 반환한다', async () => {
        mockPeekBriefingCache.mockResolvedValue(sampleBriefing);

        const result = await peekBriefingStatic(
            sampleSummary,
            '2026-06-04T10',
            US_DASHBOARD_SCOPE
        );

        expect(result).toBe(sampleBriefing);
        expect(mockPeekBriefingCache).toHaveBeenCalledWith(
            sampleSummary,
            {
                marketLabel: 'US market',
                // 요약에 VIX 시세가 없으므로 변동성은 없는 것으로 넘어간다 —
                // 프롬프트에 없는 숫자를 요구하지 않기 위해서다.
                volatility: null,
            },
            undefined,
            {}
        );
    });

    /**
     * context는 core `hashBriefingInput`에 접혀 들어간다. 쓰기 경로와 다르게
     * 조립되면 peek이 아무도 쓴 적 없는 키를 읽어 **영원히 미스**한다 — 화면은
     * 정상이고 로그도 조용해서 LLM 호출량으로만 드러난다.
     */
    it('(Happy) 시장마다 다른 context를 넘긴다', async () => {
        mockPeekBriefingCache.mockResolvedValue(null);

        await peekBriefingStatic(
            { indices: [], sectors: [] },
            '2026-06-04T10',
            KR_DASHBOARD_SCOPE
        );

        expect(mockPeekBriefingCache).toHaveBeenCalledWith(
            expect.anything(),
            {
                marketLabel: 'Korean market',
                volatility: null,
            },
            undefined,
            {}
        );
    });

    it('(Happy) 요약에 변동성 지수 시세가 있으면 값으로 실어 보낸다', async () => {
        mockPeekBriefingCache.mockResolvedValue(null);

        await peekBriefingStatic(
            {
                indices: [
                    {
                        symbol: 'VIX',
                        fmpSymbol: '^VIX',
                        displayName: 'VIX',
                        koreanName: '공포지수',
                        price: 18.3,
                        changesPercentage: -2.1,
                    },
                ],
                sectors: [],
            },
            '2026-06-04T10',
            US_DASHBOARD_SCOPE
        );

        expect(mockPeekBriefingCache).toHaveBeenCalledWith(
            expect.anything(),
            {
                marketLabel: 'US market',
                volatility: { label: 'VIX', level: 18.3 },
            },
            undefined,
            {}
        );
    });

    it('(Happy) 시장 기대 맥락이 있으면 쓰기 경로가 받는 것과 같은 값을 peek 옵션으로 넘긴다', async () => {
        const option = { marketContext: { events: [] } };
        mockResolveContext.mockResolvedValue(option);
        mockPeekBriefingCache.mockResolvedValue(null);

        await peekBriefingStatic(
            sampleSummary,
            '2026-06-04T10',
            US_DASHBOARD_SCOPE
        );

        expect(mockPeekBriefingCache.mock.lastCall?.[3]).toBe(option);
    });

    it('(Happy) unstable_cache opts: revalidate=3600, tags=[market:briefing:us]', async () => {
        mockPeekBriefingCache.mockResolvedValue(sampleBriefing);

        await peekBriefingStatic(
            sampleSummary,
            '2026-06-04T10',
            US_DASHBOARD_SCOPE
        );

        expect(
            (globalThis as Record<string, unknown>).__lastUnstableCacheOpts
        ).toEqual({
            revalidate: SECONDS_PER_HOUR,
            tags: ['market:briefing:us'],
        });
    });

    it('(Worst) briefing 미존재(캐시 miss + seed 없음) 시 null을 그대로 반환한다', async () => {
        mockPeekBriefingCache.mockResolvedValue(null);

        const result = await peekBriefingStatic(
            sampleSummary,
            '2026-06-04T10',
            US_DASHBOARD_SCOPE
        );

        expect(result).toBeNull();
        // null은 캐시하지 않고 SSR miss로 표시한다 — 허브 프리웜이 값을 확인하면 턴다.
        expect(mockMarkSsrMiss).toHaveBeenCalledWith('market:briefing:us');
    });

    /**
     * core 캐시 키는 **시세에서 파생**된다. 시세가 갱신되면 프리웜이 쓴 값을 같은 키로
     * 다시 읽지 못한다(2026-09-18 실측: 생성 15분 뒤 miss). 그 공백에서 페이지가
     * 플레이스홀더로 남지 않도록 프리웜이 따로 보관한 seed로 물러난다.
     */
    it('(Happy) core peek이 miss면 scope별 SSR seed로 물러난다', async () => {
        mockPeekBriefingCache.mockResolvedValue(null);
        mockReadHubSsrSeed.mockResolvedValue(sampleBriefing);

        const result = await peekBriefingStatic(
            sampleSummary,
            '2026-06-04T10',
            KR_DASHBOARD_SCOPE
        );

        expect(result).toBe(sampleBriefing);
        // scope를 안 섞어야 한다 — 미국 브리핑이 한국 페이지에 나가는 사고가 이 레포에 있었다.
        expect(mockReadHubSsrSeed).toHaveBeenCalledWith(
            marketBriefingSeedSurface(KR_DASHBOARD_SCOPE)
        );
    });

    it('(Worst) 캐시의 요약이 비었으면 없는 것으로 보고 seed로 물러난다', async () => {
        mockPeekBriefingCache.mockResolvedValue({
            ...sampleBriefing,
            summary: '',
        });
        mockReadHubSsrSeed.mockResolvedValue(sampleBriefing);

        await expect(
            peekBriefingStatic(
                sampleSummary,
                '2026-06-04T10',
                US_DASHBOARD_SCOPE
            )
        ).resolves.toBe(sampleBriefing);
    });

    it('(Worst) seed의 요약도 비었으면 null이고 SSR miss를 표시한다', async () => {
        mockPeekBriefingCache.mockResolvedValue(null);
        mockReadHubSsrSeed.mockResolvedValue({
            ...sampleBriefing,
            summary: '',
        });

        await expect(
            peekBriefingStatic(
                sampleSummary,
                '2026-06-04T10',
                US_DASHBOARD_SCOPE
            )
        ).resolves.toBeNull();
        expect(mockMarkSsrMiss).toHaveBeenCalledWith('market:briefing:us');
    });

    it('(Happy) core peek이 hit면 seed를 읽지 않는다', async () => {
        mockPeekBriefingCache.mockResolvedValue(sampleBriefing);

        const result = await peekBriefingStatic(
            sampleSummary,
            '2026-06-04T10',
            US_DASHBOARD_SCOPE
        );

        expect(result).toBe(sampleBriefing);
        expect(mockReadHubSsrSeed).not.toHaveBeenCalled();
    });

    it('(Worst) peekBriefingCache가 throw하면 null로 degrade하고 로그·SSR miss 표시를 남긴다', async () => {
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});
        mockPeekBriefingCache.mockRejectedValue(new Error('redis error'));

        const result = await peekBriefingStatic(
            sampleSummary,
            '2026-06-04T10',
            US_DASHBOARD_SCOPE
        );

        expect(result).toBeNull();
        expect(errorSpy).toHaveBeenCalledWith(
            '[cacheNonNull] unexpected cache error:',
            expect.any(Error)
        );
        expect(mockMarkSsrMiss).toHaveBeenCalledWith('market:briefing:us');
    });

    it('(Happy) 값이 있으면 SSR miss를 표시하지 않는다', async () => {
        mockPeekBriefingCache.mockResolvedValue(sampleBriefing);

        await peekBriefingStatic(
            sampleSummary,
            '2026-06-04T10',
            US_DASHBOARD_SCOPE
        );

        expect(mockMarkSsrMiss).not.toHaveBeenCalled();
    });

    it('(Happy) 서로 다른 dateHour는 독립적으로 호출된다', async () => {
        mockPeekBriefingCache.mockResolvedValue(sampleBriefing);

        await peekBriefingStatic(
            sampleSummary,
            '2026-06-04T10',
            US_DASHBOARD_SCOPE
        );
        await peekBriefingStatic(
            sampleSummary,
            '2026-06-04T11',
            US_DASHBOARD_SCOPE
        );

        expect(mockPeekBriefingCache).toHaveBeenCalledTimes(2);
    });
});
