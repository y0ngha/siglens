import { nextKrTradingDate, previousKrTradingDate } from '../krTradingDays';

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

    it('추석 연휴를 건너뛴다', () => {
        expect(nextKrTradingDate('2026-09-23')).toBe('2026-09-29');
    });
});

describe('previousKrTradingDate', () => {
    it('월요일 전은 금요일이다', () => {
        expect(previousKrTradingDate('2026-12-14')).toBe('2026-12-11');
    });

    it('성탄절 휴장 뒤 첫 거래일의 전 거래일은 24일이다', () => {
        expect(previousKrTradingDate('2026-12-28')).toBe('2026-12-24');
    });
});
