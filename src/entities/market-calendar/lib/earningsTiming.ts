import type { AnalystEarningsHint } from '@/entities/analyst-views/model';
import { etDateOf } from '@/entities/economy/lib/calendarWindow';
import { MS_PER_SECOND, SECONDS_PER_HALF_DAY } from '@/shared/config/time';
import type { EarningsTiming } from '../model';

const PERCENT = 100;

/**
 * Yahoo 실적 힌트에서 장전·장후를 읽는다.
 *
 * 힌트가 **같은 날짜**를 **확정**(`isEstimate === false`)으로 말할 때만 믿는다. 날짜가 다르면 다른 분기의 값이고,
 * 추정이면 세션이 틀릴 수 있다. 장중(`during_market`) 발표는 글의 구분에 맞는 값이 없어 `null`이다.
 */
export function earningsTimingFromHint(
    hint: AnalystEarningsHint | null,
    date: string
): EarningsTiming | null {
    if (hint === null || hint.date !== date || hint.isEstimate !== false)
        return null;
    if (hint.session === 'before_market') return 'bmo';
    if (hint.session === 'after_market') return 'amc';
    return null;
}

/** 뚜렷한 움직임(%): 이 이상이면 실적 반응으로 읽을 만한 갭이다. */
export const TIMING_STRONG_MOVE_PCT = 2;

/** 한쪽 움직임이 다른 쪽의 몇 배 이상이어야 그쪽이 반응이라 보는가. */
export const TIMING_DOMINANCE_RATIO = 3;

/**
 * 시점 힌트가 없을 때 가격 움직임으로 장전·장후를 가린다. 두 값을 비교한다: `openGapPct`는 발표일 시가의 전 거래일 종가 대비
 * 갭(장전 발표의 반응이 실리는 곳)이고, `extendedPct`는 발표일 마감 뒤의 시간외·프리마켓 등락률(장후 발표의 반응이 실리는 곳)이다.
 * 한쪽이 뚜렷하고(`TIMING_STRONG_MOVE_PCT` 이상) 다른 쪽의 `TIMING_DOMINANCE_RATIO`배 이상일 때만 그쪽 시점이다. 둘 다 비슷하게
 * 움직였거나 둘 다 잠잠하거나 한쪽 값을 못 읽었으면 `null`이다 — 틀린 시점으로 반응을 붙이느니 반응을 싣지 않는다.
 */
export function inferTimingFromGaps(
    openGapPct: number | null,
    extendedPct: number | null
): EarningsTiming | null {
    if (openGapPct === null || extendedPct === null) return null;
    const gap = Math.abs(openGapPct);
    const extended = Math.abs(extendedPct);
    if (
        gap >= TIMING_STRONG_MOVE_PCT &&
        gap >= extended * TIMING_DOMINANCE_RATIO
    )
        return 'bmo';
    if (
        extended >= TIMING_STRONG_MOVE_PCT &&
        extended >= gap * TIMING_DOMINANCE_RATIO
    )
        return 'amc';
    return null;
}

/**
 * 발표일 시가의 전 거래일 종가 대비 갭(%). 일봉에서 발표일 봉과 그 앞 봉을 찾는다. 봉이 없거나 가격이 0 이하면 `null`이다.
 * 봉 시각은 UTC 자정이든 ET 자정이든 12시간을 더해 ET 날짜로 읽으면 같은 날이 나온다.
 */
export function openGapPctOnDate(
    bars: readonly { time: number; open: number; close: number }[],
    date: string
): number | null {
    const sorted = bars.toSorted((a, b) => a.time - b.time);
    const index = sorted.findIndex(
        bar =>
            etDateOf(
                new Date((bar.time + SECONDS_PER_HALF_DAY) * MS_PER_SECOND)
            ) === date
    );
    if (index <= 0) return null;
    const previousClose = sorted[index - 1].close;
    const open = sorted[index].open;
    if (!(previousClose > 0) || !(open > 0)) return null;
    return (open / previousClose - 1) * PERCENT;
}
