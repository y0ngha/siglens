const useCopyAnalysisReport = vi.hoisted(() =>
    vi.fn(() => ({ copyState: 'idle' as const, copyReport: vi.fn() }))
);
vi.mock('../hooks/useCopyAnalysisReport', () => ({ useCopyAnalysisReport }));
vi.mock('../AnalysisToast', () => ({ AnalysisToast: () => null }));
vi.mock('../StaleAnalysisBanner', () => ({ StaleAnalysisBanner: () => null }));

// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import type { AnalysisResponse } from '@y0ngha/siglens-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { koMessage } from '@/shared/test-utils/koMessage';
import { AnalysisPanel } from '../AnalysisPanel';

const analysis = {
    summary: '요약 텍스트',
    trend: 'bullish',
    riskLevel: 'medium',
    indicatorResults: [],
    patternSummaries: [],
    strategyResults: [],
    trendlines: [],
    priceTargets: { bullish: null, bearish: null },
    actionRecommendation: undefined,
    analyzedAt: '2025-01-01T00:00:00Z',
} as unknown as AnalysisResponse;

function renderPanel(showCopyReport: boolean) {
    return render(
        <AnalysisPanel
            showCopyReport={showCopyReport}
            symbol="AAPL"
            analysis={analysis}
            keyLevels={{ support: [], resistance: [] }}
            timeframe="1Day"
        />
    );
}

// 종목 페이지는 리포트 복사를 두지 않는다(`showCopyReport={false}`). 버튼만 숨기는 게 아니라
// 복사 훅(리포트 문맥 계산)도 돌리지 않아야 한다. 공유 페이지는 그대로 둔다.
describe('AnalysisPanel 리포트 복사 (showCopyReport)', () => {
    beforeEach(() => {
        useCopyAnalysisReport.mockClear();
    });

    it('false면 리포트 복사 버튼을 그리지 않는다', () => {
        renderPanel(false);

        expect(
            screen.queryByRole('button', {
                name: koMessage('widgets.analysis.AnalysisPanel.32f681'),
            })
        ).not.toBeInTheDocument();
    });

    it('false면 복사 훅을 돌리지 않는다', () => {
        renderPanel(false);

        expect(useCopyAnalysisReport).not.toHaveBeenCalled();
    });

    it('true면 버튼을 그리고 복사 훅에 분석을 넘긴다', () => {
        renderPanel(true);

        expect(
            screen.getByRole('button', {
                name: koMessage('widgets.analysis.AnalysisPanel.32f681'),
            })
        ).toBeInTheDocument();
        expect(useCopyAnalysisReport).toHaveBeenCalledWith(
            expect.objectContaining({
                symbol: 'AAPL',
                analysis,
                disabled: false,
            })
        );
    });
});
