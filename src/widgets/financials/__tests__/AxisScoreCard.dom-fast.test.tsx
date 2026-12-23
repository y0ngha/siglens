import { render, screen } from '@testing-library/react';
import type { AxisScore } from '@y0ngha/siglens-core';
import { withLocale } from '@/shared/test-utils/intlRenderWrapper';
import { catalogMessage, koMessage } from '@/shared/test-utils/koMessage';
import { AxisScoreCard } from '@/widgets/financials/AxisScoreCard';

const SAMPLE_AXIS: AxisScore = {
    score: 72,
    grade: 'B',
    signals: [
        {
            type: 'revenue_accel',
            direction: 'positive',
            labelKo: '매출 가속화',
        },
        { type: 'growth_decline', direction: 'negative', labelKo: '성장 둔화' },
        {
            type: 'operating_leverage',
            direction: 'neutral',
            labelKo: '영업 레버리지',
        },
    ],
    metrics: [
        // long floats (as core computes them) to guard against unrounded display
        {
            id: 'revenueGrowth',
            labelKo: '매출 성장률',
            value: 12.527431,
            unit: 'pct',
        },
        {
            id: 'debtRatio',
            labelKo: '부채비율',
            value: 2.13682,
            unit: 'ratio',
        },
        {
            id: 'netDebt',
            labelKo: '순부채',
            value: 5_000_000_000,
            unit: 'usd',
        },
        {
            id: 'fcfConversion',
            labelKo: 'FCF 전환율',
            value: 85,
            unit: 'score',
        },
        {
            id: 'netMargin',
            labelKo: '순이익률',
            value: null,
            unit: 'pct',
        },
    ],
};

describe('AxisScoreCard', () => {
    it('renders the card title', () => {
        render(
            <AxisScoreCard title="성장성" axisKey="growth" axis={SAMPLE_AXIS} />
        );
        expect(
            screen.getByRole('heading', { name: '성장성' })
        ).toBeInTheDocument();
    });

    it('renders the grade badge', () => {
        render(
            <AxisScoreCard title="성장성" axisKey="growth" axis={SAMPLE_AXIS} />
        );
        expect(screen.getByText('B')).toBeInTheDocument();
    });

    it('renders signal chips from the type translation, not the core labelKo', () => {
        render(
            <AxisScoreCard title="성장성" axisKey="growth" axis={SAMPLE_AXIS} />
        );
        expect(screen.getByText('매출 성장 가속')).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('widgets.financials.signalType.growthDecline')
            )
        ).toBeInTheDocument();
        expect(screen.getByText('영업 레버리지')).toBeInTheDocument();
        expect(screen.queryByText('매출 가속화')).not.toBeInTheDocument();
    });

    it('renders signal chips in the active locale', () => {
        render(
            withLocale(
                <AxisScoreCard
                    title="Growth"
                    axisKey="growth"
                    axis={SAMPLE_AXIS}
                />,
                'en'
            )
        );
        expect(
            screen.getByText(
                catalogMessage(
                    'en',
                    'widgets.financials.signalType.revenueAccel'
                )
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                catalogMessage(
                    'en',
                    'widgets.financials.signalType.growthDecline'
                )
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                catalogMessage(
                    'en',
                    'widgets.financials.signalType.operatingLeverage'
                )
            )
        ).toBeInTheDocument();
        expect(screen.queryByText('매출 가속화')).not.toBeInTheDocument();
    });

    it('formats amount metrics in the statement currency', () => {
        render(
            <AxisScoreCard
                title="성장성"
                axisKey="growth"
                axis={SAMPLE_AXIS}
                currency="TWD"
            />
        );
        expect(screen.getByText(/TWD/)).toBeInTheDocument();
        expect(screen.queryByText(/\$/)).not.toBeInTheDocument();
    });

    it('renders metric labels and formatted values', () => {
        render(
            <AxisScoreCard title="성장성" axisKey="growth" axis={SAMPLE_AXIS} />
        );
        expect(screen.getByText('매출 성장률')).toBeInTheDocument();
        expect(screen.getByText('부채비율')).toBeInTheDocument();
        expect(screen.getByText('순부채')).toBeInTheDocument();
        expect(screen.getByText('FCF 전환율')).toBeInTheDocument();
    });

    it('formats pct values rounded to one decimal with percent sign', () => {
        render(
            <AxisScoreCard title="성장성" axisKey="growth" axis={SAMPLE_AXIS} />
        );
        // 12.527431 → "12.5%" (must round, not render the raw float)
        expect(screen.getByText('12.5%')).toBeInTheDocument();
    });

    it('formats ratio values rounded to two decimals with x suffix', () => {
        render(
            <AxisScoreCard title="성장성" axisKey="growth" axis={SAMPLE_AXIS} />
        );
        // 2.13682 → "2.14x"
        expect(screen.getByText('2.14x')).toBeInTheDocument();
    });

    it('formats score values as raw number', () => {
        render(
            <AxisScoreCard title="성장성" axisKey="growth" axis={SAMPLE_AXIS} />
        );
        expect(screen.getByText('85')).toBeInTheDocument();
    });

    it('renders null metric value as a dash placeholder', () => {
        render(
            <AxisScoreCard title="성장성" axisKey="growth" axis={SAMPLE_AXIS} />
        );
        expect(screen.getByText('순이익률')).toBeInTheDocument();
        // SAMPLE_AXIS has exactly one metric with a null value → one dash placeholder
        expect(screen.getAllByText('-')).toHaveLength(1);
    });

    it('renders no signal chips when signals array is empty', () => {
        const emptySignalsAxis: AxisScore = {
            ...SAMPLE_AXIS,
            signals: [],
        };
        render(
            <AxisScoreCard
                title="수익성과 질"
                axisKey="quality"
                axis={emptySignalsAxis}
            />
        );
        // None of the signal labels should be present
        expect(screen.queryByText('매출 성장 가속')).not.toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.financials.signalType.growthDecline')
            )
        ).not.toBeInTheDocument();
    });

    it('says the data is missing instead of showing the placeholder grade and score', () => {
        render(
            <AxisScoreCard
                title="수익성과 질"
                axisKey="quality"
                axis={{
                    ...SAMPLE_AXIS,
                    score: 0,
                    grade: 'F',
                    signals: [],
                    insufficientData: true,
                }}
            />
        );
        expect(
            screen.getByText(
                koMessage('widgets.financials.scorecardInsufficient.axis')
            )
        ).toBeInTheDocument();
        expect(screen.queryByText('F')).not.toBeInTheDocument();
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
        // The metrics stay: they show which ones are missing.
        expect(
            screen.getByText(
                koMessage('widgets.financials.metricLabel.netMargin')
            )
        ).toBeInTheDocument();
    });

    it('renders the axis score value', () => {
        render(
            <AxisScoreCard title="성장성" axisKey="growth" axis={SAMPLE_AXIS} />
        );
        expect(screen.getByText('72')).toBeInTheDocument();
    });

    it('drives the progress bar width via the --axis-score-pct CSS variable', () => {
        const { container } = render(
            <AxisScoreCard title="성장성" axisKey="growth" axis={SAMPLE_AXIS} />
        );
        const track = container.querySelector<HTMLElement>(
            '[style*="--axis-score-pct"]'
        );
        expect(track).not.toBeNull();
        expect(track?.style.getPropertyValue('--axis-score-pct')).toBe('72%');
    });
});
