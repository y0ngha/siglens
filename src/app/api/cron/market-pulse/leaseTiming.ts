import {
    MS_PER_MINUTE,
    MS_PER_SECOND,
    SECONDS_PER_MINUTE,
} from '@/shared/config/time';

/** 락 TTL. tick 간격(15분)보다 짧아야 하고, 데드라인 + 마지막 작업 한 건의 최악 시간보다 커야 한다. */
export const LEASE_TTL_SECONDS = 14 * SECONDS_PER_MINUTE;

/** 이 시간이 지나면 새 카테고리를 시작하지 않는다. 진행 중인 한 건은 끝까지 간다. */
export const DEADLINE_MS = 10 * MS_PER_MINUTE;

/**
 * `run` 진입 시각(`startedAt`)부터 이 시간이 지나면 시장 기대 수집과 주요 이슈 단계를 시작하지 않는다(하드). 락 획득과
 * `run` 진입 사이는 짧은 지연이라 무시한다. 수집은 뉴스보다 앞서 돌아 보통 걸리지 않고, 스냅샷이 비정상으로 늘어졌을 때만
 * 막는다. 수집은 자체 상한 150초(`EXPECTATIONS_STEP_TIMEOUT_MS`)가 있어 11분(660초)에 시작해도 810초에 끝나고,
 * 락 TTL 14분(840초) 안이다.
 */
export const HARD_DEADLINE_MS = 11 * MS_PER_MINUTE;

/**
 * 락 만료 앞에 남겨 두는 여유. 모델 호출이 상한(`MARKET_ISSUE_BRIEF_CALL_TIMEOUT_MS`)까지 가도 그 뒤에 이 시간 안에 시도
 * 기록 저장, 태그 무효화, IndexNow 적재, 락 해제가 끝나야 한다. 이 여유가 없으면 호출이 락 만료 직전에 끝나 다음 tick과
 * 같은 이슈를 겹쳐 쓸 수 있다.
 */
export const LEASE_SAFETY_MARGIN_MS = 30 * MS_PER_SECOND;

/**
 * 이 시각 이후에 끝나는 모델 호출은 락이 풀린 뒤까지 간다. `run` 진입 시각에서 락 TTL을 더하고 여유를 뺀 값이다.
 * 14분(840초) - 30초 = 810초.
 */
export function leaseSafeUntilMs(startedAtMs: number): number {
    return (
        startedAtMs + LEASE_TTL_SECONDS * MS_PER_SECOND - LEASE_SAFETY_MARGIN_MS
    );
}

/**
 * 지금 시작해도 호출 상한(`callTimeoutMs`)까지 가는 최악에 락이 풀리기 전(여유 포함)에 끝나는가:
 * `leaseSafeUntilMs - now >= callTimeoutMs`. 상한이 360초(브리프 한 건의 사슬 전체)면 `run` 진입 450초 이후에는 새 브리프를 시작하지 않는다.
 */
export function canStartCallBeforeLeaseEnds(
    safeUntilMs: number,
    nowMs: number,
    callTimeoutMs: number
): boolean {
    return safeUntilMs - nowMs >= callTimeoutMs;
}
