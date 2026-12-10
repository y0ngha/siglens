import { isDefaultOnFlagEnabled } from '@/shared/lib/defaultOnEnvFlag';

/**
 * `MARKET_PULSE_ENABLED` — `market-pulse` 크론(15분 거시 스냅샷과 그 위에 얹힌 단계들)을 한 번에 끄는 스위치.
 * 비우면 켜짐이고 `false`/`0`/`off`/`no`만 끈다(`isDefaultOnFlagEnabled`). 꺼지면 크론은 외부 요청 없이 끝난다.
 */
export function isMarketPulseEnabled(): boolean {
    return isDefaultOnFlagEnabled(process.env.MARKET_PULSE_ENABLED);
}

/**
 * `MARKET_PULSE_NEWS_ENABLED` — `market-pulse`의 뉴스 단계만 끄는 스위치. 비우면 켜짐.
 * 꺼지면 이 단계를 건너뛰고 시장 뉴스 수집은 `seo-prewarm`이 이전처럼 맡는다(두 곳이 같은 수집을 나눠 돌지 않는다).
 */
export function isMarketPulseNewsEnabled(): boolean {
    return isDefaultOnFlagEnabled(process.env.MARKET_PULSE_NEWS_ENABLED);
}
