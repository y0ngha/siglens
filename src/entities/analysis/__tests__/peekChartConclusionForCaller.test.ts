const {
    mockPeek,
    mockRunAnalysis,
    mockResolveTier,
    mockIsE2E,
    mockMarketContext,
    mockUnstableCache,
    mockDecideMeter,
    mockRewritePlain,
} = vi.hoisted(() => ({
    mockPeek: vi.fn(),
    mockRunAnalysis: vi.fn(),
    mockResolveTier: vi.fn(),
    mockIsE2E: vi.fn(() => false),
    mockMarketContext: vi.fn(),
    // 심볼별 데이터 캐시 항목을 만드는 읽기(`getAssetInfoStatic` 등)가 끼어들면 여기서 잡힌다.
    mockUnstableCache: vi.fn(
        () => () => Promise.reject(new Error('unstable_cache reader called'))
    ),
    mockDecideMeter: vi.fn(),
    mockRewritePlain: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ unstable_cache: mockUnstableCache }));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    peekAnalysisCache: mockPeek,
    runAnalysis: mockRunAnalysis,
}));
vi.mock('@/entities/auth/server/resolveCallerTier', () => ({
    resolveCallerTier: mockResolveTier,
}));
vi.mock('@/shared/api/e2eEnv', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/api/e2eEnv')>()),
    isE2E: mockIsE2E,
}));
// 시장 기대 맥락은 실제 `resolvePeekMarketOptions`를 거친다(스위치는 켜고, 맥락 계산만 고정).
vi.mock('@/shared/api/analysisMarketContextEnabled', () => ({
    isAnalysisMarketContextEnabled: () => true,
}));
vi.mock(
    '@/entities/market-expectations/api/resolveAnalysisMarketContext',
    () => ({ resolveAnalysisMarketContext: mockMarketContext })
);
vi.mock('@/entities/analysis/server/meteredReveal', () => ({
    decideMeteredReveal: mockDecideMeter,
}));
vi.mock('@/entities/analysis-plain/api', () => ({
    rewriteToPlainLanguage: mockRewritePlain,
}));

import { DEEPSEEK_V4_1_FLASH_MODEL } from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { benchmarkFor } from '@/shared/config/marketProfile/benchmark';
import {
    CHART_CONCLUSION_PEEK_TIMEOUT_MS,
    peekChartConclusionForCaller,
} from '../server/peekChartConclusionForCaller';

const MARKET_CONTEXT = { events: [] };

/** 저항선을 일부러 먼 값부터 둔다 — core 묶음(`clusterKeyLevels`)을 거쳐야 가까운 값(105)이 첫째가 된다. */
function hit(
    over: Record<string, unknown> = {},
    lockedInfoDepth: readonly string[] = []
) {
    return {
        result: {
            trend: 'bullish',
            keyLevels: {
                support: [{ price: 95, reason: 's' }],
                resistance: [
                    { price: 110, reason: 'far' },
                    { price: 105, reason: 'near' },
                ],
            },
            dataAsOf: { barTime: 1_700_000_000, close: 100 },
            ...over,
        },
        lockedInfoDepth,
    };
}

const VALID = {
    symbol: 'aapl',
    locale: 'ko',
    marketProfile: 'us-equity',
    instrumentKind: 'stock',
};

/** 엿보기 호출에서 tier 인자(여섯째)만 뽑는다. */
function peekedTiers(): unknown[] {
    return mockPeek.mock.calls.map(call => call[5]);
}

describe('peekChartConclusionForCaller', () => {
    beforeEach(() => {
        mockPeek.mockReset();
        mockResolveTier.mockReset();
        mockResolveTier.mockResolvedValue('free');
        mockIsE2E.mockReturnValue(false);
        mockMarketContext.mockReset();
        mockMarketContext.mockResolvedValue(undefined);
        mockUnstableCache.mockClear();
        mockRunAnalysis.mockReset();
        mockDecideMeter.mockReset();
        mockRewritePlain.mockReset();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('차트 탭 SSR 시드와 같은 키로 읽는다 — 기본 봉 주기·기본 모델·깊은 생각 끔·버킷 없음·로케일·비교 지수', async () => {
        mockPeek.mockResolvedValue(hit());

        await peekChartConclusionForCaller({ ...VALID, locale: 'ja' });

        expect(mockPeek).toHaveBeenCalledWith(
            'AAPL',
            '1Day',
            undefined,
            DEEPSEEK_V4_1_FLASH_MODEL,
            false,
            'free',
            undefined,
            undefined,
            'ja',
            {
                benchmarkSymbol: benchmarkFor('us-equity', 'AAPL')?.symbol,
                instrumentKind: 'stock',
            }
        );
    });

    it('페이지가 정한 상품 종류를 캐시 키 입력으로 넘기고, 페이지가 모르면(null) 넘기지 않는다', async () => {
        mockPeek.mockResolvedValue(hit());

        await peekChartConclusionForCaller({
            ...VALID,
            symbol: 'SOXL',
            instrumentKind: 'leveraged_etf',
        });
        await peekChartConclusionForCaller({ ...VALID, instrumentKind: null });

        expect(
            mockPeek.mock.calls.map(call => [call[0], call[9].instrumentKind])
        ).toEqual([
            ['SOXL', 'leveraged_etf'],
            ['AAPL', undefined],
        ]);
    });

    it('모르는 상품 종류면 읽지 않고 null이다', async () => {
        await expect(
            peekChartConclusionForCaller({ ...VALID, instrumentKind: 'fund' })
        ).resolves.toBeNull();
        expect(mockPeek).not.toHaveBeenCalled();
    });

    it('한국 종목은 그 시장의 비교 지수, 코인은 비교 지수 없이 읽는다', async () => {
        mockPeek.mockResolvedValue(null);

        await peekChartConclusionForCaller({
            symbol: '035720.KQ',
            locale: 'ko',
            marketProfile: 'kr-equity',
            instrumentKind: null,
        });
        await peekChartConclusionForCaller({
            symbol: 'BTCUSD',
            locale: 'ko',
            marketProfile: 'crypto',
            instrumentKind: null,
        });

        const options = mockPeek.mock.calls.map(call => call[9]);
        expect(options).toEqual([
            { benchmarkSymbol: benchmarkFor('kr-equity', '035720.KQ')?.symbol },
            { benchmarkSymbol: undefined },
        ]);
    });

    it('시장 기대 맥락은 페이지가 준 프로필로 만들고, 심볼별 데이터 캐시(unstable_cache)를 읽지 않는다', async () => {
        mockMarketContext.mockResolvedValue(MARKET_CONTEXT);
        mockPeek.mockResolvedValue(hit());

        await expect(
            peekChartConclusionForCaller(VALID)
        ).resolves.not.toBeNull();

        expect(mockMarketContext).toHaveBeenCalledWith({
            assetClass: 'equity',
            symbol: 'AAPL',
        });
        expect(mockPeek.mock.calls.map(call => call[9])).toEqual([
            {
                benchmarkSymbol: 'SPY',
                instrumentKind: 'stock',
                marketContext: MARKET_CONTEXT,
                assetClass: 'equity',
            },
        ]);
        expect(mockUnstableCache).not.toHaveBeenCalled();
    });

    it('읽기 전용이다 — 생성·미터·평이화를 부르지 않는다', async () => {
        mockPeek.mockResolvedValue(null);
        mockResolveTier.mockResolvedValue('member');

        await expect(peekChartConclusionForCaller(VALID)).resolves.toBeNull();

        expect(mockRunAnalysis).not.toHaveBeenCalled();
        expect(mockDecideMeter).not.toHaveBeenCalled();
        expect(mockRewritePlain).not.toHaveBeenCalled();
    });

    it('비회원은 free 키 한 번만 읽는다', async () => {
        mockPeek.mockResolvedValue(null);

        await expect(peekChartConclusionForCaller(VALID)).resolves.toBeNull();

        expect(peekedTiers()).toEqual(['free']);
    });

    it('회원은 자기 등급 키를 읽고, 있으면 free 키를 읽지 않는다', async () => {
        mockResolveTier.mockResolvedValue('member');
        mockPeek.mockResolvedValue(hit());

        await expect(peekChartConclusionForCaller(VALID)).resolves.toEqual({
            trend: 'bullish',
            support: 95,
            resistance: 105,
        });

        expect(peekedTiers()).toEqual(['member']);
    });

    it('회원 키가 비면 free 키를 읽고, 그 항목은 free 깊이로 가려진 가격 없이 판정만 준다', async () => {
        mockResolveTier.mockResolvedValue('member');
        mockPeek
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(
                hit({ keyLevels: null }, ['partial_detail', 'entry'])
            );

        await expect(peekChartConclusionForCaller(VALID)).resolves.toEqual({
            trend: 'bullish',
            support: null,
            resistance: null,
        });

        expect(peekedTiers()).toEqual(['member', 'free']);
    });

    it('레벨이 가려진 등급(partial_detail)이면 레벨이 와도 가격을 싣지 않는다', async () => {
        mockPeek.mockResolvedValue(hit({}, ['partial_detail']));

        await expect(peekChartConclusionForCaller(VALID)).resolves.toEqual({
            trend: 'bullish',
            support: null,
            resistance: null,
        });
    });

    it('분석 시점 종가(dataAsOf)가 없는 옛 항목은 판정만 준다', async () => {
        mockPeek.mockResolvedValue(hit({ dataAsOf: undefined }));

        await expect(peekChartConclusionForCaller(VALID)).resolves.toEqual({
            trend: 'bullish',
            support: null,
            resistance: null,
        });
    });

    it('알 수 없는 추세 값은 null이다', async () => {
        mockPeek.mockResolvedValue(hit({ trend: null }));

        const peek = await peekChartConclusionForCaller(VALID);

        expect(peek?.trend).toBeNull();
    });

    it.each(['bullish', 'bearish', 'neutral'] as const)(
        '캐시 항목의 추세 %s는 그대로 돌려준다',
        async trend => {
            mockPeek.mockResolvedValue(hit({ trend }));

            const peek = await peekChartConclusionForCaller(VALID);

            expect(peek?.trend).toBe(trend);
        }
    );

    it('캐시 항목의 추세가 세 값(강세·약세·보합) 밖의 문자열이면 그대로 넘기지 않고 null이다', async () => {
        mockPeek.mockResolvedValue(hit({ trend: 'sideways' }));

        const peek = await peekChartConclusionForCaller(VALID);

        expect(peek).toEqual({ trend: null, support: 95, resistance: 105 });
    });

    it('미스는 오류 로그 없이 null이다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        mockPeek.mockResolvedValue(null);

        const peek = await peekChartConclusionForCaller(VALID);

        const calls = error.mock.calls.length;
        error.mockRestore();
        expect(peek).toBeNull();
        expect(calls).toBe(0);
    });

    it('상한 길이(16자) 심볼은 읽는다', async () => {
        mockPeek.mockResolvedValue(null);
        const symbol = 'A'.repeat(16);

        await peekChartConclusionForCaller({ ...VALID, symbol });

        expect(mockPeek.mock.calls.map(call => call[0])).toEqual([symbol]);
    });

    it.each([
        ['심볼이 문자열이 아니다', { ...VALID, symbol: null }],
        ['심볼이 너무 길다', { ...VALID, symbol: 'A'.repeat(17) }],
        ['심볼 형식이 아니다', { ...VALID, symbol: '../etc' }],
        ['로케일이 아니다', { ...VALID, locale: 'xx' }],
        ['알 수 없는 프로필이다', { ...VALID, marketProfile: 'moon' }],
        [
            '한국 종목 형식인데 한국 프로필이 아니다',
            { ...VALID, symbol: '005930.KS' },
        ],
        [
            '한국 종목 형식이 아닌데 한국 프로필이다',
            { ...VALID, marketProfile: 'kr-equity' },
        ],
    ])('%s면 읽지 않고 null이다', async (_case, input) => {
        await expect(peekChartConclusionForCaller(input)).resolves.toBeNull();
        expect(mockPeek).not.toHaveBeenCalled();
        expect(mockResolveTier).not.toHaveBeenCalled();
    });

    it('E2E에서는 읽지 않는다(캐시 저장소가 없다)', async () => {
        mockIsE2E.mockReturnValue(true);

        await expect(peekChartConclusionForCaller(VALID)).resolves.toBeNull();

        expect(mockPeek).not.toHaveBeenCalled();
    });

    it('읽기가 실패하면 던지지 않고 null이며 로그를 남긴다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        mockPeek.mockRejectedValue(new Error('redis down'));

        await expect(peekChartConclusionForCaller(VALID)).resolves.toBeNull();

        const tags = error.mock.calls.map(([tag]) => tag);
        expect(tags).toContain(
            '[peekChartConclusionForCaller] degraded to null'
        );
        error.mockRestore();
    });

    it('시간 안에 끝나지 않으면 null이고 경고를 남긴다', async () => {
        vi.useFakeTimers();
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        mockPeek.mockReturnValue(new Promise(() => {}));

        const pending = peekChartConclusionForCaller(VALID);
        await vi.advanceTimersByTimeAsync(CHART_CONCLUSION_PEEK_TIMEOUT_MS);

        await expect(pending).resolves.toBeNull();
        const messages = warn.mock.calls.map(([message]) => message);
        warn.mockRestore();
        expect(messages).toContain(
            '[peekChartConclusionForCaller] timed out, degraded to null'
        );
    });
});
