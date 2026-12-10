import { MACRO_SLOT_MS } from '@/shared/config/macroPulse';

/**
 * `at`이 속한 15분 슬롯의 시작(UTC 15분 경계로 내림). 경계 시각은 그 슬롯의 시작이다.
 * 모든 시간대의 정각·15분 단위가 UTC 15분 경계와 일치하므로 오프셋과 무관하다.
 */
export function slotOf(at: Date): Date {
    return new Date(Math.floor(at.getTime() / MACRO_SLOT_MS) * MACRO_SLOT_MS);
}
