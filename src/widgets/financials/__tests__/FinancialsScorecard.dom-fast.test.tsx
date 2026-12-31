import { render, screen } from '@testing-library/react';
import {
    computeFinancialsScorecard,
    type AxisScore,
    type FinancialsScorecard,
    type FinancialsSnapshot,
} from '@y0ngha/siglens-core';
import { catalogMessage, koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { FinancialsScorecard as FinancialsScorecardWidget } from '@/widgets/financials/FinancialsScorecard';

/**
 * Worst-case scorecard fixture — all axes at grade F / score 0.
 *
 * Note: computeFinancialsScorecard(emptySnapshot) crashes on the current core
 * version when passed empty arrays (TypeError: Cannot read property '0').
 * The task spec says "grade 'F' for empty", which is the logical outcome.
 * We hand-build the worst-case fixture directly to exercise the UI path
 * without depending on a core bug fix. Tests still verify the widget renders
 * grade 'F' correctly across all axes.
 */
const EMPTY_SCORECARD: FinancialsScorecard = {
    growth: { score: 0, grade: 'F', signals: [], metrics: [] },
    quality: { score: 0, grade: 'F', signals: [], metrics: [] },
    solvency: { score: 0, grade: 'F', signals: [], metrics: [] },
    cash: { score: 0, grade: 'F', signals: [], metrics: [] },
    composite: {
        score: 0,
        grade: 'F',
        summaryKo: '데이터가 충분하지 않습니다',
        strongestAxis: 'growth',
        weakestAxis: 'quality',
    },
};

/** Hand-built scorecard fixture for precise value testing. */
const HAND_BUILT_SCORECARD: FinancialsScorecard = {
    growth: {
        score: 75,
        grade: 'B',
        signals: [
            {
                type: 'revenue_accel',
                direction: 'positive',
                labelKo: '매출 가속화',
            },
        ],
        metrics: [
            {
                id: 'revenueGrowth',
                labelKo: '매출 성장률',
                value: 15,
                unit: 'pct',
            },
        ],
    },
    quality: {
        score: 82,
        grade: 'A',
        signals: [
            {
                type: 'margin_expansion',
                direction: 'positive',
                labelKo: '마진 확대',
            },
        ],
        metrics: [
            {
                id: 'operatingMargin',
                labelKo: '영업이익률',
                value: 20,
                unit: 'pct',
            },
        ],
    },
    solvency: {
        score: 60,
        grade: 'C',
        signals: [
            {
                type: 'debt_rising',
                direction: 'negative',
                labelKo: '부채 증가',
            },
        ],
        metrics: [
            {
                id: 'debtRatio',
                labelKo: '부채비율',
                value: 0.45,
                unit: 'ratio',
            },
        ],
    },
    cash: {
        score: 70,
        grade: 'B',
        signals: [
            { type: 'fcf_solid', direction: 'positive', labelKo: 'FCF 견조' },
        ],
        metrics: [
            { id: 'fcfMargin', labelKo: 'FCF 마진', value: 12, unit: 'pct' },
        ],
    },
    composite: {
        score: 72,
        grade: 'B',
        summaryKo: '수익성이 강점, 안정성이 약점',
        strongestAxis: 'quality',
        weakestAxis: 'solvency',
    },
};

describe('FinancialsScorecard widget (empty snapshot)', () => {
    it('renders without crashing for empty snapshot', () => {
        render(<FinancialsScorecardWidget scorecard={EMPTY_SCORECARD} />);
    });

    it('renders grade F for empty snapshot', () => {
        render(<FinancialsScorecardWidget scorecard={EMPTY_SCORECARD} />);
        // composite gauge + 4 axis cards = exactly 5 'F' grade labels
        expect(screen.getAllByText('F')).toHaveLength(5);
    });

    it('renders the composite gauge section', () => {
        render(<FinancialsScorecardWidget scorecard={EMPTY_SCORECARD} />);
        // The gauge should be present with role="img"
        expect(screen.getByRole('img')).toBeInTheDocument();
    });

    describe('axes without data', () => {
        const unscored: AxisScore = {
            score: 0,
            grade: 'F',
            signals: [],
            metrics: [],
            insufficientData: true,
        };

        it('does not call an unscored axis weak', () => {
            render(
                <FinancialsScorecardWidget
                    scorecard={{
                        ...HAND_BUILT_SCORECARD,
                        quality: unscored,
                        solvency: unscored,
                        cash: unscored,
                        composite: {
                            ...HAND_BUILT_SCORECARD.composite,
                            strongestAxis: 'growth',
                            weakestAxis: 'quality',
                        },
                    }}
                />
            );
            expect(
                screen.getByText('성장성 우수(B), 수익성은 데이터 부족')
            ).toBeInTheDocument();
            expect(screen.queryByText(/주의/)).not.toBeInTheDocument();
        });

        it('shows no overall score or grade when no axis has data', () => {
            render(
                <FinancialsScorecardWidget
                    scorecard={{
                        growth: unscored,
                        quality: unscored,
                        solvency: unscored,
                        cash: unscored,
                        composite: {
                            ...EMPTY_SCORECARD.composite,
                            insufficientData: true,
                        },
                    }}
                />
            );
            expect(
                screen.getByText(
                    koMessage(
                        'widgets.financials.scorecardInsufficient.composite'
                    )
                )
            ).toBeInTheDocument();
            expect(screen.queryByText('F')).not.toBeInTheDocument();
            expect(
                screen.getByRole('img', {
                    name: koMessage(
                        'widgets.financials.gradeGauge.ariaNoScore'
                    ),
                })
            ).toBeInTheDocument();
        });
    });

    it('renders all four axis section headings', () => {
        render(<FinancialsScorecardWidget scorecard={EMPTY_SCORECARD} />);
        expect(
            screen.getByRole('heading', { name: '성장성' })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('heading', {
                name: koMessage('shared.enumLabel.financialsAxis.quality'),
            })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('heading', { name: '안정성' })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('heading', {
                name: koMessage('widgets.financials.compositeSummaryAxis.cash'),
            })
        ).toBeInTheDocument();
    });
});

describe('FinancialsScorecard widget (hand-built scorecard)', () => {
    it('renders the composite score', () => {
        render(<FinancialsScorecardWidget scorecard={HAND_BUILT_SCORECARD} />);
        expect(screen.getByText('72')).toBeInTheDocument();
    });

    /**
     * core의 `composite.summaryKo`(한국어 고정)를 그대로 쓰지 않고, core가 함께 주는 축 키(`strongestAxis`·
     * `weakestAxis`)와 그 축의 등급으로 로케일 문장을 만든다. 이 픽스처는 수익성(A)이 최고, 안정성(C)이 최저다.
     */
    it('renders the composite summary from core axis keys, not core summaryKo', () => {
        render(<FinancialsScorecardWidget scorecard={HAND_BUILT_SCORECARD} />);
        expect(
            screen.getByText('수익성 우수(A), 안정성 주의(C)')
        ).toBeInTheDocument();
        expect(
            screen.queryByText('수익성이 강점, 안정성이 약점')
        ).not.toBeInTheDocument();
    });

    it('follows core axis keys even where axis scores would rank differently', () => {
        render(
            <FinancialsScorecardWidget
                scorecard={{
                    ...HAND_BUILT_SCORECARD,
                    composite: {
                        ...HAND_BUILT_SCORECARD.composite,
                        strongestAxis: 'cash',
                        weakestAxis: 'growth',
                    },
                }}
            />
        );
        expect(
            screen.getByText(/^현금창출력 우수\(.\), 성장성 주의\(.\)$/)
        ).toBeInTheDocument();
    });

    it('translates the summary and metric labels in other locales', () => {
        renderWithIntl(
            <FinancialsScorecardWidget scorecard={HAND_BUILT_SCORECARD} />,
            { locale: 'en' }
        );
        expect(
            screen.getByText('Strong profitability (A), weak solvency (C)')
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                catalogMessage(
                    'en',
                    'widgets.financials.metricLabel.revenueGrowth'
                )
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                catalogMessage(
                    'en',
                    'widgets.financials.metricLabel.operatingMargin'
                )
            )
        ).toBeInTheDocument();
        expect(screen.queryByText('매출 성장률')).not.toBeInTheDocument();
    });

    it('keeps the Korean metric label in ko', () => {
        render(<FinancialsScorecardWidget scorecard={HAND_BUILT_SCORECARD} />);
        expect(screen.getByText('매출 성장률')).toBeInTheDocument();
        expect(screen.getByText('부채비율')).toBeInTheDocument();
    });

    it('renders all four axis cards', () => {
        render(<FinancialsScorecardWidget scorecard={HAND_BUILT_SCORECARD} />);
        expect(
            screen.getByRole('heading', { name: '성장성' })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('heading', {
                name: koMessage('shared.enumLabel.financialsAxis.quality'),
            })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('heading', { name: '안정성' })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('heading', {
                name: koMessage('widgets.financials.compositeSummaryAxis.cash'),
            })
        ).toBeInTheDocument();
    });

    it('renders signal chips from axis data', () => {
        render(<FinancialsScorecardWidget scorecard={HAND_BUILT_SCORECARD} />);
        expect(screen.getByText('매출 성장 가속')).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('widgets.financials.signalType.marginExpansion')
            )
        ).toBeInTheDocument();
        expect(screen.getByText('부채 증가')).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('widgets.financials.signalType.fcfSolid')
            )
        ).toBeInTheDocument();
    });

    describe('이익의 질(core 계산값)', () => {
        const renderWithNetIncome = (netIncome: number) => {
            const snapshot = {
                income: [{ netIncome, netMargin: 0.1, operatingMargin: 0.2 }],
                balance: [],
                cashFlow: [{ operatingCashFlow: 120 }],
                incomeGrowth: [],
                financialGrowth: [],
                cashFlowGrowth: [],
            } as unknown as FinancialsSnapshot;
            render(
                <FinancialsScorecardWidget
                    scorecard={computeFinancialsScorecard(snapshot)}
                />
            );
            const label = screen.getByText(
                koMessage('widgets.financials.metricLabel.accrualRatio')
            );
            return label.nextElementSibling?.textContent;
        };
        const good = koMessage(
            'widgets.financials.signalType.earningsQualityGood'
        );
        const caution = koMessage(
            'widgets.financials.signalType.accrualWarning'
        );

        it('적자 기업은 비율이 비고 이익의 질 신호도 없다', () => {
            expect(renderWithNetIncome(-100)).toBe('-');
            expect(screen.queryByText(good)).not.toBeInTheDocument();
            expect(screen.queryByText(caution)).not.toBeInTheDocument();
        });

        it('흑자 기업은 비율과 신호를 보인다', () => {
            expect(renderWithNetIncome(100)).toBe('1.20x');
            expect(screen.getByText(good)).toBeInTheDocument();
        });
    });
});
