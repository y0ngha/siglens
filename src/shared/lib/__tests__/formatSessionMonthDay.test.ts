import { formatSessionMonthDay } from '../formatSessionMonthDay';

describe('formatSessionMonthDay', () => {
    it.each([
        ['ko', '12월 9일'],
        ['en', 'Dec 9'],
        ['ja', '12月9日'],
        ['zh', '12月9日'],
    ] as const)('%s: 연도 없이 월과 일을 적는다', (locale, expected) => {
        expect(formatSessionMonthDay('2026-12-09', locale)).toBe(expected);
    });
});
