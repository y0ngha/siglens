import { render, screen } from '@testing-library/react';
import {
    AccrualRatioTooltip,
    FcfTooltip,
    NetDebtProviderTooltip,
    NetDebtTooltip,
    CapExTooltip,
    FcfMarginTooltip,
    GrossMarginTooltip,
} from '@/widgets/financials/financialsTooltips';

describe('financialsTooltips', () => {
    it('FcfTooltip renders FCF explanation text', () => {
        render(<div>{FcfTooltip}</div>);
        expect(
            screen.getByText(/설비투자\(CapEx\)를 빼고/)
        ).toBeInTheDocument();
        expect(
            screen.getByText(/배당, 자사주, 빚 상환의 재원/)
        ).toBeInTheDocument();
    });

    it('NetDebtTooltip renders net debt explanation text', () => {
        render(<div>{NetDebtTooltip}</div>);
        expect(
            screen.getByText(/총차입금에서 현금과 단기투자자산을 뺀 값/)
        ).toBeInTheDocument();
        expect(screen.getByText(/순현금/)).toBeInTheDocument();
    });

    it('NetDebtProviderTooltip은 제공처가 계산한 값이라고 말한다', () => {
        render(<div>{NetDebtProviderTooltip}</div>);
        expect(
            screen.getByText(/데이터 제공처가 계산한 순부채/)
        ).toBeInTheDocument();
        expect(screen.getByText(/순현금/)).toBeInTheDocument();
    });

    it('CapExTooltip renders capital expenditure explanation text', () => {
        render(<div>{CapExTooltip}</div>);
        expect(
            screen.getByText(/공장이나 설비처럼 미래를 위해 투자한 돈/)
        ).toBeInTheDocument();
        expect(screen.getByText(/성장 투자로 봐요/)).toBeInTheDocument();
    });

    it('FcfMarginTooltip renders FCF margin explanation text', () => {
        render(<div>{FcfMarginTooltip}</div>);
        expect(
            screen.getByText(/매출 100원당 잉여현금흐름이 몇 원/)
        ).toBeInTheDocument();
        expect(
            screen.getByText(/매출을 현금으로 잘 바꾼다/)
        ).toBeInTheDocument();
    });

    it('GrossMarginTooltip renders gross margin explanation text', () => {
        render(<div>{GrossMarginTooltip}</div>);
        expect(
            screen.getByText(/매출에서 원가를 뺀 매출총이익이 매출의/)
        ).toBeInTheDocument();
        expect(screen.getByText(/기본 수익성이 좋다/)).toBeInTheDocument();
    });

    it('AccrualRatioTooltip은 무엇을 무엇으로 나눈 값인지 설명한다', () => {
        render(<div>{AccrualRatioTooltip}</div>);
        expect(
            screen.getByText(/영업으로 들어온 현금을 순이익으로 나눈 값/)
        ).toBeInTheDocument();
        expect(
            screen.getByText(/적자인 기간에는 계산하지 않아요/)
        ).toBeInTheDocument();
    });
});
