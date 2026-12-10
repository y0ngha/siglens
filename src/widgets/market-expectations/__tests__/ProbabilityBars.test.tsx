import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProbabilityBars } from '../ProbabilityBars';

const BARS = [
    { id: 'a', label: '동결', pct: 25, weekAgo: '1주 전 90%' },
    { id: 'b', label: '25bp 인상', pct: 75, weekAgo: null },
];

describe('ProbabilityBars', () => {
    it('막대 폭은 확률(%)이고 같은 숫자가 글자로도 있다', () => {
        render(<ProbabilityBars bars={BARS} />);

        const fills = screen.getAllByTestId('probability-fill');
        expect(fills.map(fill => fill.style.width)).toEqual(['25%', '75%']);
        expect(screen.getByText('25%')).toBeInTheDocument();
        expect(screen.getByText('75%')).toBeInTheDocument();
        expect(screen.getByText('동결')).toBeInTheDocument();
    });

    it('pctText가 있으면 숫자 대신 적고 막대 폭은 pct를 따른다', () => {
        render(
            <ProbabilityBars
                bars={[
                    {
                        id: 'z',
                        label: '묶음',
                        pct: 0,
                        pctText: '5% 미만',
                        weekAgo: null,
                    },
                ]}
            />
        );

        expect(screen.getByText('5% 미만')).toBeInTheDocument();
        expect(screen.queryByText('0%')).not.toBeInTheDocument();
        expect(screen.getByTestId('probability-fill')).toHaveStyle({
            width: '0%',
        });
    });

    it('1주 전 문구는 있는 줄에만 보인다', () => {
        render(<ProbabilityBars bars={BARS} />);

        expect(screen.getAllByText(/1주 전/)).toHaveLength(1);
    });

    it('막대는 보조기기에서 숨기고 불투명도를 쓰지 않는다', () => {
        const { container } = render(<ProbabilityBars bars={BARS} />);

        expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(
            2
        );
        expect(container.innerHTML).not.toMatch(/opacity/);
    });

    it('거래가 적은 행은 낮춘 색 토큰을 쓴다', () => {
        render(<ProbabilityBars bars={BARS} muted />);

        const [fill] = screen.getAllByTestId('probability-fill');
        expect(fill?.className).toContain('bg-secondary-500');
        expect(fill?.className).not.toContain('bg-primary-500');
    });

    it('범위를 벗어난 값은 막대 폭을 0~100%로 누른다', () => {
        render(
            <ProbabilityBars
                bars={[
                    { id: 'x', label: 'x', pct: 130, weekAgo: null },
                    { id: 'y', label: 'y', pct: -5, weekAgo: null },
                ]}
            />
        );

        expect(
            screen
                .getAllByTestId('probability-fill')
                .map(fill => fill.style.width)
        ).toEqual(['100%', '0%']);
    });
});
