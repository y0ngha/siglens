import {
    getMarketWrapSessionGate,
    MARKET_WRAP_TIMING,
    type MarketWrapGateReason,
} from '@y0ngha/siglens-core';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import { MS_PER_MINUTE } from '@/shared/config/time';
import type { MarketArticleStatusValue } from '@/shared/db/constants';

/** 한 세션에서 글을 만들어 보는 최대 횟수. `failed`가 이만큼 쌓이면 그 세션은 포기한다(미국 글과 같다). */
export const KR_MAX_ATTEMPTS = 2;

/**
 * 하루 중 마지막 장 마감 글 EventBridge tick의 UTC 시(`cron(50 6-8 ? * MON-FRI *)`의 8, 한국 17:50). 이 tick까지 글 행이
 * 하나도 없으면 `no_row` 알림이 나간다.
 *
 * `infra/aws/24-market-report-cron.sh`의 한국 장 마감 규칙 마지막 시와 **같아야 한다**. 한쪽만 바꾸면 알림이 일찍 나가거나
 * 나가지 않는다. 한국 장 시작 전 글은 창이 한 시간뿐이라 따로 알림을 두지 않는다(실패하면 `run_failed` 메일이 나간다).
 *
 * 장 시작 전 글 tick은 규칙 둘이다(`infra/aws/24-market-report-cron.sh`): 평일 08:00·08:30 KST와, 개장이 10:00으로 밀리는 날(연초 첫 거래일·
 * 수능일)의 창(09:00~10:00)을 덮는 09:00 KST. 창 시작 분은 게이트가 포함하므로(`minute >= dueFromMinute`) 09:00 tick이 그날 첫 시도다.
 */
export const KR_FINAL_CLOSE_TICK_UTC_HOUR = 8;

export type KrArticleKind = 'close' | 'preopen';

/** 이 tick이 만들 글. 한국 세션 날짜는 KST `YYYY-MM-DD`다. */
export type KrTick =
    | {
          kind: 'close';
          sessionDate: string;
          /** 이 세션 마감 시각(epoch ms). 브리핑의 신선도를 이 시각에 비춘다. */
          closeAtMs: number;
      }
    | { kind: 'preopen'; sessionDate: string }
    | { kind: 'none'; reason: Exclude<MarketWrapGateReason, 'due'> };

/**
 * `now`에 만들 글이 있는가. 판정은 core `getMarketWrapSessionGate`가 한다: 한국 장 마감 글은 마감 20분 뒤부터 그날 끝까지,
 * 시작 전 글은 개장 60분 전부터 개장까지다(`MARKET_WRAP_TIMING.kr`). 휴장일(`KR_MARKET_HOLIDAYS`)·주말·수능일 같은 늦은 개장도
 * 레포의 `KR_EQUITY_SESSION`이 알려 준다. 두 창은 겹치지 않아 한 tick은 많아야 한 종류다. 순수 함수다.
 */
export function krTickAt(now: Date): KrTick {
    const preopen = getMarketWrapSessionGate(
        KR_EQUITY_SESSION,
        'kr',
        'preopen',
        now
    );
    if (preopen.due)
        return { kind: 'preopen', sessionDate: preopen.sessionDate };
    const close = getMarketWrapSessionGate(
        KR_EQUITY_SESSION,
        'kr',
        'close',
        now
    );
    if (close.due && close.dueFromMinute !== null) {
        const closeMinute =
            close.dueFromMinute - MARKET_WRAP_TIMING.kr.closeDelayMinutes;
        return {
            kind: 'close',
            sessionDate: close.sessionDate,
            closeAtMs:
                Date.parse(`${close.sessionDate}T00:00:00+09:00`) +
                closeMinute * MS_PER_MINUTE,
        };
    }
    // 휴장·주말은 두 게이트의 이유가 같다. 아니면 시각 때문이다: 개장 뒤 마감 글 시각 전이면 장이 시작된 것이고, 그 전이면 이르다.
    // 개장 뒤인데 마감 글도 아직 안 됐다면 close는 늘 `too_early`다(마감 글이 due면 위에서 이미 돌아갔다).
    if (preopen.reason === 'session_started')
        return { kind: 'none', reason: 'session_started' };
    return {
        kind: 'none',
        reason: close.reason === 'due' ? 'too_early' : close.reason,
    };
}

/** 이 tick이 하루의 마지막 장 마감 글 tick인가(UTC 시 기준). */
export function isKrFinalCloseTick(nowMs: number): boolean {
    return new Date(nowMs).getUTCHours() === KR_FINAL_CLOSE_TICK_UTC_HOUR;
}

/** 게이트가 보는 기존 행의 최소 정보. 행이 없으면 `null`을 넘긴다. */
export interface KrExistingArticleState {
    status: MarketArticleStatusValue;
    attempts: number;
}

/** 기존 행만 보는 판정. `exists`: 발행됐거나 표만 나간 끝난 세션, `exhausted`: 실패가 상한에 닿음, `retry`: 시도가 남음, `go`: 첫 시도. */
export type KrRowGate =
    | { kind: 'exists' }
    | { kind: 'exhausted' }
    | { kind: 'retry'; attempts: number }
    | { kind: 'go'; attempts: 0 };

export function krRowGate(existing: KrExistingArticleState | null): KrRowGate {
    if (existing === null) return { kind: 'go', attempts: 0 };
    if (existing.status !== 'failed') return { kind: 'exists' };
    return existing.attempts < KR_MAX_ATTEMPTS
        ? { kind: 'retry', attempts: existing.attempts }
        : { kind: 'exhausted' };
}
