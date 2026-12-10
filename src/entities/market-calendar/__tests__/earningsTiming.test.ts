import { describe, expect, it } from 'vitest';
import type { AnalystEarningsHint } from '@/entities/analyst-views/model';
import { earningsTimingFromHint } from '../lib/earningsTiming';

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
