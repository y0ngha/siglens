import { changePctFromPreviousClose } from '@/shared/api/yahoo/yahooValues';

describe('changePctFromPreviousClose', () => {
    it('전 거래일 종가 대비 등락률을 퍼센트로 준다', () => {
        expect(changePctFromPreviousClose(110, 100)).toBeCloseTo(10, 10);
        expect(changePctFromPreviousClose(7310, 7391.5)).toBeCloseTo(
            -1.102618,
            6
        );
        expect(changePctFromPreviousClose(100, 100)).toBe(0);
    });

    it('전 거래일 종가를 모르면 null이다', () => {
        expect(changePctFromPreviousClose(110, null)).toBeNull();
    });
});
