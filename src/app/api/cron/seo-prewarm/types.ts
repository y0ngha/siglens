import type { IndexNowCounts } from './indexNowSubmission';

/**
 * `IndexNowCounts`(`indexNowSubmitted`·`indexNowOk`·`indexNowFailed`)를 함께 싣는다 —
 * 제출은 부가 임무라 실패해도 배치 결과는 같고, 이 세 값이 그 응답을 보는 유일한 창이다
 * (`[seo-prewarm] batch done` 로그에 그대로 찍힌다).
 */
export interface PrewarmBatchCounts extends IndexNowCounts {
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
