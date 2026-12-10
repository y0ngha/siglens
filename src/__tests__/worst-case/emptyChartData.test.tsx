const { mockCreateChart } = vi.hoisted(() => {
    const mockCreateChart = vi.fn(() => ({
        addSeries: vi.fn(() => ({
            setData: vi.fn(),
            applyOptions: vi.fn(),
            setMarkers: vi.fn(),
        })),
        applyOptions: vi.fn(),
        resize: vi.fn(),
        remove: vi.fn(),
        removeSeries: vi.fn(),
        timeScale: vi.fn(() => ({
            fitContent: vi.fn(),
            scrollToRealTime: vi.fn(),
            getVisibleRange: vi.fn(() => null),
            getVisibleLogicalRange: vi.fn(() => null),
            setVisibleLogicalRange: vi.fn(),
            timeToIndex: vi.fn(() => null),
        })),
        subscribeCrosshairMove: vi.fn(),
        priceScale: vi.fn(() => ({ applyOptions: vi.fn() })),
        panes: vi.fn(() => [
            { getHeight: () => 200, setStretchFactor: vi.fn() },
        ]),
    }));
    return { mockCreateChart };
});

vi.mock('lightweight-charts', () => ({
    createChart: mockCreateChart,
    CandlestickSeries: 'CandlestickSeries',
    LineSeries: 'LineSeries',
    HistogramSeries: 'HistogramSeries',
    CrosshairMode: { Normal: 0, Magnet: 1 },
    ColorType: { Solid: 'solid' },
    LineStyle: { Solid: 0, Dotted: 1, Dashed: 2 },
    PriceScaleMode: { Normal: 0, Logarithmic: 1 },
}));

vi.mock('@/shared/lib/chartColors', () => ({
    CHART_COLORS: {
        background: '#131722',
        text: '#d1d4dc',
        grid: '#1e222d',
        bullish: '#26a69a',
        bearish: '#ef5350',
    },
    getPeriodColor: (period: number) => `#color-${period}`,
    /* 차트 크롬을 런타임 테마에서 읽는 리졸버. 테스트는 다크 고정이면 충분하다. */
    getChartChrome: () => ({
        background: '#1a1a2e',
        grid: '#2a2a3e',
        text: '#a0a0b0',
    }),
}));

vi.mock('@/shared/lib/timeFormat', () => ({
    getTimeFormatter: () => (time: number) => String(time),
}));

vi.mock('@/shared/lib/cn', () => ({
    cn: (...args: unknown[]) => args.filter(Boolean).join(' '),
}));

vi.mock('@/widgets/chart/hooks/useMAOverlay', () => ({
    useMAOverlay: () => ({ visiblePeriods: [], togglePeriod: vi.fn() }),
}));
vi.mock('@/widgets/chart/hooks/useEMAOverlay', () => ({
    useEMAOverlay: () => ({ visiblePeriods: [], togglePeriod: vi.fn() }),
}));
vi.mock('@/widgets/chart/hooks/useBollingerOverlay', () => ({
    useBollingerOverlay: () => ({ isVisible: false, toggle: vi.fn() }),
}));
vi.mock('@/widgets/chart/hooks/useMACDChart', () => ({
    useMACDChart: vi.fn(),
}));
vi.mock('@/widgets/chart/hooks/useLinePaneChart', () => ({
    useLinePaneChart: vi.fn(),
}));
vi.mock('@/widgets/chart/hooks/useDMIChart', () => ({ useDMIChart: vi.fn() }));
vi.mock('@/widgets/chart/hooks/useStochasticChart', () => ({
    useStochasticChart: vi.fn(),
}));
vi.mock('@/widgets/chart/hooks/useStochRSIChart', () => ({
    useStochRSIChart: vi.fn(),
}));
vi.mock('@/widgets/chart/hooks/useVolumeProfileOverlay', () => ({
    useVolumeProfileOverlay: () => ({ isVisible: false, toggle: vi.fn() }),
}));
vi.mock('@/widgets/chart/hooks/useIchimokuOverlay', () => ({
    useIchimokuOverlay: () => ({ isVisible: false, toggle: vi.fn() }),
}));
vi.mock('@/widgets/chart/hooks/useCandlePatternMarkers', () => ({
    useCandlePatternMarkers: vi.fn(),
}));
vi.mock('@/widgets/chart/hooks/useActionRecommendationOverlay', () => ({
    useActionRecommendationOverlay: vi.fn(),
}));
vi.mock('@/widgets/chart/hooks/usePaneLabels', () => ({
    usePaneLabels: vi.fn(),
}));
vi.mock('@/widgets/chart/hooks/useOverlayLegend', () => ({
    useOverlayLegend: () => [],
}));
vi.mock('@/widgets/chart/hooks/useIndicatorVisibility', () => ({
    useIndicatorVisibility: () => ({
        visible: {
            ma: false,
            ema: false,
            ichimoku: false,
            rsi: false,
            macd: false,
            dmi: false,
            stochastic: false,
            stochRsi: false,
            cci: false,
            bollinger: false,
            volumeProfile: false,
            mfi: false,
            williamsR: false,
            connorsRsi: false,
            cmf: false,
            bollingerPercentB: false,
            hurst: false,
            varianceRatio: false,
        },
        toggle: vi.fn(),
        paneIndices: Object.fromEntries(
            [
                'ma',
                'ema',
                'ichimoku',
                'rsi',
                'macd',
                'dmi',
                'stochastic',
                'stochRsi',
                'cci',
                'bollinger',
                'volumeProfile',
                'mfi',
                'williamsR',
                'connorsRsi',
                'cmf',
                'bollingerPercentB',
                'hurst',
                'varianceRatio',
            ].map(k => [k, INACTIVE_PANE_INDEX])
        ),
    }),
}));
vi.mock('@/widgets/chart/ui/IndicatorMenu', () => ({
    IndicatorMenu: () => null,
}));
vi.mock('@/widgets/chart/utils/paneLabelUtils', () => ({
    buildPaneLabels: () => [],
}));
vi.mock('@/widgets/chart/utils/overlayLabelUtils', () => ({
    buildOverlayLabelConfigs: () => [],
}));

// 차트 스펙 테이블(`linePaneSpecs`)이 로드 시점에 core 기준선 상수를 읽으므로
// 실제 모듈 위에 필요한 것만 덮는다.
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    isClaudeAdaptiveModelSpec: (s: { thinkingApi?: string }) =>
        s.thinkingApi === 'adaptive',
    isClaudeBudgetModelSpec: (s: { thinkingApi?: string }) =>
        s.thinkingApi === 'budget',
    isReasoningToggleable: () => true,
    getModelAccess: (m: string) =>
        m === 'claude-opus-5-5' || m === 'gpt-6.2-astra' ? 'byok' : 'free',
    supportsHardOff: () => true,
    resolveReasoningConfig: (
        modes: { off: unknown; on: unknown; default: string },
        r?: boolean
    ) => ((r ?? modes.default === 'on') ? modes.on : modes.off),
    EMPTY_INDICATOR_RESULT: { ma: {}, ema: {} },
    MA_DEFAULT_PERIODS: [5, 10, 20, 50, 100, 200],
    EMA_DEFAULT_PERIODS: [9, 12, 21, 26, 50, 200],
}));

import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { INACTIVE_PANE_INDEX } from '@/widgets/chart/constants';
import { StockChart } from '@/widgets/chart/StockChart';

describe('StockChart with empty/zero data', () => {
    it('renders empty state message when bars array is empty', () => {
        render(<StockChart bars={[]} timeframe="1Day" />);
        expect(
            screen.getByText(koMessage('widgets.chart.StockChart.1b2664'))
        ).toBeInTheDocument();
    });

    it('renders chart when bars have data', () => {
        const bars = [
            {
                time: 1700000000,
                open: 100,
                high: 110,
                low: 90,
                close: 105,
                volume: 1000,
            },
        ];
        const { container } = render(
            <StockChart bars={bars} timeframe="1Day" />
        );
        expect(container.querySelector('[role="img"]')).toBeInTheDocument();
    });

    it('renders with all-zero OHLC bars without crashing', () => {
        const zeroBars = [
            { time: 1700000000, open: 0, high: 0, low: 0, close: 0, volume: 0 },
            { time: 1700086400, open: 0, high: 0, low: 0, close: 0, volume: 0 },
        ];
        const { container } = render(
            <StockChart bars={zeroBars} timeframe="1Day" />
        );
        expect(container.querySelector('[role="img"]')).toBeInTheDocument();
    });

    it('applies correct aria-label with ticker', () => {
        const bars = [
            {
                time: 1700000000,
                open: 100,
                high: 110,
                low: 90,
                close: 105,
                volume: 1000,
            },
        ];
        render(<StockChart bars={bars} timeframe="1Day" ticker="AAPL" />);
        expect(
            screen.getByRole('img', { name: 'AAPL 1Day 캔들 차트' })
        ).toBeInTheDocument();
    });

    it('applies generic aria-label without ticker', () => {
        const bars = [
            {
                time: 1700000000,
                open: 100,
                high: 110,
                low: 90,
                close: 105,
                volume: 1000,
            },
        ];
        render(<StockChart bars={bars} timeframe="1Day" />);
        expect(
            screen.getByRole('img', {
                name: koMessage('widgets.chart.StockChart.a547a0'),
            })
        ).toBeInTheDocument();
    });
});
