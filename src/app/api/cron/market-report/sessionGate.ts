import {
    isUsMarketEarlyClose,
    usMarketCloseMinute,
} from '@y0ngha/siglens-core';
import { OFFICIAL_CLOSE_DELAY_MINUTES } from '@/entities/market-summary/lib/officialClose';
import {
    etDayWallMs,
    etWallClock,
    isoDateOfEtDay,
    isTradingEtDay,
    usSessionDayAt,
} from '@/shared/api/market/usSessionClock';
import { MINUTES_PER_HOUR } from '@/shared/config/time';
import type { MarketArticleStatusValue } from '@/shared/db/constants';

/**
 * 마감 뒤 이만큼(분) 지나야 글을 쓴다. 종가가 공식값이 되는 시각(`OFFICIAL_CLOSE_DELAY_MINUTES`, 대시보드와 공유)이다
 * (plan §3: `< close+40m`이면 `too_early`).
 */
export const REPORT_DELAY_MINUTES = OFFICIAL_CLOSE_DELAY_MINUTES;

/** 한 세션에서 글을 만들어 보는 최대 횟수. `failed`가 이만큼 쌓이면 그 세션은 포기한다. */
export const MAX_ATTEMPTS = 2;

/**
 * 하루 중 마지막 EventBridge tick의 UTC 시·분(`cron(20,45,55 20-22 ? * MON-FRI *)`의 22:55). 서머타임(EDT)에서는 마감 뒤
 * 여덟 번(20:45부터), 표준시(EST)에서는 다섯 번(21:45부터) `go`가 되므로 이 tick이 "더 기다릴 수 없는" 마지막 시도다. 55분
 * tick은 45분에 S&P 500 공식 종가가 아직 없던 날, 07:00 KST 메일 전에 한 번 더 써 보는 자리다(`isCatchUpTick`).
 *
 * `infra/aws/24-market-report-cron.sh`의 EventBridge 식(`20,45,55 20-22`)의 마지막 분·시와 **같아야 한다**. 한쪽만 바꾸면
 * `isFinalTick`이 실제 마지막 tick을 못 알아봐 `no_row` 알림이 나가지 않거나 일찍 나간다.
 */
export const FINAL_TICK_UTC_HOUR = 22;
export const FINAL_TICK_UTC_MINUTE = 55;

/**
 * 장 시작 전 글은 정규장 개장 90분 전부터 쓴다(spec §3-4). 이 시각에는 선물·일정·뉴스가 모여 있고, 개장 전에 독자가 읽을 시간이
 * 남는다.
 */
export const PREOPEN_LEAD_MINUTES = 90;

/**
 * 개장 90분 전부터 이만큼(분) 안의 tick만 장 시작 전 글을 쓴다. EventBridge가 `:20`·`:50`에 부르므로(infra
 * `24-market-report-cron.sh`) 창 하나에 tick이 둘 들어가 첫 시도가 실패해도 한 번 더 시도한다. 창이 끝난 뒤에는 개장이
 * 가까워 "개장 전 글"의 의미가 없어 쓰지 않는다.
 */
export const PREOPEN_WINDOW_MINUTES = 60;

/** ET 정오 — 그 날의 거래일 여부·마감 시각·서머타임 오프셋을 물을 때 쓰는 기준점. */
const ET_NOON_MINUTE = 12 * MINUTES_PER_HOUR;

/** 한 시각이 속한 ET 세션의 시계. 순수 값이다. */
export interface SessionClock {
    /** ET 날짜 `YYYY-MM-DD`. 글의 `slug`이자 `session_date`다. */
    sessionDate: string;
    tradingDay: boolean;
    /** 반장일(13:00 마감) 여부. 휴장일은 `false`. */
    earlyClose: boolean;
    /** 정규장 개장(ET 분). */
    openMinute: number;
    /** 정규장 마감(ET 분). 휴장일은 0. */
    closeMinute: number;
    /** 지금의 ET 벽시계(분). */
    minuteOfDay: number;
    /** 이 세션 마감 시각(epoch ms). */
    closeAtMs: number;
}

/**
 * `nowMs`가 속한 ET 세션의 시계. 서머타임·반장일은 core 달력과 `usSessionClock`이 처리한다 — UTC 시각으로 직접
 * 계산하지 않는다(같은 20:45 UTC가 EDT에서는 16:45 ET, EST에서는 15:45 ET다).
 */
export function sessionClockAt(nowMs: number): SessionClock {
    const { day, minuteOfDay } = etWallClock(nowMs);
    const probe = new Date(etDayWallMs(day, ET_NOON_MINUTE));
    const closeMinute = usMarketCloseMinute(probe);
    return {
        sessionDate: isoDateOfEtDay(day),
        tradingDay: isTradingEtDay(day),
        earlyClose: isUsMarketEarlyClose(probe),
        openMinute: usSessionDayAt(probe).openMinute,
        closeMinute,
        minuteOfDay,
        closeAtMs: etDayWallMs(day, closeMinute),
    };
}

/**
 * 이 tick이 장 시작 전 글을 쓸 시각인가: 거래일이고, ET 벽시계가 개장 90분 전부터 `PREOPEN_WINDOW_MINUTES` 안이다.
 * 서머타임 전환은 `sessionClockAt`의 ET 벽시계가 처리하므로 같은 08:20 ET가 EDT에는 12:20 UTC, EST에는 13:20 UTC다.
 */
export function isPreopenWindow(clock: SessionClock): boolean {
    if (!clock.tradingDay) return false;
    const start = clock.openMinute - PREOPEN_LEAD_MINUTES;
    return (
        clock.minuteOfDay >= start &&
        clock.minuteOfDay < start + PREOPEN_WINDOW_MINUTES
    );
}

/** 이 tick이 하루의 마지막인가(UTC 시·분 기준). */
export function isFinalTick(nowMs: number): boolean {
    const at = new Date(nowMs);
    return (
        at.getUTCHours() === FINAL_TICK_UTC_HOUR &&
        at.getUTCMinutes() >= FINAL_TICK_UTC_MINUTE
    );
}

/**
 * 매시 55분의 따라잡기 tick인가(하루의 마지막 tick은 아니다). 공식 종가를 기다리느라 아직 행이 없는 세션만 본다: 작성·저장
 * 실패는 시도 횟수(`MAX_ATTEMPTS`)를 쓰므로, 45분에 실패한 글을 10분 뒤에 또 쓰면 짧은 장애 하나가 두 번을 다 써 버린다.
 */
export function isCatchUpTick(nowMs: number): boolean {
    return (
        new Date(nowMs).getUTCMinutes() >= FINAL_TICK_UTC_MINUTE &&
        !isFinalTick(nowMs)
    );
}

/**
 * 지수의 공식 종가가 아직 없을 때 다음 tick을 기다릴 시각인가. 22시(UTC) tick부터는 기다리지 않는다: 겨울(EST)에도 마감 80분
 * 뒤라 그때까지 Yahoo에 없으면 늦는 것이 아니라 못 읽는 것이다(공식 종가는 마감 31~41분 뒤에 찍힌다). 마지막 tick 하나로 좁히지
 * 않는 이유는, EventBridge 식이 옛 `20 20-22`로 남아 있으면 겨울에 쓸 수 있는 tick이 22:20뿐이라 글이 아예 못 나가기 때문이다.
 */
export function waitsForOfficialClose(nowMs: number): boolean {
    return new Date(nowMs).getUTCHours() < FINAL_TICK_UTC_HOUR;
}

/** 게이트가 보는 기존 행의 최소 정보. 행이 없으면 `null`을 넘긴다. */
export interface ExistingArticleState {
    status: MarketArticleStatusValue;
    attempts: number;
}

/**
 * - `holiday`: 휴장일·주말 — 아무것도 하지 않는다.
 * - `too_early`: 마감 + 40분 전.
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

/**
 * 시각과 무관하게 기존 행만 보는 판정. 장 마감 글(`sessionGate`)과 장 시작 전 글(창 안의 tick만 여기 온다)이 같은 규칙으로
 * 같은 키를 한 번만 만들게 한다.
 */
export function existingRowGate(
    existing: ExistingArticleState | null
): Exclude<SessionGate, { kind: 'holiday' | 'too_early' }> {
    if (existing === null) return { kind: 'go', attempts: 0 };
    if (existing.status !== 'failed') return { kind: 'exists' };
    return existing.attempts < MAX_ATTEMPTS
        ? { kind: 'retry', attempts: existing.attempts }
        : { kind: 'exhausted' };
}

export function sessionGate(
    clock: SessionClock,
    existing: ExistingArticleState | null
): SessionGate {
    if (!clock.tradingDay) return { kind: 'holiday' };
    if (clock.minuteOfDay < clock.closeMinute + REPORT_DELAY_MINUTES)
        return { kind: 'too_early' };
    return existingRowGate(existing);
}
