import { describe, expect, it } from 'vitest';
import { opensAsClosing } from '../lib/closingParagraph';

describe('opensAsClosing', () => {
    it.each([
        '종합하면 방향은 중립에 가깝습니다.',
        '정리하면 두 방향이 부딪히는 구간입니다.',
        'Taken together, the balance is slightly negative.',
        'まとめると、全体としては中立です。',
        '总的来说，整体略弱。',
    ])('맺음말로 시작하면 참이다: %s', paragraph => {
        expect(opensAsClosing(paragraph)).toBe(true);
    });

    it.each([
        '회사의 재무 상태를 종합하면 단단한 편입니다.',
        'The overall score is 82.',
        '재무 종합 평가는 C입니다.',
    ])('맺음말이 문장 가운데에 있으면 거짓이다: %s', paragraph => {
        expect(opensAsClosing(paragraph)).toBe(false);
    });
});
