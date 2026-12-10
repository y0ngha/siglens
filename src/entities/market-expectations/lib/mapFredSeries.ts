import { percentileRank } from '@/entities/market-expectations/lib/percentileRank';
import type { MarketExpectation } from '@/entities/market-expectations/model';
import type { FredSeries } from '@/shared/api/fred/fredCsv';
import type { FredSeriesConfig } from '@/shared/config/marketExpectations';
import { MS_PER_DAY } from '@/shared/config/time';

const YEAR_DAYS = 365;

/**
 * FRED 시리즈 → 스칼라 기대(`fred:T10YIE`). `pctile1y`는 최근 1년(최신 관측일 기준) 값들 안의 위치다.
 * `asOf`는 수집 시각이 아니라 최신 **관측일**의 0시(UTC)다 — 휴장·발표 지연으로 낡은 값이 신선해 보이지 않게 한다.
 */
export function mapFredSeries(
    series: FredSeries,
    config: FredSeriesConfig
): MarketExpectation {
    const latestMs = Date.parse(`${series.latest.date}T00:00:00.000Z`);
    const windowStart = latestMs - YEAR_DAYS * MS_PER_DAY;
    const history = series.observations.flatMap((observation): number[] =>
        observation.value !== null &&
        Date.parse(`${observation.date}T00:00:00.000Z`) >= windowStart
            ? [observation.value]
            : []
    );
    const pctile1y = percentileRank(series.latest.value, history);
    return {
        family: config.family,
        subject: `fred:${series.id}`,
        market: 'us',
        source: 'fred',
        sourceKind: 'bond_market',
        outcomes: null,
        scalar: {
            value: series.latest.value,
            unit: config.unit,
            ...(pctile1y === null ? {} : { pctile1y }),
        },
        resolvesAt: null,
        liquidity: { volume24hUsd: null, openInterest: null, spread: null },
        quality: 'ok',
        question: null,
        sourceRef: series.id,
        asOf: new Date(latestMs).toISOString(),
        primary: false,
    };
}
