import { describe, expect, it } from 'vitest';
import {
    fixedUniverseSymbols,
    isScanUniverse,
    normalizeCustomSymbols,
    SCAN_CUSTOM_MAX,
    SCAN_MAX_SYMBOLS,
    SCAN_POPULAR_COUNT,
    SCAN_UNIVERSES,
} from '@/features/agent-tools/lib/scanUniverse';
import { CRYPTO_TRACKED_SYMBOLS } from '@/shared/config/dashboard-tickers-crypto';
import { POPULAR_TICKERS } from '@/shared/config/popular-tickers';

describe('isScanUniverse', () => {
    it('네 묶음만 통과한다', () => {
        for (const universe of SCAN_UNIVERSES)
            expect(isScanUniverse(universe)).toBe(true);
        for (const bad of ['sp500', '', undefined, null, 1, ['custom']])
            expect(isScanUniverse(bad)).toBe(false);
        expect([...SCAN_UNIVERSES]).toEqual([
            'crypto_tracked',
            'popular',
            'watchlist',
            'custom',
        ]);
    });
});

describe('fixedUniverseSymbols', () => {
    it('crypto_tracked는 시장 개요의 크립토 스캔과 같은 목록(상한 50개 이하)이다', () => {
        expect(fixedUniverseSymbols('crypto_tracked')).toBe(
            CRYPTO_TRACKED_SYMBOLS
        );
        expect(CRYPTO_TRACKED_SYMBOLS.length).toBeLessThanOrEqual(50);
        expect(CRYPTO_TRACKED_SYMBOLS[0]).toBe('BTCUSD');
    });

    it('popular는 인기 목록의 앞쪽 SCAN_POPULAR_COUNT개다', () => {
        expect(fixedUniverseSymbols('popular')).toEqual(
            POPULAR_TICKERS.slice(0, SCAN_POPULAR_COUNT)
        );
        expect(SCAN_POPULAR_COUNT).toBeLessThanOrEqual(SCAN_MAX_SYMBOLS);
    });

    it('관심종목·직접 지정은 호출 때 정해지므로 null이다', () => {
        expect(fixedUniverseSymbols('watchlist')).toBeNull();
        expect(fixedUniverseSymbols('custom')).toBeNull();
    });
});

describe('normalizeCustomSymbols', () => {
    it('문자열만 받아 공백을 걷고 대문자로 바꾸며 중복은 먼저 나온 것만 남긴다', () => {
        expect(
            normalizeCustomSymbols([
                ' aapl ',
                'AAPL',
                'msft',
                3,
                null,
                '',
                '  ',
            ])
        ).toEqual({ symbols: ['AAPL', 'MSFT'], ignored: 0 });
    });

    it('배열이 아니면 빈 목록이다', () => {
        for (const bad of [undefined, 'AAPL', { 0: 'AAPL' }, 7])
            expect(normalizeCustomSymbols(bad)).toEqual({
                symbols: [],
                ignored: 0,
            });
    });

    it('30개를 넘는 항목은 앞에서부터 30개만 읽고 나머지 수를 알린다', () => {
        const many = Array.from({ length: 45 }, (_, i) => `S${i}`);
        const result = normalizeCustomSymbols(many);
        expect(result.symbols).toEqual(many.slice(0, SCAN_CUSTOM_MAX));
        expect(result.ignored).toBe(15);
        expect(SCAN_CUSTOM_MAX).toBe(30);
    });

    it('중복을 먼저 걷은 뒤 30개로 자른다(중복이 상한을 먹지 않는다)', () => {
        const withDuplicates = [
            ...Array.from({ length: 30 }, (_, i) => `S${i}`),
            ...Array.from({ length: 30 }, (_, i) => `s${i}`),
        ];
        expect(normalizeCustomSymbols(withDuplicates)).toEqual({
            symbols: withDuplicates.slice(0, 30).map(s => s.toUpperCase()),
            ignored: 0,
        });
    });
});
