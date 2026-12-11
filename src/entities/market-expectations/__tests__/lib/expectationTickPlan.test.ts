vi.mock('@/shared/config/marketExpectations', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/config/marketExpectations')
    >()),
    CRYPTO_DERIVS_ENABLED: true,
}));

import { describe, expect, it, vi } from 'vitest';
import {
    isDailySnapshotWindow,
    planExpectationsTick,
} from '@/entities/market-expectations/lib/expectationTickPlan';
import type { ExpectationSourceGroup } from '@/entities/market-expectations/model';

const NONE: ReadonlySet<ExpectationSourceGroup> = new Set();
const REQUIRED_GROUPS: readonly ExpectationSourceGroup[] = [
    'kalshi',
    'polymarket',
    'fred',
    'cftc',
    'deribit',
    'zq',
];
const ALL: ReadonlySet<ExpectationSourceGroup> = new Set([
    ...REQUIRED_GROUPS,
    'funding',
]);
const plan = (
    iso: string,
    groupsWrittenToday: ReadonlySet<ExpectationSourceGroup> = NONE
) => planExpectationsTick({ now: new Date(iso), groupsWrittenToday });

describe('시간당 tick 경계(분 < 15)', () => {
    it.each([
        ['2026-12-10T12:00:00Z', true],
        ['2026-12-10T12:14:59Z', true],
        ['2026-12-10T12:15:00Z', false],
        ['2026-12-10T12:45:00Z', false],
    ])('%s -> 새로 받기·결과 기록 %s', (iso, expected) => {
        expect(plan(iso)).toMatchObject({
            refresh: expected,
            outcomes: expected,
        });
    });
});

describe('isDailySnapshotWindow', () => {
    it.each([
        ['2026-12-10T21:59:59Z', false],
        ['2026-12-10T22:00:00Z', true],
        ['2026-12-10T23:59:00Z', true],
    ])('%s -> %s', (iso, expected) => {
        expect(isDailySnapshotWindow(new Date(iso))).toBe(expected);
    });
});

describe('planExpectationsTick', () => {
    it('시간당 tick은 새로 받고 결과 기록을 시도한다', () => {
        expect(plan('2026-12-10T12:05:00Z')).toEqual({
            refresh: true,
            daily: false,
            outcomes: true,
        });
    });

    it('시간당이 아닌 tick은 아무것도 하지 않는다', () => {
        expect(plan('2026-12-10T12:20:00Z')).toEqual({
            refresh: false,
            daily: false,
            outcomes: false,
        });
    });

    it('22:00 첫 tick은 일일 스냅샷과 새로 받기를 함께 한다', () => {
        expect(plan('2026-12-10T22:00:00Z')).toEqual({
            refresh: true,
            daily: true,
            outcomes: true,
        });
    });

    it('22:15 tick도 오늘 행이 하나도 없으면 일일 스냅샷을 쓴다(22:00 tick을 놓친 경우)', () => {
        expect(plan('2026-12-10T22:20:00Z')).toEqual({
            refresh: true,
            daily: true,
            outcomes: false,
        });
    });

    it('오늘 행이 모두 있으면 일일 스냅샷을 다시 쓰지 않는다', () => {
        expect(plan('2026-12-10T23:05:00Z', ALL).daily).toBe(false);
    });

    it('일부 수집 단위가 빠졌으면 다음 시간당 tick에서 다시 쓴다', () => {
        const partial = new Set<ExpectationSourceGroup>(['kalshi', 'fred']);

        expect(plan('2026-12-10T23:05:00Z', partial).daily).toBe(true);
    });

    it('일부가 빠졌어도 시간당이 아닌 tick에서는 다시 쓰지 않는다', () => {
        const partial = new Set<ExpectationSourceGroup>(['kalshi', 'fred']);

        expect(plan('2026-12-10T23:20:00Z', partial).daily).toBe(false);
    });

    it('펀딩비만 빠진 날은 완료로 본다(거래소 대체 때문에 필수가 아니다)', () => {
        const withoutFunding = new Set(REQUIRED_GROUPS);

        expect(plan('2026-12-10T23:05:00Z', withoutFunding).daily).toBe(false);
    });

    it.each(REQUIRED_GROUPS)(
        '필수 수집 단위 %s만 빠져도 다음 시간당 tick에서 다시 쓴다',
        missing => {
            const without = new Set(ALL);
            without.delete(missing);

            expect(plan('2026-12-10T23:05:00Z', without).daily).toBe(true);
        }
    );

    it('22시 전에는 오늘 행이 없어도 일일 스냅샷이 아니다', () => {
        expect(plan('2026-12-10T21:05:00Z').daily).toBe(false);
    });
});
