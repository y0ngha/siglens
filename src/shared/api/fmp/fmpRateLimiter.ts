import 'server-only';
import { isBuildPhase } from '@/shared/api/offlineBuild';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/shared/config/time';
import {
    createPriorityRateLimiter,
    type PriorityRateLimiter,
} from '@/shared/lib/priorityRateLimiter';
import { isBatchWork, isRenderBudgetActive } from '@/shared/lib/renderBudget';

/**
 * 이 프로세스가 FMP에 보내는 HTTP 시도의 속도(분당). 플랜 한도는 키 하나에 분당 300건이고, 같은 키를
 * 다른 앱도 쓸 수 있어 한도까지 채우지 않는다. {@link FMP_RATE_BURST}를 더해도 어느 1분이든 260건이다.
 */
export const FMP_RATE_PER_MINUTE = 240;

/** 한가할 때 기다리지 않고 바로 보내는 건수. 페이지 하나가 한꺼번에 부르는 양을 덮는다. */
export const FMP_RATE_BURST = 20;

/** 화면·사용자 호출이 자리를 기다리는 최대 시간(ms). */
export const FMP_FOREGROUND_MAX_WAIT_MS = 10 * MS_PER_SECOND;

/** 배치(cron) 호출이 자리를 기다리는 최대 시간(ms). */
export const FMP_BATCH_MAX_WAIT_MS = MS_PER_MINUTE;

/** 호출량 로그를 남기는 간격(ms). */
export const FMP_USAGE_LOG_INTERVAL_MS = 5 * MS_PER_MINUTE;

/**
 * 먼저 보낼 순서. `interactive`는 렌더 예산도 배치 표식도 없는 호출(검색·채팅 도구 등 사람이 응답을
 * 기다리는 요청)이다. 배포 직후 캐시 데우기는 페이지 렌더라 `render`에 속한다.
 */
const FMP_CALL_PRIORITIES = ['interactive', 'render', 'batch'] as const;

type FmpCallPriority = (typeof FMP_CALL_PRIORITIES)[number];

/** 로그 한 줄에 담을 집계. */
interface FmpUsageWindow {
    startedAt: number;
    calls: number;
    waited: number;
    maxWaitMs: number;
    overflowed: number;
}

interface FmpRateState {
    limiter: PriorityRateLimiter<FmpCallPriority>;
    usage: FmpUsageWindow;
}

/**
 * 상태를 `globalThis`에 둔다. 번들이 이 모듈을 엔트리마다 따로 들고 있으면 제한기도 여러 개가 되어 실제
 * 속도가 그 배수가 된다(`shared/db/client.ts`의 클라이언트 캐시와 같은 이유).
 */
const STATE_KEY = Symbol.for('siglens.fmpRateLimiter');

// 안전한 캐스트 근거: 이 심볼 키는 이 파일만 읽고 쓴다.
const stateHolder = globalThis as unknown as {
    [STATE_KEY]?: FmpRateState;
};

function emptyUsage(): FmpUsageWindow {
    return {
        startedAt: Date.now(),
        calls: 0,
        waited: 0,
        maxWaitMs: 0,
        overflowed: 0,
    };
}

function rateState(): FmpRateState {
    return (stateHolder[STATE_KEY] ??= {
        limiter: createPriorityRateLimiter(FMP_CALL_PRIORITIES, {
            perMinute: FMP_RATE_PER_MINUTE,
            burst: FMP_RATE_BURST,
        }),
        usage: emptyUsage(),
    });
}

/** @internal 테스트 전용 — 케이스 사이에 자리와 집계를 비운다. */
export function __resetFmpRateLimiterForTests(): void {
    delete stateHolder[STATE_KEY];
}

function currentPriority(): FmpCallPriority {
    if (isBatchWork()) return 'batch';
    return isRenderBudgetActive() ? 'render' : 'interactive';
}

/**
 * 간격이 지났으면 지난 집계를 한 줄로 남기고 새로 센다. 타이머 없이 다음 호출이 남기므로, 호출이 뜸하면
 * 한 줄이 5분보다 긴 구간을 담는다(`seconds`가 실제 길이다).
 */
function flushUsageIfDue(state: FmpRateState): void {
    const { usage } = state;
    const elapsedMs = Date.now() - usage.startedAt;
    if (elapsedMs < FMP_USAGE_LOG_INTERVAL_MS) return;
    state.usage = emptyUsage();
    if (usage.calls === 0) return;
    console.info('[fmp-rate]', {
        seconds: Math.round(elapsedMs / MS_PER_SECOND),
        calls: usage.calls,
        waited: usage.waited,
        maxWaitMs: usage.maxWaitMs,
        overflowed: usage.overflowed,
    });
}

/**
 * FMP로 HTTP 요청을 하나 보내기 직전에 부른다. 재시도도 요청 하나다.
 *
 * **실패하지 않는다.** 최대 대기 안에 자리가 나지 않으면 한도를 넘겨 그대로 보낸다 — 여기서 던지면
 * 데이터가 빠진 화면이 만들어져 캐시에 남는다. 그래서 과부하가 길면 한도를 넘을 수 있고, 그 수는
 * `[fmp-rate]` 로그의 `overflowed`로 본다. `next build`에서는 기다리지 않는다(페이지당 제한 시간이
 * 있고, 빌드는 따로 회로 차단기를 쓴다).
 */
export async function waitForFmpSlot(): Promise<void> {
    if (isBuildPhase()) return;
    const priority = currentPriority();
    const state = rateState();
    const { waitedMs, overflowed } = await state.limiter.take(
        priority,
        priority === 'batch'
            ? FMP_BATCH_MAX_WAIT_MS
            : FMP_FOREGROUND_MAX_WAIT_MS
    );
    flushUsageIfDue(state);
    const { usage } = state;
    usage.calls += 1;
    if (waitedMs > 0) usage.waited += 1;
    usage.maxWaitMs = Math.max(usage.maxWaitMs, waitedMs);
    if (overflowed) usage.overflowed += 1;
}
