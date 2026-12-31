import { describe, expect, it } from 'vitest';
import { toCacheOnlyBody } from '../botCacheOnly';
import type { ParsedStreamBody } from '../types';

describe('toCacheOnlyBody 함수는', () => {
    describe('technical 본문을 받으면', () => {
        it('cacheOnly·storedPlainOnly를 켜고 reanalyze를 끄며 나머지 params는 그대로 둔다', () => {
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
                    storedPlainOnly: true,
                },
            });
        });
    });

    describe('dispatch 본문을 받으면', () => {
        it('type은 유지하고 캐시 전용 값을 클라이언트 값보다 우선해 얹는다', () => {
            const body: ParsedStreamBody = {
                kind: 'dispatch',
                type: 'fundamental',
                params: {
                    symbol: 'AAPL',
                    reanalyze: true,
                    storedPlainOnly: false,
                },
            };

            expect(toCacheOnlyBody(body)).toEqual({
                kind: 'dispatch',
                type: 'fundamental',
                params: {
                    symbol: 'AAPL',
                    reanalyze: false,
                    cacheOnly: true,
                    storedPlainOnly: true,
                },
            });
        });
    });
});
