import { fireEvent, render, screen, within } from '@testing-library/react';
import type { BalanceSheetRow } from '@y0ngha/siglens-core';
import { koMessage } from '@/shared/test-utils/koMessage';
import { MESSAGE_CATALOGS } from '@/shared/test-utils/messageCatalogs';
import { BalanceSheetSection } from '@/widgets/financials/sections/BalanceSheetSection';

const SAMPLE_ROWS: BalanceSheetRow[] = [
    {
        fiscalYear: '2024',
        period: 'FY',
        date: '2024-12-31',
        totalAssets: 10_000_000_000,
        totalCurrentAssets: 4_000_000_000,
        totalLiabilities: 6_000_000_000,
        totalCurrentLiabilities: 2_000_000_000,
        cashAndShortTermInvestments: 1_500_000_000,
        totalDebt: 3_000_000_000,
        netDebt: 1_500_000_000,
        totalStockholdersEquity: 4_000_000_000,
        currentRatio: 2.0,
    },
    {
        fiscalYear: '2023',
        period: 'FY',
        date: '2023-12-31',
        totalAssets: 8_000_000_000,
        totalCurrentAssets: 3_000_000_000,
        totalLiabilities: 5_000_000_000,
        totalCurrentLiabilities: 1_800_000_000,
        cashAndShortTermInvestments: 1_000_000_000,
        totalDebt: 2_500_000_000,
        netDebt: 1_500_000_000,
        totalStockholdersEquity: 3_000_000_000,
        currentRatio: 1.67,
    },
];

/** 순부채 줄. 셀은 과거에서 최신 순이다. */
const netDebtRow = (): HTMLElement => {
    const row = screen.getByText('순부채').closest('tr');
    if (row === null) throw new Error('no net debt row');
    return row;
};
const netDebtCells = (): (string | null)[] =>
    within(netDebtRow())
        .getAllByRole('cell')
        .map(cell => cell.textContent);
const openHelp = (): string | null => {
    fireEvent.click(within(netDebtRow()).getByRole('button'));
    return screen.getByRole('tooltip').textContent;
};
const { netDebt, netDebtMixed, netDebtProvider } =
    MESSAGE_CATALOGS.ko.widgets.financials.tooltip;
const COUNTED_HELP = netDebt.join('');
const MIXED_HELP = netDebtMixed.join('');
const PROVIDER_HELP = netDebtProvider.join('');

describe('BalanceSheetSection 순부채 줄', () => {
    const [latest, previous] = SAMPLE_ROWS;
    if (latest === undefined || previous === undefined)
        throw new Error('two sample rows expected');

    it('공급자의 값이 아니라 단기투자자산까지 뺀 값을 보여 주고 그 기준을 설명한다', () => {
        // 공급자는 현금성 자산만 빼 순부채로 세지만, 단기투자자산까지 세면 순현금이다.
        render(
            <BalanceSheetSection
                rows={[
                    {
                        ...latest,
                        totalDebt: 3_000_000_000,
                        netDebt: 2_500_000_000,
                        cashAndShortTermInvestments: 5_000_000_000,
                    },
                    previous,
                ]}
            />
        );
        expect(netDebtCells()).toEqual(['US$15억', '-US$20억']);
        expect(openHelp()).toBe(COUNTED_HELP);
    });

    it('모든 기간이 공급자의 값이면 그렇게 설명한다', () => {
        render(
            <BalanceSheetSection
                rows={[
                    { ...latest, totalDebt: null },
                    { ...previous, totalDebt: null },
                ]}
            />
        );
        expect(netDebtCells()).toEqual(['US$15억', 'US$15억']);
        expect(openHelp()).toBe(PROVIDER_HELP);
    });

    it.each([
        ['최근 기간', { ...latest, totalDebt: null }, previous],
        ['지난 기간', latest, { ...previous, totalDebt: null }],
    ])('%s만 공급자의 값이면 두 기준을 함께 설명한다', (_, first, second) => {
        render(<BalanceSheetSection rows={[first, second]} />);
        expect(netDebtCells()).toEqual(['US$15억', 'US$15억']);
        expect(openHelp()).toBe(MIXED_HELP);
    });

    it('값이 없는 기간은 빈 칸이고 도움말을 정할 때 세지 않는다', () => {
        render(
            <BalanceSheetSection
                rows={[
                    { ...latest, totalDebt: null, netDebt: null },
                    { ...previous, totalDebt: null },
                ]}
            />
        );
        expect(netDebtCells()).toEqual(['US$15억', '-']);
        expect(openHelp()).toBe(PROVIDER_HELP);
    });

    it('값이 하나도 없으면 계산하는 기준을 설명한다', () => {
        render(
            <BalanceSheetSection
                rows={[{ ...latest, totalDebt: null, netDebt: null }]}
            />
        );
        expect(netDebtCells()).toEqual(['-']);
        expect(openHelp()).toBe(COUNTED_HELP);
    });
});

describe('BalanceSheetSection', () => {
    it('renders empty card when no rows provided', () => {
        render(<BalanceSheetSection rows={[]} />);
        expect(
            screen.getByText(
                koMessage('widgets.financials.section.emptySection')
            )
        ).toBeInTheDocument();
    });

    it('renders section heading', () => {
        render(<BalanceSheetSection rows={SAMPLE_ROWS} />);
        expect(
            screen.getByRole('heading', {
                name: koMessage('widgets.financials.section.balanceSheet'),
            })
        ).toBeInTheDocument();
    });

    it('renders total assets label', () => {
        render(<BalanceSheetSection rows={SAMPLE_ROWS} />);
        // 총자산 appears in chart legend (1) + table row (1)
        expect(screen.getAllByText('총자산')).toHaveLength(2);
    });

    it('renders total liabilities label', () => {
        render(<BalanceSheetSection rows={SAMPLE_ROWS} />);
        // 총부채 appears in chart legend (1) + table row (1)
        expect(screen.getAllByText('총부채')).toHaveLength(2);
    });

    it('renders net debt label', () => {
        render(<BalanceSheetSection rows={SAMPLE_ROWS} />);
        expect(screen.getByText('순부채')).toBeInTheDocument();
    });

    it('renders cash label', () => {
        render(<BalanceSheetSection rows={SAMPLE_ROWS} />);
        expect(screen.getByText('현금')).toBeInTheDocument();
    });

    it('renders equity label', () => {
        render(<BalanceSheetSection rows={SAMPLE_ROWS} />);
        // 자본 appears in chart legend (1) + table row (1)
        expect(screen.getAllByText('자본')).toHaveLength(2);
    });

    it('renders current ratio label', () => {
        render(<BalanceSheetSection rows={SAMPLE_ROWS} />);
        expect(
            screen.getByText(
                koMessage('widgets.financials.BalanceSheetSection.835374')
            )
        ).toBeInTheDocument();
    });

    it('renders trend chart SVG', () => {
        const { container } = render(
            <BalanceSheetSection rows={SAMPLE_ROWS} />
        );
        expect(container.querySelector('svg')).toBeInTheDocument();
    });

    it('renders fiscal year columns oldest→newest', () => {
        render(<BalanceSheetSection rows={SAMPLE_ROWS} />);
        // Year labels appear in chart axis (1) + table column header (1)
        expect(screen.getAllByText('2023')).toHaveLength(2);
        expect(screen.getAllByText('2024')).toHaveLength(2);
    });
});
