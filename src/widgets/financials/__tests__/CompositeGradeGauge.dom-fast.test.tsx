import { render, screen } from '@testing-library/react';
import type { FinancialsCompositeScore } from '@y0ngha/siglens-core';
import { CompositeGradeGauge } from '@/widgets/financials/CompositeGradeGauge';

const SAMPLE_COMPOSITE: FinancialsCompositeScore = {
    score: 78,
    grade: 'B',
    summaryKo: '성장성이 강점, 안정성이 약점',
    strongestAxis: 'growth',
    weakestAxis: 'solvency',
};

describe('CompositeGradeGauge', () => {
    it('renders score and grade', () => {
        render(
            <CompositeGradeGauge
                score={SAMPLE_COMPOSITE.score}
                grade={SAMPLE_COMPOSITE.grade}
                summary={SAMPLE_COMPOSITE.summaryKo}
            />
        );
        expect(screen.getByText('78')).toBeInTheDocument();
        expect(screen.getByText('B')).toBeInTheDocument();
    });

    it('renders summary text', () => {
        render(
            <CompositeGradeGauge
                score={78}
                grade="B"
                summary="성장성이 강점, 안정성이 약점"
            />
        );
        expect(
            screen.getByText('성장성이 강점, 안정성이 약점')
        ).toBeInTheDocument();
    });

    it('renders null score as a dash placeholder', () => {
        render(
            <CompositeGradeGauge
                score={null}
                grade={null}
                summary="데이터 없음"
            />
        );
        expect(screen.getByText('-')).toBeInTheDocument();
        expect(screen.queryByText('null')).not.toBeInTheDocument();
    });

    it('draws the needle only when there is a score', () => {
        const { container, rerender } = render(
            <CompositeGradeGauge score={0} grade="F" summary="테스트" />
        );
        expect(container.querySelector('polygon')).toBeInTheDocument();
        rerender(
            <CompositeGradeGauge
                score={null}
                grade={null}
                summary="데이터 없음"
            />
        );
        expect(container.querySelector('polygon')).not.toBeInTheDocument();
    });

    it('has role="img" on the SVG', () => {
        render(<CompositeGradeGauge score={78} grade="B" summary="테스트" />);
        expect(screen.getByRole('img')).toBeInTheDocument();
    });

    it('has an aria-label on the SVG', () => {
        render(
            <CompositeGradeGauge score={55} grade="C" summary="보통 수준" />
        );
        const img = screen.getByRole('img');
        expect(img).toHaveAttribute('aria-label');
        expect(img.getAttribute('aria-label')).toContain('55');
    });

    it('renders grade A with appropriate styling marker', () => {
        render(
            <CompositeGradeGauge
                score={90}
                grade="A"
                summary="탁월한 재무 상태"
            />
        );
        expect(screen.getByText('90')).toBeInTheDocument();
        expect(screen.getByText('A')).toBeInTheDocument();
    });

    it('renders grade F (worst case)', () => {
        render(
            <CompositeGradeGauge score={0} grade="F" summary="재무 위험 상태" />
        );
        // '0' appears exactly twice: the score display + the '0' axis tick label
        // (other ticks are 25/50/75/100, none match the exact text '0')
        expect(screen.getAllByText('0')).toHaveLength(2);
        expect(screen.getByText('F')).toBeInTheDocument();
    });
});
