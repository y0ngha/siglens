import { CRYPTO_SESSION, US_EQUITY_SESSION } from '@y0ngha/siglens-core';
import {
    barsCacheTtlSeconds,
    barsMemoryTtlSeconds,
    derivedCacheTtlSeconds,
    isAwaitingClosingQuotes,
    quoteDelayMinutesOf,
} from '../closingQuotes';
import { KR_EQUITY_SESSION } from '../sessionSpecFor';

describe('isAwaitingClosingQuotes', () => {
    /** 2026-12-15(화) 마감은 15:30 KST = 06:30Z. 지연 20분 + 여유 5분. */
    it.each([
        ['장중', '2026-12-15T06:29:59Z', false],
        ['마감 순간', '2026-12-15T06:30:00Z', true],
        ['25분 직전', '2026-12-15T06:54:59Z', true],
        ['25분 뒤', '2026-12-15T06:55:00Z', false],
    ])('%s', (_label, at, expected) => {
        expect(
            isAwaitingClosingQuotes(KR_EQUITY_SESSION, 20, new Date(at))
        ).toBe(expected);
    });

    it.each([
        ['토요일 15:31 KST', '2026-12-19T06:31:00Z', false],
        ['성탄절 휴장일 15:31 KST', '2026-12-25T06:31:00Z', false],
        ['수능일 15:31 KST(장중)', '2026-11-19T06:31:00Z', false],
        ['수능일 16:31 KST', '2026-11-19T07:31:00Z', true],
        ['수능일 16:55 KST', '2026-11-19T07:55:00Z', false],
    ])('%s', (_label, at, expected) => {
        expect(
            isAwaitingClosingQuotes(KR_EQUITY_SESSION, 20, new Date(at))
        ).toBe(expected);
    });

    it('지연이 없으면 마감 직후에도 기다리지 않는다', () => {
        // 2026-12-15 16:00 ET 마감 1분 뒤.
        const now = new Date('2026-12-15T21:01:00Z');

        expect(isAwaitingClosingQuotes(US_EQUITY_SESSION, 0, now)).toBe(false);
        expect(isAwaitingClosingQuotes(US_EQUITY_SESSION, 15, now)).toBe(true);
    });

    it('마감이 없는 24시간 시장은 늘 false다', () => {
        expect(isAwaitingClosingQuotes(CRYPTO_SESSION, 20, new Date())).toBe(
            false
        );
    });
});

describe('quoteDelayMinutesOf', () => {
    it('한국만 지연이 있다', () => {
        expect(quoteDelayMinutesOf(KR_EQUITY_SESSION)).toBe(20);
        expect(quoteDelayMinutesOf(US_EQUITY_SESSION)).toBe(0);
        expect(quoteDelayMinutesOf(CRYPTO_SESSION)).toBe(0);
    });
});

describe('barsMemoryTtlSeconds', () => {
    const at = (iso: string) => new Date(iso);

    it.each([
        ['구간 안', '2026-12-15T06:31:00Z'],
        ['구간이 끝난 직후', '2026-12-15T06:55:00Z'],
        ['구간 끝 + 6분 직전', '2026-12-15T07:00:59Z'],
    ])('%s에는 5분이다', (_label, iso) => {
        expect(barsMemoryTtlSeconds('5Min', at(iso), KR_EQUITY_SESSION)).toBe(
            300
        );
    });

    it.each([
        ['구간 끝 + 6분', '2026-12-15T07:01:00Z', KR_EQUITY_SESSION],
        ['한국 장중', '2026-12-15T02:00:00Z', KR_EQUITY_SESSION],
        ['미국 마감 직후', '2026-12-15T21:01:00Z', US_EQUITY_SESSION],
        ['크립토', '2026-12-15T06:56:00Z', CRYPTO_SESSION],
    ])('%s에는 봉 캐시와 같은 수명이다', (_label, iso, session) => {
        expect(barsMemoryTtlSeconds('5Min', at(iso), session)).toBe(
            barsCacheTtlSeconds('5Min', at(iso), session)
        );
    });
});

describe('derivedCacheTtlSeconds', () => {
    /** 2026-12-15 구간 끝은 15:55 KST. 층 하나가 1시간 + 여유 1분이면 16:56 KST까지다. */
    const ttlAt = (kst: string, ttl = 9999) =>
        derivedCacheTtlSeconds(
            ttl,
            new Date(`2026-12-15T${kst}+09:00`),
            KR_EQUITY_SESSION,
            [3600]
        );

    it.each([
        ['15:29:59', 9999],
        ['15:30:00', 300],
        ['15:55:01', 300],
        ['16:55:59', 300],
        ['16:56:00', 9999],
    ])('%s KST에는 %i초다', (kst, expected) => {
        expect(ttlAt(kst)).toBe(expected);
    });

    it('평소 수명이 더 짧으면 그대로 둔다', () => {
        expect(ttlAt('15:55:01', 60)).toBe(60);
    });
});
