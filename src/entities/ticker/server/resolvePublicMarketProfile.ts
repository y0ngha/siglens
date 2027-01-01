import 'server-only';
import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { fmpCryptoMembership } from './fmpCryptoMembership';

/**
 * 인증 없이 아무 심볼이나 들어오는 공개 읽기용 시장 판정. 한국 종목은 형상으로, 크립토는 FMP 크립토 전체 목록(인스턴스 메모리와
 * Redis 한 키)에 있는지로 가른다. `resolveMarketProfile`·`resolveMarketProfileStatic`과 달리 심볼마다 캐시 항목을 만들거나
 * 공급자 조회와 이름 번역을 시작하지 않는다. 분석 캐시 키를 맞추는 값이라 쓰는 쪽과 같은 시장이어야 적중한다.
 *
 * shortcut: `crypto_assets`에만 있고 FMP 목록에 없는 코인은 미국 주식으로 보아 캐시 미스로 끝난다(틀린 결과를 보이지는
 * 않는다). 그런 코인이 생기면 DB 크립토 목록 전체를 한 키로 캐시해 함께 본다.
 */
export async function resolvePublicMarketProfile(
    symbol: string
): Promise<MarketProfileId> {
    if (isKrEquitySymbol(symbol)) return 'kr-equity';
    return (await fmpCryptoMembership(symbol)) !== null
        ? 'crypto'
        : 'us-equity';
}
