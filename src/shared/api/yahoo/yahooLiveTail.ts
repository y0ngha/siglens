import { isRegularSessionOpen, type Bar } from '@y0ngha/siglens-core';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import { MS_PER_SECOND } from '@/shared/config/time';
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

/**
 * yahoo가 한국 분봉 끝에 붙이는 실시간 점을 봉 격자에 맞춘다. 점의 시각은 마지막 체결 시각이라(1시간봉의 14:37:12)
 * 그대로 두면 시작 시각이 격자에 없는 봉이 하나 더 생긴다. KST는 UTC와 정각 단위로 어긋나고 서머타임이 없어, 5분부터
 * 1시간까지의 격자는 epoch 초를 봉 길이로 나눈 나머지로 판정한다.
 *
 * - 점이 속한 봉이 바로 앞에 있으면 그 봉에 합친다. 새 정보가 없으면 봉이 그대로라 점만 사라진다.
 * - 그 봉이 아직 없고 정규장 중이면 점을 그 봉의 시작으로 옮긴다(막 시작한 봉이다).
 * - 정규장이 끝난 뒤의 점(종가 체결 15:30:24)은 새 봉이 아니라 같은 날 마지막 봉의 종가다. 같은 날 봉이 없으면 버린다.
 */
export function alignLiveTail(
    bars: readonly Bar[],
    barSeconds: number
): readonly Bar[] {
    const point = bars.at(-1);
    if (point === undefined || point.time % barSeconds === 0) return bars;

    const settled = bars.slice(0, -1);
    const previous = settled.at(-1);
    const start = point.time - (point.time % barSeconds);
    if (previous?.time !== start) {
        const at = dateOf(point.time);
        if (isRegularSessionOpen(KR_EQUITY_SESSION, at))
            return [...settled, { ...point, time: start }];
        if (
            previous === undefined ||
            kstDateKey(dateOf(previous.time)) !== kstDateKey(at)
        )
            return settled;
    }
    return [...settled.slice(0, -1), absorb(previous, point)];
}
