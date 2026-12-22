/**
 * 마켓 뉴스 카드의 티커 칩 모델.
 */
import { isCuratedSymbol } from '@/entities/symbol-indexability/lib/isCuratedSymbol';

/** 칩 하나의 표시 모델. `href`가 있으면 링크 칩, `null`이면 링크 없는 텍스트 칩이다. */
export interface TickerChipModel {
    ticker: string;
    href: string | null;
}

/**
 * 티커 목록을 칩 모델로 바꾼다.
 *
 * **큐레이션된** 티커만 `/${ticker}/news`(색인되는 뉴스 탭)로 링크한다. 주식과 암호화폐를 가리지 않는다 — 큐레이션
 * 목록에 인기 암호화폐(`BTCUSD` 등)가 들어 있고 그 종목 화면도 있다. 큐레이션 밖 티커의 페이지는 noindex 롱테일이라
 * 링크가 크롤 예산만 쓴다.
 */
export function buildTickerChips(
    tickers: readonly string[]
): TickerChipModel[] {
    return tickers.map(ticker => ({
        ticker,
        href: isCuratedSymbol(ticker) ? `/${ticker}/news` : null,
    }));
}
