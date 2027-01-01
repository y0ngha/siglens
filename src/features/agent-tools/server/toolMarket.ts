import 'server-only';
import { marketProfileForAssetInfo } from '@/entities/ticker/lib/resolveMarketProfile';
import type { AssetLookup } from '@/entities/ticker/server/resolveAssetInfo';
import {
    isKrEquitySymbol,
    profileIdForSymbol,
} from '@/shared/config/marketProfile/registry';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';

/** 도구가 어느 시장의 달력과 공급자로 읽을지 정한 결과. */
export interface ToolMarket {
    profile: MarketProfileId;
    /**
     * 시장이 확정되지 않았다: 조회는 성공했는데 자산이 없고 심볼 모양도 한국 종목이 아니다. 코인 목록을 읽지 못한 조회도 던지지
     * 않고 "없음"으로 끝나므로 이 심볼은 코인일 수 있다. 읽은 데이터가 없으면 모르는 심볼이고(`found: false`), 있으면 미국 장
     * 시각으로 답하지 않고 `provider_failed`로 답한다.
     */
    isUnconfirmed: boolean;
}

/**
 * 자산 조회 결과로 도구가 읽을 시장을 정한다. `null`이면 아무것도 읽지 않고 `provider_failed`로 답한다: 조회가 실패했고 심볼이
 * 한국 종목 모양이 아니다. 심볼 모양으로는 미국 주식과 코인을 가리지 못해(`profileIdForSymbol`), 짐작하면 코인을 미국 장
 * 달력으로 자른다. 한국 상장은 심볼 모양이 시장을 확정하므로 조회가 실패해도 읽는다.
 */
export function toolMarketOf(
    symbol: string,
    { asset, lookupFailed }: AssetLookup
): ToolMarket | null {
    if (asset !== null)
        return {
            profile: marketProfileForAssetInfo(asset),
            isUnconfirmed: false,
        };
    const isKrShaped = isKrEquitySymbol(symbol);
    if (lookupFailed && !isKrShaped) return null;
    return { profile: profileIdForSymbol(symbol), isUnconfirmed: !isKrShaped };
}
