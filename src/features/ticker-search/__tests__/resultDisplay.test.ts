import { describe, expect, it } from 'vitest';
import { marketBadgeSpec } from '@/features/ticker-search/lib/resultDisplay';
import type { TickerSearchResult } from '@/shared/lib/types';

describe('marketBadgeSpec', () => {
    // FMP 검색 결과는 `toTickerSearchResult`(entities/ticker/server/fmpTickerApi.ts)를 거쳐
    // symbol·name·exchange·exchangeFullName만 남는다 — `marketProfile`은 crypto_assets 저장소 결과에만 붙는다.
    // 그래서 FMP에서 온 코인 행은 거래소 코드 `CRYPTO`로만 코인임을 알 수 있다.
    const fmpCryptoRow: TickerSearchResult = {
        symbol: 'DNFLXUSD',
        name: 'Netflix Tokenized Stock Defichain USD',
        exchange: 'CRYPTO',
        exchangeFullName: 'CCC',
    };

    it('FMP에서 온 코인 행(시장 프로필 없음)도 코인 배지다', () => {
        expect(marketBadgeSpec(fmpCryptoRow)).toEqual({
            label: 'Crypto',
            labelKey: 'coin',
            tone: 'crypto',
        });
    });

    it('저장소에서 온 코인 행(시장 프로필 crypto)도 같은 배지다', () => {
        expect(
            marketBadgeSpec({ ...fmpCryptoRow, marketProfile: 'crypto' })
        ).toEqual(marketBadgeSpec(fmpCryptoRow));
    });

    it('미국 거래소 코드는 코인으로 바꾸지 않는다', () => {
        expect(
            marketBadgeSpec({
                symbol: 'NFLX',
                name: 'Netflix Inc.',
                exchange: 'NASDAQ',
                exchangeFullName: 'NASDAQ Global Select',
            })?.tone
        ).toBe('us');
    });
});
