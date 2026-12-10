import { MARKET_FEAR_GREED_SERIES_KEYS } from '@y0ngha/siglens-core';
import { describe, it, expect } from 'vitest';
import {
    MARKET_FEAR_GREED_SERIES,
    MARKET_FEAR_GREED_SYMBOLS,
} from '../../lib/marketFearGreedSymbols';

describe('MARKET_FEAR_GREED_SYMBOLS', () => {
    it('core의 모든 MarketFearGreedSeriesKey에 티커가 매핑되어 있다', () => {
        MARKET_FEAR_GREED_SERIES_KEYS.forEach(key => {
            const symbol = MARKET_FEAR_GREED_SYMBOLS[key];
            expect(typeof symbol).toBe('string');
            expect(symbol.length).toBeGreaterThan(0);
        });
    });

    it('티커 값이 서로 중복되지 않는다', () => {
        const tickers = Object.values(MARKET_FEAR_GREED_SYMBOLS);
        expect(new Set(tickers).size).toBe(tickers.length);
    });
});

describe('MARKET_FEAR_GREED_SERIES', () => {
    it('core 키 순서대로 각 키에 대해 하나씩만 존재한다', () => {
        expect(MARKET_FEAR_GREED_SERIES.map(entry => entry.key)).toEqual(
            MARKET_FEAR_GREED_SERIES_KEYS
        );
    });

    it('각 항목의 symbol이 MARKET_FEAR_GREED_SYMBOLS의 매핑과 일치한다', () => {
        MARKET_FEAR_GREED_SERIES.forEach(({ key, symbol }) => {
            expect(symbol).toBe(MARKET_FEAR_GREED_SYMBOLS[key]);
        });
    });
});
