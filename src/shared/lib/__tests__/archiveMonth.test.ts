import { describe, expect, it } from 'vitest';
import {
    archiveMonthKey,
    archiveMonthOfDate,
    archiveMonthPathTail,
    archiveMonthRange,
    parseArchiveMonthKey,
    parseArchiveMonthSegments,
} from '../archiveMonth';

describe('archiveMonthKey', () => {
    it('달 키는 연-월(두 자리)이고 사전순이 시간순이다', () => {
        expect(archiveMonthKey({ year: 2026, month: 2 })).toBe('2026-02');
        expect(
            [archiveMonthKey({ year: 2027, month: 1 }), '2026-12'].toSorted()
        ).toEqual(['2026-12', '2027-01']);
    });
});

describe('archiveMonthPathTail', () => {
    it('경로 끝은 연/두 자리 월이다', () => {
        expect(archiveMonthPathTail({ year: 2026, month: 12 })).toBe('2026/12');
        expect(archiveMonthPathTail({ year: 2027, month: 3 })).toBe('2027/03');
    });
});

describe('archiveMonthOfDate', () => {
    it('날짜(`YYYY-MM-DD`)와 시각(`YYYY-MM-DDT…`) 모두 앞 7자로 달을 푼다', () => {
        expect(archiveMonthOfDate('2026-12-31')).toEqual({
            year: 2026,
            month: 12,
        });
        expect(archiveMonthOfDate('2027-01-01T00:00:00.000Z')).toEqual({
            year: 2027,
            month: 1,
        });
    });
});

describe('parseArchiveMonthKey', () => {
    it('달 키를 달로 푼다', () => {
        expect(parseArchiveMonthKey('2026-03')).toEqual({
            year: 2026,
            month: 3,
        });
    });

    it('모양이 틀리거나 달이 범위 밖이면 null이다', () => {
        for (const key of ['2026-13', '2026-00', '2026-3', '26-03', '', 'x'])
            expect(parseArchiveMonthKey(key)).toBeNull();
    });
});

describe('parseArchiveMonthSegments', () => {
    it('네 자리 연과 두 자리 월(01~12)을 받는다', () => {
        expect(parseArchiveMonthSegments('2026', '01')).toEqual({
            year: 2026,
            month: 1,
        });
        expect(parseArchiveMonthSegments('2026', '12')).toEqual({
            year: 2026,
            month: 12,
        });
    });

    it.each([
        ['한 자리 월', '2026', '1'],
        ['0월', '2026', '00'],
        ['13월', '2026', '13'],
        ['두 자리 연', '26', '12'],
        ['다섯 자리 연', '20260', '12'],
        ['날짜 모양', '2026-12-09', '12'],
        ['숫자가 아닌 값', 'abcd', 'ab'],
        ['빈 값', '', ''],
    ])('%s는 null이다', (_label, year, month) => {
        expect(parseArchiveMonthSegments(year, month)).toBeNull();
    });
});

describe('archiveMonthRange', () => {
    it('달의 첫날부터 다음 달 첫날(미포함)까지이고 연말은 해를 넘긴다', () => {
        expect(archiveMonthRange({ year: 2026, month: 2 })).toEqual({
            start: '2026-02-01',
            end: '2026-03-01',
        });
        expect(archiveMonthRange({ year: 2026, month: 12 })).toEqual({
            start: '2026-12-01',
            end: '2027-01-01',
        });
    });
});
