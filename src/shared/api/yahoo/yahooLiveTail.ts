import { isRegularSessionOpen, type Bar } from '@y0ngha/siglens-core';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import {
    KST_OFFSET_HOURS,
    MS_PER_SECOND,
    SECONDS_PER_DAY,
    SECONDS_PER_HOUR,
} from '@/shared/config/time';
import { kstDateKey } from '@/shared/lib/etTimeUtils';

const dateOf = (timeSec: number): Date => new Date(timeSec * MS_PER_SECOND);

/** 점의 가격을 봉에 합친다. 거래량이 0이거나 봉과 같으면 이미 센 거래량이라 더하지 않는다. */
function absorb(bar: Bar, point: Bar): Bar {
    const isCounted = point.volume === 0 || point.volume === bar.volume;
    return {
        ...bar,
        high: Math.max(bar.high, point.high),
        low: Math.min(bar.low, point.low),
        close: point.close,
        volume: isCounted ? bar.volume : bar.volume + point.volume,
    };
}

/** 야후가 한국 주식의 정규장 끝으로 적는 시각(`meta.currentTradingPeriod.regular.end`, KST 15:00). 이 뒤로는 봉이 없다. */
const YAHOO_KR_REGULAR_END_SECONDS = 15 * SECONDS_PER_HOUR;

/** 한국은 서머타임이 없어 epoch 초에 고정 오프셋만 더하면 하루 중 시각이 나온다. */
const kstSecondsOfDay = (timeSec: number): number =>
    (timeSec + KST_OFFSET_HOURS * SECONDS_PER_HOUR) % SECONDS_PER_DAY;

const isSameKstDay = (a: Bar, b: Bar): boolean =>
    kstDateKey(dateOf(a.time)) === kstDateKey(dateOf(b.time));

/** 15:00 KST 이후에 찍힌, 가격이 하나뿐이고 거래량이 0인 점인가. 봉이 아니라 마지막 체결(장이 끝났으면 종가)이다. */
function isPrintAfterLastBar(point: Bar): boolean {
    return (
        kstSecondsOfDay(point.time) >= YAHOO_KR_REGULAR_END_SECONDS &&
        point.volume === 0 &&
        point.open === point.close &&
        point.high === point.close &&
        point.low === point.close
    );
}

/**
 * yahoo가 한국 분봉 끝에 붙이는 실시간 점을 봉 격자에 맞춘다. 점은 두 모양으로 온다.
 *
 * - 격자 밖: 마지막 체결 시각에 찍힌다(장중 1시간봉의 14:37:12, 종가 체결 15:30:24). 그대로 두면 시작 시각이 격자에 없는
 *   봉이 하나 더 생긴다.
 * - 격자 위: 마감 몇 시간 뒤에는 종가 체결이 15:00:00에 찍힌다(2027-01-01에 기록한 2026-12-30 세션 응답. 5분·15분·1시간봉이
 *   모두 같고, 그날 봉은 각각 14:55·14:45·14:00에서 끝난다). 그대로 두면 거래량 0인 납작한 봉이 하나 더 생긴다.
 *
 * 같은 세션이 읽은 시점에 따라 다르게 그려지지 않도록 15:00 이후의 점은 어느 모양이든 그날 마지막 봉의 종가로 합치고,
 * 그날 봉이 없으면 버린다. 15:00은 기록한 응답의 정규장 끝을 따른 값이라, 한 해에 하루 늦게 닫는 날(수능일)은 다루지 않는다.
 * 나머지 점의 처리:
 *
 * - 점이 속한 봉이 바로 앞에 있으면 그 봉에 합친다. 새 정보가 없으면 봉이 그대로라 점만 사라진다.
 * - 그 봉이 아직 없고 정규장 중이면 점을 그 봉의 시작으로 옮긴다(막 시작한 봉이다).
 * - 정규장이 끝난 뒤의 점은 새 봉이 아니라 같은 날 마지막 봉의 종가다. 같은 날 봉이 없으면 버린다.
 *
 * KST는 UTC와 정각 단위로 어긋나고 서머타임이 없어, 5분부터 1시간까지의 격자는 epoch 초를 봉 길이로 나눈 나머지로 판정한다.
 */
export function alignLiveTail(
    bars: readonly Bar[],
    barSeconds: number
): readonly Bar[] {
    const point = bars.at(-1);
    if (point === undefined) return bars;

    const settled = bars.slice(0, -1);
    const previous = settled.at(-1);
    if (isPrintAfterLastBar(point)) {
        if (previous === undefined || !isSameKstDay(previous, point))
            return settled;
        return [...settled.slice(0, -1), absorb(previous, point)];
    }
    if (point.time % barSeconds === 0) return bars;

    const start = point.time - (point.time % barSeconds);
    if (previous?.time !== start) {
        if (isRegularSessionOpen(KR_EQUITY_SESSION, dateOf(point.time)))
            return [...settled, { ...point, time: start }];
        if (previous === undefined || !isSameKstDay(previous, point))
            return settled;
    }
    return [...settled.slice(0, -1), absorb(previous, point)];
}
