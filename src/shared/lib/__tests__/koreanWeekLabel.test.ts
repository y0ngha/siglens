import { describe, expect, it } from 'vitest';
import { koreanizeWeekLabel } from '../koreanWeekLabel';

describe('koreanizeWeekLabel', () => {
    it.each([
        ['연속 실업수당 청구 (Nov/28)', '연속 실업수당 청구 (11월 28일 주)'],
        [
            '실업수당 청구 4주 평균 (Dec/05)',
            '실업수당 청구 4주 평균 (12월 5일 주)',
        ],
        ['소비자물가지수 (11월)', '소비자물가지수 (11월)'],
        ['Initial Claims', 'Initial Claims'],
    ])('%s', (input, expected) => {
        expect(koreanizeWeekLabel(input)).toBe(expected);
    });
});
