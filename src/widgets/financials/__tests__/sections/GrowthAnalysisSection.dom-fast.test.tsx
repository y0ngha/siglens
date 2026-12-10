import { render, screen } from '@testing-library/react';
import type { FinancialGrowthRow } from '@y0ngha/siglens-core';
import { koMessage } from '@/shared/test-utils/koMessage';
import { GrowthAnalysisSection } from '@/widgets/financials/sections/GrowthAnalysisSection';

const SAMPLE_ROWS: FinancialGrowthRow[] = [
    {
        fiscalYear: '2024',
        period: 'FY',
        revenueGrowth: 0.5,
        netIncomeGrowth: 0.4,
        epsGrowth: 0.35,
        freeCashFlowGrowth: 0.3,
        operatingCashFlowGrowth: 0.25,
        assetGrowth: 0.2,
        debtGrowth: 0.1,
        threeYRevenueGrowthPerShare: 0.45,
        fiveYRevenueGrowthPerShare: 0.38,
        tenYRevenueGrowthPerShare: null,
    },
    {
        fiscalYear: '2023',
        period: 'FY',
        revenueGrowth: 0.2,
        netIncomeGrowth: -0.1,
        epsGrowth: 0.15,
        freeCashFlowGrowth: null,
        operatingCashFlowGrowth: 0.18,
        assetGrowth: 0.12,
        debtGrowth: 0.08,
        threeYRevenueGrowthPerShare: null,
        fiveYRevenueGrowthPerShare: null,
        tenYRevenueGrowthPerShare: null,
    },
];

describe('GrowthAnalysisSection', () => {
    it('renders empty card when no rows provided', () => {
        render(<GrowthAnalysisSection rows={[]} />);
        expect(
            screen.getByText(
                koMessage('widgets.financials.section.emptySection')
            )
        ).toBeInTheDocument();
    });

    it('renders section heading', () => {
        render(<GrowthAnalysisSection rows={SAMPLE_ROWS} />);
        expect(
            screen.getByRole('heading', {
                name: koMessage('widgets.financials.section.growthAnalysis'),
            })
        ).toBeInTheDocument();
    });

    it('renders revenue growth label', () => {
        render(<GrowthAnalysisSection rows={SAMPLE_ROWS} />);
        expect(
            screen.getByText(
                koMessage('widgets.financials.GrowthAnalysisSection.8a595b')
            )
        ).toBeInTheDocument();
    });

    it('renders net income growth label', () => {
        render(<GrowthAnalysisSection rows={SAMPLE_ROWS} />);
        expect(
            screen.getByText(
                koMessage('widgets.financials.GrowthAnalysisSection.5ee2d9')
            )
        ).toBeInTheDocument();
    });

    it('renders EPS growth label', () => {
        render(<GrowthAnalysisSection rows={SAMPLE_ROWS} />);
        expect(
            screen.getByText(
                koMessage('widgets.financials.GrowthAnalysisSection.35f2dc')
            )
        ).toBeInTheDocument();
    });

    it('renders FCF growth label', () => {
        render(<GrowthAnalysisSection rows={SAMPLE_ROWS} />);
        expect(
            screen.getByText(
                koMessage('widgets.financials.GrowthAnalysisSection.dd9f11')
            )
        ).toBeInTheDocument();
    });

    it('renders per-share growth labels for 3Y/5Y/10Y', () => {
        render(<GrowthAnalysisSection rows={SAMPLE_ROWS} />);
        // Latest row (index 0 = 2024) per-share growth
        expect(
            screen.getByText(
                koMessage('widgets.financials.GrowthAnalysisSection.c0a3ad')
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('widgets.financials.GrowthAnalysisSection.18de8f')
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('widgets.financials.GrowthAnalysisSection.960ca9')
            )
        ).toBeInTheDocument();
    });

    it('formats growth fractions as percentages', () => {
        render(<GrowthAnalysisSection rows={SAMPLE_ROWS} />);
        // YoY table: 매출/순이익/EPS = 2 each (6), FCF = 1 (2023 null) → 7;
        // per-share table: 3Y + 5Y = 2 (10Y null). Total 9 percentage cells.
        expect(screen.getAllByText(/%/)).toHaveLength(9);
    });

    it('renders the "-" placeholder for null growth values', () => {
        render(<GrowthAnalysisSection rows={SAMPLE_ROWS} />);
        // null FCF growth (2023) + null 10Y per-share → 2 "-" placeholders
        expect(screen.getAllByText('-')).toHaveLength(2);
    });

    it('renders fiscal year columns', () => {
        render(<GrowthAnalysisSection rows={SAMPLE_ROWS} />);
        // 2023: YoY table header only (1). 2024: YoY header + per-share table
        // header (the per-share table's single column is the latest year) → 2.
        expect(screen.getAllByText('2023')).toHaveLength(1);
        expect(screen.getAllByText('2024')).toHaveLength(2);
    });
});
