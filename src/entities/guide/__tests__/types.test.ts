import { isGuideCategory } from '@/entities/guide/types';

describe('guide categories', () => {
    it('isGuideCategory가 howto를 받아들이고 모르는 값은 거부한다', () => {
        expect(isGuideCategory('howto')).toBe(true);
        expect(isGuideCategory('learn')).toBe(false);
        expect(isGuideCategory(undefined)).toBe(false);
    });
});
