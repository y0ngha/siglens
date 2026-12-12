import { describe, expect, it } from 'vitest';
import type { AnalystEarningsHint } from '@/entities/analyst-views/model';
import {
    TIMING_DOMINANCE_RATIO,
    TIMING_STRONG_MOVE_PCT,
    earningsTimingFromHint,
    inferTimingFromGaps,
    openGapPctOnDate,
} from '../lib/earningsTiming';

const hint = (
    overrides: Partial<AnalystEarningsHint>
): AnalystEarningsHint => ({
    date: '2026-12-11',
    isEstimate: false,
    session: 'before_market',
    callAt: null,
    ...overrides,
});

describe('earningsTimingFromHint', () => {
    it('확정된 장 시작 전 발표는 bmo다', () => {
        expect(earningsTimingFromHint(hint({}), '2026-12-11')).toBe('bmo');
    });

    it('확정된 장 마감 후 발표는 amc다', () => {
        expect(
            earningsTimingFromHint(
                hint({ session: 'after_market' }),
                '2026-12-11'
            )
        ).toBe('amc');
    });

    it('힌트가 없으면 null이다', () => {
        expect(earningsTimingFromHint(null, '2026-12-11')).toBeNull();
    });

    it('날짜가 다르면 다른 분기의 값이라 null이다', () => {
        expect(
            earningsTimingFromHint(hint({ date: '2026-12-12' }), '2026-12-11')
        ).toBeNull();
    });

    it('추정이거나 확정 여부를 모르면 null이다', () => {
        expect(
            earningsTimingFromHint(hint({ isEstimate: true }), '2026-12-11')
        ).toBeNull();
        expect(
            earningsTimingFromHint(hint({ isEstimate: null }), '2026-12-11')
        ).toBeNull();
    });

    it('장중 발표와 세션 미상은 null이다', () => {
        expect(
            earningsTimingFromHint(
                hint({ session: 'during_market' }),
                '2026-12-11'
            )
        ).toBeNull();
        expect(
            earningsTimingFromHint(hint({ session: null }), '2026-12-11')
        ).toBeNull();
    });
});

describe('inferTimingFromGaps', () => {
    it('시가 갭만 뚜렷하면 장전, 확장 세션만 뚜렷하면 장후다(부호와 무관)', () => {
        expect(inferTimingFromGaps(3.1, 0.2)).toBe('bmo');
        expect(inferTimingFromGaps(-4.5, -0.9)).toBe('bmo');
        expect(inferTimingFromGaps(0.3, 7.4)).toBe('amc');
        expect(inferTimingFromGaps(-0.8, -5)).toBe('amc');
    });

    it('경계: 뚜렷함은 2% 이상, 우세는 다른 쪽의 3배 이상이다', () => {
        expect(TIMING_STRONG_MOVE_PCT).toBe(2);
        expect(TIMING_DOMINANCE_RATIO).toBe(3);
        expect(inferTimingFromGaps(3, 1)).toBe('bmo');
        expect(inferTimingFromGaps(1, 3)).toBe('amc');
        expect(inferTimingFromGaps(2, 0.66)).toBe('bmo');
        expect(inferTimingFromGaps(2, 0.67)).toBeNull();
        expect(inferTimingFromGaps(1.99, 0)).toBeNull();
        expect(inferTimingFromGaps(0.66, 2)).toBe('amc');
        expect(inferTimingFromGaps(0.67, 2)).toBeNull();
        expect(inferTimingFromGaps(0, 1.99)).toBeNull();
    });

    it('실제 사례: ADBE는 시가 -1.24%·시간외 -4.99%라 장후, COST는 둘 다 작아 판정하지 않는다', () => {
        expect(inferTimingFromGaps(-1.24, -4.99)).toBe('amc');
        expect(inferTimingFromGaps(-0.83, 0.53)).toBeNull();
        expect(inferTimingFromGaps(3.11, 0.33)).toBe('bmo');
    });

    it('둘 다 비슷하게 움직였거나 둘 다 잠잠하거나 한쪽을 못 읽었으면 판정하지 않는다', () => {
        expect(inferTimingFromGaps(5, 5)).toBeNull();
        expect(inferTimingFromGaps(0.2, 0.3)).toBeNull();
        expect(inferTimingFromGaps(null, 6)).toBeNull();
        expect(inferTimingFromGaps(6, null)).toBeNull();
    });
});

describe('openGapPctOnDate', () => {
    // 2026-12-09 00:00 UTC, 2026-12-10 00:00 UTC, 2026-12-11 00:00 UTC
    const DAY = 86_400;
    const T9 = Date.parse('2026-12-09T00:00:00Z') / 1000;
    const bars = [
        { time: T9, open: 99, close: 100 },
        { time: T9 + DAY, open: 105, close: 104 },
        { time: T9 + 2 * DAY, open: 110, close: 111 },
    ];

    it('발표일 시가를 전 거래일 종가와 비교한 %다', () => {
        expect(openGapPctOnDate(bars, '2026-12-10')).toBeCloseTo(5, 10);
        expect(openGapPctOnDate(bars, '2026-12-11')).toBeCloseTo(
            (110 / 104 - 1) * 100,
            10
        );
    });

    it('봉 순서가 뒤섞여도 시각순으로 읽는다', () => {
        const more = [
            ...bars,
            { time: T9 + 3 * DAY, open: 1, close: 1 },
            { time: T9 + 4 * DAY, open: 2, close: 2 },
        ];

        for (const shuffled of [
            [...more].reverse(),
            [more[3], more[1], more[4], more[0], more[2]],
            [more[2], more[4], more[0], more[3], more[1]],
        ]) {
            expect(openGapPctOnDate(shuffled, '2026-12-10')).toBeCloseTo(5, 10);
        }
    });

    it('ET 자정으로 찍힌 봉도 같은 날로 읽는다', () => {
        const et = bars.map(bar => ({
            ...bar,
            time: bar.time + 5 * 3600,
        }));

        expect(openGapPctOnDate(et, '2026-12-10')).toBeCloseTo(5, 10);
    });

    it('발표일 봉이 없거나 첫 봉이거나 가격이 0 이하면 null이다', () => {
        expect(openGapPctOnDate(bars, '2026-12-14')).toBeNull();
        expect(openGapPctOnDate(bars, '2026-12-09')).toBeNull();
        expect(openGapPctOnDate([], '2026-12-10')).toBeNull();
        expect(
            openGapPctOnDate(
                [
                    { time: T9, open: 1, close: 0 },
                    { time: T9 + DAY, open: 1, close: 1 },
                ],
                '2026-12-10'
            )
        ).toBeNull();
        expect(
            openGapPctOnDate(
                [
                    { time: T9, open: 1, close: 1 },
                    { time: T9 + DAY, open: 0, close: 1 },
                ],
                '2026-12-10'
            )
        ).toBeNull();
    });
});
