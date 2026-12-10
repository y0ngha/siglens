import type { IndexNowCounts } from './indexNowSubmission';

/*
 * 카운터 타입을 `overallWarm.ts`·`runPrewarmBatch.ts`가 아니라 이 파일에 둔다. `harvest.ts`가
 * 이 타입을 쓰는데, 그쪽에 두면 harvest ↔ runPrewarmBatch ↔ overallWarm 타입 import 순환이 생긴다.
 */

export interface OverallWarmCounts {
    /** 종합을 만들어(`cached`/`done`) 태그를 턴 심볼 수. */
    overallWarmed: number;
    /** 시간 예산이 모자라 claim 없이 건너뛴 (심볼, tick) 수. 다음 tick이 다시 시도한다. */
    overallWarmSkippedByBudget: number;
    /** 이번 tick에 심볼 처리 대기열이 남아 단계 전체를 건너뛴 tick 수(0 또는 1). */
    overallWarmSkippedByBacklog: number;
    /** UTC 하루 시작 상한에 닿아 claim 없이 건너뛴 (심볼, tick) 수. */
    overallWarmSkippedByDailyCap: number;
    /** `OVERALL_WARM_TIMEOUT_MS`를 넘겨 기다리기를 포기한 수. 대기 목록에 올린다. */
    overallWarmTimedOut: number;
    /** `cached`/`done`이 아니거나 던진 수. */
    overallWarmFailed: number;
    /** 포기한 뒤 캐시 적중을 확인하고 이번 tick에 태그를 턴 수. */
    overallWarmPendingRevalidated: number;
}

/**
 * `IndexNowCounts`(`indexNowSubmitted`·`indexNowOk`·`indexNowFailed`)를 함께 싣는다 —
 * 제출은 부가 임무라 실패해도 배치 결과는 같고, 이 세 값이 그 응답을 보는 유일한 창이다
 * (`[seo-prewarm] batch done` 로그에 그대로 찍힌다).
 */
export interface PrewarmBatchCounts extends IndexNowCounts, OverallWarmCounts {
    harvested: number;
    /**
     * 이번 tick 시작 시점의 stale 심볼 총량과 배치 wall-clock(ms).
     *
     * 커버리지 침식은 데드라인에 **걸리기 전부터** 시작된다: 유닛 지연이 늘어 배치가
     * tick 주기(5분)를 넘기면 Redis 락 때문에 다음 배치가 한 tick 밀리고, 하룻밤
     * 처리량이 반토막 난다 — 그런데 `BATCH_DEADLINE_MS`(10분)에는 안 걸리니
     * deadline 알람도 안 뜬다. 이 두 값이 그 구간을 보는 유일한 창이다.
     */
    staleTotal: number;
    durationMs: number;
    revalidated: number;
    remaining: number;
    fmpBudgetUsed: number;
    /** 이번 실행의 활성 심볼 수(조회 집계 기준). 집계를 못 읽었으면 null = 전부 활성. */
    activeSymbols: number | null;
    /** 조회가 적어 `QUIET_CADENCE_TABS`가 주 2회 주기로 도는 심볼 수. 집계를 모르면 0. */
    quietSymbols: number;
}
