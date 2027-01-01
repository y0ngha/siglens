import { render, screen } from '@testing-library/react';
import {
    CallOpenInterestTooltip,
    OpenInterestTooltip,
    PutOpenInterestTooltip,
} from '@/widgets/options/utils/openInterestTooltips';

describe('openInterestTooltips', () => {
    it('renders OpenInterestTooltip', () => {
        render(<>{OpenInterestTooltip}</>);
        expect(screen.getByText(/살아있는/)).toBeInTheDocument();
        expect(
            screen.getByText(/그 행사가에 남은 계약이 많다/)
        ).toBeInTheDocument();
        expect(document.body.textContent).not.toContain('베팅');
    });

    it('콜 미결제약정은 산 쪽과 판 쪽이 함께 있다고 설명한다', () => {
        render(<>{CallOpenInterestTooltip}</>);
        expect(
            screen.getByText(/남아 있는 콜 옵션 계약 수/)
        ).toBeInTheDocument();
        expect(screen.getByText(/산 쪽과 판 쪽이 있어서/)).toBeInTheDocument();
        expect(document.body.textContent).not.toContain('베팅');
    });

    it('풋 미결제약정은 산 계약과 판 계약이 함께 있다고 설명한다', () => {
        render(<>{PutOpenInterestTooltip}</>);
        expect(
            screen.getByText(/남아 있는 풋 옵션 계약 수/)
        ).toBeInTheDocument();
        expect(
            screen.getByText(/프리미엄을 받으려고 판 계약도 있어서/)
        ).toBeInTheDocument();
        expect(document.body.textContent).not.toContain('베팅');
    });
});
