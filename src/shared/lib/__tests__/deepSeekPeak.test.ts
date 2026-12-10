import { describe, expect, it } from 'vitest';
import { isDeepSeekPeak } from '../deepSeekPeak';

// 2026-12-07은 월요일, 12-11은 금요일, 12-12는 토요일, 12-13은 일요일.
const at = (day: string, time: string) => new Date(`${day}T${time}Z`);

describe('isDeepSeekPeak', () => {
    it.each([
        ['2026-12-07', '00:59:59.999', false],
        ['2026-12-07', '01:00:00', true],
        ['2026-12-07', '04:04:59.999', true],
        ['2026-12-07', '04:05:00', false],
        ['2026-12-07', '05:59:59.999', false],
        ['2026-12-07', '06:00:00', true],
        ['2026-12-07', '10:04:59.999', true],
        ['2026-12-07', '10:05:00', false],
        ['2026-12-07', '23:00:00', false],
    ])('월요일 %s %s -> %s', (day, time, expected) => {
        expect(isDeepSeekPeak(at(day, time))).toBe(expected);
    });

    it('금요일 창 안은 피크다', () => {
        expect(isDeepSeekPeak(at('2026-12-11', '08:00:00'))).toBe(true);
    });

    it('토요일·일요일은 창 안이어도 피크가 아니다', () => {
        expect(isDeepSeekPeak(at('2026-12-12', '02:00:00'))).toBe(false);
        expect(isDeepSeekPeak(at('2026-12-13', '08:00:00'))).toBe(false);
    });

    it('요일은 UTC 기준이다: 일요일 23시 UTC 직후 월요일 01:00 UTC는 피크', () => {
        expect(isDeepSeekPeak(at('2026-12-06', '23:30:00'))).toBe(false);
        expect(isDeepSeekPeak(at('2026-12-07', '01:30:00'))).toBe(true);
    });
});
