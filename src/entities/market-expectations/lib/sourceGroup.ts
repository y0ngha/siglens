import type {
    ExpectationSource,
    ExpectationSourceGroup,
} from '@/entities/market-expectations/model';

/** 출처 → 수집 단위. 펀딩비는 Binance가 막히면 OKX가 대신하므로 둘 다 `funding`이다. */
export function groupOfSource(
    source: ExpectationSource
): ExpectationSourceGroup {
    return source === 'binance' || source === 'okx' ? 'funding' : source;
}
