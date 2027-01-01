import type {
    FmpEtfProfile,
    FmpWeight,
} from '@/shared/api/fmp/etfProfileClient';
import type {
    YahooAssetMix,
    YahooFundHoldings,
} from '@/shared/api/yahoo/yahooTopHoldingsSource';
import type { FundHolding } from '../model';

/**
 * 공급자의 펀드 데이터를 읽는 규칙. 에이전트 도구(`get_etf_profile`)와 펀더멘털 탭이 같은 함수를 쓴다.
 */

/** 섹터·국가 비중을 싣는 줄 수의 상한. 공급자가 쓰는 섹터 이름은 다 담기고, 긴 국가 목록만 끊긴다. */
export const ETF_WEIGHTS_MAX = 12;

/** 공급자가 보통 주는 상위 목록의 길이. 더 오더라도 결과가 길어지지 않게 여기서 끊는다. */
export const FUND_HOLDINGS_MAX = 10;

/** 공급자가 주식이 아닌 보유분(금, 채권, 스왑, 현금)을 한데 묶는 섹터 이름. */
const CASH_SECTOR = 'Cash & Others';
/** 주식 업종이 아닌 섹터 이름. 국채는 `Government`로 온다. */
const NON_STOCK_SECTORS: ReadonlySet<string> = new Set([
    CASH_SECTOR,
    'Government',
]);
/** 업종 비중의 합이 이만큼은 되어야 주식을 담은 펀드로 본다. 원자재·채권 펀드에 섞인 작은 몫을 거른다. */
const STOCK_SECTORS_PCT = 10;
/** 이 비중부터는 섹터 목록이 펀드의 내용을 말해 주지 않는다. */
const CASH_ONLY_PCT = 95;
const STOCK_CLASS_RE = /equity|stock/i;
/** 이 비중부터는 섹터 목록이 설명할 주식이 있다. */
const STOCK_PART_PCT = 1;

const round2 = (value: number): number => Math.round(value * 100) / 100;

/** 비중이 큰 상위 목록. 비중은 소수 둘째 자리까지다. 읽지 못했으면 `null`. */
export function topWeightsOf(
    weights: readonly FmpWeight[] | null
): FmpWeight[] | null {
    return weights === null
        ? null
        : weights.slice(0, ETF_WEIGHTS_MAX).map(({ name, weightPct }) => ({
              name,
              weightPct: round2(weightPct),
          }));
}

/** 상한에 걸려 {@link topWeightsOf}에 들지 못한 줄 수. */
export function omittedWeightCount(
    weights: readonly FmpWeight[] | null
): number {
    return Math.max((weights?.length ?? 0) - ETF_WEIGHTS_MAX, 0);
}

/** 상위 보유 종목. 공급자에 없으면 `null`이고, 빈 목록은 주식을 담지 않는다는 답이다. */
export function topHoldingsOf(
    funds: YahooFundHoldings | null
): FundHolding[] | null {
    return funds?.holdings.slice(0, FUND_HOLDINGS_MAX) ?? null;
}

/** 펀드 데이터의 기준 시각(ISO): 공급자가 이 프로필을 고친 때. */
export function fundProfileAsOf(profile: FmpEtfProfile | null): string | null {
    return profile?.updatedAt ?? null;
}

const stockSectorsPct = (weights: readonly FmpWeight[] | null): number =>
    (weights ?? [])
        .filter(({ name }) => !NON_STOCK_SECTORS.has(name))
        .reduce((sum, { weightPct }) => sum + weightPct, 0);

/**
 * 주식이 아니라 금, 채권, 코인, 선물, 스왑으로 노출을 얻는 펀드인가. 공급자는 그런 보유분을 섹터 `Cash & Others`로 묶고 보유
 * 종목을 비워 두므로, 그 목록을 그대로 내면 "현금만 든 펀드"로 읽힌다. 주식 몫이 있는 혼합형은 섹터 목록이 뜻이 있어 여기 들지
 * 않는다. 프로필이 없으면 판단할 근거가 없어 `false`다.
 */
export function holdsOutsideStocks(
    profile: FmpEtfProfile | null,
    assetMix: YahooAssetMix | null
): boolean {
    if (profile === null) return false;
    const { assetClass, holdingsCount, sectorWeights } = profile;
    const cashPct =
        sectorWeights?.find(({ name }) => name === CASH_SECTOR)?.weightPct ?? 0;
    if (cashPct >= CASH_ONLY_PCT) return true;
    if (assetMix !== null) {
        if (assetMix.stockPct >= STOCK_PART_PCT) return false;
        // 주식 하락에 건 펀드는 스왑으로 노출을 얻는다.
        if (assetMix.stockPct < 0) return true;
    } else if (stockSectorsPct(sectorWeights) >= STOCK_SECTORS_PCT) {
        // 자산군 이름만으로는 모른다: 부동산 주식 펀드의 자산군은 `Real Estate`로 온다.
        return false;
    }
    if (assetClass !== null) return !STOCK_CLASS_RE.test(assetClass);
    return holdingsCount === 0;
}
