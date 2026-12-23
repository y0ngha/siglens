import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';

/**
 * 매출이나 매출 성장률이 든 캐시 키의 세대 접미. 한국 종목은 `:v2`가 붙은 키만 매출이 채워진 값을 담는다. 접미가 없는 키를
 * 읽으면 매출이 빈 값이 나올 수 있고, Redis와 Next 데이터 캐시가 24시간씩 겹쳐 이틀까지 이어진다. 다른 시장은 두 세대의 값이
 * 같아 붙이지 않는다.
 */
export const revenueKeySuffix = (symbol: string): string =>
    isKrEquitySymbol(symbol) ? ':v2' : '';
