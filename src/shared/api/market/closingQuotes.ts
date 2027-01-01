import 'server-only';
import {
    computeBarsEffectiveTtl,
    type MarketSessionSpec,
    type Timeframe,
} from '@y0ngha/siglens-core';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import {
    MS_PER_MINUTE,
    MS_PER_SECOND,
    SECONDS_PER_MINUTE,
} from '@/shared/config/time';
import { lastSessionCloseAtOrBefore } from '@/shared/lib/marketSessionDate';

/** 종가 체결을 기다리는 동안의 캐시 수명(초). 야후는 무인증이라 더 자주 묻지 않는다. */
export const AWAITING_CLOSE_TTL_SECONDS = 5 * SECONDS_PER_MINUTE;

/** 시세 지연에 더하는 여유(분). 종가가 지연 시세에 실리는 시각이 조금 늦어도 받게 한다. */
const CLOSE_QUOTE_MARGIN_MINUTES = 5;

/**
 * 장이 끝났지만 지연 시세에 종가 체결이 아직 실리지 않았는가(마감 + 지연 + 여유가 지나기 전).
 *
 * 이때 받은 값을 "다음 개장까지" 두면 마감 뒤 첫 요청이 본, 공식 종가가 아닌 마지막 체결가가 다음 개장까지 남는다.
 * 지연이 없는 시장(0분)과 마감이 없는 24시간 시장은 늘 false다.
 */
export function isAwaitingClosingQuotes(
    session: MarketSessionSpec,
    quoteDelayMinutes: number,
    now: Date
): boolean {
    return isBeforeWaitEnd(session, quoteDelayMinutes, now, 0);
}

/** `now`가 마지막 마감부터 기다리는 구간의 끝 + `extraSeconds` 사이인가. */
function isBeforeWaitEnd(
    session: MarketSessionSpec,
    quoteDelayMinutes: number,
    now: Date,
    extraSeconds: number
): boolean {
    if (quoteDelayMinutes <= 0) return false;
    const close = lastSessionCloseAtOrBefore(session, now);
    const waitMs =
        (quoteDelayMinutes + CLOSE_QUOTE_MARGIN_MINUTES) * MS_PER_MINUTE +
        extraSeconds * MS_PER_SECOND;
    return close !== null && now.getTime() - close.getTime() < waitMs;
}

/** 세션의 시세 지연(분). 지연 시세를 쓰는 시장은 한국뿐이다(세션은 모듈 상수라 참조로 가른다). */
export function quoteDelayMinutesOf(session: MarketSessionSpec): number {
    return session === KR_EQUITY_SESSION
        ? getDescriptor('kr-equity').quoteDelayMinutes
        : 0;
}

/**
 * 봉 캐시 수명(초). core의 세션별 수명(장중 60초, 장외는 다음 개장까지)을 쓰되, 종가 체결을 기다리는 동안은 짧게 둔다.
 *
 * 야후의 한국 분봉은 14:55 봉(5분봉)에서 끝나 15:30에는 봉이 이미 다 와 있다. 늦게 오는 것은 끝에 붙는 마지막 체결
 * 점이고, 지연이 지난 뒤에야 공식 종가를 담는다(2027-01-01에 기록한 응답).
 */
export function barsCacheTtlSeconds(
    timeframe: Timeframe,
    now: Date,
    session: MarketSessionSpec
): number {
    return isAwaitingClosingQuotes(session, quoteDelayMinutesOf(session), now)
        ? AWAITING_CLOSE_TTL_SECONDS
        : computeBarsEffectiveTtl(timeframe, now, session);
}

/** 한 층이 읽기 시작한 뒤 자기 항목을 적기까지의 여유(초). 야후 요청 상한(8초)과 큐 대기를 넉넉히 덮는다. */
const LAYER_WRITE_SLACK_SECONDS = SECONDS_PER_MINUTE;

/**
 * **다른 캐시 항목에서 채워지는** 캐시의 수명(초). `ttlSeconds`는 그 캐시가 평소에 쓰는 수명이다.
 *
 * 위층은 아래 항목의 나이를 모른 채 채워진다. 기다리는 구간이 끝나자마자 긴 수명을 주면, 그 직전에 적힌(종가 체결이 없는)
 * 항목을 읽어 다음 개장까지 붙든다. 그래서 그런 항목이 남아 있을 수 있는 동안은 짧은 수명을 이어 간다.
 *
 * 불변식: 긴 수명은 구간이 끝난 뒤에 받은 값에만 준다. 구간 안에서 읽기 시작한 항목은 층마다 늦어도
 * `LAYER_WRITE_SLACK_SECONDS` + 그 층의 수명 안에 만료되므로, `sourceTtlSeconds`(아래층들의 수명)를 모두 더한 시각 뒤의
 * 읽기는 그 항목을 볼 수 없다.
 */
export function derivedCacheTtlSeconds(
    ttlSeconds: number,
    now: Date,
    session: MarketSessionSpec,
    sourceTtlSeconds: readonly number[]
): number {
    const graceSeconds = sourceTtlSeconds.reduce(
        (total, seconds) => total + seconds + LAYER_WRITE_SLACK_SECONDS,
        0
    );
    return isBeforeWaitEnd(
        session,
        quoteDelayMinutesOf(session),
        now,
        graceSeconds
    )
        ? Math.min(ttlSeconds, AWAITING_CLOSE_TTL_SECONDS)
        : ttlSeconds;
}

/** provider의 Redis 봉 캐시 위에 얹는 프로세스 메모리의 수명(초). {@link derivedCacheTtlSeconds} 참고. */
export function barsMemoryTtlSeconds(
    timeframe: Timeframe,
    now: Date,
    session: MarketSessionSpec
): number {
    return derivedCacheTtlSeconds(
        barsCacheTtlSeconds(timeframe, now, session),
        now,
        session,
        [AWAITING_CLOSE_TTL_SECONDS]
    );
}
