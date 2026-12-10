import {
    isUsMarketEarlyClose,
    usMarketCloseMinute,
} from '@y0ngha/siglens-core';
import {
    etDayWallMs,
    etWallClock,
    isoDateOfEtDay,
    isTradingEtDay,
} from '@/shared/api/market/usSessionClock';
import { MINUTES_PER_HOUR } from '@/shared/config/time';
import type { MarketArticleStatusValue } from '@/shared/db/constants';

/**
 * 마감 뒤 이만큼(분) 지나야 글을 쓴다. 마감 직후에는 종가 시세·지표 발표가 아직 굳지 않았을 수 있다
 * (plan §3: `< close+20m`이면 `too_early`).
 */
export const REPORT_DELAY_MINUTES = 20;

/** 한 세션에서 글을 만들어 보는 최대 횟수. `failed`가 이만큼 쌓이면 그 세션은 포기한다. */
export const MAX_ATTEMPTS = 2;

/**
 * 하루 중 마지막 EventBridge tick의 UTC 시(`cron(20 20-22 ? * MON-FRI *)`의 22:20). 서머타임(EDT)에서는
 * 마감 뒤 세 번, 표준시(EST)에서는 둘째 tick부터 `go`가 되므로 이 tick이 "더 기다릴 수 없는" 마지막 시도다.
 *
 * `infra/aws/24-market-report-cron.sh`의 EventBridge 식 마지막 시(`20-22`의 22)와 **같아야 한다**. 한쪽만 바꾸면
 * `isFinalTick`이 실제 마지막 tick을 못 알아봐 `no_row` 알림이 나가지 않거나 일찍 나간다.
 */
export const FINAL_TICK_UTC_HOUR = 22;

/** ET 정오 — 그 날의 거래일 여부·마감 시각·서머타임 오프셋을 물을 때 쓰는 기준점. */
const ET_NOON_MINUTE = 12 * MINUTES_PER_HOUR;

/** 한 시각이 속한 ET 세션의 시계. 순수 값이다. */
export interface SessionClock {
    /** ET 날짜 `YYYY-MM-DD`. 글의 `slug`이자 `session_date`다. */
    sessionDate: string;
    tradingDay: boolean;
    /** 반장일(13:00 마감) 여부. 휴장일은 `false`. */
    earlyClose: boolean;
    /** 정규장 마감(ET 분). 휴장일은 0. */
    closeMinute: number;
    /** 지금의 ET 벽시계(분). */
    minuteOfDay: number;
    /** 이 세션 마감 시각(epoch ms). */
    closeAtMs: number;
}

/**
 * `nowMs`가 속한 ET 세션의 시계. 서머타임·반장일은 core 달력과 `usSessionClock`이 처리한다 — UTC 시각으로 직접
 * 계산하지 않는다(같은 20:20 UTC가 EDT에서는 16:20 ET, EST에서는 15:20 ET다).
 */
export function sessionClockAt(nowMs: number): SessionClock {
    const { day, minuteOfDay } = etWallClock(nowMs);
    const probe = new Date(etDayWallMs(day, ET_NOON_MINUTE));
    const closeMinute = usMarketCloseMinute(probe);
    return {
        sessionDate: isoDateOfEtDay(day),
        tradingDay: isTradingEtDay(day),
        earlyClose: isUsMarketEarlyClose(probe),
        closeMinute,
        minuteOfDay,
        closeAtMs: etDayWallMs(day, closeMinute),
    };
}

/** 이 tick이 하루의 마지막인가(UTC 시 기준). */
export function isFinalTick(nowMs: number): boolean {
    return new Date(nowMs).getUTCHours() === FINAL_TICK_UTC_HOUR;
}

/** 게이트가 보는 기존 행의 최소 정보. 행이 없으면 `null`을 넘긴다. */
export interface ExistingArticleState {
    status: MarketArticleStatusValue;
    attempts: number;
}

/**
 * - `holiday`: 휴장일·주말 — 아무것도 하지 않는다.
 * - `too_early`: 마감 + 20분 전.
 * - `exists`: 이미 `published` 또는 `data_only` — 끝난 세션이다.
 * - `exhausted`: `failed`이고 시도가 상한에 닿았다 — 사람이 본다(알림은 첫 실패 때 나갔다).
 * - `retry`: `failed`이고 시도가 남았다. `attempts`는 지금까지의 시도 수.
 * - `go`: 행이 없다. 첫 시도.
 */
export type SessionGate =
    | { kind: 'holiday' }
    | { kind: 'too_early' }
    | { kind: 'exists' }
    | { kind: 'exhausted' }
    | { kind: 'retry'; attempts: number }
    | { kind: 'go'; attempts: 0 };

export function sessionGate(
    clock: SessionClock,
    existing: ExistingArticleState | null
): SessionGate {
    if (!clock.tradingDay) return { kind: 'holiday' };
    if (clock.minuteOfDay < clock.closeMinute + REPORT_DELAY_MINUTES)
        return { kind: 'too_early' };
    if (existing === null) return { kind: 'go', attempts: 0 };
    if (existing.status !== 'failed') return { kind: 'exists' };
    return existing.attempts < MAX_ATTEMPTS
        ? { kind: 'retry', attempts: existing.attempts }
        : { kind: 'exhausted' };
}
