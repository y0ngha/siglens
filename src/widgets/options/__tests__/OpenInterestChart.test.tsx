import { render, screen, fireEvent, within } from '@testing-library/react';
import {
    aggregateOpenInterest,
    type OptionsChain,
    type OptionsExpirationMetrics,
} from '@y0ngha/siglens-core';
import { catalogMessage, koMessage } from '@/shared/test-utils/koMessage';
import { OpenInterestChart } from '@/widgets/options/OpenInterestChart';

vi.mock('@/shared/ui/InfoTooltip', () => ({
    InfoTooltip: ({ children }: { children: React.ReactNode }) => (
        <span>{children}</span>
    ),
}));

vi.mock('@/entities/options-chain/lib/findNearestStrike', () => ({
    findNearestStrikeIndex: (strikes: number[], target: number) => {
        let idx = 0;
        let minDiff = Infinity;
        for (let i = 0; i < strikes.length; i++) {
            const diff = Math.abs(strikes[i]! - target);
            if (diff < minDiff) {
                minDiff = diff;
                idx = i;
            }
        }
        return idx;
    },
}));

vi.mock('@/widgets/options/utils/computeTooltipPos', () => ({
    computeTooltipPos: () => ({ x: 100, y: 100 }),
    TOOLTIP_MIN_WIDTH_PX: 160,
}));

vi.mock('@/widgets/options/utils/formatCompactCount', () => ({
    formatCompactCount: (v: number) => `${v}`,
}));

vi.mock('@/widgets/options/utils/pickLabelIndices', () => ({
    pickLabelIndices: (count: number) =>
        new Set(Array.from({ length: count }, (_, i) => i)),
}));

vi.mock('@/widgets/options/utils/openInterestTooltips', () => ({
    OpenInterestTooltip: 'OI tooltip',
    CallOpenInterestTooltip: 'Call OI tooltip',
    PutOpenInterestTooltip: 'Put OI tooltip',
}));

vi.mock('@/widgets/options/utils/chartLabelOffsets', () => ({
    PEAK_LABEL_TOP_OFFSET_PX: 4,
    CALL_LABEL_MIDLINE_OFFSET_PX: 6,
    PUT_LABEL_MIDLINE_OFFSET_PX: 14,
}));

vi.mock('@/widgets/options/utils/chartStrokeWidths', () => ({
    GUIDE_LINE_STROKE_WIDTH: 1.5,
    MIDLINE_STROKE_WIDTH: 1,
}));

const CHAIN: OptionsChain = {
    expirationDate: '2025-06-20',
    daysToExpiration: 30,
    calls: [
        {
            strike: 140,
            bid: 10,
            ask: 11,
            openInterest: 500,
            volume: 100,
            impliedVolatility: 0.3,
            lastPrice: 10.5,
            inTheMoney: true,
            contractSymbol: 'C140',
        },
        {
            strike: 150,
            bid: 5,
            ask: 6,
            openInterest: 1000,
            volume: 200,
            impliedVolatility: 0.35,
            lastPrice: 5.5,
            inTheMoney: true,
            contractSymbol: 'C150',
        },
    ],
    puts: [
        {
            strike: 140,
            bid: 3,
            ask: 4,
            openInterest: 300,
            volume: 50,
            impliedVolatility: 0.28,
            lastPrice: 3.5,
            inTheMoney: false,
            contractSymbol: 'P140',
        },
        {
            strike: 150,
            bid: 4,
            ask: 5,
            openInterest: 800,
            volume: 150,
            impliedVolatility: 0.32,
            lastPrice: 4.5,
            inTheMoney: false,
            contractSymbol: 'P150',
        },
    ],
};

const METRICS: OptionsExpirationMetrics = {
    expirationDate: '2025-06-20',
    daysToExpiration: 30,
    maxPain: 150,
    maxPainDistancePct: null,
    putCallRatio: 0.8,
    atmImpliedVolatility: 0.35,
    impliedMovePercent: 4.2,
    impliedMoveRange: null,
    topOpenInterestStrikes: [],
    topVolumeStrikes: [],
    topOiBidAskSummary: [],
};

function makeContract(
    strike: number,
    openInterest: number,
    isCall: boolean
): OptionsChain['calls'][number] {
    return {
        strike,
        bid: 1,
        ask: 1.1,
        openInterest,
        volume: 10,
        impliedVolatility: 0.3,
        lastPrice: 1.05,
        inTheMoney: false,
        contractSymbol: `${isCall ? 'C' : 'P'}${strike}`,
    };
}

describe('OpenInterestChart', () => {
    it('renders empty state when chain is null', () => {
        render(
            <OpenInterestChart
                underlyingPrice={150}
                oiByStrike={[]}
                maxPain={null}
                oiStale={false}
            />
        );
        expect(
            screen.getByText(/미결제약정 데이터가 없어요/)
        ).toBeInTheDocument();
    });

    it('renders empty state when the chain has no strikes at all', () => {
        const noStrikesChain: OptionsChain = {
            expirationDate: '2025-06-20',
            daysToExpiration: 30,
            calls: [],
            puts: [],
        };
        render(
            <OpenInterestChart
                underlyingPrice={150}
                oiByStrike={aggregateOpenInterest(noStrikesChain)}
                maxPain={null}
                oiStale={false}
            />
        );
        expect(
            screen.getByText(/미결제약정 데이터가 없어요/)
        ).toBeInTheDocument();
    });

    it('renders empty state when every strike has zero OI on both sides', () => {
        const zeroOiChain: OptionsChain = {
            expirationDate: '2025-06-20',
            daysToExpiration: 30,
            calls: [makeContract(140, 0, true), makeContract(150, 0, true)],
            puts: [makeContract(140, 0, false), makeContract(150, 0, false)],
        };
        render(
            <OpenInterestChart
                underlyingPrice={150}
                oiByStrike={aggregateOpenInterest(zeroOiChain)}
                maxPain={null}
                oiStale={false}
            />
        );
        expect(
            screen.getByText(/미결제약정 데이터가 없어요/)
        ).toBeInTheDocument();
    });

    it('renders the chart with SVG when chain has data', () => {
        const { container } = render(
            <OpenInterestChart
                underlyingPrice={150}
                oiByStrike={aggregateOpenInterest(CHAIN)}
                maxPain={METRICS.maxPain}
                oiStale={false}
            />
        );
        const svg = container.querySelector('svg');
        expect(svg).toBeInTheDocument();
    });

    it('renders chart title', () => {
        render(
            <OpenInterestChart
                underlyingPrice={150}
                oiByStrike={aggregateOpenInterest(CHAIN)}
                maxPain={METRICS.maxPain}
                oiStale={false}
            />
        );
        expect(
            screen.getByText(
                koMessage('widgets.options.OpenInterestChart.f0220d')
            )
        ).toBeInTheDocument();
    });

    it('차트 SVG는 <title> 없이 aria-label로 이름을 준다(크롤러 중복 제목 방지)', () => {
        const { container } = render(
            <OpenInterestChart
                underlyingPrice={150}
                oiByStrike={aggregateOpenInterest(CHAIN)}
                maxPain={METRICS.maxPain}
                oiStale={false}
            />
        );
        const svg = container.querySelector('svg')!;
        expect(svg.querySelector('title')).toBeNull();
        expect(svg).toHaveAttribute('aria-label', '행사가별 미결제약정 분포');
        expect(svg).toHaveAttribute('aria-describedby', 'oi-chart-desc');
    });

    it('renders accessible sr-only table with strike data', () => {
        render(
            <OpenInterestChart
                underlyingPrice={150}
                oiByStrike={aggregateOpenInterest(CHAIN)}
                maxPain={METRICS.maxPain}
                oiStale={false}
            />
        );
        const table = screen.getByRole('table', { hidden: true });
        expect(table).toBeInTheDocument();
    });

    it('renders legend items', () => {
        render(
            <OpenInterestChart
                underlyingPrice={150}
                oiByStrike={aggregateOpenInterest(CHAIN)}
                maxPain={METRICS.maxPain}
                oiStale={false}
            />
        );
        expect(
            screen.getByText(
                catalogMessage(
                    'en',
                    'widgets.options.OptionsMetricsRow.maxPain'
                )
            )
        ).toBeInTheDocument();
        expect(screen.getByText('현재가')).toBeInTheDocument();
    });

    it('hovering (pointerEnter + pointerMove) a strike bar shows its Call/Put OI in the floating tooltip', () => {
        const { container } = render(
            <OpenInterestChart
                underlyingPrice={150}
                oiByStrike={aggregateOpenInterest(CHAIN)}
                maxPain={METRICS.maxPain}
                oiStale={false}
            />
        );
        // Tooltip is hidden before any hover.
        const tooltip = screen.getByRole('tooltip', { hidden: true });
        expect(tooltip).toHaveAttribute('hidden');

        // The invisible hit-target `<rect>` per strike carries the shared
        // `aria-describedby` id — the last matching rect corresponds to the
        // strike=150 row (openInterest 1000 call / 800 put).
        const hitRects = container.querySelectorAll(
            'rect[aria-describedby="oi-chart-tooltip"]'
        );
        const strike150Rect = hitRects[1]!;
        fireEvent.pointerEnter(strike150Rect, { clientX: 10, clientY: 10 });
        fireEvent.pointerMove(strike150Rect, { clientX: 12, clientY: 12 });

        expect(tooltip).not.toHaveAttribute('hidden');
        expect(within(tooltip).getByText('Strike $150')).toBeInTheDocument();
        expect(within(tooltip).getByText('Call OI')).toBeInTheDocument();
        expect(within(tooltip).getByText('Put OI')).toBeInTheDocument();
    });

    it('pointerLeave hides the tooltip again', () => {
        const { container } = render(
            <OpenInterestChart
                underlyingPrice={150}
                oiByStrike={aggregateOpenInterest(CHAIN)}
                maxPain={METRICS.maxPain}
                oiStale={false}
            />
        );
        const tooltip = screen.getByRole('tooltip', { hidden: true });
        const hitRects = container.querySelectorAll(
            'rect[aria-describedby="oi-chart-tooltip"]'
        );
        const strike150Rect = hitRects[1]!;
        fireEvent.pointerEnter(strike150Rect, { clientX: 10, clientY: 10 });
        expect(tooltip).not.toHaveAttribute('hidden');

        fireEvent.pointerLeave(strike150Rect);
        expect(tooltip).toHaveAttribute('hidden');
    });

    it('rotates x-axis strike labels (-45deg) once more than 7 labels are shown', () => {
        const manyStrikesChain: OptionsChain = {
            expirationDate: '2025-06-20',
            daysToExpiration: 30,
            calls: Array.from({ length: 9 }, (_, i) =>
                makeContract(100 + i * 10, 100 + i, true)
            ),
            puts: Array.from({ length: 9 }, (_, i) =>
                makeContract(100 + i * 10, 50 + i, false)
            ),
        };
        const { container } = render(
            <OpenInterestChart
                underlyingPrice={150}
                oiByStrike={aggregateOpenInterest(manyStrikesChain)}
                maxPain={null}
                oiStale={false}
            />
        );
        const rotated = container.querySelectorAll('text[transform]');
        expect(rotated.length).toBeGreaterThan(0);
        expect(rotated[0]).toHaveAttribute('text-anchor', 'end');
    });

    describe('Max Pain suppression when the OI snapshot is stale', () => {
        function renderChart(oiStale: boolean) {
            return render(
                <OpenInterestChart
                    underlyingPrice={150}
                    oiByStrike={aggregateOpenInterest(CHAIN)}
                    maxPain={METRICS.maxPain}
                    oiStale={oiStale}
                />
            );
        }

        it('draws the dashed Max Pain line and legend entry when fresh', () => {
            const { container } = renderChart(false);
            expect(
                container.querySelectorAll('line[stroke-dasharray]')
            ).toHaveLength(1);
            expect(
                screen.getByText(
                    catalogMessage(
                        'en',
                        'widgets.options.OptionsMetricsRow.maxPain'
                    )
                )
            ).toBeInTheDocument();
        });

        it('omits the Max Pain line and legend entry when stale', () => {
            const { container } = renderChart(true);
            expect(
                container.querySelectorAll('line[stroke-dasharray]')
            ).toHaveLength(0);
            expect(
                screen.queryByText(
                    catalogMessage(
                        'en',
                        'widgets.options.OptionsMetricsRow.maxPain'
                    )
                )
            ).not.toBeInTheDocument();
        });

        it('keeps the bars and the current-price line when stale', () => {
            const { container } = renderChart(true);
            expect(
                container.querySelectorAll(
                    'rect[aria-describedby="oi-chart-tooltip"]'
                )
            ).toHaveLength(2);
            expect(screen.getByText('현재가')).toBeInTheDocument();
        });
    });
});
