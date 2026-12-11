import { describe, expect, it } from 'vitest';
import { isPreviousCloseFutures } from '../lib/futuresFreshness';

describe('isPreviousCloseFutures', () => {
    it.each([
        ['실제 응답처럼 15시 35분 KST 마지막 체결', '2026-12-10T06:35:00.000Z'],
        ['금요일 종가(월요일 아침 글이 쓰는 값)', '2026-12-11T06:45:00.000Z'],
        ['정규장 시작 9시 KST', '2026-12-10T00:00:00.000Z'],
    ])('%s는 종가다', (_label, asOf) => {
        expect(isPreviousCloseFutures({ asOf })).toBe(true);
    });

    it.each([
        ['야간 거래 시작 18시 KST', '2026-12-10T09:00:00.000Z'],
        ['자정 이후 새벽', '2026-12-10T18:00:00.000Z'],
        ['개장 직전 8시 59분 KST', '2026-12-10T23:59:00.000Z'],
    ])('%s는 새 값이다', (_label, asOf) => {
        expect(isPreviousCloseFutures({ asOf })).toBe(false);
    });

    it('18시 직전(17시 59분 KST)은 아직 종가다', () => {
        expect(
            isPreviousCloseFutures({ asOf: '2026-12-10T08:59:00.000Z' })
        ).toBe(true);
    });

    it('시각을 모르거나 읽을 수 없으면 종가로 본다', () => {
        expect(isPreviousCloseFutures({ asOf: null })).toBe(true);
        expect(isPreviousCloseFutures({ asOf: 'nope' })).toBe(true);
    });
});
