import { isOptInFlagEnabled } from '@/shared/lib/optInEnvFlag';

/**
 * `MARKET_PULSE_ENABLED` — `market-pulse` 크론(15분 거시 스냅샷과 그 위에 얹힌 단계들)을 켜는 스위치. **기본 꺼짐**이다.
 * `true`/`1`/`on`/`yes`만 켠다(`isOptInFlagEnabled`). 꺼져 있으면 크론은 외부 요청 없이 끝난다.
 *
 * 꺼 두는 이유: 펄스 EventBridge 규칙(`infra/aws/25-market-pulse-cron.sh`)이 등록되기 전에 켜면 `seo-prewarm`이 뉴스 적재를
 * 펄스에 넘기고 아무도 적재하지 않는다. 규칙을 등록하고 수동 invoke로 확인한 뒤에 켠다.
 */
export function isMarketPulseEnabled(): boolean {
    return isOptInFlagEnabled(process.env.MARKET_PULSE_ENABLED);
}

/**
 * `MARKET_PULSE_NEWS_ENABLED` — `market-pulse`의 뉴스 단계를 켜는 스위치. **기본 꺼짐**이다(`true`/`1`/`on`/`yes`만 켠다).
 * 꺼져 있으면 이 단계를 건너뛰고 시장 뉴스 수집은 `seo-prewarm`이 이전처럼 맡는다(두 곳이 같은 수집을 나눠 돌지 않는다).
 * 크론 본체(`MARKET_PULSE_ENABLED`)가 꺼져 있으면 이 값과 무관하게 `seo-prewarm`이 맡는다.
 */
export function isMarketPulseNewsEnabled(): boolean {
    return isOptInFlagEnabled(process.env.MARKET_PULSE_NEWS_ENABLED);
}
