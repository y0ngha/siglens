import { percentileRank } from '@/entities/market-expectations/lib/percentileRank';
import type { MarketExpectation } from '@/entities/market-expectations/model';
import type { CftcPositionRow } from '@/shared/api/cftc/cftc.types';
import type { CftcContractConfig } from '@/shared/config/marketExpectations';

const ISO_DATE_LENGTH = 10;

/**
 * 계약 하나의 주간 포지션 행들 → 스칼라 기대(`cftc:13874A`). 값은 투기 세력의 순포지션(롱 − 숏, 계약 수)이고
 * `pctile1y`는 받은 주(최대 52주) 안의 위치다. 행이 없으면 `null`.
 *
 * `rows`는 같은 계약의 행이다(순서 무관). `asOf`는 보고 기준일(화요일)의 0시(UTC)다.
 */
export function mapCftcPositions(
    rows: readonly CftcPositionRow[],
    config: CftcContractConfig
): MarketExpectation | null {
    const mine = rows.filter(row => row.code === config.code);
    const latest = mine.toSorted((a, b) =>
        b.reportDate.localeCompare(a.reportDate)
    )[0];
    if (latest === undefined) return null;
    const pctile1y = percentileRank(
        latest.speculatorNet,
        mine.map(row => row.speculatorNet)
    );
    return {
        family: 'positioning',
        subject: `cftc:${config.code}`,
        market: config.market,
        source: 'cftc',
        sourceKind: 'cftc',
        outcomes: null,
        scalar: {
            value: latest.speculatorNet,
            unit: 'contracts',
            ...(pctile1y === null ? {} : { pctile1y }),
        },
        resolvesAt: null,
        liquidity: {
            volume24hUsd: null,
            openInterest: latest.openInterest,
            spread: null,
        },
        quality: 'ok',
        question: null,
        label: config.label,
        sourceRef: config.code,
        asOf: `${latest.reportDate.slice(0, ISO_DATE_LENGTH)}T00:00:00.000Z`,
        primary: false,
    };
}
