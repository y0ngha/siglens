import type {
    AgentRoutingRow,
    AgentToolDefinition,
} from '@y0ngha/siglens-core';
import { SYMBOL_PROP } from './toolSchema';

/** 도구 이름 — 실행기 등록·공개 API 제외 목록·라우팅 줄이 같은 값을 쓴다. */
export const GET_ETF_PROFILE_TOOL = 'get_etf_profile';

/** 섹터·국가 비중을 싣는 줄 수의 상한. 공급자가 쓰는 섹터 이름은 다 담기고, 긴 국가 목록만 끊긴다. */
export const ETF_WEIGHTS_MAX = 12;

/**
 * `get_etf_profile` 도구 명세: 모델이 읽는 설명과 인자 스키마.
 * 결과 필드를 바꾸면 같은 PR에서 이 설명도 고치고 `AGENT_TOOLSET_VERSION`을 올린다.
 */
export const GET_ETF_PROFILE_SPEC: AgentToolDefinition = {
    name: GET_ETF_PROFILE_TOOL,
    description: `What an ETF or ETN holds and how it is built. Returns {asOf, symbol, name, kind, issuer, expenseRatioPct (per year), aum, nav, navCurrency, inceptionDate, assetClass, holdingsCount, leverage, inverse, tracks, description, assetMix {stockPct, bondPct, cashPct, otherPct}, sectorWeights and countryWeights (largest first, up to ${ETF_WEIGHTS_MAX}; sectorsOmitted and countriesOmitted count the rest, so an unlisted one may still be held), topHoldings [{symbol, name, weightPct}], profileUpdatedAt, notes}. \`leverage\` is the daily multiple stated in the fund's name (null: none stated). \`tracks\` is set only when the name is the index or asset; otherwise read it from \`description\`. Weights are shares of net assets: never multiply them by \`leverage\`, and \`topHoldings\` are the largest, not all. \`assetMix\` splits net assets by type; negative means a short position. An empty list means the provider lists none, null that it is not available: follow \`notes\`, never fill it in from memory. available false: not_etf, unknown_symbol, or provider_failed (never say it is not an ETF). One fund per call. Not for price, chart or news.`,
    costClass: 'cached',
    inputSchema: {
        type: 'object',
        properties: { symbol: SYMBOL_PROP },
        required: ['symbol'],
        additionalProperties: false,
    },
};

/** `get_etf_profile` 결과의 `notes`. 실행기가 이 결과에 해당하는 것만 붙인다. */
export const ETF_PROFILE_NOTES = {
    /** 매일 배수를 다시 맞추는 상품(`leverage`나 `inverse`). */
    dailyReset:
        'This fund resets its exposure every day, so over more than one day its return is not the multiple of what the index did: when the index swings up and down, the fund loses value even if the index ends where it started. Say so when the question is about holding it.',
    /** 배수·역방향 상품인데 이름에 숫자가 없다. */
    multipleUnknown:
        'leverage is null although the name says this is a leveraged or inverse product: the multiple is not known here. Take it from `description` if it is stated there; never state one from memory.',
    /** 배수·역방향 상품의 보유 종목. */
    directHoldings:
        'The weights are what this fund holds directly; the rest of its exposure usually comes from swaps or futures. Never describe a weight as the index weight times the multiple.',
    /** 한국 상장. */
    koreanFund:
        'SIGLENS has no issuer, fee, size, sector or country data for Korean-listed funds, so those fields are null. When the question needs one, search the issuer or exchange page and cite it when web_search is available, otherwise say it could not be confirmed.',
    /** 이름은 펀드인데 공급자에 프로필이 없다. */
    profileMissing:
        'The name says this is a fund, but the data provider returned no profile, so its fields are null. When the question needs one, search the issuer page and cite it when web_search is available, otherwise say it could not be confirmed.',
    /** 상위 보유 종목이 없다(실패, 공급자가 다루지 않는 상장). */
    holdingsMissing:
        'topHoldings and assetMix are null: they are not available from the provider here. Say so; never list holdings from memory.',
    /** 주식 목록으로는 설명되지 않는 펀드(금, 채권, 코인, 선물, 역방향 스왑). */
    notStocks:
        'This fund does not get its exposure from a list of stocks: it holds a commodity, bonds, coins, futures or swaps, as assetClass, assetMix and `description` say. The provider sector list is left out because it does not describe that, and an empty or cash-only topHoldings does not either. Never say from them that the fund holds only cash or nothing.',
    /** 읽지 못한 비중. `fields`는 필드 이름이다. */
    weightsMissing: (fields: readonly string[]): string =>
        `${fields.join(' and ')} could not be read this time: say so rather than that the fund has none.`,
    /** 이름에서 상품 구조를 읽지 못했다(이름 조회 실패, 펀드로 읽히지 않는 이름). */
    structureUnknown:
        'leverage and inverse are null: whether this fund is leveraged or inverse could not be read from its name. Take it from `description` if it is stated there, otherwise say it could not be confirmed.',
} as const;

/** 도구 선택 표의 줄. 가격·차트·전망은 기존 줄이, 구성·보수·구조는 이 줄이 맡는다. */
export const GET_ETF_PROFILE_ROUTING_ROW: AgentRoutingRow = {
    requires: [GET_ETF_PROFILE_TOOL],
    text: 'What an ETF holds and in what weights, its fee, size or issuer, what it follows, how two ETFs differ, or whether a leveraged or inverse one suits a long hold (SOXL 구성 종목과 비중, GLD가 금을 따라가?, QQQ랑 QQQM 차이, 보수 얼마야?, 3배 레버리지 오래 들고 가도 돼?) → get_etf_profile. The price, chart and outlook of an ETF stay with their own rows.',
};
