const h = vi.hoisted(() => ({ findLatestShareable: vi.fn() }));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
}));
vi.mock('@/entities/analysis/analysisHistoryRepository', () => ({
    DrizzleAnalysisHistoryRepository: class {
        findLatestShareable = h.findLatestShareable;
    },
}));

import {
    buildRevealedTierConfig,
    type AnalysisResponse,
} from '@y0ngha/siglens-core';
import { normalizeAnalysisResponse } from '@/entities/analysis/lib/normalizeAnalysisResponse';
import { findPastAnalysis } from '@/entities/analysis/server/findPastAnalysis';
import { SNAPSHOT_MAX_AGE_MS } from '@/entities/seo-snapshot/model';

const RESULT = normalizeAnalysisResponse({
    summary: '요약',
    trend: 'bullish',
    keyLevels: {
        support: [{ price: 180, reason: 'r' }],
        resistance: [{ price: 200, reason: 'r' }],
    },
} as unknown as AnalysisResponse);

describe('findPastAnalysis', () => {
    beforeEach(() => {
        h.findLatestShareable.mockReset();
        h.findLatestShareable.mockResolvedValue(
            new Map([['AAPL', { symbol: 'AAPL', result: RESULT }]])
        );
    });

    it('7일 안의 그 로케일 일봉 분석을 대문자 심볼로 찾는다', async () => {
        const before = Date.now();
        await findPastAnalysis({ symbol: 'aapl', locale: 'en', tier: 'free' });
        expect(h.findLatestShareable).toHaveBeenCalledWith({
            symbols: ['AAPL'],
            timeframe: '1Day',
            tab: 'technical',
            locale: 'en',
            throwOnError: true,
            notBefore: expect.toSatisfy(
                (date: Date) => date.getTime() >= before - SNAPSHOT_MAX_AGE_MS
            ),
        });
    });

    it('무료 등급이면 가격대를 가리고, 오늘의 무료 공개면 연다', async () => {
        const base = { symbol: 'AAPL', locale: 'ko', tier: 'free' } as const;
        const masked = await findPastAnalysis(base);
        expect(masked?.lockedInfoDepth).toContain('partial_detail');
        expect(JSON.stringify(masked?.result.keyLevels ?? null)).not.toContain(
            '180'
        );

        const revealed = await findPastAnalysis({
            ...base,
            tierConfig: buildRevealedTierConfig('free'),
        });
        expect(JSON.stringify(revealed?.result.keyLevels)).toContain('180');
    });

    it('행이 없으면 null이다', async () => {
        h.findLatestShareable.mockResolvedValue(new Map());
        expect(
            await findPastAnalysis({
                symbol: 'AAPL',
                locale: 'ko',
                tier: 'free',
            })
        ).toBeNull();
    });
});
