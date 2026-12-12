import { describe, expect, it } from 'vitest';
import {
    isNonSearchBotRequest,
    toCacheOnlyBody,
} from '../nonSearchBotCacheOnly';
import type { ParsedStreamBody } from '../types';

const withUa = (userAgent?: string): Headers =>
    new Headers(userAgent ? { 'user-agent': userAgent } : {});

describe('isNonSearchBotRequest 함수는', () => {
    describe('검색 크롤러를 주장하지 않는 봇 UA를 받으면', () => {
        it.each([
            [
                'meta-webindexer',
                'meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
            ],
            [
                'Applebot',
                'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)',
            ],
            [
                'Baiduspider-render',
                'Mozilla/5.0 (compatible; Baiduspider-render/2.0; +http://www.baidu.com/search/spider.html)',
            ],
            [
                'OAI-SearchBot',
                'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot',
            ],
            ['curl', 'curl/8.5.0'],
        ])('%s는 true를 반환한다', (_, ua) => {
            expect(isNonSearchBotRequest(withUa(ua))).toBe(true);
        });
    });

    describe('검색 크롤러를 주장하는 UA를 받으면', () => {
        it.each([
            [
                'Googlebot',
                'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
            ],
            [
                'bingbot',
                'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
            ],
            [
                'Yeti (네이버)',
                'Mozilla/5.0 (compatible; Yeti/1.1; +https://naver.me/spd)',
            ],
            [
                'Daumoa',
                'Mozilla/5.0 (compatible; MSIE or Firefox mutant; not on Windows server;) Daumoa 4.0',
            ],
        ])('%s는 false를 반환한다(종전대로 생성)', (_, ua) => {
            expect(isNonSearchBotRequest(withUa(ua))).toBe(false);
        });
    });

    describe('사람 브라우저 UA를 받으면', () => {
        it('Chrome은 false를 반환한다', () => {
            const chrome =
                'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
            expect(isNonSearchBotRequest(withUa(chrome))).toBe(false);
        });

        it('User-Agent가 없으면 false를 반환한다', () => {
            expect(isNonSearchBotRequest(withUa())).toBe(false);
        });
    });
});

describe('toCacheOnlyBody 함수는', () => {
    describe('technical 본문을 받으면', () => {
        it('cacheOnly를 켜고 reanalyze를 끄며 나머지 params는 그대로 둔다', () => {
            const body: ParsedStreamBody = {
                kind: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    reanalyze: true,
                },
            };

            expect(toCacheOnlyBody(body)).toEqual({
                kind: 'technical',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    reanalyze: false,
                    cacheOnly: true,
                },
            });
        });
    });

    describe('dispatch 본문을 받으면', () => {
        it('type은 유지하고 params에 cacheOnly: true, reanalyze: false를 얹는다', () => {
            const body: ParsedStreamBody = {
                kind: 'dispatch',
                type: 'fundamental',
                params: { symbol: 'AAPL', reanalyze: true },
            };

            expect(toCacheOnlyBody(body)).toEqual({
                kind: 'dispatch',
                type: 'fundamental',
                params: { symbol: 'AAPL', reanalyze: false, cacheOnly: true },
            });
        });
    });
});
