import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';

/**
 * 매출이나 매출 성장률이 든 캐시 키의 세대 접미. 한국 종목은 매출이 빈 채로 저장된 값이 남아 있어 새 키로 읽는다(Redis와 Next
 * 데이터 캐시가 24시간씩 겹쳐, 같은 키를 쓰면 빈 값이 이틀까지 이어진다). 다른 시장은 값이 바뀌지 않았으므로 붙이지 않는다.
 */
export const revenueKeySuffix = (symbol: string): string =>
    isKrEquitySymbol(symbol) ? ':v2' : '';
