import { describe, expect, it } from 'vitest';
import { buildExpectationsDisplay } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import {
    buildCalendarHints,
    hintForCalendarRow,
} from '@/entities/market-expectations/lib/calendarHints';
import {
    CPI_PREDICTION,
    expectation,
    FIXTURE_AS_OF,
    fullInput,
} from '../fixtures/displayFixtures';

const hintsOf = (input = fullInput()) =>
    buildCalendarHints(buildExpectationsDisplay(input));

const CPI_ROW = {
    dateEt: '2026-12-15 13:30:00',
    event: 'Inflation Rate MoM (Nov)',
};
const FOMC_ROW = {
    dateEt: '2027-01-27 19:00:00',
    event: 'Fed Interest Rate Decision',
};

describe('buildCalendarHints', () => {
    it('화면 값이 없으면 힌트도 없다', () => {
        expect(buildCalendarHints(null)).toEqual([]);
    });

    it('금리 결정은 선물 줄을 정본으로 한 줄만 남기고 반영 판정을 싣는다', () => {
        const fomc = hintsOf().filter(hint => hint.prefix === 'fomc');

        expect(fomc).toHaveLength(1);
        expect(fomc[0]).toMatchObject({
            sourceKind: 'futures',
            pct: 75,
            label: { kind: 'fed', steps: 1, over: false },
        });
        expect(fomc[0]?.reflection).not.toBeNull();
    });

    it('선물이 없으면 예측시장 줄이 남고 반영 판정은 없다', () => {
        const fomc = hintsOf(fullInput({ zqRaw: null })).filter(
            hint => hint.prefix === 'fomc'
        );

        expect(fomc).toHaveLength(1);
        expect(fomc[0]).toMatchObject({
            sourceKind: 'prediction_market',
            reflection: null,
            pct: 65,
        });
    });

    it('물가 발표는 접두사와 결과 시각, 최상위 구간을 싣는다', () => {
        expect(hintsOf().find(hint => hint.prefix === 'cpi')).toMatchObject({
            sourceKind: 'prediction_market',
            resolvesAt: '2026-12-15T13:30:00.000Z',
            pct: 60,
            reflection: null,
        });
    });

    it('얇은 시장은 힌트로 쓰지 않는다', () => {
        const thin = expectation({ ...CPI_PREDICTION, quality: 'thin' });
        const hints = hintsOf(
            fullInput({
                latest: {
                    ...fullInput().latest,
                    macro_print: { asOf: FIXTURE_AS_OF, items: [thin] },
                },
            })
        );

        expect(hints.some(hint => hint.prefix === 'cpi')).toBe(false);
    });

    it('금리·물가 줄이 아닌 구역(가격, 채권)은 뽑지 않는다', () => {
        expect(
            hintsOf().every(hint => ['fomc', 'cpi'].includes(hint.prefix))
        ).toBe(true);
    });
});

describe('hintForCalendarRow', () => {
    const hints = hintsOf();

    it('물가 발표 행은 이름과 시각이 맞는 CPI 힌트에 이어진다', () => {
        expect(hintForCalendarRow(hints, CPI_ROW)?.prefix).toBe('cpi');
    });

    it('연준 금리 결정 행은 결정일이 같은 금리 힌트에 이어진다', () => {
        expect(hintForCalendarRow(hints, FOMC_ROW)?.prefix).toBe('fomc');
    });

    it('이름이 다르면(지수 수준 CPI, 소매판매) 이어지지 않는다', () => {
        expect(
            hintForCalendarRow(hints, { ...CPI_ROW, event: 'CPI (Nov)' })
        ).toBeNull();
        expect(
            hintForCalendarRow(hints, {
                ...CPI_ROW,
                event: 'Retail Sales MoM (Nov)',
            })
        ).toBeNull();
    });

    it('발표일이 결과 시각과 이틀 넘게 어긋나면 이어지지 않는다', () => {
        expect(
            hintForCalendarRow(hints, {
                ...CPI_ROW,
                dateEt: '2026-12-18 13:30:00',
            })
        ).toBeNull();
        expect(
            hintForCalendarRow(hints, {
                ...FOMC_ROW,
                dateEt: '2027-01-20 19:00:00',
            })
        ).toBeNull();
    });

    it('시각을 읽을 수 없는 행은 이어지지 않는다', () => {
        expect(
            hintForCalendarRow(hints, { ...FOMC_ROW, dateEt: 'not-a-date' })
        ).toBeNull();
    });

    it('이틀 안에 후보가 둘이면 시각이 가까운 쪽에 이어진다', () => {
        const near = expectation({
            ...CPI_PREDICTION,
            subject: 'cpi:2026-12',
            resolvesAt: '2026-12-16T13:30:00.000Z',
        });
        const both = hintsOf(
            fullInput({
                latest: {
                    ...fullInput().latest,
                    macro_print: {
                        asOf: FIXTURE_AS_OF,
                        items: [CPI_PREDICTION, near],
                    },
                },
            })
        );

        expect(hintForCalendarRow(both, CPI_ROW)?.resolvesAt).toBe(
            '2026-12-15T13:30:00.000Z'
        );
        expect(
            hintForCalendarRow(both, {
                ...CPI_ROW,
                dateEt: '2026-12-16 13:30:00',
            })?.resolvesAt
        ).toBe('2026-12-16T13:30:00.000Z');
    });
});
