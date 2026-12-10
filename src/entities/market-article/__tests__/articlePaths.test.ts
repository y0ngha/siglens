import { describe, expect, it } from 'vitest';
import {
    MARKET_DAILY_PATH,
    marketDailyArticlePath,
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
