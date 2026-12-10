import { roundTo2Decimals } from '@/shared/lib/roundTo2Decimals';

describe('roundTo2Decimals', () => {
    it('소수 셋째 자리에서 반올림한다', () => {
        expect(roundTo2Decimals(1.005 + 0.001)).toBe(1.01);
        expect(roundTo2Decimals(12.344)).toBe(12.34);
    });

    it('부동소수 잡음을 지운다', () => {
        expect(roundTo2Decimals(0.1 + 0.2)).toBe(0.3);
    });

    it('반올림해서 0이 되는 음수는 -0이 아니라 0이다', () => {
        expect(Object.is(roundTo2Decimals(-0.001), 0)).toBe(true);
    });
});
