import { render } from '@testing-library/react';
import type { HomeCardFacts } from '../../_lib/homeCardFacts';
import { HomeCardChart } from '../HomeCardChart';

const facts = (
    closes: readonly number[],
    averages: HomeCardFacts['averages'] = null
) => ({ closes, averages }) as HomeCardFacts;

const lines = (container: HTMLElement) => [
    ...container.querySelectorAll('polyline'),
];

describe('HomeCardChart', () => {
    it('종가가 둘보다 적으면 그리지 않는다', () => {
        const { container } = render(
            <HomeCardChart facts={facts([1])} highlightBars={0} />
        );
        expect(container).toBeEmptyDOMElement();
    });

    it.each([
        [[1, 2, 3, 4], 'stroke-chart-bullish'],
        [[4, 3, 2, 1], 'stroke-chart-bearish'],
    ])('문장이 말한 구간만 등락 색으로 짚는다', (closes, color) => {
        const { container } = render(
            <HomeCardChart facts={facts(closes)} highlightBars={2} />
        );
        const [, highlight] = lines(container);
        expect(highlight).toHaveClass(color);
        expect(highlight?.getAttribute('points')?.split(' ')).toHaveLength(3);
    });

    it('평균선이 있으면 짚는 대신 두 선을 끝에 맞춰 그린다', () => {
        const { container } = render(
            <HomeCardChart
                facts={facts([1, 2, 3], { fast: [null, 2], slow: [1, 1, 1] })}
                highlightBars={2}
            />
        );
        expect(lines(container)).toHaveLength(3);
        expect(lines(container).at(-1)?.getAttribute('points')).toMatch(
            /^300\.0,/
        );
    });
});
