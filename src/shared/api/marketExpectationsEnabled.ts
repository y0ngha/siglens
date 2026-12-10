import { isDefaultOnFlagEnabled } from '@/shared/lib/defaultOnEnvFlag';

/**
 * `MARKET_EXPECTATIONS_ENABLED` — 시장 기대 수집·표시를 한 번에 끄는 스위치. 비우면 켜짐이고
 * `false`/`0`/`off`/`no`만 끈다(`isDefaultOnFlagEnabled`). 꺼지면 `market-pulse`의 시장 기대 단계는 요청 없이
 * 건너뛰고, 페이지는 마지막 저장분을 보여 주되 새로 받지 않는다.
 */
export function isMarketExpectationsEnabled(): boolean {
    return isDefaultOnFlagEnabled(process.env.MARKET_EXPECTATIONS_ENABLED);
}
