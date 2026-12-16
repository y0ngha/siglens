import type { MarketIndexData } from '@y0ngha/siglens-core';
import type { QuoteRow } from '@/entities/market-article/model';
import {
    MARKET_INDICES,
    RUSSELL_2000,
    US_OVERNIGHT_KR_RELATED,
} from '@/shared/config/dashboard-tickers';

// 간밤 미국 장의 ETF·종목 행도 여기서 찾아야 캐럿 없는 공급자 심볼(`EWY`)을 받아 카드가 달러 기호를 붙인다.
const KNOWN_QUOTE_TICKERS = [
    ...MARKET_INDICES,
    RUSSELL_2000,
    ...US_OVERNIGHT_KR_RELATED,
];

/**
 * 스냅샷의 지수 한 줄 → 지수 카드(`IndexCard`)가 받는 모양. 스냅샷 심볼은 캐럿이 없고(`GSPC`) 공급자 심볼은 캐럿이 있다(`^GSPC`).
 * 영문 이름은 대시보드 설정에서 찾고, 모르는 지수면 저장된 한국어 이름을 쓴다.
 *
 * 값은 스냅샷 그대로다. 소수 자릿수는 카드의 포맷터가 정한다(저장 값을 여기서 다시 반올림하지 않는다).
 */
export function toIndexCardData(row: QuoteRow): MarketIndexData {
    const known = KNOWN_QUOTE_TICKERS.find(
        index => index.symbol === row.symbol
    );
    return {
        symbol: row.symbol,
        fmpSymbol: known?.fmpSymbol ?? `^${row.symbol}`,
        displayName: known?.displayName ?? row.nameKo,
        koreanName: row.nameKo,
        price: row.price,
        changesPercentage: row.changePct,
    };
}
