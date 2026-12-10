import { isExtremePercentile } from '../../utils/percentile';

describe('isExtremePercentile', () => {
    it('하위 경계 10은 극단이다(포함)', () => {
        expect(isExtremePercentile(10)).toBe(true);
    });

    it('하위 경계 바로 위 11은 극단이 아니다', () => {
        expect(isExtremePercentile(11)).toBe(false);
    });

    it('상위 경계 바로 아래 89는 극단이 아니다', () => {
        expect(isExtremePercentile(89)).toBe(false);
    });

    it('상위 경계 90은 극단이다(포함)', () => {
        expect(isExtremePercentile(90)).toBe(true);
    });

    it('양 끝(0, 100)은 극단이다', () => {
        expect([isExtremePercentile(0), isExtremePercentile(100)]).toEqual([
            true,
            true,
        ]);
    });
});
