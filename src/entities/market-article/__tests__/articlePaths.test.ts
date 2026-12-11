import { describe, expect, it } from 'vitest';
import {
    MARKET_DAILY_PATH,
    marketDailyArticlePath,
    marketDailyKrArticlePath,
    marketDailyKrPreopenPath,
    marketDailyPathOf,
    marketDailyPreopenPath,
    parseArticleDateParam,
} from '../lib/articlePaths';

describe('articlePaths', () => {
    it('미국 장 마감 글은 /market/daily/us/<날짜>다', () => {
        expect(marketDailyArticlePath('2026-12-09')).toBe(
            '/market/daily/us/2026-12-09'
        );
    });

    it('허브 경로 아래에 놓인다', () => {
        expect(
            marketDailyArticlePath('2026-12-09').startsWith(
                `${MARKET_DAILY_PATH}/`
            )
        ).toBe(true);
    });
});

describe('marketDailyPreopenPath', () => {
    it('장 시작 전 글은 마감 글 주소 뒤에 /preopen이 붙는다', () => {
        expect(marketDailyPreopenPath('2026-12-10')).toBe(
            '/market/daily/us/2026-12-10/preopen'
        );
    });

    it('종류가 주소를 정한다: 같은 slug라도 마감 글과 장 시작 전 글의 주소는 다르다', () => {
        expect(marketDailyPathOf({ kind: 'close', slug: '2026-12-10' })).toBe(
            '/market/daily/us/2026-12-10'
        );
        expect(marketDailyPathOf({ kind: 'preopen', slug: '2026-12-10' })).toBe(
            '/market/daily/us/2026-12-10/preopen'
        );
    });
});

describe('parseArticleDateParam', () => {
    const now = new Date('2026-12-10T12:00:00Z');

    it('범위 안의 실제 날짜는 그대로 돌려준다', () => {
        expect(parseArticleDateParam('2026-12-09', now)).toBe('2026-12-09');
        expect(parseArticleDateParam('2026-12-10', now)).toBe('2026-12-10');
        expect(parseArticleDateParam('2026-12-01', now)).toBe('2026-12-01');
    });

    it.each([
        '',
        'abc',
        '2026-1-9',
        '2026-12-09x',
        '20261209',
        '2026-02-30',
        '2026-13-01',
        '2026-00-10',
        '2026-12-00',
    ])('형식이나 달력이 틀린 %j은 null이다', value => {
        expect(parseArticleDateParam(value, now)).toBeNull();
    });

    it('미래와 하한보다 이른 날짜는 null이다', () => {
        expect(parseArticleDateParam('2026-12-11', now)).toBeNull();
        expect(parseArticleDateParam('2026-11-30', now)).toBeNull();
        expect(parseArticleDateParam('1999-01-01', now)).toBeNull();
    });
});

describe('한국 글 주소', () => {
    it('한국 장 마감 글은 /market/daily/kr/<날짜>다', () => {
        expect(marketDailyKrArticlePath('2026-12-11')).toBe(
            '/market/daily/kr/2026-12-11'
        );
    });

    it('한국 장 시작 전 글은 마감 글 주소 뒤에 /preopen이 붙는다', () => {
        expect(marketDailyKrPreopenPath('2026-12-11')).toBe(
            '/market/daily/kr/2026-12-11/preopen'
        );
    });

    it('시장이 주소를 정한다: 같은 종류·slug라도 미국 글과 한국 글의 주소는 다르다', () => {
        expect({
            us: marketDailyPathOf({
                kind: 'close',
                slug: '2026-12-11',
                market: 'us',
            }),
            kr: marketDailyPathOf({
                kind: 'close',
                slug: '2026-12-11',
                market: 'kr',
            }),
            krPreopen: marketDailyPathOf({
                kind: 'preopen',
                slug: '2026-12-11',
                market: 'kr',
            }),
        }).toEqual({
            us: '/market/daily/us/2026-12-11',
            kr: '/market/daily/kr/2026-12-11',
            krPreopen: '/market/daily/kr/2026-12-11/preopen',
        });
    });

    it('시장을 생략하면 미국이다(옛 호출부)', () => {
        expect(marketDailyPathOf({ kind: 'close', slug: '2026-12-11' })).toBe(
            '/market/daily/us/2026-12-11'
        );
    });
});

describe('parseArticleDateParam: 한국 글은 KST 날짜로 오늘을 잰다', () => {
    // 한국 12월 11일 08:30(= UTC 12월 10일 23:30). UTC 날짜로 재면 12월 11일이 미래다.
    const kstMorning = new Date('2026-12-10T23:30:00Z');

    it('한국 오전에는 한국 오늘 날짜가 미래가 아니다', () => {
        expect(parseArticleDateParam('2026-12-11', kstMorning, 'kr')).toBe(
            '2026-12-11'
        );
    });

    it('같은 시각에 미국 글 기준으로는 그 날짜가 미래라 거른다', () => {
        expect(
            parseArticleDateParam('2026-12-11', kstMorning, 'us')
        ).toBeNull();
    });

    it('한국 글도 한국 내일은 미래다', () => {
        expect(
            parseArticleDateParam('2026-12-12', kstMorning, 'kr')
        ).toBeNull();
    });

    it('시장을 생략하면 미국 기준이다', () => {
        expect(parseArticleDateParam('2026-12-11', kstMorning)).toBeNull();
    });
});
