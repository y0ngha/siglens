import { describe, expect, it } from 'vitest';
import {
    isOptionExpiryKind,
    optionExpiryDate,
    optionExpiryKindOn,
} from '../lib/optionExpiry';

/** 주말과 `holidays`만 쉬는 가짜 휴장 달력. */
function tradingCalendar(holidays: readonly string[] = []) {
    const closed = new Set(holidays);
    return (date: string): boolean => {
        const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
        return weekday !== 0 && weekday !== 6 && !closed.has(date);
    };
}

describe('optionExpiryDate', () => {
    it('미국은 셋째 금요일이다', () => {
        expect(optionExpiryDate('us', 2026, 12, tradingCalendar())).toBe(
            '2026-12-18'
        );
        // 1일이 금요일인 달도 셋째 금요일은 15일이다.
        expect(optionExpiryDate('us', 2027, 1, tradingCalendar())).toBe(
            '2027-01-15'
        );
    });

    it('한국은 둘째 목요일이다', () => {
        expect(optionExpiryDate('kr', 2026, 12, tradingCalendar())).toBe(
            '2026-12-10'
        );
    });

    it('만기일이 휴장이면 직전 거래일로 앞당긴다', () => {
        // 2025년 4월 셋째 금요일은 성금요일(휴장)이라 목요일이 만기다.
        expect(
            optionExpiryDate('us', 2025, 4, tradingCalendar(['2025-04-18']))
        ).toBe('2025-04-17');
        // 2025년 10월 둘째 목요일(한글날)까지 추석 연휴가 이어져 만기가 일주일 앞당겨진 2일이다.
        const chuseok = [
            '2025-10-03',
            '2025-10-06',
            '2025-10-07',
            '2025-10-08',
            '2025-10-09',
        ];
        expect(optionExpiryDate('kr', 2025, 10, tradingCalendar(chuseok))).toBe(
            '2025-10-02'
        );
    });

    it('상한 안에 거래일이 없으면 null이다', () => {
        expect(optionExpiryDate('us', 2026, 12, () => false)).toBeNull();
    });
});

describe('optionExpiryKindOn', () => {
    const calendar = tradingCalendar();

    it('3·6·9·12월 만기는 분기, 나머지 달은 월물이다', () => {
        expect(optionExpiryKindOn('us', '2026-12-18', calendar)).toBe(
            'quarterly'
        );
        expect(optionExpiryKindOn('us', '2027-01-15', calendar)).toBe(
            'monthly'
        );
        expect(optionExpiryKindOn('kr', '2026-12-10', calendar)).toBe(
            'quarterly'
        );
        expect(optionExpiryKindOn('kr', '2027-01-14', calendar)).toBe(
            'monthly'
        );
    });

    it('만기일이 아닌 날은 null이다(주간 만기 금요일 포함)', () => {
        expect(optionExpiryKindOn('us', '2026-12-11', calendar)).toBeNull();
        expect(optionExpiryKindOn('us', '2026-12-17', calendar)).toBeNull();
        expect(optionExpiryKindOn('kr', '2026-12-17', calendar)).toBeNull();
    });

    it('앞당긴 만기일을 만기로 본다', () => {
        const goodFriday = tradingCalendar(['2025-04-18']);
        expect(optionExpiryKindOn('us', '2025-04-17', goodFriday)).toBe(
            'monthly'
        );
        expect(optionExpiryKindOn('us', '2025-04-18', goodFriday)).toBeNull();
    });

    it('날짜 꼴이 아니면 null이다', () => {
        expect(optionExpiryKindOn('us', 'not-a-date', calendar)).toBeNull();
    });
});

describe('isOptionExpiryKind', () => {
    it('두 종류만 받는다', () => {
        expect(isOptionExpiryKind('monthly')).toBe(true);
        expect(isOptionExpiryKind('quarterly')).toBe(true);
        expect(isOptionExpiryKind('weekly')).toBe(false);
        expect(isOptionExpiryKind(undefined)).toBe(false);
    });
});
