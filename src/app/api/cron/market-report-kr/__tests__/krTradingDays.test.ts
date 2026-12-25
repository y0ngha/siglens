import {
    krOptionExpiryField,
    krSessionCloseMs,
    nextKrTradingDate,
    previousKrTradingDate,
} from '../krTradingDays';

describe('nextKrTradingDate', () => {
    it('금요일 다음은 월요일이다', () => {
        expect(nextKrTradingDate('2026-12-11')).toBe('2026-12-14');
    });

    it('평일 다음은 다음 날이다', () => {
        expect(nextKrTradingDate('2026-12-10')).toBe('2026-12-11');
    });

    it('성탄절 휴장과 주말을 건너뛴다', () => {
        expect(nextKrTradingDate('2026-12-24')).toBe('2026-12-28');
    });

    it('추석 연휴를 건너뛴다(토요일과 겹친 추석에는 대체공휴일이 없다)', () => {
        expect(nextKrTradingDate('2026-09-23')).toBe('2026-09-28');
    });
});

describe('previousKrTradingDate', () => {
    it('월요일 전은 금요일이다', () => {
        expect(previousKrTradingDate('2026-12-14')).toBe('2026-12-11');
    });

    it('성탄절 휴장 뒤 첫 거래일의 전 거래일은 24일이다', () => {
        expect(previousKrTradingDate('2026-12-28')).toBe('2026-12-24');
    });

    it('새해 첫 거래일의 전 거래일은 연말 폐장일(목)과 신정(금)을 건너뛴 30일이다', () => {
        expect(previousKrTradingDate('2027-01-04')).toBe('2026-12-30');
    });
});

describe('krOptionExpiryField', () => {
    it('3·6·9·12월 둘째 목요일은 선물·옵션 동시 만기다', () => {
        expect(krOptionExpiryField('2026-12-10')).toEqual({
            optionExpiry: 'quarterly',
        });
    });

    it('다른 달의 둘째 목요일은 월물 만기다', () => {
        expect(krOptionExpiryField('2026-11-12')).toEqual({
            optionExpiry: 'monthly',
        });
    });

    it('만기일이 아니면 빈 객체다', () => {
        expect(krOptionExpiryField('2026-12-17')).toEqual({});
    });
});

describe('krSessionCloseMs', () => {
    it('평일은 15:30 KST, 수능일은 16:30 KST다', () => {
        expect([
            krSessionCloseMs('2026-12-10'),
            krSessionCloseMs('2026-11-19'),
        ]).toEqual([
            Date.parse('2026-12-10T15:30:00+09:00'),
            Date.parse('2026-11-19T16:30:00+09:00'),
        ]);
    });
});
