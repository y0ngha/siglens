vi.mock('@/shared/lib/skillStats', () => ({
    buildSkillStats: () => [
        { key: 'indicator_guide', value: 25 },
        { key: 'candlestick', value: 18 },
        { key: 'support_resistance', value: 1 },
    ],
}));

import { render, screen } from '@testing-library/react';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { StatsBar } from '../StatsBar';

const EMPTY_COUNTS = {
    indicators: 0,
    candlesticks: 0,
    patterns: 0,
    strategies: 0,
    supportResistance: 0,
    fundamental: 0,
    news: 0,
};

describe('StatsBar', () => {
    it('renders stats from buildSkillStats via the shared.lib.skillStats.count catalog', () => {
        render(<StatsBar counts={EMPTY_COUNTS} />);

        expect(screen.getByText('25종 보조지표')).toBeInTheDocument();
        expect(screen.getByText('18개 캔들 패턴')).toBeInTheDocument();
    });

    it('renders an accessible list', () => {
        render(<StatsBar counts={EMPTY_COUNTS} />);

        expect(
            screen.getByRole('list', { name: /시그렌즈 분석 규모/ })
        ).toBeInTheDocument();
    });

    it('list 역할을 명시하고 통계 수만큼만 listitem을 갖는다(구분자는 항목 수에 포함되지 않는다)', () => {
        render(<StatsBar counts={EMPTY_COUNTS} />);

        const list = screen.getByRole('list');
        expect(list).toHaveAttribute('role', 'list');
        expect(screen.getAllByRole('listitem', { hidden: true })).toHaveLength(
            2
        );
        expect(list.querySelectorAll('li')).toHaveLength(2);
    });

    it('구분자 없이 간격으로만 가르고 항목마다 줄 안에서 쪼개지지 않는다', () => {
        render(<StatsBar counts={EMPTY_COUNTS} />);

        for (const item of screen.getAllByRole('listitem')) {
            expect(item.querySelector('[aria-hidden="true"]')).toBeNull();
            expect(item).toHaveClass('whitespace-nowrap');
        }
    });

    it('지지/저항 도구(1개)는 규모 줄에서 뺀다', () => {
        render(<StatsBar counts={EMPTY_COUNTS} />);

        expect(screen.queryByText(/지지\/저항 도구/)).toBeNull();
    });

    // 회귀 가드: `stat.value}{stat.label}` 수동 결합이 돌아오면 `/en` 홈이
    // "25개 분석 스킬" 같은 한국어 카운트 문구를 다시 찍는다.
    it('locale=en에서는 한글이 섞이지 않는다', () => {
        renderWithIntl(<StatsBar counts={EMPTY_COUNTS} />, { locale: 'en' });

        expect(screen.queryByText(/[가-힣]/)).not.toBeInTheDocument();
    });
});
