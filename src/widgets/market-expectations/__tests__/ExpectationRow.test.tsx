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

    describe('사건 행', () => {
        const EVENT_ROW: ExpectationRowModel = {
            ...PREDICTION_ROW,
            id: 'kalshi:event-shutdown:2026-12-12',
            meaning: { kind: 'event', topic: 'shutdown', date: '2026-12-12' },
            value: {
                kind: 'outcomes',
                bars: [
                    {
                        id: 'no',
                        label: { kind: 'yesNo', yes: false },
                        pct: 90,
                        weekAgoPct: null,
                    },
                    {
                        id: 'yes',
                        label: { kind: 'yesNo', yes: true },
                        pct: 10,
                        weekAgoPct: null,
                    },
                ],
            },
            question: 'Government shutdown on Dec 12, 2026?',
        };

        it('이름 아래에 원래 질문을 그대로 적고 결과는 예/아니요로 읽는다', async () => {
            await renderRow(EVENT_ROW);

            expect(
                screen.getByRole('heading', {
                    name: '12월 12일 미국 정부 셧다운',
                })
            ).toBeInTheDocument();
            expect(
                screen.getByText(
                    '원래 질문: Government shutdown on Dec 12, 2026?'
                )
            ).toBeInTheDocument();
            expect(screen.getByText('예')).toBeInTheDocument();
            expect(screen.getByText('아니요')).toBeInTheDocument();
            expect(
                screen.getByText(copy.source.prediction)
            ).toBeInTheDocument();
        });

        it('이름을 모르는 사건도 같은 틀이다: 제목은 예측시장 사건, 질문은 원래 질문 줄, 출처는 예측시장 참가자 전망', async () => {
            await renderRow({
                ...EVENT_ROW,
                meaning: {
                    kind: 'raw',
                    text: 'Iran ceasefire by March 31?',
                },
                question: 'Iran ceasefire by March 31?',
            });

            expect(
                screen.getByRole('heading', { name: copy.rawEventHeading })
            ).toBeInTheDocument();
            expect(
                screen.getByText('원래 질문: Iran ceasefire by March 31?')
            ).toBeInTheDocument();
            expect(
                screen.getByText(copy.source.prediction)
            ).toBeInTheDocument();
        });

        it('질문이 없으면 질문 줄이 없다', async () => {
            await renderRow({ ...EVENT_ROW, question: null });

            expect(screen.queryByText(/원래 질문/)).not.toBeInTheDocument();
        });

        it('관련 이슈가 있으면 이슈 페이지로 가는 링크를 둔다', async () => {
            const { container } = await renderServer(
                <ul>
                    <ExpectationRow
                        row={EVENT_ROW}
                        relatedIssue={{
                            slug: 'us-shutdown-20261210',
                            title: '연방정부 셧다운 위기',
                        }}
                    />
                </ul>
            );

            const link = within(container).getByRole('link', {
                name: '연방정부 셧다운 위기',
            });
            expect(link).toHaveAttribute(
                'href',
                '/market/issues/us-shutdown-20261210'
            );
            expect(
                within(container).getByText(copy.relatedIssue)
            ).toBeInTheDocument();
        });

        it('관련 이슈가 없으면 링크를 두지 않는다', async () => {
            const { container } = await renderRow(EVENT_ROW);

            expect(container.querySelectorAll('a')).toHaveLength(0);
        });
    });

    describe('캘린더 예상치', () => {
        it('예상치와 예측시장의 비교를 한 줄로 보인다', async () => {
            await renderRow({
                ...PREDICTION_ROW,
                estimate: { value: 0.3, unit: '%', comparison: 'above' },
            });

            expect(
                screen.getByText(
                    '경제 일정 예상치 0.3% 예측시장은 예상치보다 높게 봐요.'
                )
            ).toBeInTheDocument();
        });

        it('비교할 수 없으면 예상치 숫자만 보인다', async () => {
            await renderRow({
                ...PREDICTION_ROW,
                estimate: { value: 180, unit: 'K', comparison: null },
            });

            expect(
                screen.getByText('경제 일정 예상치 180K')
            ).toBeInTheDocument();
            expect(screen.queryByText(/예측시장은/)).not.toBeInTheDocument();
        });

        it.each([
            ['below', '낮게'],
            ['in_line', '비슷하게'],
        ] as const)('%s 비교는 문구가 다르다', async (comparison, word) => {
            await renderRow({
                ...PREDICTION_ROW,
                estimate: { value: 0.3, unit: '%', comparison },
            });

            expect(screen.getByText(new RegExp(word))).toBeInTheDocument();
        });

        it('예상치가 없으면 줄이 없다', async () => {
            await renderRow(PREDICTION_ROW);

            expect(
                screen.queryByText(/경제 일정 예상치/)
            ).not.toBeInTheDocument();
        });
    });

    describe('새 결과 이름', () => {
        it('연간 인하 횟수는 번 단위로 읽고 "이상"을 붙인다', async () => {
            await renderRow({
                ...PREDICTION_ROW,
                meaning: { kind: 'fedCutsYear', year: '2026' },
                value: {
                    kind: 'outcomes',
                    bars: [
                        {
                            id: 'a',
                            label: { kind: 'count', count: 0, orMore: false },
                            pct: 95,
                            weekAgoPct: null,
                        },
                        {
                            id: 'b',
                            label: { kind: 'count', count: 12, orMore: true },
                            pct: 5,
                            weekAgoPct: null,
                        },
                    ],
                },
            });

            expect(
                screen.getByRole('heading', {
                    name: '2026년 연준 금리 인하 횟수',
                })
            ).toBeInTheDocument();
            expect(screen.getByText('0번')).toBeInTheDocument();
            expect(screen.getByText('12번 이상')).toBeInTheDocument();
        });

        it.each([
            ['bok', '한국은행'],
            ['boj', '일본은행'],
            ['ecb', '유럽중앙은행(ECB)'],
        ] as const)(
            '%s 금리 결정 줄은 은행 이름과 회의 날짜로 보인다',
            async (bank, name) => {
                await renderRow({
                    ...PREDICTION_ROW,
                    meaning: { kind: 'centralBank', bank, date: '2027-01-13' },
                });

                expect(
                    screen.getByRole('heading', {
                        name: `1월 13일 ${name} 금리 결정`,
                    })
                ).toBeInTheDocument();
            }
        );
    });
});
