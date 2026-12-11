import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { buildUsCloseSnapshot } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import type { SnapshotTreasury } from '@/entities/market-article/model';
import { TreasuryTable } from '../ui/TreasuryTable';

const LABELS = {
    caption: '미국 국채 2년물과 10년물 금리',
    tenor: '만기',
    rate: '금리',
    previous: '전일 금리',
    year2: '2년물',
    year10: '10년물',
    asOf: '2026년 12월 9일 기준',
};

const TREASURY = buildUsCloseSnapshot().treasury as SnapshotTreasury;

describe('TreasuryTable', () => {
    it('2년물과 10년물의 금리와 전일 금리를 소수 둘째 자리로 보인다', () => {
        render(<TreasuryTable labels={LABELS} treasury={TREASURY} />);

        const two = screen.getByRole('row', { name: /2년물/ });
        expect(within(two).getByText('4.12%')).toBeInTheDocument();
        expect(within(two).getByText('4.15%')).toBeInTheDocument();
        const ten = screen.getByRole('row', { name: /10년물/ });
        expect(within(ten).getByText('4.38%')).toBeInTheDocument();
        expect(within(ten).getByText('4.40%')).toBeInTheDocument();
    });

    it('값의 기준일을 표 위에 밝힌다(세션 날짜와 다를 수 있다)', () => {
        render(
            <TreasuryTable
                labels={{ ...LABELS, asOf: '2026년 12월 8일 기준' }}
                treasury={{ ...TREASURY, asOf: '2026-12-08' }}
            />
        );

        expect(screen.getByText('2026년 12월 8일 기준')).toBeInTheDocument();
    });

    it('받지 못한 값은 0이 아니라 -로 그린다', () => {
        render(
            <TreasuryTable
                labels={LABELS}
                treasury={{ ...TREASURY, year10: null, prevYear10: null }}
            />
        );

        const ten = screen.getByRole('row', { name: /10년물/ });
        expect(within(ten).getAllByText('-')).toHaveLength(2);
        expect(within(ten).queryByText('0.00%')).not.toBeInTheDocument();
    });

    it('전일 값이 하나도 없으면 전일 금리 열을 그리지 않는다', () => {
        render(
            <TreasuryTable
                labels={LABELS}
                treasury={{ ...TREASURY, prevYear2: null, prevYear10: null }}
            />
        );

        expect(
            screen.queryByRole('columnheader', { name: '전일 금리' })
        ).not.toBeInTheDocument();
        const two = screen.getByRole('row', { name: /2년물/ });
        expect(within(two).queryByText('-')).not.toBeInTheDocument();
        expect(within(two).getByText('4.12%')).toBeInTheDocument();
    });

    it('전일 값이 하나라도 있으면 열을 그린다', () => {
        render(
            <TreasuryTable
                labels={LABELS}
                treasury={{ ...TREASURY, prevYear2: null }}
            />
        );

        expect(
            screen.getByRole('columnheader', { name: '전일 금리' })
        ).toBeInTheDocument();
    });
});
