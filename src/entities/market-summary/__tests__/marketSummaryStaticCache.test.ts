vi.mock('server-only', () => ({}));

vi.mock('next/cache', () => ({
    unstable_cache: (
        fn: () => Promise<MarketSummaryData>,
        keys: unknown,
        opts: unknown
    ) => {
        (globalThis as Record<string, unknown>).__lastUnstableCacheKeys = keys;
        (globalThis as Record<string, unknown>).__lastUnstableCacheOpts = opts;
        return fn;
    },
}));

vi.mock('../api/marketSummaryCache', () => ({
    getCachedMarketSummary: vi.fn(),
    getCachedProviderSummary: vi.fn(),
    marketSummaryConfigFingerprint: vi.fn(() => 'abcdef012345'),
}));

vi.mock('@/shared/api/market/getMarketDataProvider', () => ({
    getMarketDataProvider: vi.fn(() => ({})),
    // scope 인지 팩토리도 같은 모듈에 있다 — 목에서 빠지면 액션이 import 단계에서
    // 실패해 `server_error`로 조용히 떨어진다.
    marketDataProviderFor: vi.fn(() => ({})),
    scopeUsesFmp: (scope: string) => scope !== 'kr',
}));

import type { MarketSummaryData } from '@y0ngha/siglens-core';
import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { marketDataProviderFor } from '@/shared/api/market/getMarketDataProvider';
import {
    KR_DASHBOARD_SCOPE,
    US_DASHBOARD_SCOPE,
} from '@/shared/config/dashboardScope';
import { SECONDS_PER_HOUR } from '@/shared/config/time';
import {
    getCachedMarketSummary,
    getCachedProviderSummary,
} from '../api/marketSummaryCache';
import {
    getMarketSummaryStatic,
    getProviderSummaryStatic,
    marketSummaryCacheTag,
} from '../api/marketSummaryStaticCache';

const mockGetCachedMarketSummary = vi.mocked(getCachedMarketSummary);

const sampleSummary: MarketSummaryData = {
    indices: [
        {
            symbol: 'SPY',
            fmpSymbol: '^GSPC',
            displayName: 'S&P 500',
            koreanName: 'S&P 500',
            price: 5000,
            changesPercentage: 0.5,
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

describe('marketSummaryCacheTag', () => {
    describe('시장 scope가 주어지면', () => {
        it('market:summary:<scopeId> 태그를 만든다', () => {
            expect(marketSummaryCacheTag(US_DASHBOARD_SCOPE)).toBe(
                'market:summary:us'
            );
            expect(marketSummaryCacheTag(KR_DASHBOARD_SCOPE)).toBe(
                'market:summary:kr'
            );
        });
    });
});

describe('getMarketSummaryStatic', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        delete (globalThis as Record<string, unknown>).__lastUnstableCacheKeys;
        delete (globalThis as Record<string, unknown>).__lastUnstableCacheOpts;
    });

    it('(Happy) getCachedMarketSummary를 호출하고 결과를 반환한다', async () => {
        mockGetCachedMarketSummary.mockResolvedValue(sampleSummary);

        const result = await getMarketSummaryStatic(US_DASHBOARD_SCOPE);

        expect(result).toBe(sampleSummary);
        expect(mockGetCachedMarketSummary).toHaveBeenCalledTimes(1);
    });

    it('(Happy) unstable_cache opts: revalidate=3600, tags=[market:summary:us]', async () => {
        mockGetCachedMarketSummary.mockResolvedValue(sampleSummary);

        await getMarketSummaryStatic(US_DASHBOARD_SCOPE);

        expect(
            (globalThis as Record<string, unknown>).__lastUnstableCacheOpts
        ).toEqual({
            revalidate: SECONDS_PER_HOUR,
            tags: ['market:summary:us'],
        });
    });

    it('(Happy) static cache key에 dashboard 설정 fingerprint를 포함한다', async () => {
        mockGetCachedMarketSummary.mockResolvedValue(sampleSummary);

        await getMarketSummaryStatic(US_DASHBOARD_SCOPE);

        expect(
            (globalThis as Record<string, unknown>).__lastUnstableCacheKeys
        ).toEqual([
            'market-summary-static',
            // scope id가 키에 들어가야 미국·한국이 같은 엔트리를 공유하지 않는다.
            'us',
            expect.stringMatching(/^[a-f0-9]{12}$/),
        ]);
    });

    /**
     * 두 시장이 캐시 키나 태그를 공유하면 `/market/kr`이 미국 지수를 그리고도
     * 아무 신호가 나지 않는다 — 렌더는 정상이고 숫자도 맞아 보인다.
     */
    it('(Happy) kr scope는 미국과 다른 캐시 키·태그를 쓴다', async () => {
        mockGetCachedMarketSummary.mockResolvedValue(sampleSummary);

        await getMarketSummaryStatic(KR_DASHBOARD_SCOPE);

        expect(
            (globalThis as Record<string, unknown>).__lastUnstableCacheKeys
        ).toEqual([
            'market-summary-static',
            'kr',
            expect.stringMatching(/^[a-f0-9]{12}$/),
        ]);
        expect(
            (globalThis as Record<string, unknown>).__lastUnstableCacheOpts
        ).toEqual({
            revalidate: SECONDS_PER_HOUR,
            tags: ['market:summary:kr'],
        });
    });

    it('(Happy) scope에 맞는 provider와 scope를 아래층 캐시에 넘긴다', async () => {
        mockGetCachedMarketSummary.mockResolvedValue(sampleSummary);

        await getMarketSummaryStatic(KR_DASHBOARD_SCOPE);

        // provider 팩토리에 scope id가 그대로 흘러야 KRX가 yahoo로 간다.
        expect(vi.mocked(marketDataProviderFor)).toHaveBeenCalledWith('kr');
        expect(mockGetCachedMarketSummary).toHaveBeenCalledWith(
            expect.anything(),
            KR_DASHBOARD_SCOPE
        );
    });

    // 0-가격 번들이 Data Cache(1h)에 굳으면 빌드 degrade 후 60초 재생성도 같은 값을 읽는다.
    it('(Worst) 빌드 중 FMP를 쓸 수 없으면 결과를 캐시하지 않도록 던진다', async () => {
        vi.stubEnv('NEXT_PHASE', 'phase-production-build');
        vi.stubEnv('FMP_AT_BUILD', 'off');
        mockGetCachedMarketSummary.mockResolvedValue(sampleSummary);

        await expect(
            getMarketSummaryStatic(US_DASHBOARD_SCOPE)
        ).rejects.toThrow('[build-fmp]');
        vi.unstubAllEnvs();
    });

    // KRX는 yahoo라 FMP 상태와 무관하다 — 빌드 중 FMP가 꺼져도 정상 값을 캐시·반환해야 한다.
    it('(Edge) 빌드 중 FMP를 쓸 수 없어도 kr scope는 결과를 그대로 반환한다', async () => {
        vi.stubEnv('NEXT_PHASE', 'phase-production-build');
        vi.stubEnv('FMP_AT_BUILD', 'off');
        mockGetCachedMarketSummary.mockResolvedValue(sampleSummary);

        await expect(getMarketSummaryStatic(KR_DASHBOARD_SCOPE)).resolves.toBe(
            sampleSummary
        );
        vi.unstubAllEnvs();
    });

    const zeroSummary: MarketSummaryData = {
        indices: sampleSummary.indices.map(q => ({ ...q, price: 0 })),
        sectors: sampleSummary.sectors.map(q => ({ ...q, price: 0 })),
    };

    // yahoo 429는 provider가 null로 접어 전 행이 0-가격이 된다 — 1h Data Cache에 굳으면 안 된다.
    it('(Worst) kr scope의 전 quote가 0이면 시장 태그가 붙은 에러로 던져 캐시하지 않는다', async () => {
        mockGetCachedMarketSummary.mockResolvedValue(zeroSummary);

        await expect(
            getMarketSummaryStatic(KR_DASHBOARD_SCOPE)
        ).rejects.toThrow('[market:kr] summary quotes all missing');
    });

    it('(Edge) kr scope의 일부 quote만 0이면 던지지 않는다(종목 하나의 결측)', async () => {
        const partial: MarketSummaryData = {
            indices: sampleSummary.indices,
            sectors: zeroSummary.sectors,
        };
        mockGetCachedMarketSummary.mockResolvedValue(partial);

        await expect(getMarketSummaryStatic(KR_DASHBOARD_SCOPE)).resolves.toBe(
            partial
        );
    });

    it('(Edge) 행이 아예 없는 빈 번들은 장애 판정으로 던지지 않는다', async () => {
        const empty: MarketSummaryData = { indices: [], sectors: [] };
        mockGetCachedMarketSummary.mockResolvedValue(empty);

        await expect(getMarketSummaryStatic(KR_DASHBOARD_SCOPE)).resolves.toBe(
            empty
        );
    });

    describe('시장 태그 로그와 provider 판정', () => {
        const indexMissing: MarketSummaryData = {
            indices: zeroSummary.indices,
            sectors: sampleSummary.sectors,
        };
        const sectorMissing: MarketSummaryData = {
            indices: sampleSummary.indices,
            sectors: zeroSummary.sectors,
        };
        const errorSpy = vi.spyOn(console, 'error');

        beforeEach(() => {
            errorSpy.mockReset();
            errorSpy.mockImplementation(() => {});
        });

        afterAll(() => {
            errorSpy.mockRestore();
        });

        describe('kr scope의 지수 행이 0일 때', () => {
            it('실제 조회 한 번당 시장 태그 로그를 한 줄 남긴다', async () => {
                mockGetCachedMarketSummary.mockResolvedValue(indexMissing);

                await getMarketSummaryStatic(KR_DASHBOARD_SCOPE);

                expect(errorSpy).toHaveBeenCalledTimes(1);
                expect(errorSpy).toHaveBeenCalledWith(
                    '[market:kr] summary index quotes missing:',
                    'SPY'
                );
            });
        });

        describe('kr scope의 섹터 ETF만 0일 때', () => {
            it('일상 결측이라 로그를 남기지 않는다', async () => {
                mockGetCachedMarketSummary.mockResolvedValue(sectorMissing);

                await getMarketSummaryStatic(KR_DASHBOARD_SCOPE);

                expect(errorSpy).not.toHaveBeenCalled();
            });
        });

        describe('us scope(FMP)일 때', () => {
            it('전 행이 0이어도 던지지 않고 로그도 없다', async () => {
                mockGetCachedMarketSummary.mockResolvedValue(zeroSummary);

                await expect(
                    getMarketSummaryStatic(US_DASHBOARD_SCOPE)
                ).resolves.toBe(zeroSummary);
                expect(errorSpy).not.toHaveBeenCalled();
            });

            it('지수만 0이어도 [market:] 로그가 없다', async () => {
                mockGetCachedMarketSummary.mockResolvedValue(indexMissing);

                await getMarketSummaryStatic(US_DASHBOARD_SCOPE);

                expect(errorSpy).not.toHaveBeenCalled();
            });
        });
    });

    it('(Worst) getCachedMarketSummary가 throw하면 에러가 전파된다', async () => {
        mockGetCachedMarketSummary.mockRejectedValue(new Error('fetch failed'));

        await expect(
            getMarketSummaryStatic(US_DASHBOARD_SCOPE)
        ).rejects.toThrow('fetch failed');
    });
});

describe('getProviderSummaryStatic', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('덮기 전 요약을 확정한 요약과 다른 캐시 키로 읽는다', async () => {
        vi.mocked(getCachedProviderSummary).mockResolvedValue(sampleSummary);

        await expect(
            getProviderSummaryStatic(KR_DASHBOARD_SCOPE)
        ).resolves.toBe(sampleSummary);

        expect(mockGetCachedMarketSummary).not.toHaveBeenCalled();
        expect(
            (globalThis as Record<string, unknown>).__lastUnstableCacheKeys
        ).toEqual([
            'market-summary-static',
            'kr',
            expect.stringMatching(/^[a-f0-9]{12}$/),
            'provider',
        ]);
    });
});
