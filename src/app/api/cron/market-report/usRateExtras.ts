import type {
    SnapshotInflationLinked,
    SnapshotRate,
    SnapshotTreasuryCurve,
} from '@/entities/market-article/model';
import type { ExternalResult } from '@/shared/api/externalResult';
import type { FredSeries } from '@/shared/api/fred/fredCsv';
import type { TreasuryGovCurve } from '@/shared/api/treasury/treasuryGovClient';
import { addUtcIsoDays } from '@/shared/lib/isoDate';

/** 10년 실질금리(물가연동국채)와 10년 기대인플레이션의 FRED 시리즈. 둘 다 영업일 일간이다. */
export const INFLATION_LINKED_SERIES = {
    real10: 'DFII10',
    breakeven10: 'T10YIE',
} as const;

/** FRED를 읽는 창(세션 날짜 앞으로 며칠). 연휴가 끼어도 앞 관측 두 개가 들어온다. */
export const INFLATION_LINKED_LOOKBACK_DAYS = 14;

/** 재무부 곡선 행을 스냅샷 모양으로. 두 만기가 모두 비었으면 `null`이다(파서가 이미 거르지만 한 번 더 본다). */
export function toSnapshotTreasuryCurve(
    curve: TreasuryGovCurve
): SnapshotTreasuryCurve | null {
    if (curve.month3 === null && curve.year30 === null) return null;
    return {
        asOf: curve.date,
        month3: curve.month3,
        year30: curve.year30,
        prevMonth3: curve.prevMonth3,
        prevYear30: curve.prevYear30,
    };
}

/**
 * FRED 시리즈에서 세션 날짜 이하 값이 있는 가장 최근 관측과 그 앞 값 있는 관측. FRED는 그날 값을 다음 영업일에 올려 보통 전
 * 거래일이 기준일이다. 쓸 관측이 없으면 `null`이다. 순수 함수다.
 */
export function toSnapshotRate(
    series: FredSeries,
    sessionDate: string
): SnapshotRate | null {
    const usable = series.observations.filter(
        (o): o is { date: string; value: number } =>
            o.value !== null && o.date <= sessionDate
    );
    const latest = usable.at(-1);
    if (latest === undefined) return null;
    return {
        asOf: latest.date,
        value: latest.value,
        previous: usable.at(-2)?.value ?? null,
    };
}

export type FetchFredSeries = (
    id: string,
    from: string
) => Promise<ExternalResult<FredSeries>>;

/**
 * 10년 실질금리와 기대인플레이션을 읽는다. 한쪽만 읽혀도 그쪽으로 만든다. 둘 다 못 읽으면 던진다 — 호출부의 `optional`이
 * `missing`에 `inflationLinked`를 적는다.
 */
export async function loadInflationLinked(
    sessionDate: string,
    fetchSeries: FetchFredSeries
): Promise<SnapshotInflationLinked> {
    const from = addUtcIsoDays(sessionDate, -INFLATION_LINKED_LOOKBACK_DAYS);
    const [real, breakeven] = await Promise.all([
        fetchSeries(INFLATION_LINKED_SERIES.real10, from),
        fetchSeries(INFLATION_LINKED_SERIES.breakeven10, from),
    ]);
    const rate = (result: ExternalResult<FredSeries>): SnapshotRate | null =>
        result.ok ? toSnapshotRate(result.data, sessionDate) : null;
    const linked = { real10: rate(real), breakeven10: rate(breakeven) };
    if (linked.real10 === null && linked.breakeven10 === null) {
        const reasons = [real, breakeven]
            .map(result => (result.ok ? 'empty' : result.reason))
            .join('/');
        throw new Error(
            `[market-report] inflation-linked rates unavailable (${reasons})`
        );
    }
    return linked;
}
