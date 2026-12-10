import { describe, it, expect } from 'vitest';
import { CRYPTO_CATEGORIES } from '../crypto-categories';
import {
    CRYPTO_MARKET_INDICES,
    CRYPTO_SIGNAL_SECTORS,
    CRYPTO_SECTOR_STOCKS,
    CRYPTO_TRACKED_APPROX_COUNT,
    CRYPTO_TRACKED_MAX,
    CRYPTO_TRACKED_SYMBOLS,
} from '../dashboard-tickers-crypto';
import { POPULAR_CRYPTOS } from '../popular-cryptos';

describe('CRYPTO_MARKET_INDICES', () => {
    it('uses BTC and ETH as the index proxies (no crypto benchmark index exists)', () => {
        expect(CRYPTO_MARKET_INDICES.map(t => t.symbol)).toEqual([
            'BTCUSD',
            'ETHUSD',
        ]);
    });

    it('fmpSymbol mirrors symbol (already FMP-canonical)', () => {
        for (const ticker of CRYPTO_MARKET_INDICES) {
            expect(ticker.fmpSymbol).toBe(ticker.symbol);
        }
    });

    it('resolves the Korean name from CRYPTO_CATEGORIES, not a hardcoded copy', () => {
        const btc = CRYPTO_MARKET_INDICES.find(t => t.symbol === 'BTCUSD');
        expect(btc?.koreanName).toBe('비트코인');
        const eth = CRYPTO_MARKET_INDICES.find(t => t.symbol === 'ETHUSD');
        expect(eth?.koreanName).toBe('이더리움');
    });
});

describe('CRYPTO_SIGNAL_SECTORS', () => {
    it('mirrors CRYPTO_CATEGORIES as virtual sector groups (no ETFs for crypto)', () => {
        expect(CRYPTO_SIGNAL_SECTORS).toHaveLength(CRYPTO_CATEGORIES.length);
        expect(CRYPTO_SIGNAL_SECTORS.map(s => s.symbol)).toEqual(
            CRYPTO_CATEGORIES.map(c => c.id)
        );
        expect(CRYPTO_SIGNAL_SECTORS.map(s => s.koreanName)).toEqual(
            CRYPTO_CATEGORIES.map(c => c.label)
        );
    });
});

describe('CRYPTO_TRACKED_APPROX_COUNT', () => {
    it('목록 길이를 10 단위로 반올림한 값이라 목록이 바뀌면 같이 바뀐다', () => {
        expect(CRYPTO_TRACKED_APPROX_COUNT).toBe(
            Math.round(CRYPTO_TRACKED_SYMBOLS.length / 10) * 10
        );
        expect(
            Math.abs(
                CRYPTO_TRACKED_APPROX_COUNT - CRYPTO_TRACKED_SYMBOLS.length
            )
        ).toBeLessThanOrEqual(5);
    });
});

describe('CRYPTO_TRACKED_SYMBOLS', () => {
    const curated = CRYPTO_CATEGORIES.flatMap(c => c.items.map(i => i.symbol));

    it('puts the curated majors first, then POPULAR_CRYPTOS in declaration order, without duplicates', () => {
        expect(CRYPTO_TRACKED_SYMBOLS.slice(0, curated.length)).toEqual(
            curated
        );
        expect(new Set(CRYPTO_TRACKED_SYMBOLS).size).toBe(
            CRYPTO_TRACKED_SYMBOLS.length
        );
        const rest = POPULAR_CRYPTOS.filter(s => !curated.includes(s));
        expect(CRYPTO_TRACKED_SYMBOLS.slice(curated.length)).toEqual(
            rest.slice(0, CRYPTO_TRACKED_MAX - curated.length)
        );
    });

    it('is capped at CRYPTO_TRACKED_MAX (50) and is wider than the old 10-coin set', () => {
        expect(CRYPTO_TRACKED_MAX).toBe(50);
        expect(CRYPTO_TRACKED_SYMBOLS.length).toBeLessThanOrEqual(
            CRYPTO_TRACKED_MAX
        );
        expect(CRYPTO_TRACKED_SYMBOLS.length).toBeGreaterThan(curated.length);
    });
});

describe('CRYPTO_SECTOR_STOCKS', () => {
    it('scans the whole top list, curated items keep their own sectorSymbol', () => {
        expect(CRYPTO_SECTOR_STOCKS.map(s => s.symbol)).toEqual([
            ...CRYPTO_TRACKED_SYMBOLS,
        ]);

        const btc = CRYPTO_SECTOR_STOCKS.find(s => s.symbol === 'BTCUSD');
        expect(btc).toEqual({
            symbol: 'BTCUSD',
            koreanName: '비트코인',
            sectorSymbol: 'major',
        });

        const doge = CRYPTO_SECTOR_STOCKS.find(s => s.symbol === 'DOGEUSD');
        expect(doge?.sectorSymbol).toBe('altcoin');
    });

    it('puts a top coin outside the curated groups into altcoin, named by its symbol when no Korean name exists', () => {
        const extra = CRYPTO_SECTOR_STOCKS.find(s => s.symbol === 'AVAXUSD');
        expect(extra).toEqual({
            symbol: 'AVAXUSD',
            koreanName: 'AVAXUSD',
            sectorSymbol: 'altcoin',
        });
    });
});
