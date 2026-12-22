import { fireEvent, render, screen } from '@testing-library/react';
import type { AnalysisResponse, Timeframe } from '@y0ngha/siglens-core';
import { IntlTestProvider } from '@/shared/test-utils/intlRenderWrapper';
import { SymbolPageClient } from '@/views/symbol/SymbolPageClient';

/** 봉 조회가 실패하는 동안 참. 차트와 큰 시세가 같은 봉을 읽으므로 둘 다 던진다. */
const bars = vi.hoisted(() => ({ failing: true }));

vi.mock('@/views/symbol/ui/chart/ChartQuoteLine', () => ({
    ChartQuoteLine: () => {
        if (bars.failing) throw new Error('bars');
        return <div data-testid="chart-quote" />;
    },
}));
vi.mock('@/views/symbol/ChartContent', () => ({
    ChartContent: () => {
        if (bars.failing) throw new Error('bars');
        return <div data-testid="chart-content" />;
    },
}));
vi.mock('@/widgets/chart/ChartErrorFallback', () => ({
    ChartErrorFallback: ({
        resetErrorBoundary,
    }: {
        resetErrorBoundary: () => void;
    }) => <button onClick={resetErrorBoundary}>다시 시도</button>,
}));
vi.mock('@/widgets/chart/ChartSkeleton', () => ({
    ChartSkeleton: () => <div />,
}));
vi.mock('@/widgets/chart/TimeframeSelector', () => ({
    TimeframeSelector: () => <div />,
}));
vi.mock('@/shared/hooks/useHydrated', () => ({ useHydrated: () => true }));
vi.mock('@/entities/ticker/hooks/useAssetInfo', () => ({
    useAssetInfo: () => undefined,
}));
vi.mock('@/views/symbol/hooks/useTimeframeChange', () => ({
    useTimeframeChange: () => ({
        timeframe: '1Day' as Timeframe,
        displayTimeframe: '1Day' as Timeframe,
        isTimeframeSwitching: false,
        timeframeChangeCount: 0,
        handleTimeframeChange: vi.fn(),
    }),
}));
vi.mock('@/features/symbol-model/model/SymbolModelContext', () => ({
    useSymbolModel: () => ({ tier: 'free', isTierHydrated: true }),
}));
vi.mock('@/views/symbol/SymbolPageContext', () => ({
    SymbolPageProvider: ({ children }: { children: React.ReactNode }) => (
        <div>{children}</div>
    ),
}));

describe('SymbolPageClient — 차트를 다시 불러올 때', () => {
    beforeEach(() => {
        bars.failing = true;
        // 오류 경계가 잡은 오류를 React가 콘솔에 남긴다 — 이 테스트가 일부러 던진 것이다.
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    // 시세는 차트와 다른 오류 경계에 있다. 차트만 되살리면 큰 시세 자리가 새로고침할 때까지 비어 있다.
    it('"다시 시도"가 차트와 큰 시세를 함께 되살린다', () => {
        render(
            <IntlTestProvider>
                <SymbolPageClient
                    symbol="AAPL"
                    companyName="Apple Inc."
                    displayName="애플, Apple Inc. (AAPL)"
                    initialAnalysis={{} as AnalysisResponse}
                    initialAnalysisFailed={false}
                    indicatorCount={20}
                    skillCount={30}
                />
            </IntlTestProvider>
        );
        expect(screen.queryByTestId('chart-quote')).toBeNull();

        bars.failing = false;
        fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));

        expect(screen.getByTestId('chart-content')).toBeInTheDocument();
        expect(screen.getByTestId('chart-quote')).toBeInTheDocument();
    });
});
