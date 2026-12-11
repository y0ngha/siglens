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
        id: 'strongest',
        value: {
            kind: 'outcome',
            meaning: { kind: 'fomc', date: '2027-01-27' },
            sourceKind: 'futures',
            label: { kind: 'fed', steps: 1, over: false },
            pct: 75,
            weekAgoPct: 60,
            reflection: 'largely',
            date: '2027-01-27',
        },
    },
    {
        id: 'biggestMove',
        value: {
            kind: 'outcome',
            meaning: { kind: 'macro', series: 'cpi', period: '2026-11' },
            sourceKind: 'prediction_market',
            label: { kind: 'bounds', lower: 0.2, upper: 0.3, unit: '%' },
            pct: 60,
            weekAgoPct: 25,
            reflection: null,
            date: '2026-12-15',
        },
    },
    {
        id: 'nearestEvent',
        value: {
            kind: 'outcome',
            meaning: { kind: 'macro', series: 'cpi', period: '2026-11' },
            sourceKind: 'prediction_market',
            label: { kind: 'bounds', lower: 0.2, upper: 0.3, unit: '%' },
            pct: 60,
            weekAgoPct: null,
            reflection: null,
            date: '2026-12-15',
        },
    },
];

async function renderItems(cards: HeadlineCardModel[]) {
    await renderServer(
        <ExpectationHeadlineCards cards={cards} label="핵심 시장 기대" />
    );
    const list = screen.getByRole('list', { name: '핵심 시장 기대' });
    return within(list).getAllByRole('listitem');
}

describe('ExpectationHeadlineCards', () => {
    it('카드마다 제목, 뜻, 가장 높은 결과와 확률, 출처 이름을 보인다', async () => {
        const items = await renderItems(CARDS);

        expect(items).toHaveLength(3);
        const first = within(defined(items[0]));
        expect(first.getByText(copy.card.strongest)).toBeInTheDocument();
        expect(first.getByText('1월 27일 FOMC 금리 결정')).toBeInTheDocument();
        expect(first.getByText('25bp 인상')).toBeInTheDocument();
        expect(first.getByText('75%')).toBeInTheDocument();
        expect(first.getByText(copy.source.futures)).toBeInTheDocument();
        const second = within(defined(items[1]));
        expect(second.getByText(copy.card.biggestMove)).toBeInTheDocument();
        expect(second.getByText('0.2~0.3%')).toBeInTheDocument();
        expect(second.getByText(copy.source.prediction)).toBeInTheDocument();
    });

    it('1주 전 값이 있으면 보이고 없으면 줄을 두지 않는다', async () => {
        const items = await renderItems(CARDS);

        expect(
            within(defined(items[0])).getByText('1주 전 60%')
        ).toBeInTheDocument();
        expect(
            within(defined(items[1])).getByText('1주 전 25%')
        ).toBeInTheDocument();
        expect(
            within(defined(items[2])).queryByText(/1주 전/)
        ).not.toBeInTheDocument();
    });

    it('금리 선물 카드에만 반영 정도를 붙인다', async () => {
        const items = await renderItems(CARDS);

        expect(
            within(defined(items[0])).getByText(copy.reflection.largely)
        ).toBeInTheDocument();
        expect(
            within(defined(items[1])).queryByText(/가격에 반영/)
        ).not.toBeInTheDocument();
        expect(
            within(defined(items[2])).queryByText(/가격에 반영/)
        ).not.toBeInTheDocument();
    });

    it('가장 가까운 큰 일정 카드에만 결과가 정해지는 날을 적는다', async () => {
        const items = await renderItems(CARDS);

        expect(
            within(defined(items[2])).getByText('12월 15일에 정해져요')
        ).toBeInTheDocument();
        expect(
            within(defined(items[0])).queryByText(/에 정해져요/)
        ).not.toBeInTheDocument();
    });

    it.each([
        ['noWeekAgo', copy.card.noWeekAgo],
        ['noChange', copy.card.noChange],
    ] as const)(
        '한 주 변화 카드가 값을 못 고르면(%s) 자리는 두고 이유만 적는다',
        async (reason, text) => {
            const items = await renderItems([
                { id: 'biggestMove', value: { kind: 'none', reason } },
            ]);

            const card = within(defined(items[0]));
            expect(card.getByText(copy.card.biggestMove)).toBeInTheDocument();
            expect(card.getByText(text)).toBeInTheDocument();
            expect(card.queryByText(/%/)).not.toBeInTheDocument();
        }
    );

    it('카드가 없으면 아무것도 그리지 않는다', async () => {
        const { container } = await renderServer(
            <ExpectationHeadlineCards cards={[]} label="핵심 시장 기대" />
        );

        expect(container).toBeEmptyDOMElement();
    });
});
