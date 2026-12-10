import { afterEach, describe, it, expect, vi } from 'vitest';
import {
    e2eCachedTechnical,
    e2eGeneratedTechnical,
    e2eCachedOverall,
    e2eCachedFundamental,
    e2eCachedNews,
    e2eCachedOptions,
    e2eCachedFinancials,
    e2eForcedOptionsError,
    e2eForcedFinancialsError,
} from '@/shared/api/e2eAnalysisStub';
import { FakeMarketProvider } from '@/shared/api/market/FakeMarketProvider';

describe('e2eCached* fixture getters', () => {
    it('e2eCachedTechnical applies the free response filter by default', () => {
        const result = e2eCachedTechnical();
        expect(result.status).toBe('cached');
        if (result.status !== 'cached') throw new Error('unreachable');
        expect(result.result.summary).toContain('E2E 고정 분석 결과');
        expect(result.result.trend).toBe('neutral');
        expect(result.lockedInfoDepth).toContain('partial_detail');
        expect(result.result).toHaveProperty('riskLevel', null);
    });

    it('e2eCachedTechnical preserves full detail for member', () => {
        const result = e2eCachedTechnical('member');
        expect(result.status).toBe('cached');
        if (result.status !== 'cached') throw new Error('unreachable');
        expect(result.lockedInfoDepth).toEqual([]);
        expect(result.result).toHaveProperty('riskLevel');
    });

    it('e2eGeneratedTechnical returns the done shape a real force re-analysis returns', () => {
        const result = e2eGeneratedTechnical();
        expect(result.status).toBe('done');
        if (result.status !== 'done') throw new Error('unreachable');
        expect(result.result.summary).toContain('E2E 고정 분석 결과');
        expect(result.lockedInfoDepth).toContain('partial_detail');
        // 필터 전 원본은 필터와 무관하게 전 필드를 갖는다(운영 `done`과 같은 계약).
        expect(result.unfilteredResult.riskLevel).not.toBeNull();
    });

    it('e2eCachedOverall returns a cached overall result', () => {
        const result = e2eCachedOverall();
        expect(result.status).toBe('cached');
        expect(result.result.headlineKo).toContain('E2E 고정 분석 결과');
    });

    it('e2eCachedFundamental returns a cached fundamental result', () => {
        const result = e2eCachedFundamental();
        expect(result.status).toBe('cached');
        if (result.status !== 'cached') throw new Error('unreachable');
        // fundamental FundamentalAnalysisResponse anchor fields.
        expect(result.result.overallConclusionKo).toContain(
            'E2E 고정 분석 결과'
        );
        expect(result.result.overallSentiment).toBe('neutral');
    });

    it('e2eCachedNews returns a cached news result', () => {
        const result = e2eCachedNews();
        expect(result.status).toBe('cached');
        if (result.status !== 'cached') throw new Error('unreachable');
        // news NewsAnalysisResponse anchor fields.
        expect(result.result.currentDriverKo).toContain('E2E 고정 분석 결과');
        expect(result.result.overallSentiment).toBe('neutral');
    });

    it('e2eCachedOptions returns a cached options result', () => {
        const result = e2eCachedOptions();
        expect(result.status).toBe('cached');
        if (result.status !== 'cached') throw new Error('unreachable');
        // options OptionsAnalysisResponse anchor field.
        expect(result.result.summary).toContain('E2E 고정 분석 결과');
    });

    it('e2eCachedFinancials returns a cached financials result', () => {
        const result = e2eCachedFinancials();
        expect(result.status).toBe('cached');
        if (result.status !== 'cached') throw new Error('unreachable');
        // financials FinancialsAnalysisResponse anchor fields.
        expect(result.result.overallConclusionKo).toContain(
            'E2E 고정 분석 결과'
        );
        expect(result.result.overallSentiment).toBe('neutral');
        // 4 axis assessments: growth, quality, solvency, cash
        expect(result.result.axisAssessments).toHaveLength(4);
        const axes = result.result.axisAssessments.map(a => a.axis);
        expect(axes).toContain('growth');
        expect(axes).toContain('quality');
        expect(axes).toContain('solvency');
        expect(axes).toContain('cash');
    });

    it('returns a deterministic free response across calls', () => {
        const a = e2eCachedTechnical();
        const b = e2eCachedTechnical();
        if (a.status !== 'cached' || b.status !== 'cached') {
            throw new Error('unreachable: stub always returns cached');
        }
        expect(a).toEqual(b);
    });
});

// 회귀: 봉 픽스처만 실행 시점 기준으로 옮기고 오버레이 좌표를 2024-12 고정 시각에 두면, 패턴·추세선·피보나치가
// 차트 범위 밖이 되어 "차트 작도" 메뉴가 통째로 사라졌다(e2e chart-overlays).
describe('e2eCachedTechnical overlay coordinates', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it.each(['2026-12-10T06:50:00Z', '2030-06-01T00:00:00Z'])(
        '%s: 모든 오버레이 좌표가 FakeMarketProvider 봉의 시각 범위 안에 있다',
        async now => {
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(new Date(now));
            const bars = await new FakeMarketProvider().getBars({
                symbol: 'AAPL',
                timeframe: '1Day',
            });
            const first = bars[0].time;
            const last = bars[bars.length - 1].time;

            const result = e2eCachedTechnical('member');
            if (result.status !== 'cached') throw new Error('unreachable');
            const overlays = result.result.chartOverlays ?? [];
            const times = overlays.flatMap(overlay => [
                ...overlay.segments.flatMap(segment => [
                    segment.from.time,
                    segment.to.time,
                ]),
                ...overlay.levels.flatMap(level =>
                    level.fromTime === undefined ? [] : [level.fromTime]
                ),
            ]);

            expect(times.length).toBeGreaterThan(0);
            for (const time of times) {
                expect(time).toBeGreaterThanOrEqual(first);
                expect(time).toBeLessThanOrEqual(last);
            }
        }
    );
});

describe('e2eForcedOptionsError (resilience seam)', () => {
    it('returns a no_chains_error result that drives the options error boundary', () => {
        const result = e2eForcedOptionsError();
        // useOptionsAnalysis throws on this status → OptionsAiAnalysisError ("다시 시도").
        expect(result.status).toBe('no_chains_error');
        expect(result.code).toBe('no_options_chains');
        expect(result.error).toBe('E2E 강제 분석 실패 (resilience 테스트용)');
    });
});

describe('e2eForcedFinancialsError (resilience seam)', () => {
    it('returns a fetch_failed error result for financials resilience tests', () => {
        const result = e2eForcedFinancialsError();
        expect(result.status).toBe('error');
        expect(result.code).toBe('fetch_failed');
        expect(result.error).toContain('E2E 강제');
    });
});
