import {
    GUIDE_CATEGORIES,
    GUIDE_SEED_CATEGORIES,
    GUIDE_MACRO_HUB_INDEX_MIN_ENTRIES,
    isChartGuideCategory,
    isGuideCategory,
    isGuideCategoryIndexable,
    toGuideOrigin,
} from '@/entities/guide/types';

describe('guide categories', () => {
    it('isGuideCategory가 howto를 받아들이고 모르는 값은 거부한다', () => {
        expect(isGuideCategory('howto')).toBe(true);
        expect(isGuideCategory('learn')).toBe(false);
        expect(isGuideCategory(undefined)).toBe(false);
    });

    it('macro(생성 해설 분류)는 분류이고 순서상 마지막이다', () => {
        expect(isGuideCategory('macro')).toBe(true);
        expect(GUIDE_CATEGORIES.at(-1)).toBe('macro');
    });

    it('시드 분류에 macro가 없다', () => {
        expect(GUIDE_SEED_CATEGORIES).not.toContain('macro');
        expect(GUIDE_SEED_CATEGORIES).toHaveLength(GUIDE_CATEGORIES.length - 1);
    });

    it('시드 분류(허브가 고정으로 거는 곳)는 macro를 뺀 분류 전부이고 순서가 같다', () => {
        expect(GUIDE_SEED_CATEGORIES).toEqual(
            GUIDE_CATEGORIES.filter(category => category !== 'macro')
        );
    });
});

describe('분류 구분', () => {
    it('macro만 차트 가이드가 아니다', () => {
        expect(isChartGuideCategory('macro')).toBe(false);
        expect(
            GUIDE_CATEGORIES.filter(category => !isChartGuideCategory(category))
        ).toEqual(['macro']);
    });

    it('macro 허브는 문턱 편수부터 색인하고 다른 분류는 항상 색인한다', () => {
        expect(GUIDE_MACRO_HUB_INDEX_MIN_ENTRIES).toBe(3);
        expect(isGuideCategoryIndexable('macro', 2)).toBe(false);
        expect(isGuideCategoryIndexable('macro', 3)).toBe(true);
        expect(isGuideCategoryIndexable('indicators', 1)).toBe(true);
    });
});

describe('toGuideOrigin', () => {
    it('seed·generated만 받아들이고 나머지는 null이다', () => {
        expect(toGuideOrigin('seed')).toBe('seed');
        expect(toGuideOrigin('generated')).toBe('generated');
        expect(toGuideOrigin('SEED')).toBeNull();
        expect(toGuideOrigin(undefined)).toBeNull();
        expect(toGuideOrigin(null)).toBeNull();
    });
});
