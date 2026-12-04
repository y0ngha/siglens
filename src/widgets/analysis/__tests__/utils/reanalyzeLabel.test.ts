import {
    selectReanalyzeLabelKind,
    splitCooldown,
} from '@/widgets/analysis/utils/reanalyzeLabel';

describe('splitCooldown', () => {
    it.each([
        [0, 0, 0],
        [1, 0, 1],
        [29_000, 0, 29],
        [59_001, 1, 0],
        [125_000, 2, 5],
    ])('%dms → %d분 %d초', (ms, minutes, seconds) => {
        expect(splitCooldown(ms)).toEqual({ minutes, seconds });
    });
});

describe('selectReanalyzeLabelKind', () => {
    it('분석 중이 쿨다운보다 우선한다', () => {
        expect(selectReanalyzeLabelKind(true, 30_000)).toBe('analyzing');
    });

    it('쿨다운 중이면 cooldown이다', () => {
        expect(selectReanalyzeLabelKind(false, 30_000)).toBe('cooldown');
    });

    it('그 외에는 idle이다', () => {
        expect(selectReanalyzeLabelKind(false, 0)).toBe('idle');
    });
});
