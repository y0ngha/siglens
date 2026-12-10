/**
 * 칩·카테고리 타입(`TickerItem`, `CryptoCategoryId`, `CryptoCategory`).
 *
 * `shared/lib/types.ts`와 `shared/config/crypto-categories.ts`가 서로를 import하면
 * 타입 import 순환(types → dashboardScope → dashboard-tickers-crypto → crypto-categories → types)이
 * 생긴다. 둘이 함께 쓰는 칩·카테고리 타입을 어느 쪽도 import하지 않는 이 파일에 둔다.
 */

/** 카드 칩 하나 — 심볼 + 한글 표시명. */
export interface TickerItem {
    symbol: string;
    name: string;
}

/** 암호화폐 큐레이션 카테고리 id. */
export type CryptoCategoryId = 'major' | 'altcoin';

/** 암호화폐 큐레이션 카테고리(id + label + 멤버 심볼/한글명). */
export interface CryptoCategory {
    id: CryptoCategoryId;
    label: string;
    items: readonly TickerItem[];
}
