import { isDefaultOnFlagEnabled } from '@/shared/lib/defaultOnEnvFlag';

/**
 * `CHAT_QUALITY_DIGEST_ENABLED` — 주간 대화 품질 점검 구역(피드백 요약 메일에 월요일마다 붙는 부분)을 끄는 스위치.
 * 비우면 켜짐이고 `false`/`0`/`off`/`no`만 끈다(`isDefaultOnFlagEnabled`). 꺼져도 일일 피드백 요약과 파기는 그대로 돈다.
 * 비회원 대화 저장(`GUEST_CHAT_LOG_ENABLED`)과 별개다 — 저장을 껐어도 이미 쌓인 행의 집계는 이 스위치가 정한다.
 */
export function isChatQualityDigestEnabled(): boolean {
    return isDefaultOnFlagEnabled(process.env.CHAT_QUALITY_DIGEST_ENABLED);
}
