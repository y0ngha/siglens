import {
    buildUsCloseSnapshot,
    buildUsCloseSnapshotV3,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import type { SnapshotExpectations } from '@/entities/market-article/model';
import { defined } from '@/shared/test-utils/defined';
import { toMarketWrapInput } from '../toMarketWrapInput';
import {
    expectationOutcomeLabel,
    toWrapExpectations,
} from '../toWrapExpectations';

const EXPECTATIONS: SnapshotExpectations = {
    asOf: '2026-12-09T21:00:00.000Z',
    rows: [
        {
            meaning: { kind: 'fomc', date: '2027-01-27' },
            sourceKind: 'futures',
            reflection: 'largely',
            outcomes: [
                { label: { kind: 'fed', steps: -1, over: false }, pct: 20 },
                { label: { kind: 'fed', steps: 0, over: false }, pct: 80 },
            ],
            asOf: '2026-12-09T21:00:00.000Z',
        },
        {
            meaning: { kind: 'macro', series: 'cpi', period: '2026-11' },
            sourceKind: 'prediction_market',
            reflection: null,
            outcomes: [
                {
                    label: {
                        kind: 'bounds',
                        lower: 0.2,
                        upper: 0.3,
                        unit: '%',
                    },
                    pct: 55,
                },
                {
                    label: {
                        kind: 'bounds',
                        lower: 0.3,
                        upper: null,
                        unit: '%',
                    },
                    pct: 30,
                },
            ],
            asOf: '2026-12-09T21:00:00.000Z',
        },
    ],
};

describe('toWrapExpectations', () => {
    it('줄마다 이름, 출처 종류, 결과 문장, 한국 시간 기준 시각을 만든다', () => {
        expect(toWrapExpectations(EXPECTATIONS)).toEqual([
            {
                label: '1월 27일 FOMC 금리 결정',
                sourceKind: 'futures',
                outcomes: '25bp 인하 20%, 동결 80%',
                asOf: '12월 10일 06시(한국 시간)',
                reflection: '상당 부분 가격에 반영됐어요',
            },
            {
                label: '2026년 11월 소비자물가(CPI) 전월 대비',
                sourceKind: 'prediction_market',
                outcomes: '0.2~0.3% 55%, 0.3% 초과 30%',
                asOf: '12월 10일 06시(한국 시간)',
                reflection: null,
            },
        ]);
    });

    it('"반영" 문구는 선물 줄에만 붙는다(예측시장 줄에 판정이 저장돼 있어도 싣지 않는다)', () => {
        const result = toWrapExpectations({
            ...EXPECTATIONS,
            rows: EXPECTATIONS.rows.map(row => ({
                ...row,
                reflection: 'mostly' as const,
            })),
        });

        expect(
            result?.map(row => [row.sourceKind, row.reflection !== null])
        ).toEqual([
            ['futures', true],
            ['prediction_market', false],
        ]);
    });

    it('스냅샷의 예상치와 적중 기록을 core 입력의 estimate·trackRecord로 그대로 옮기고, 없으면 키를 만들지 않는다', () => {
        const [first, second] = EXPECTATIONS.rows;
        const result = toWrapExpectations({
            ...EXPECTATIONS,
            rows: [
                defined(first),
                {
                    ...defined(second),
                    estimate: '0.3%',
                    trackRecord: '지난 6번 중 4번 가장 높은 구간이 맞았어요',
                },
            ],
        });

        expect(result?.[1]).toMatchObject({
            estimate: '0.3%',
            trackRecord: '지난 6번 중 4번 가장 높은 구간이 맞았어요',
        });
        expect('estimate' in (result?.[0] ?? {})).toBe(false);
        expect('trackRecord' in (result?.[0] ?? {})).toBe(false);
    });

    it('없거나 줄이 없으면 undefined다', () => {
        expect(toWrapExpectations(null)).toBeUndefined();
        expect(
            toWrapExpectations({ ...EXPECTATIONS, rows: [] })
        ).toBeUndefined();
    });

    it.each([
        [{ kind: 'fed', steps: 1, over: false }, '25bp 인상'],
        [{ kind: 'fed', steps: 2, over: true }, '50bp 이상 인상'],
        [{ kind: 'fed', steps: -2, over: true }, '50bp 이상 인하'],
        [{ kind: 'target', lower: 3.25, upper: 3.5 }, '3.25~3.50%'],
        [
            { kind: 'bounds', lower: null, upper: 100, unit: '천 명' },
            '100천 명 이하',
        ],
        [
            { kind: 'bounds', lower: 3.9, upper: 4, unit: '%', digits: 1 },
            '3.9~4.0%',
        ],
        [
            { kind: 'bounds', lower: 4, upper: null, unit: '%', digits: 1 },
            '4.0% 초과',
        ],
        [{ kind: 'raw', text: 'Yes' }, 'Yes'],
        [{ kind: 'yesNo', yes: true }, '예'],
        [{ kind: 'yesNo', yes: false }, '아니요'],
        [{ kind: 'count', count: 2, orMore: false }, '2번'],
        [{ kind: 'count', count: 12, orMore: true }, '12번 이상'],
    ] as const)('결과 이름 %j → %s', (spec, expected) => {
        expect(expectationOutcomeLabel(spec)).toBe(expected);
    });
});

describe('toMarketWrapInput: 시장 기대', () => {
    it('v3 스냅샷은 expectations를 core 입력으로 옮긴다', () => {
        const input = toMarketWrapInput(
            buildUsCloseSnapshotV3({ expectations: EXPECTATIONS })
        );

        expect(input.expectations).toHaveLength(2);
        expect(input.expectations?.[0].sourceKind).toBe('futures');
    });

    it('v3에서 못 모았으면 입력에 키가 없고 missing이 core에 그대로 간다', () => {
        const input = toMarketWrapInput(
            buildUsCloseSnapshotV3({
                expectations: null,
                missing: ['expectations'],
            })
        );

        expect('expectations' in input).toBe(false);
        expect(input.missing).toEqual(['expectations']);
    });

    it('v1 스냅샷은 시장 기대 키가 없다(옛 글은 그대로)', () => {
        const input = toMarketWrapInput(buildUsCloseSnapshot());

        expect('expectations' in input).toBe(false);
    });
});
