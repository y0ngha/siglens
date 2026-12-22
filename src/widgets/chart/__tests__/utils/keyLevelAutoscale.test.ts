import { extendToNearLevels } from '../../utils/keyLevelAutoscale';

const INFO = { priceRange: { minValue: 100, maxValue: 120 } };

describe('extendToNearLevels', () => {
    it('범위 바로 밖의 선까지 넓힌다', () => {
        expect(extendToNearLevels(INFO, [126, 95, null])).toEqual({
            priceRange: { minValue: 95, maxValue: 126 },
        });
    });

    // 보이는 폭(20)의 절반(10)보다 먼 선까지 담으면 캔들이 납작해진다.
    it('보이는 폭의 절반보다 먼 선은 담지 않는다', () => {
        expect(extendToNearLevels(INFO, [131, 89])).toEqual(INFO);
        expect(extendToNearLevels(INFO, [130, 90])).toEqual({
            priceRange: { minValue: 90, maxValue: 130 },
        });
    });

    it('범위 안의 선이나 선이 없으면 그대로다', () => {
        expect(extendToNearLevels(INFO, [110, null, null])).toEqual(INFO);
        expect(extendToNearLevels(INFO, [])).toEqual(INFO);
    });

    it('범위를 모르면 받은 값을 그대로 돌려준다', () => {
        expect(extendToNearLevels(null, [110])).toBeNull();
        expect(extendToNearLevels({ priceRange: null }, [110])).toEqual({
            priceRange: null,
        });
    });
});
