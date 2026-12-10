import type { SnapshotExpectationRow } from '@/entities/market-article/model';
import { buildSnapshotExpectations } from '../buildSnapshotExpectations';
import {
    EXPECTATIONS_AS_OF,
    FUTURES_LATER_FOMC,
    FUTURES_NEXT_FOMC,
    PREDICTION_CPI,
    PREDICTION_NEXT_FOMC,
    PREDICTION_PAYROLLS,
    buildExpectationsDisplayFixture,
} from './fixtures/expectationsDisplay';

function subjectOf(meaning: SnapshotExpectationRow['meaning']): string {
    if (meaning.kind === 'fomc') return `fomc:${meaning.date}`;
    if (meaning.kind === 'macro') return `macro:${meaning.series}`;
    return meaning.kind;
}

const NOW = new Date('2026-12-09T21:24:00.000Z');

describe('buildSnapshotExpectations', () => {
    it('다음 FOMC의 선물·예측시장 줄과 CPI·고용 예측시장 줄만 싣고 뒤 회의 누적 경로는 뺀다', () => {
        const result = buildSnapshotExpectations(
            buildExpectationsDisplayFixture(),
            NOW
        );

        expect(
            result?.rows.map(row => [subjectOf(row.meaning), row.sourceKind])
        ).toEqual([
            ['fomc:2027-01-27', 'futures'],
            ['fomc:2027-01-27', 'prediction_market'],
            ['macro:cpi', 'prediction_market'],
            ['macro:payrolls', 'prediction_market'],
        ]);
        expect(result?.asOf).toBe(EXPECTATIONS_AS_OF);
    });

    it('반영 판정은 선물 줄에만 있고 예측시장 줄은 값이 있어도 null이다', () => {
        const result = buildSnapshotExpectations(
            buildExpectationsDisplayFixture({
                rates: [
                    FUTURES_NEXT_FOMC,
                    { ...PREDICTION_NEXT_FOMC, reflection: 'mostly' },
                ],
            }),
            NOW
        );

        expect(
            result?.rows
                .slice(0, 2)
                .map(row => [row.sourceKind, row.reflection])
        ).toEqual([
            ['futures', 'largely'],
            ['prediction_market', null],
        ]);
    });

    it('선물 줄이 앞서도록 정렬한다(예측시장 줄이 먼저 와도)', () => {
        const result = buildSnapshotExpectations(
            buildExpectationsDisplayFixture({
                rates: [PREDICTION_NEXT_FOMC, FUTURES_NEXT_FOMC],
            }),
            NOW
        );

        expect(result?.rows.map(row => row.sourceKind).slice(0, 2)).toEqual([
            'futures',
            'prediction_market',
        ]);
    });

    it('거래가 적은 줄은 싣지 않는다', () => {
        const result = buildSnapshotExpectations(
            buildExpectationsDisplayFixture({
                rates: [FUTURES_NEXT_FOMC],
                macro: [{ ...PREDICTION_CPI, thin: true }, PREDICTION_PAYROLLS],
            }),
            NOW
        );

        expect(
            result?.rows.map(row =>
                row.meaning.kind === 'macro' ? row.meaning.series : 'fomc'
            )
        ).toEqual(['fomc', 'payrolls']);
    });

    it('26시간보다 오래된 줄은 싣지 않는다', () => {
        const stale = '2026-12-08T19:00:00.000Z';
        const result = buildSnapshotExpectations(
            buildExpectationsDisplayFixture({
                rates: [{ ...FUTURES_NEXT_FOMC, asOf: stale }],
                macro: [PREDICTION_CPI],
            }),
            NOW
        );

        expect(result?.rows.map(row => row.meaning.kind)).toEqual(['macro']);
    });

    it('결과는 확률이 큰 4개까지만 두고 화면 순서를 지킨다', () => {
        const bars = [5, 10, 30, 40, 15].map((pct, index) => ({
            id: `b${index}`,
            label: {
                kind: 'bounds' as const,
                lower: index,
                upper: index + 1,
                unit: '%',
            },
            pct,
            weekAgoPct: null,
        }));
        const result = buildSnapshotExpectations(
            buildExpectationsDisplayFixture({
                rates: [],
                macro: [
                    {
                        ...PREDICTION_CPI,
                        value: { kind: 'outcomes', bars },
                    },
                ],
            }),
            NOW
        );

        expect(result?.rows[0].outcomes.map(outcome => outcome.pct)).toEqual([
            10, 30, 40, 15,
        ]);
    });

    it('CPI 계열은 가장 앞선 하나만 싣는다', () => {
        const result = buildSnapshotExpectations(
            buildExpectationsDisplayFixture({
                rates: [],
                macro: [
                    PREDICTION_CPI,
                    {
                        ...PREDICTION_CPI,
                        id: 'kalshi:core',
                        meaning: {
                            kind: 'macro',
                            series: 'coreCpiYoy',
                            period: '2026-11',
                        },
                    },
                ],
            }),
            NOW
        );

        expect(result?.rows).toHaveLength(1);
    });

    it('싣을 줄이 하나도 없으면 null이다', () => {
        expect(
            buildSnapshotExpectations(
                buildExpectationsDisplayFixture({ rates: [], macro: [] }),
                NOW
            )
        ).toBeNull();
        expect(
            buildSnapshotExpectations(
                buildExpectationsDisplayFixture({
                    rates: [FUTURES_LATER_FOMC],
                    macro: [],
                }),
                NOW
            )
        ).toBeNull();
    });

    describe('결정이 난 회의는 다음 FOMC가 아니다', () => {
        const meetingRow = (date: string, asOf: string) => ({
            ...FUTURES_NEXT_FOMC,
            meaning: { kind: 'fomc' as const, date },
            asOf,
        });
        const dates = (result: ReturnType<typeof buildSnapshotExpectations>) =>
            result?.rows.map(row => subjectOf(row.meaning));

        it('결정일 당일 성명(ET 14:00) 전이면 그 회의가 다음 회의다', () => {
            // 2026-12-09 13:00 ET = 18:00Z
            const now = new Date('2026-12-09T18:00:00.000Z');
            const result = buildSnapshotExpectations(
                buildExpectationsDisplayFixture({
                    rates: [
                        meetingRow('2026-12-09', '2026-12-09T17:30:00.000Z'),
                        meetingRow('2027-01-27', '2026-12-09T17:30:00.000Z'),
                    ],
                    macro: [],
                }),
                now
            );

            expect(dates(result)).toEqual(['fomc:2026-12-09']);
        });

        it('결정일 당일 19:00Z(ET 14:00) 뒤면 다음 회의를 고른다', () => {
            const now = new Date('2026-12-09T19:00:00.000Z');
            const result = buildSnapshotExpectations(
                buildExpectationsDisplayFixture({
                    rates: [
                        meetingRow('2026-12-09', '2026-12-09T18:30:00.000Z'),
                        meetingRow('2027-01-27', '2026-12-09T18:30:00.000Z'),
                    ],
                    macro: [],
                }),
                now
            );

            expect(dates(result)).toEqual(['fomc:2027-01-27']);
        });

        it('줄의 asOf가 now보다 늦으면 그 시각을 기준으로 지난 회의를 뺀다', () => {
            const now = new Date('2026-12-09T18:00:00.000Z');
            const result = buildSnapshotExpectations(
                buildExpectationsDisplayFixture({
                    rates: [
                        meetingRow('2026-12-09', '2026-12-09T19:30:00.000Z'),
                        meetingRow('2027-01-27', '2026-12-09T19:30:00.000Z'),
                    ],
                    macro: [],
                }),
                now
            );

            expect(dates(result)).toEqual(['fomc:2027-01-27']);
        });

        it('서머타임(EDT)과 표준시(EST) 모두 ET 14:00으로 판정한다', () => {
            // 2027-03-17 14:00 EDT = 18:00Z (전환은 3-14).
            const edtRows = [
                meetingRow('2027-03-17', '2027-03-17T17:00:00.000Z'),
                meetingRow('2027-04-28', '2027-03-17T17:00:00.000Z'),
            ];
            const before = buildSnapshotExpectations(
                buildExpectationsDisplayFixture({ rates: edtRows, macro: [] }),
                new Date('2027-03-17T17:59:00.000Z')
            );
            const after = buildSnapshotExpectations(
                buildExpectationsDisplayFixture({
                    rates: edtRows.map(row => ({
                        ...row,
                        asOf: '2027-03-17T17:59:00.000Z',
                    })),
                    macro: [],
                }),
                new Date('2027-03-17T18:01:00.000Z')
            );

            expect(dates(before)).toEqual(['fomc:2027-03-17']);
            expect(dates(after)).toEqual(['fomc:2027-04-28']);

            // 2026-11-04는 가상 회의일: EST(UTC-5)라 14:00 ET = 19:00Z.
            const estRows = [
                meetingRow('2026-11-04', '2026-11-04T18:00:00.000Z'),
                meetingRow('2026-12-09', '2026-11-04T18:00:00.000Z'),
            ];
            const estBefore = buildSnapshotExpectations(
                buildExpectationsDisplayFixture({ rates: estRows, macro: [] }),
                new Date('2026-11-04T18:30:00.000Z')
            );
            const estAfter = buildSnapshotExpectations(
                buildExpectationsDisplayFixture({
                    rates: estRows.map(row => ({
                        ...row,
                        asOf: '2026-11-04T19:10:00.000Z',
                    })),
                    macro: [],
                }),
                new Date('2026-11-04T19:30:00.000Z')
            );

            expect(dates(estBefore)).toEqual(['fomc:2026-11-04']);
            expect(dates(estAfter)).toEqual(['fomc:2026-12-09']);
        });
    });

    it('스냅샷 asOf는 줄들 중 가장 오래된 시각이다', () => {
        const older = '2026-12-09T20:00:00.000Z';
        const result = buildSnapshotExpectations(
            buildExpectationsDisplayFixture({
                rates: [
                    { ...FUTURES_NEXT_FOMC, asOf: older },
                    PREDICTION_NEXT_FOMC,
                ],
            }),
            NOW
        );

        expect(result?.asOf).toBe(older);
    });
});
