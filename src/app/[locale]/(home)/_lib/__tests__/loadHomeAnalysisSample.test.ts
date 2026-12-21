vi.mock('server-only', () => ({}));

const peek = vi.hoisted(() => vi.fn());
vi.mock('@/entities/analysis/server/peekAnalysisStaticCache', () => ({
    peekAnalysisStatic: peek,
}));

const offline = vi.hoisted(() => ({ value: false }));
vi.mock('@/shared/api/offlineBuild', () => ({
    isOfflineBuild: () => offline.value,
}));

import {
    DEEPSEEK_V4_1_FLASH_MODEL,
    type AnalysisResponse,
    type FilteredAnalysisResult,
} from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadHomeAnalysisSample } from '@/app/[locale]/(home)/_lib/loadHomeAnalysisSample';
import { buildFallbackAnalysis } from '@/entities/analysis/lib/fallbackAnalysis';
import { DEFAULT_TIMEFRAME } from '@/shared/config/market';

const ANALYZED_AT = '2026-12-19T21:30:00.000Z';

function cached(
    overrides: Partial<AnalysisResponse> = {}
): FilteredAnalysisResult {
    return {
        result: {
            ...buildFallbackAnalysis(
                '**종합 진단**: 오름세가 이어지고 있어요. 다음 문장이에요.'
            ),
            trend: 'bullish',
            analyzedAt: ANALYZED_AT,
            ...overrides,
        },
        lockedInfoDepth: ['entry', 'stoploss', 'target', 'partial_detail'],
    };
}

/** 심볼별 peek 결과를 정한다. 없는 심볼은 캐시 미스(`null`). */
function peekReturns(
    bySymbol: Readonly<Record<string, FilteredAnalysisResult | Error>>
): void {
    peek.mockImplementation(async (symbol: string) => {
        const value = bySymbol[symbol];
        if (value instanceof Error) throw value;
        return value ?? null;
    });
}

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    offline.value = false;
    peek.mockReset();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
    warn.mockRestore();
});

describe('loadHomeAnalysisSample', () => {
    it('미국 인기 종목 모두 캐시가 없으면 null이다(블록을 그리지 않는다)', async () => {
        peekReturns({});

        expect(await loadHomeAnalysisSample('ko')).toBeNull();
        expect(peek.mock.calls.map(([symbol]) => symbol)).toEqual([
            'AAPL',
            'MSFT',
            'NVDA',
        ]);
    });

    it('차트 탭과 같은 키(기본 시간대, 기본 모델, 요청 로케일, SPY 비교 지수)로 읽는다', async () => {
        peekReturns({});

        await loadHomeAnalysisSample('en');

        const call = peek.mock.calls.find(([symbol]) => symbol === 'MSFT');
        expect(call).toEqual([
            'MSFT',
            DEFAULT_TIMEFRAME,
            undefined,
            DEEPSEEK_V4_1_FLASH_MODEL,
            'en',
            'SPY',
        ]);
    });

    it('순서대로 보고 캐시가 있는 첫 종목을 고른다', async () => {
        peekReturns({ MSFT: cached(), NVDA: cached({ trend: 'bearish' }) });

        const sample = await loadHomeAnalysisSample('ko');

        expect(sample?.symbol).toBe('MSFT');
        expect(sample?.model.trend).toBe('bullish');
        expect(sample?.analyzedAt).toBe(ANALYZED_AT);
    });

    it('추세를 알 수 없는 항목은 건너뛴다', async () => {
        peekReturns({
            AAPL: cached({ trend: 'sideways' as AnalysisResponse['trend'] }),
            MSFT: cached({ trend: 'neutral' }),
        });

        const sample = await loadHomeAnalysisSample('ko');

        expect(sample?.symbol).toBe('MSFT');
        expect(sample?.model.trend).toBe('neutral');
    });

    it('한 종목 읽기가 던져도 다음 종목으로 넘어가고 던지지 않는다', async () => {
        peekReturns({ AAPL: new Error('redis down'), MSFT: cached() });

        const sample = await loadHomeAnalysisSample('ko');

        expect(sample?.symbol).toBe('MSFT');
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('요약은 마크다운 기호를 걷어 낸 첫 문장 하나다', async () => {
        peekReturns({ AAPL: cached() });

        const sample = await loadHomeAnalysisSample('ko');

        expect(sample?.summary).toBe('종합 진단: 오름세가 이어지고 있어요.');
    });

    it('요약이 비었으면 null이다', async () => {
        peekReturns({ AAPL: cached({ summary: '' }) });

        expect((await loadHomeAnalysisSample('ko'))?.summary).toBeNull();
    });

    it('분석에 가격대와 손절이 있어도 표시 모델에는 싣지 않는다', async () => {
        peekReturns({
            AAPL: {
                ...cached({
                    keyLevels: {
                        support: [{ price: 180, reason: '지지' }],
                        resistance: [{ price: 230, reason: '저항' }],
                    },
                    actionRecommendation: {
                        positionAnalysis: '',
                        entry: '',
                        exit: '',
                        riskReward: '',
                        entryRecommendation: 'wait',
                        stopLoss: 192,
                    },
                }),
                lockedInfoDepth: [],
            },
        });

        const sample = await loadHomeAnalysisSample('ko');

        expect(sample?.model).toEqual({
            trend: 'bullish',
            resistance: { kind: 'none' },
            support: { kind: 'none' },
            invalidation: null,
            isPlanVoid: false,
        });
    });

    it('오프라인 빌드는 읽지 않고 null이다', async () => {
        offline.value = true;

        expect(await loadHomeAnalysisSample('ko')).toBeNull();
        expect(peek).not.toHaveBeenCalled();
    });
});
