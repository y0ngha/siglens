import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ExpectationRowModel } from '@/entities/market-expectations/lib/displayModel';
import ko from '../../../../messages/ko.json';
import { ExpectationRow } from '../ExpectationRow';
import { renderServer } from './helpers';

const copy = ko.widgets['market-expectations'];

const FUTURES_ROW: ExpectationRowModel = {
    id: 'zq:2027-01-27',
    meaning: { kind: 'fomc', date: '2027-01-27' },
    tip: 'fedFutures',
    sourceKind: 'futures',
    thin: false,
    reflection: 'largely',
    value: {
        kind: 'outcomes',
        bars: [
            {
                id: 'step:0',
                label: { kind: 'fed', steps: 0, over: false },
                pct: 25,
                weekAgoPct: 90,
            },
            {
                id: 'step:1',
                label: { kind: 'fed', steps: 1, over: false },
                pct: 75,
                weekAgoPct: null,
            },
        ],
    },
    asOf: '2026-12-10T11:00:00.000Z',
};

const PREDICTION_ROW: ExpectationRowModel = {
    ...FUTURES_ROW,
    id: 'kalshi:cpi:2026-11',
    meaning: { kind: 'macro', series: 'cpi', period: '2026-11' },
    tip: 'prediction',
    sourceKind: 'prediction_market',
    reflection: null,
    value: {
        kind: 'outcomes',
        bars: [
            {
                id: 'b',
                label: { kind: 'bounds', lower: 0.2, upper: 0.3, unit: '%' },
                pct: 60,
                weekAgoPct: 55,
            },
            {
                id: 'gt',
                label: { kind: 'bounds', lower: 0.3, upper: null, unit: '%' },
                pct: 25,
                weekAgoPct: null,
            },
            {
                id: 'lt',
                label: { kind: 'bounds', lower: null, upper: 0.2, unit: '%' },
                pct: 15,
                weekAgoPct: null,
            },
        ],
    },
};

const SCALAR_ROW: ExpectationRowModel = {
    id: 'fred:T10Y2Y',
    meaning: { kind: 'bond', series: 'T10Y2Y' },
    tip: 'curveSpread',
    sourceKind: 'bond_market',
    thin: false,
    reflection: null,
    value: {
        kind: 'scalar',
        scalarKind: 'percentPoint',
        value: 0.52,
        weekAgo: 0.4,
        position: 'high',
    },
    asOf: '2026-12-09T00:00:00.000Z',
};

const renderRow = (row: ExpectationRowModel) =>
    renderServer(
        <ul>
            <ExpectationRow row={row} />
        </ul>
    );

describe('ExpectationRow', () => {
    describe('금리 선물 행', () => {
        it('뜻과 출처 이름, 반영 배지, 막대 결과 이름을 보인다', async () => {
            await renderRow(FUTURES_ROW);

            expect(
                screen.getByRole('heading', { name: '1월 27일 FOMC 금리 결정' })
            ).toBeInTheDocument();
            expect(screen.getByText(copy.source.futures)).toBeInTheDocument();
            expect(
                screen.getByText(copy.reflection.largely)
            ).toBeInTheDocument();
            expect(screen.getByText('동결')).toBeInTheDocument();
            expect(screen.getByText('25bp 인상')).toBeInTheDocument();
        });

        it('1주 전 값은 있는 결과에만 붙는다', async () => {
            await renderRow(FUTURES_ROW);

            expect(screen.getAllByText('1주 전 90%')).toHaveLength(1);
        });

        it('ⓘ 설명은 이 행의 이름을 붙인 버튼이다', async () => {
            await renderRow(FUTURES_ROW);

            expect(
                screen.getByRole('button', {
                    name: '1월 27일 FOMC 금리 결정 설명 보기',
                })
            ).toBeInTheDocument();
        });
    });

    describe('묶인 구간 줄', () => {
        it('확률과 1주 전 값 자리에 "5% 미만"을 적는다', async () => {
            const row: ExpectationRowModel = {
                ...PREDICTION_ROW,
                value: {
                    kind: 'outcomes',
                    bars: [
                        {
                            id: 'a+b',
                            label: {
                                kind: 'bounds',
                                lower: 1,
                                upper: 3,
                                unit: '%',
                            },
                            pct: 0,
                            belowMin: true,
                            weekAgoPct: 0,
                            weekAgoBelowMin: true,
                        },
                    ],
                },
            };
            await renderRow(row);

            expect(screen.getByText('5% 미만')).toBeInTheDocument();
            expect(screen.getByText('1주 전 5% 미만')).toBeInTheDocument();
            expect(screen.queryByText('0%')).not.toBeInTheDocument();
        });
    });

    describe('예측시장 행', () => {
        it('"예측시장 참가자 전망"이라 적고 반영 배지는 없다', async () => {
            await renderRow(PREDICTION_ROW);

            expect(
                screen.getByText(copy.source.prediction)
            ).toBeInTheDocument();
            for (const label of Object.values(copy.reflection)) {
                expect(screen.queryByText(label)).not.toBeInTheDocument();
            }
        });

        it('예측시장 사이트로 가는 링크를 두지 않는다', async () => {
            const { container } = await renderRow(PREDICTION_ROW);

            expect(container.querySelectorAll('a')).toHaveLength(0);
        });

        it('구간 이름을 이하, 사이, 초과로 읽는다', async () => {
            await renderRow(PREDICTION_ROW);

            expect(screen.getByText('0.2% 이하')).toBeInTheDocument();
            expect(screen.getByText('0.2~0.3%')).toBeInTheDocument();
            expect(screen.getByText('0.3% 초과')).toBeInTheDocument();
        });

        it('선물이 아닌 행은 반영 판정이 값에 있어도 배지를 그리지 않는다', async () => {
            await renderRow({ ...PREDICTION_ROW, reflection: 'mostly' });

            expect(
                screen.queryByText(copy.reflection.mostly)
            ).not.toBeInTheDocument();
        });
    });

    describe('거래가 적은 행', () => {
        it('"거래가 적어요"를 적고 낮춘 색으로 그린다', async () => {
            await renderRow({ ...PREDICTION_ROW, thin: true });

            expect(screen.getByText(copy.thin)).toBeInTheDocument();
            const [fill] = screen.getAllByTestId('probability-fill');
            expect(fill?.className).toContain('bg-secondary-500');
        });

        it('보통 행에는 그 문구가 없다', async () => {
            await renderRow(PREDICTION_ROW);

            expect(screen.queryByText(copy.thin)).not.toBeInTheDocument();
        });
    });

    describe('스칼라 행', () => {
        it('값, 1주 전 값, 과거 대비 위치를 보인다', async () => {
            await renderRow(SCALAR_ROW);

            expect(screen.getByText('0.52%p')).toBeInTheDocument();
            expect(screen.getByText('1주 전 0.40%p')).toBeInTheDocument();
            expect(screen.getByText(copy.position.high)).toBeInTheDocument();
        });

        it('순포지션은 부호로 순매수와 순매도를 가른다', async () => {
            const net = (value: number): ExpectationRowModel => ({
                ...SCALAR_ROW,
                meaning: { kind: 'cftc', code: '13874A' },
                tip: 'cftc',
                sourceKind: 'cftc',
                value: {
                    kind: 'scalar',
                    scalarKind: 'netContracts',
                    value,
                    weekAgo: null,
                    position: null,
                },
            });

            const first = await renderRow(net(-12_345));
            expect(
                within(first.container).getByText('순매도 12,345계약')
            ).toBeInTheDocument();
            expect(
                within(first.container).getByText(copy.meaning.cftcSp500)
            ).toBeInTheDocument();
            first.unmount();

            await renderRow(net(2_000));
            expect(screen.getByText('순매수 2,000계약')).toBeInTheDocument();
        });

        it('1주 전 값과 위치가 없으면 그 줄을 그리지 않는다', async () => {
            await renderRow({
                ...SCALAR_ROW,
                value: {
                    kind: 'scalar',
                    scalarKind: 'percent',
                    value: 2.31,
                    weekAgo: null,
                    position: null,
                },
            });

            expect(screen.getByText('2.31%')).toBeInTheDocument();
            expect(screen.queryByText(/1주 전/)).not.toBeInTheDocument();
        });
    });

    it('알려진 이름이 없는 대상은 출처가 준 문장을 그대로 보인다', async () => {
        await renderRow({
            ...PREDICTION_ROW,
            meaning: { kind: 'raw', text: 'Will the Fed cut in an emergency?' },
        });

        expect(
            screen.getByRole('heading', {
                name: 'Will the Fed cut in an emergency?',
            })
        ).toBeInTheDocument();
    });
});
