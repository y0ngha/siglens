import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { HeadlineCardModel } from '@/entities/market-expectations/lib/displayModel';
import { defined } from '@/shared/test-utils/defined';
import ko from '../../../../messages/ko.json';
import { ExpectationHeadlineCards } from '../ExpectationHeadlineCards';
import { renderServer } from './helpers';

const copy = ko.widgets['market-expectations'];

const CARDS: HeadlineCardModel[] = [
    {
        id: 'rate',
        meaning: { kind: 'fomc', date: '2027-01-27' },
        sourceKind: 'futures',
        value: {
            kind: 'outcome',
            label: { kind: 'fed', steps: 1, over: false },
            pct: 75,
        },
    },
    {
        id: 'macro',
        meaning: { kind: 'macro', series: 'cpi', period: '2026-11' },
        sourceKind: 'prediction_market',
        value: {
            kind: 'outcome',
            label: { kind: 'bounds', lower: 0.2, upper: 0.3, unit: '%' },
            pct: 60,
        },
    },
    {
        id: 'inflation',
        meaning: { kind: 'bond', series: 'T10YIE' },
        sourceKind: 'bond_market',
        value: {
            kind: 'scalar',
            scalarKind: 'percent',
            value: 2.31,
            position: 'mid',
        },
    },
];

describe('ExpectationHeadlineCards', () => {
    it('카드마다 뜻, 가장 높은 결과, 출처 이름을 보인다', async () => {
        await renderServer(
            <ExpectationHeadlineCards cards={CARDS} label="핵심 시장 기대" />
        );

        const list = screen.getByRole('list', { name: '핵심 시장 기대' });
        const items = within(list).getAllByRole('listitem');
        expect(items).toHaveLength(3);
        expect(
            within(defined(items[0])).getByText('25bp 인상')
        ).toBeInTheDocument();
        expect(within(defined(items[0])).getByText('75%')).toBeInTheDocument();
        expect(
            within(defined(items[0])).getByText(copy.source.futures)
        ).toBeInTheDocument();
        expect(
            within(defined(items[1])).getByText(copy.source.prediction)
        ).toBeInTheDocument();
        expect(
            within(defined(items[1])).getByText('0.2~0.3%')
        ).toBeInTheDocument();
        expect(
            within(defined(items[2])).getByText('2.31%')
        ).toBeInTheDocument();
        expect(
            within(defined(items[2])).getByText(copy.position.mid)
        ).toBeInTheDocument();
    });

    it('카드가 없으면 아무것도 그리지 않는다', async () => {
        const { container } = await renderServer(
            <ExpectationHeadlineCards cards={[]} label="핵심 시장 기대" />
        );

        expect(container).toBeEmptyDOMElement();
    });
});
