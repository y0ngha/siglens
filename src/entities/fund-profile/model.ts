import type {
    FmpEtfProfile,
    FmpWeight,
} from '@/shared/api/fmp/etfProfileClient';
import type {
    YahooAssetMix,
    YahooFundHoldings,
} from '@/shared/api/yahoo/yahooTopHoldingsSource';

/** 두 공급자에서 읽은 펀드 데이터. `null`은 공급자에 없는 것이고, 읽지 못한 것은 `*Failed`가 말한다. */
export interface FundSources {
    readonly profile: FmpEtfProfile | null;
    readonly funds: YahooFundHoldings | null;
    /** 펀드 프로필(보수, 순자산, 비중)을 읽지 못했다. */
    readonly profileFailed: boolean;
    /** 상위 보유 종목을 읽지 못했다. */
    readonly holdingsFailed: boolean;
    /** 프로필은 읽었지만 섹터나 국가 비중이 일시적으로 빠졌다. */
    readonly weightsFailed: boolean;
}

/** 상위 보유 종목 한 줄. */
export type FundHolding = YahooFundHoldings['holdings'][number];

/** 펀드 개요 표의 값. 모르는 값은 `null`이고 그 줄을 그리지 않는다. */
export interface FundOverview {
    readonly issuer: string | null;
    /** 연간 총보수(%). */
    readonly expenseRatioPct: number | null;
    /** 순자산. 종목의 상장 통화 기준이다. */
    readonly aum: number | null;
    /** 1주당 기준가. */
    readonly nav: number | null;
    /** 상장일(`YYYY-MM-DD`). */
    readonly inceptionDate: string | null;
    readonly assetClass: string | null;
    readonly holdingsCount: number | null;
    /** 이름이 그대로 말하는 지수나 자산. */
    readonly tracks: string | null;
    /** 일일 배수. 역방향이면 음수다. */
    readonly leverage: number | null;
}

/** 펀드 화면이 그리는 값. 빈 목록은 그 표를 그리지 않는다는 뜻이다. */
export interface FundView {
    readonly overview: FundOverview;
    readonly holdings: readonly FundHolding[];
    /** 주식 밖 자산을 담는 펀드에서 보유 종목 표 대신 보이는 자산 구성. */
    readonly assetMix: YahooAssetMix | null;
    readonly sectorWeights: readonly FmpWeight[];
    readonly countryWeights: readonly FmpWeight[];
    /** 공급자가 프로필을 고친 시각(ISO). */
    readonly asOf: string | null;
}
