import { describe, expect, it } from 'vitest';
import { usOptionExpiryField } from '../optionExpiry';

describe('usOptionExpiryField', () => {
    it('셋째 금요일이 3·6·9·12월이면 분기 만기다', () => {
        expect(usOptionExpiryField('2026-12-18')).toEqual({
            optionExpiry: 'quarterly',
        });
    });

    it('다른 달의 셋째 금요일은 월물 만기다', () => {
        expect(usOptionExpiryField('2027-01-15')).toEqual({
            optionExpiry: 'monthly',
        });
    });

    it('셋째 금요일이 성금요일(휴장)이면 전날 목요일이 만기다', () => {
        // 2025년 4월 셋째 금요일(18일)이 성금요일이다.
        expect({
            thursday: usOptionExpiryField('2025-04-17'),
            goodFriday: usOptionExpiryField('2025-04-18'),
        }).toEqual({ thursday: { optionExpiry: 'monthly' }, goodFriday: {} });
    });

    it('만기일이 아니면 빈 객체다(주간 만기 금요일 포함)', () => {
        expect(usOptionExpiryField('2026-12-11')).toEqual({});
        expect(usOptionExpiryField('2026-12-17')).toEqual({});
    });
});
