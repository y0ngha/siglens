import { isOptInFlagEnabled } from '@/shared/lib/optInEnvFlag';

/**
 * `MARKET_EXPECTATIONS_ENABLED` — 시장 기대 수집을 켜는 스위치. **기본 꺼짐**이고 `true`/`1`/`on`/`yes`만 켠다
 * (`isOptInFlagEnabled`). 꺼져 있으면 `market-pulse`의 시장 기대 단계는 요청 없이 건너뛰고, 페이지는 마지막 저장분을
 * 보여 주되 새로 받지 않는다(저장분이 없으면 '준비 중' 상태).
 */
export function isMarketExpectationsEnabled(): boolean {
    return isOptInFlagEnabled(process.env.MARKET_EXPECTATIONS_ENABLED);
}
