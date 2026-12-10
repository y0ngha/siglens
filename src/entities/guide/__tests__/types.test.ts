import {
    GUIDE_CATEGORIES,
    GUIDE_SEED_CATEGORIES,
    isGuideCategory,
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

describe('toGuideOrigin', () => {
    it('seed·generated만 받아들이고 나머지는 null이다', () => {
        expect(toGuideOrigin('seed')).toBe('seed');
        expect(toGuideOrigin('generated')).toBe('generated');
        expect(toGuideOrigin('SEED')).toBeNull();
        expect(toGuideOrigin(undefined)).toBeNull();
        expect(toGuideOrigin(null)).toBeNull();
    });
});
