/**
 * 시장 기대(예측시장·금리 선물·채권·포지션·코인 파생) 수집 설정.
 *
 * 값 정의(`MarketExpectation`)는 `entities/market-expectations/model.ts`다. 허용 값 목록은 이 파일이 소유하고
 * 모델이 타입을 여기서 파생한다 — 설정과 타입이 따로 변하지 않게 한 곳에 둔다.
 */

import { SECONDS_PER_HOUR } from '@/shared/config/time';

export const EXPECTATION_FAMILIES = [
    'policy_rate',
    'macro_print',
    'price_range',
    'event_odds',
    'bond_implied',
    'positioning',
    'crypto_derivs',
] as const;
export type ExpectationFamily = (typeof EXPECTATION_FAMILIES)[number];

export const EXPECTATION_MARKETS = ['us', 'kr', 'crypto', 'global'] as const;
export type ExpectationMarket = (typeof EXPECTATION_MARKETS)[number];

export const EXPECTATION_SOURCES = [
    'zq',
    'kalshi',
    'polymarket',
    'fred',
    'cftc',
    'deribit',
    'binance',
    'okx',
] as const;
export type ExpectationSource = (typeof EXPECTATION_SOURCES)[number];

export const EXPECTATION_SOURCE_KINDS = [
    'futures',
    'prediction_market',
    'bond_market',
    'cftc',
    'derivatives',
] as const;
export type ExpectationSourceKind = (typeof EXPECTATION_SOURCE_KINDS)[number];

/**
 * 화면·분석 프롬프트·SiglensAI에 보여도 되는 출처. 수집은 전부 하지만 표시는 이 목록만 한다.
 *
 * Kalshi·Polymarket·Deribit·Binance·OKX의 데이터 재게시 약관은 아직 읽지 않았다. 예측시장은 소유자가 표시를
 * 요청해 기본에 넣되 "예측시장 기준"으로 적고 베팅 사이트 링크를 두지 않는다. 약관이 막으면 이 목록에서만
 * 뺀다(수집·저장은 그대로).
 */
export const EXPECTATIONS_DISPLAY_SOURCES: readonly ExpectationSource[] = [
    'zq',
    'fred',
    'cftc',
    'kalshi',
    'polymarket',
];

/**
 * 코인 파생(`crypto_derivs`: Deribit DVOL, Binance·OKX 펀딩비)을 다루는 단일 게이트. 2026-12-11 약관 검토 결과
 * 상업 사이트가 이 값을 게시할 수 없어 `false`다.
 *
 * - Deribit 이용약관 4.6: 시장·파생 데이터는 개인 용도만, 서면 승인 없이 게시 금지.
 * - OKX API Agreement 9.4: 공개 엔드포인트로 받아도 펀딩비를 포함한 시장 데이터의 게시·표시 금지.
 * - Binance: 비상업 라이선스.
 * AI가 쓴 문장 안에 값이 들어가는 것도 게시다.
 *
 * `false`일 때 꺼지는 것: 수집(`loadExpectations`가 Deribit·펀딩 어댑터를 부르지 않는다), 분석 프롬프트의 코인
 * DVOL·펀딩비 블록(`deriveAnalysisMarketContext`·`buildAnalysisMarketContext`), 시그렌즈 AI `get_market_expectations`의
 * `crypto` 주제(스키마에서 빠지고 직접 부르면 `available: false`), 공개 화면 구역(`CRYPTO_DERIVS_PUBLIC_DISPLAY`).
 * 어댑터·매퍼·테스트는 그대로 둔다. 라이선스를 받으면 `true`로 바꾼다.
 *
 * 공개하려면 서면 승인이나 데이터 라이선스가 먼저다: Deribit은 약관 4.6이 적은 info@deribit.com, OKX는 API Agreement 9.4의
 * 별도 데이터 라이선스 계약, Binance는 Binance Vision 약관 3.4의 엔터프라이즈 데이터 라이선스.
 */
export const CRYPTO_DERIVS_ENABLED = false;

/**
 * 코인 파생 구역을 공개 화면에 낼지. 위 게이트에 접혀 있다 — 구역, 메타 설명, FAQ 어디에도 코인 파생 값이 나오지 않는다.
 */
export const CRYPTO_DERIVS_PUBLIC_DISPLAY = CRYPTO_DERIVS_ENABLED;

/**
 * `/market/expectations`의 코인 파생 구역에 보여도 되는 출처(Deribit 내재 변동성, Binance·OKX 펀딩비). 위 목록과 따로
 * 둔 이유: 분석 프롬프트와 구간 서명은 코인 파생을 쓰지 않으므로 화면 구역만 이 목록을 따른다. 약관이 막으면 이 목록에서만
 * 뺀다(구역이 사라지고 수집·저장은 그대로).
 */
export const CRYPTO_DERIVS_DISPLAY_SOURCES: readonly ExpectationSource[] = [
    'deribit',
    'binance',
    'okx',
];

export type KalshiSubjectFrom =
    /** 이벤트 `strike_date`의 날짜(연준 결정일). */
    | 'strike_date'
    /** 이벤트 티커의 `YYMON` 접미사(`KXCPI-26NOV` → `2026-11`). */
    | 'ticker_month'
    /** 첫 시장의 `close_time` 날짜(발표일·정산일). */
    | 'close_date'
    /** 이벤트 티커의 `YYMONDD` 접미사(`KXCBDECISIONJAPAN-26DEC17` → `2026-12-17`). 회의 날짜가 티커에 있는 중앙은행. */
    | 'ticker_date';

export interface KalshiSeriesConfig {
    readonly ticker: string;
    readonly family: ExpectationFamily;
    readonly market: ExpectationMarket;
    /** `subject` 접두사(`fomc` → `fomc:2027-01-27`). */
    readonly subjectPrefix: string;
    readonly subjectFrom: KalshiSubjectFrom;
    /** 사다리·구간 라벨의 값 접미사(`%`, `K`). 없으면 숫자만. */
    readonly valueSuffix: string;
}

/**
 * Kalshi 시리즈. 2026-12-10에 `/trade-api/v2/series?category=Financials|Crypto|Economics` 목록과
 * `events?status=open`으로 티커와 열린 이벤트를 확인했다. 열린 이벤트가 없는 날은 정상이다(주간·월간 시리즈는
 * 열리지 않는 날이 있다) — 아래 표시는 확인 당시 상태다.
 *
 * - 열림: KXFEDDECISION(9) KXCPI(13) KXCPIYOY(2) KXCPICOREYOY(2) KXPAYROLLS(1) KXGDP(3) KXU3(1)
 *   KXUST10AM(1) KXBTCY(1) KXBTCMAXMON(1) KXINX(일간 범위)
 * - 닫힘: KXINXWD KXINXME KXNASDAQ100M KXUST10AW KXGOLD KXGOLDY (요청 목록에 있어 유지, 열리면 자동 수집)
 *
 * 2026-12-11에 `/series?category=Politics|Economics`와 `events?status=open`을 다시 확인해 아래를 더했다:
 * - 중앙은행(Economics): KXCBDECISIONKOREA(한국은행) KXCBDECISIONJAPAN(일본은행) KXCBDECISIONEU(ECB) — 모두 열린 이벤트가
 *   하나씩 있었다(회의 날짜가 티커에 있다). 영국·캐나다 등은 요청 범위 밖이다.
 * - 사건(Politics): KXGOVTSHUTDOWN(날짜별 셧다운 여부, 단일 예/아니오 시장) KXNEWTARIFFS(이달 새 관세 명령 여부).
 *   KXTARIFFRATEPRC·KXTARIFFRATEEU는 사다리가 `greater_or_equal`이라 지금 매퍼가 구간으로 못 바꿔 넣지 않았다.
 *   KXSHUTDOWNBY·KXGOVSHUT·KXGLOBALTARIFFS 등 다른 셧다운·관세 시리즈는 그날 열린 이벤트가 없었다.
 */
export const KALSHI_SERIES: readonly KalshiSeriesConfig[] = [
    {
        ticker: 'KXFEDDECISION',
        family: 'policy_rate',
        market: 'us',
        subjectPrefix: 'fomc',
        subjectFrom: 'strike_date',
        valueSuffix: '',
    },
    {
        ticker: 'KXCPI',
        family: 'macro_print',
        market: 'us',
        subjectPrefix: 'cpi',
        subjectFrom: 'ticker_month',
        valueSuffix: '%',
    },
    {
        ticker: 'KXCPIYOY',
        family: 'macro_print',
        market: 'us',
        subjectPrefix: 'cpi-yoy',
        subjectFrom: 'ticker_month',
        valueSuffix: '%',
    },
    {
        ticker: 'KXCPICOREYOY',
        family: 'macro_print',
        market: 'us',
        subjectPrefix: 'core-cpi-yoy',
        subjectFrom: 'ticker_month',
        valueSuffix: '%',
    },
    {
        ticker: 'KXPAYROLLS',
        family: 'macro_print',
        market: 'us',
        subjectPrefix: 'payrolls',
        subjectFrom: 'ticker_month',
        valueSuffix: '',
    },
    {
        ticker: 'KXGDP',
        family: 'macro_print',
        market: 'us',
        subjectPrefix: 'gdp',
        subjectFrom: 'close_date',
        valueSuffix: '%',
    },
    {
        ticker: 'KXU3',
        family: 'macro_print',
        market: 'us',
        subjectPrefix: 'unemployment',
        subjectFrom: 'ticker_month',
        valueSuffix: '%',
    },
    {
        ticker: 'KXCBDECISIONKOREA',
        family: 'policy_rate',
        market: 'kr',
        subjectPrefix: 'bok',
        subjectFrom: 'ticker_date',
        valueSuffix: '',
    },
    {
        ticker: 'KXCBDECISIONJAPAN',
        family: 'policy_rate',
        market: 'global',
        subjectPrefix: 'boj',
        subjectFrom: 'ticker_date',
        valueSuffix: '',
    },
    {
        ticker: 'KXCBDECISIONEU',
        family: 'policy_rate',
        market: 'global',
        subjectPrefix: 'ecb',
        subjectFrom: 'ticker_date',
        valueSuffix: '',
    },
    {
        ticker: 'KXGOVTSHUTDOWN',
        family: 'event_odds',
        market: 'us',
        subjectPrefix: 'event-shutdown',
        subjectFrom: 'close_date',
        valueSuffix: '',
    },
    {
        ticker: 'KXNEWTARIFFS',
        family: 'event_odds',
        market: 'us',
        subjectPrefix: 'event-tariffs',
        subjectFrom: 'ticker_month',
        valueSuffix: '',
    },
    {
        ticker: 'KXINXWD',
        family: 'price_range',
        market: 'us',
        subjectPrefix: 'spx-week',
        subjectFrom: 'close_date',
        valueSuffix: '',
    },
    {
        ticker: 'KXINXME',
        family: 'price_range',
        market: 'us',
        subjectPrefix: 'spx-month',
        subjectFrom: 'close_date',
        valueSuffix: '',
    },
    {
        ticker: 'KXNASDAQ100M',
        family: 'price_range',
        market: 'us',
        subjectPrefix: 'ndx-month',
        subjectFrom: 'close_date',
        valueSuffix: '',
    },
    {
        ticker: 'KXUST10AM',
        family: 'price_range',
        market: 'us',
        subjectPrefix: 'us10y-month',
        subjectFrom: 'close_date',
        valueSuffix: '%',
    },
    {
        ticker: 'KXUST10AW',
        family: 'price_range',
        market: 'us',
        subjectPrefix: 'us10y-week',
        subjectFrom: 'close_date',
        valueSuffix: '%',
    },
    {
        ticker: 'KXGOLD',
        family: 'price_range',
        market: 'global',
        subjectPrefix: 'gold-day',
        subjectFrom: 'close_date',
        valueSuffix: '',
    },
    {
        ticker: 'KXGOLDY',
        family: 'price_range',
        market: 'global',
        subjectPrefix: 'gold-year',
        subjectFrom: 'close_date',
        valueSuffix: '',
    },
    {
        ticker: 'KXBTCY',
        family: 'price_range',
        market: 'crypto',
        subjectPrefix: 'btc-year',
        subjectFrom: 'close_date',
        valueSuffix: '',
    },
    {
        ticker: 'KXBTCMAXMON',
        family: 'price_range',
        market: 'crypto',
        subjectPrefix: 'btc-month-max',
        subjectFrom: 'close_date',
        valueSuffix: '',
    },
];

export interface PolymarketTagConfig {
    readonly tag: string;
    readonly family: ExpectationFamily;
    readonly market: ExpectationMarket;
}

/**
 * Polymarket gamma 태그. 거래액 순으로 받아 같은 대상은 거래액이 큰 쪽을 대표로 삼는다.
 *
 * 2026-12-11에 `/events?tag_slug=...&closed=false&order=volume24hr`로 확인했다: `fed`(회의별 결정과 연간 인하 횟수
 * `how-many-fed-rate-cuts-in-YYYY`)와 `geopolitics`(이란·러시아·대만 같은 사건 확률, 24시간 거래액 수십만 달러). 사건
 * 태그는 사다리(날짜 임계값 60개짜리)가 섞여 있어 매퍼가 `EVENT_ODDS_*` 한도로 거른다. 셧다운·관세 전용 태그는 따로 찾지
 * 못했고(태그 목록에 `federal-government`만 있다) 그 사건은 Kalshi가 맡는다.
 */
export const POLYMARKET_TAGS: readonly PolymarketTagConfig[] = [
    { tag: 'fed', family: 'policy_rate', market: 'us' },
    { tag: 'geopolitics', family: 'event_odds', market: 'global' },
];

/**
 * 사건 확률로 받는 Polymarket 이벤트의 한도. 시장이 하나(예/아니오)이거나 서로 배타적인 묶음(`negRisk`)이 이 수 이하일
 * 때만 분포로 읽을 수 있다. 날짜 사다리(`...through 2027?` 시장 60개)는 누적 확률이라 결과 목록으로 보이면 오해를 부른다.
 */
export const EVENT_ODDS_MAX_MARKETS = 12;

/** 태그당 사건 확률로 남기는 이벤트 수(거래액 순). 사건 구역이 지정학 이벤트로 넘치지 않게 한다. */
export const EVENT_ODDS_MAX_EVENTS_PER_TAG = 6;

export interface FredSeriesConfig {
    readonly id: string;
    readonly family: ExpectationFamily;
    readonly unit: 'percent';
}

/**
 * FRED 시리즈. 한 요청에 하나씩 받는다. ICE 지수 계열(하이일드 스프레드)은 재배포 제한이 있어 넣지 않는다.
 */
export const FRED_SERIES: readonly FredSeriesConfig[] = [
    {
        id: 'EFFR',
        family: 'policy_rate',
        unit: 'percent',
    },
    {
        id: 'DFEDTARU',
        family: 'policy_rate',
        unit: 'percent',
    },
    {
        id: 'DFEDTARL',
        family: 'policy_rate',
        unit: 'percent',
    },
    {
        id: 'T10YIE',
        family: 'bond_implied',
        unit: 'percent',
    },
    {
        id: 'T5YIFR',
        family: 'bond_implied',
        unit: 'percent',
    },
    {
        id: 'T10Y2Y',
        family: 'bond_implied',
        unit: 'percent',
    },
    {
        id: 'T10Y3M',
        family: 'bond_implied',
        unit: 'percent',
    },
];

/** FRED 첫 수집의 되돌아보는 기간(일). 1년 대비 위치를 재려면 1년치가 필요하다. */
export const FRED_LOOKBACK_DAYS = 400;

/**
 * FRED 시리즈를 동시에 부르는 수. 키 없는 CSV는 7개를 한꺼번에 보내면 일부가 `http`로 떨어진다(서버 IP에 대한 제한으로
 * 추정하며, 상태 코드는 `http:<status>` 로그로 확인한다). 키 API도 같은 수로 부른다 — 분당 120회 한도에 한참 못 미친다.
 */
export const FRED_FETCH_CONCURRENCY = 2;

/**
 * FRED가 429·5xx로 답하면 이만큼(ms) 기다렸다가 한 번만 다시 부른다. 최악 시간은 묶음 수(시리즈 수 ÷
 * `FRED_FETCH_CONCURRENCY`) x (요청 제한 x 2 + 이 대기)로, Kalshi와 나란히 돌아 시장 기대 단계 제한
 * (`runExpectations.ts`의 `EXPECTATIONS_STEP_TIMEOUT_MS`) 안이어야 한다. 시리즈를 늘리면 다시 계산한다.
 */
export const FRED_RETRY_BACKOFF_MS = 1_000;

export interface CftcContractConfig {
    readonly code: string;
    readonly market: ExpectationMarket;
    /**
     * 영어 표시 이름. 영어만 둔다(설정에 한글을 두면 i18n:lint에 걸린다). 화면의 현지화는 `code`를 키로 한 카탈로그가
     * 맡는다. 매핑이 `MarketExpectation.question` 대신 이 이름을 `MarketExpectation.label`로 싣는다.
     */
    readonly label: string;
}

/** 금융선물(TFF, 레버리지 펀드). */
export const CFTC_TFF_CONTRACTS: readonly CftcContractConfig[] = [
    { code: '13874A', market: 'us', label: 'S&P 500 E-mini' },
    { code: '209742', market: 'us', label: 'Nasdaq-100 E-mini' },
    { code: '043602', market: 'us', label: '10-Year T-Note' },
    { code: '098662', market: 'global', label: 'US Dollar Index' },
];

/** 원자재(Disaggregated, 운용역). */
export const CFTC_DISAGGREGATED_CONTRACTS: readonly CftcContractConfig[] = [
    { code: '088691', market: 'global', label: 'Gold' },
    { code: '067651', market: 'global', label: 'WTI Crude' },
];

/** CFTC 되돌아보는 주 수. 1년 대비 위치(백분위)에 쓴다. */
export const CFTC_LOOKBACK_WEEKS = 52;

/** 펀딩비·내재 변동성 기초자산. */
export const CRYPTO_DERIVS_ASSETS = ['BTC', 'ETH'] as const;

/**
 * 얇은 시장 기준. 하나라도 걸리면 `thin`이다 — 화면에서 흐리게 보이고 분석 프롬프트에는 넣지 않는다.
 * 값이 없는 항목(예: 호가가 없는 출처)은 판단하지 않는다.
 */
export const THIN_MARKET_THRESHOLDS = {
    /** 24시간 거래액(달러) 미만이면 얇다. */
    minVolume24hUsd: 5_000,
    /** 미결제 약정 미만이면 얇다. */
    minOpenInterest: 20_000,
    /** 호가 차이(0~1)가 이보다 크면 얇다. */
    maxSpread: 0.06,
} as const;

/** Kalshi 확률: 호가 차이가 이 값 이하면 중간값, 넘으면 마지막 체결가. */
export const KALSHI_MID_MAX_SPREAD = 0.05;

/** 발표 결과 기록의 시장 반응을 재는 지표(`macro_snapshots`의 이름). */
export const OUTCOME_REACTION_INSTRUMENTS = [
    '^GSPC',
    '^IXIC',
    '^TNX',
    '2YY=F',
    'DX-Y.NYB',
    'GCUSD',
    'BTCUSD',
] as const;

/** 발표 뒤 반응을 재는 창(분). */
export const OUTCOME_REACTION_WINDOW_MINUTES = 60;

/**
 * FRED 시리즈별 매핑 결과 사본(`fred:<ID>`)을 두는 시간(초). 일간 시리즈라 하루 한 번이면 되고, 다음 날 새 관측을 놓치지
 * 않게 하루보다 조금 짧다.
 */
export const FRED_CACHE_TTL_SECONDS = 20 * SECONDS_PER_HOUR;

/** CFTC 매핑 결과 사본을 두는 시간(초). 주간 보고라 자주 받을 이유가 없고, 금요일 공개 직후를 6시간 안에 따라잡는다. */
export const CFTC_CACHE_TTL_SECONDS = 6 * SECONDS_PER_HOUR;

/** Kalshi 시리즈를 동시에 부르는 수. 시리즈가 열여섯이고 4개씩 보내면 429가 겹쳐 나서(2026-12 QA) 둘로 줄였다. */
export const KALSHI_FETCH_CONCURRENCY = 2;

/** Kalshi가 429·5xx로 답하면 이만큼(ms) 기다렸다가 한 번만 다시 부른다. */
export const KALSHI_RETRY_BACKOFF_MS = 600;

/**
 * 이슈에 사건 확률을 잇는 기준. 틀린 시장을 붙이는 것이 안 붙이는 것보다 나쁘므로 보수적으로 잡는다.
 *
 * - `ISSUE_ODDS_MIN_SHARED_TOKENS`: 이슈(사건 키·제목)와 시장 질문이 의미 있는 낱말을 이만큼 이상 공유해야 한다. 낱말
 *   하나(`tariff`)만 겹치는 질문은 다른 관세 이야기일 수 있어 잇지 않는다.
 * - `ISSUE_ODDS_MIN_VOLUME_24H_USD`: 24시간 거래액 하한(달러). 얇은 시장 기준(`THIN_MARKET_THRESHOLDS`)의 두 배라 얇지
 *   않을 뿐 아니라 사람이 실제로 거래하는 시장만 이슈 옆에 놓는다.
 * - `ISSUE_ODDS_MAX_LINKS`: 이슈 하나에 붙는 시장 수.
 */
export const ISSUE_ODDS_MIN_SHARED_TOKENS = 2;
export const ISSUE_ODDS_MIN_VOLUME_24H_USD = 10_000;
export const ISSUE_ODDS_MAX_LINKS = 2;
