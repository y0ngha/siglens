import type { AnalysisInstrument } from '@y0ngha/siglens-core';
import type { FundSources, FundView } from '../model';
import {
    fundProfileAsOf,
    holdsOutsideStocks,
    topHoldingsOf,
    topWeightsOf,
} from './fundComposition';

/** 색인하려면 총보수, 순자산, 상장일 가운데 이만큼은 있어야 한다. */
const INDEX_MIN_OVERVIEW_VALUES = 2;

/** 공급자가 모르는 금액과 개수를 0으로 주는 일이 있다. 순자산, 기준가, 보유 종목 수는 0일 수 없어 없는 값으로 본다. */
const positiveOrNull = (value: number | null | undefined): number | null =>
    value !== null && value !== undefined && value > 0 ? value : null;

/** 총보수. 0%는 실제로 있는 값이고, 음수는 없는 값으로 본다. */
const nonNegativeOrNull = (value: number | null | undefined): number | null =>
    value !== null && value !== undefined && value >= 0 ? value : null;

/**
 * 공급자 데이터와 이름에서 읽은 상품 구조를 화면이 그릴 값으로 바꾼다.
 *
 * 주식 밖 자산(채권, 원자재, 파생)을 담는 펀드는 공급자가 보유 목록을 주지 않고 섹터도 현금으로 묶으므로, 두 표를 비우고
 * 자산 구성만 남긴다.
 */
export function buildFundView(
    { profile, funds }: Pick<FundSources, 'profile' | 'funds'>,
    instrument: AnalysisInstrument | undefined
): FundView {
    const outsideStocks = holdsOutsideStocks(profile, funds?.assetMix ?? null);
    return {
        overview: {
            issuer: profile?.issuer ?? null,
            expenseRatioPct: nonNegativeOrNull(profile?.expenseRatioPct),
            aum: positiveOrNull(profile?.aum),
            nav: positiveOrNull(profile?.nav),
            inceptionDate: profile?.inceptionDate ?? null,
            assetClass: profile?.assetClass ?? null,
            holdingsCount: positiveOrNull(profile?.holdingsCount),
            tracks: instrument?.tracks ?? null,
            leverage: instrument?.leverage ?? null,
        },
        holdings: outsideStocks ? [] : (topHoldingsOf(funds) ?? []),
        assetMix: outsideStocks ? (funds?.assetMix ?? null) : null,
        sectorWeights: outsideStocks
            ? []
            : (topWeightsOf(profile?.sectorWeights ?? null) ?? []),
        countryWeights: topWeightsOf(profile?.countryWeights ?? null) ?? [],
        asOf: fundProfileAsOf(profile),
    };
}

/** 개요 표에 그릴 줄이 하나라도 있는가. */
export function hasFundOverview({ overview }: FundView): boolean {
    return Object.values(overview).some(value => value !== null);
}

/** 이 펀드 화면을 색인할 만한가: 상위 보유 종목이 있고 총보수, 순자산, 상장일 가운데 둘 이상이 있다. */
export function hasIndexableFundFacts({
    holdings,
    overview,
}: FundView): boolean {
    const known = [
        overview.expenseRatioPct,
        overview.aum,
        overview.inceptionDate,
    ].filter(value => value !== null);
    return holdings.length > 0 && known.length >= INDEX_MIN_OVERVIEW_VALUES;
}
