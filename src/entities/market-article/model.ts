import type {
    ExpectationReflection,
    NewsSentiment,
} from '@y0ngha/siglens-core';
// 한국 잠정 실적은 `kr-earnings`가 모으고 글 스냅샷이 그 모양 그대로 저장한다(미국 실적의 `market-calendar/model`과 같은 관계).
import type { KrProvisionalEarning } from '@/entities/kr-earnings/model';
import type {
    EarningsOutcome,
    NotableEarning,
    NotableExDividend,
} from '@/entities/market-calendar/model';
import type {
    MeaningSpec,
    OutcomeLabelSpec,
} from '@/entities/market-expectations/lib/displayModel';
import type {
    MarketArticleKindValue,
    MarketArticleMarketValue,
    MarketArticleStatusValue,
    MarketIssueTopicValue,
} from '@/shared/db/constants';
import type { Locale } from '@/shared/i18n/locales';

/**
 * 시장 글(`/market/daily`)의 데이터 모양.
 *
 * 서술·검토 JSON(`MarketArticleNarrative`, `MarketArticleReview`)은 core의 `MarketWrapNarrative`·`MarketWrapReview`와
 * **같은 모양을 siglens 쪽에서 따로 적은 것**이다. core가 그 타입을 내보내기 전(stage 1의 S1~S4)에도 저장소와
 * 화면이 컴파일되게 하려는 것이며, core 릴리스 뒤에는 모양이 같은지 구조적 대입으로 확인한다. DB는 이 JSON을
 * jsonb로만 안다(`shared/db/schema.ts`).
 */

/** 표의 시세 한 줄. 숫자는 수집 시점에 소수 둘째 자리로 반올림해 저장한다. */
export interface QuoteRow {
    /** 지수는 `GSPC`처럼 캐럿 없는 표기(대시보드 `IndexTicker.symbol`), 나머지는 거래 심볼. */
    symbol: string;
    nameKo: string;
    price: number;
    changePct: number;
    /** 시세 기준 시각(ISO). 모르면 `null`. */
    asOf: string | null;
    /**
     * 전 거래일 **같은 ET 시각** 대비 등락률(%). 스냅샷 v2부터, `macro_snapshots`에 두 시점 값이 다 있을 때만 싣는다.
     * 없는 것(v1 행, 슬롯 결측, 연속 선물 `=F` 행)은 필드 자체가 없다 — 저장 JSON에서 `undefined`는 사라진다.
     */
    vsPrevSameTimePct?: number;
}

/** 경제 캘린더 한 줄. `date`는 UTC 기준이다. */
export interface CalendarRow {
    date: string;
    event: string;
    nameKo: string;
    impact: string;
    actual: number | null;
    estimate: number | null;
    previous: number | null;
    unit: string | null;
    interpretationKo: string | null;
    /**
     * 발표 뒤 AI 분석이 매긴 시장 영향(강세·중립·약세). 분석 전이거나 이 필드가 생기기 전 스냅샷이면 필드가 없다.
     * 저장 JSON에서 읽으므로 화면은 `isNewsSentiment`로 한 번 더 거른다.
     */
    sentiment?: NewsSentiment;
}

export interface SnapshotTreasury {
    /** 값의 기준일. 세션 날짜와 다를 수 있다(재무부 당일 금리는 미국 저녁에 올라온다). */
    asOf: string;
    year2: number | null;
    year10: number | null;
    prevYear2: number | null;
    prevYear10: number | null;
    source: string;
}

/** 금리 한 줄: 기준일과 값, 그 앞 관측일의 값(없으면 `null`). 단위는 %다. */
export interface SnapshotRate {
    asOf: string;
    value: number;
    previous: number | null;
}

/**
 * 미국 국채 곡선의 양끝(3개월물·30년물). 재무부 일간 수익률 CSV의 가장 최근 행과 그 앞 행이다. 2년·10년물(`SnapshotTreasury`)과
 * 기준일이 다를 수 있어 따로 둔다. 못 읽은 만기는 `null`이다.
 */
export interface SnapshotTreasuryCurve {
    asOf: string;
    month3: number | null;
    year30: number | null;
    prevMonth3: number | null;
    prevYear30: number | null;
}

/** 미국 10년 실질금리(TIPS, FRED `DFII10`)와 10년 기대인플레이션(BEI, FRED `T10YIE`). 못 읽은 쪽은 `null`이다. */
export interface SnapshotInflationLinked {
    real10: SnapshotRate | null;
    breakeven10: SnapshotRate | null;
}

/**
 * 한국 국고채 금리(한국은행 ECOS 시장금리, 일별). 한국은행이 그날 값을 저녁에 올리므로 장 마감 직후 글에는 보통 전 거래일 값이
 * 온다 — `asOf`가 그 기준일이다. 못 읽은 만기는 `null`이다.
 */
export interface SnapshotKrTreasury {
    asOf: string;
    year3: number | null;
    year10: number | null;
    prevYear3: number | null;
    prevYear10: number | null;
}

/**
 * 옵션 만기 종류. `quarterly`는 3·6·9·12월 만기(미국 쿼드러플 위칭, 한국 선물·옵션 동시 만기)이고 나머지 달은 `monthly`다.
 * 주간 만기는 매주 있어 글의 재료가 되기에는 잡음이 커서 싣지 않는다.
 */
export type OptionExpiryKind = 'monthly' | 'quarterly';

export interface SnapshotNextSession {
    /** 다음 거래일(ET `YYYY-MM-DD`). */
    date: string;
    economic: CalendarRow[];
    earnings: NotableEarning[];
    exDividends: NotableExDividend[];
    /**
     * 이 날이 미국 월물·분기 옵션 만기일이면 그 종류(`optionExpiryKindOn`). 만기일이 아니면 **필드가 없다**. 선택 필드라 옛 행이
     * 그대로 유효하다.
     */
    optionExpiry?: OptionExpiryKind;
}

export interface SnapshotBriefing {
    summary: string;
    generatedAt: string;
    /** 그 세션 마감 이후에 만든 브리핑인가. 마감 전 브리핑은 입력에서 뺀다. */
    afterClose: boolean;
}

export interface SnapshotNewsDigest {
    currentDriverKo: string;
    keyEventsKo: string[];
}

/** 발언 요지 한 건: 이미 저장된 기사 요약(없으면 제목)과 그 기사의 매체. `sourceId`는 같은 스냅샷 `news`의 `MarketArticleSource.id`다. */
export interface SnapshotRemarkItem {
    /** 기사의 저장된 요약. 요약이 아직 없는 기사는 제목이다. */
    summary: string;
    outlet: string;
    sourceId: string;
    /**
     * 기사 발행 시각(ISO). 장 시작 전 글이 "간밤"과 낮 시간 발언을 가르는 재료다. 이 필드가 생기기 전 행에는 없다.
     */
    publishedAt?: string;
}

/**
 * 한 인물의 발언 요지. 기사가 없는 인물은 싣지 않는다. `event`는 그날 경제 일정의 연설 이름(한국어)이고 일정 없이 기사로만
 * 잡힌 인물(대통령 등)은 `null`이다. 선택 필드로 더하므로 옛 행은 필드가 없다.
 */
export interface SnapshotRemark {
    speaker: string;
    role: string;
    event: string | null;
    items: SnapshotRemarkItem[];
}

/** 서술이 근거로 삼을 수 있는 기사 한 건. `id`가 서술 단락의 `sourceIds`와 짝이다. */
export interface MarketArticleSource {
    id: string;
    publisher: string;
    url: string;
    publishedAt: string;
    titleKo: string;
    summaryKo: string;
}

/**
 * 미국 장 마감 글의 표 스냅샷 — 글과 메일의 **유일한 숫자 출처**다(`market_articles.data`).
 * 스키마가 바뀌면 `schemaVersion`을 올리고 옛 행을 읽는 경로를 함께 둔다. 읽는 쪽은 `UsCloseSnapshot`(v1|v2|v3)을 받는다.
 */
export interface UsCloseSnapshotV1 {
    schemaVersion: 1;
    market: 'us';
    kind: 'close';
    /** ET 날짜 `YYYY-MM-DD`. */
    sessionDate: string;
    earlyClose: boolean;
    collectedAt: string;
    /** `^GSPC ^DJI ^IXIC ^VIX`(대시보드 범위) + `^RUT`. */
    indices: QuoteRow[];
    /** SPDR 섹터 ETF 11개. */
    sectors: QuoteRow[];
    /** 금(`GCUSD`)만. v2는 나스닥 100·WTI·천연가스·달러 인덱스·원/달러·비트코인을 더한다(`UsCloseSnapshotV2`). */
    assets: QuoteRow[];
    treasury: SnapshotTreasury | null;
    /** 그 세션에 발표된 지표(중요도 Medium·High, 실제값 있음). */
    releasedToday: CalendarRow[];
    nextSession: SnapshotNextSession;
    briefing: SnapshotBriefing | null;
    newsDigest: SnapshotNewsDigest | null;
    /** 일반 뉴스 최대 25건에 발언 기사가 뒤에 붙는다(`remarks`의 `sourceId`가 가리키는 기사, 새로 붙는 것은 최대 `REMARK_APPENDED_SOURCES_LIMIT`건). */
    news: MarketArticleSource[];
    /** 못 모은 항목 이름(예: `treasury`, `earnings`). 글이 "없다"고 거짓 서술하지 않게 한다. */
    missing: string[];
}

/**
 * v2: 자산 표에 `macro_snapshots`(15분 슬롯)에서 읽은 지표가 늘고, 시세 행이 `vsPrevSameTimePct`를 가질 수 있다.
 * 나머지 필드는 v1과 같다. 새로 만드는 스냅샷은 항상 v2이고, 저장된 v1 행도 그대로 읽는다.
 */
export interface UsCloseSnapshotV2 extends Omit<
    UsCloseSnapshotV1,
    'schemaVersion'
> {
    schemaVersion: 2;
}

/** 글이 말할 수 있는 시장 기대의 출처 종류. 금리 선물만 "반영"을 말할 수 있고 예측시장은 참가자 전망이다. */
export type SnapshotExpectationSourceKind = 'futures' | 'prediction_market';

/** 결과 하나와 확률(5%p 단위, 0~100). 문구는 화면이 `label` 구조로 만든다. */
export interface SnapshotExpectationOutcome {
    label: OutcomeLabelSpec;
    pct: number;
}

/**
 * 글을 쓸 때 받은 시장 기대 한 줄(`/market/expectations`와 같은 화면 모델에서 옮긴다). `meaning`은 `fomc`(다음 FOMC) 또는
 * `macro`(CPI·고용)다. `reflection`은 `futures`일 때만 값이 있다.
 */
export interface SnapshotExpectationRow {
    meaning: MeaningSpec;
    sourceKind: SnapshotExpectationSourceKind;
    reflection: ExpectationReflection | null;
    outcomes: SnapshotExpectationOutcome[];
    /** 이 값을 받은 시각(ISO). */
    asOf: string;
    /**
     * 경제 캘린더의 예상치를 단위까지 붙인 글자(`0.3%`). 물가·고용 줄에서 캘린더에 맞는 발표가 있을 때만 있다. 시장이 가격에
     * 반영한 값이 아니라 이코노미스트 예상치라, 글은 따로 말한다(core `MarketWrapExpectation.estimate`). 없으면 필드가 없다.
     */
    estimate?: string;
    /**
     * 예측시장 지표 구간의 적중 기록 한 줄(`지난 6번 중 4번 가장 높은 구간이 맞았어요`). 셈한 기록이 3건 이상일 때만 있다.
     * 글이 이 줄을 인용할 뿐 계산하지 않는다(core `MarketWrapExpectation.trackRecord`). 없으면 필드가 없다.
     */
    trackRecord?: string;
}

export interface SnapshotExpectations {
    /** 줄들의 `asOf` 중 가장 오래된 것(어느 줄도 이보다 오래되지 않았다). */
    asOf: string;
    rows: SnapshotExpectationRow[];
}

/**
 * v3: v2에 `expectations`(글 쓰는 시점의 시장 기대)를 더한다. 못 모았으면 `null`이고 `missing`에 `expectations`가 있다.
 * 새로 만드는 스냅샷은 항상 v3이고, 저장된 v1·v2 행도 그대로 읽는다.
 */
export interface UsCloseSnapshotV3 extends Omit<
    UsCloseSnapshotV1,
    'schemaVersion'
> {
    schemaVersion: 3;
    expectations: SnapshotExpectations | null;
    /**
     * 글을 쓸 때 활성이던 공개 이슈(최대 3건). 글은 발행된 그대로 남아야 해서 화면이 이슈를 다시 읽지 않고 이 값을 그린다.
     * 이슈가 없거나 못 읽었으면 **필드가 없다**(`[]`로 저장하지 않는다). 새 버전 대신 v3의 선택 필드로 더한 것은 옛 v3
     * 행이 모두 그대로 유효하고 읽는 쪽이 `undefined`를 없음으로 읽으면 되기 때문이다.
     */
    activeIssues?: SnapshotActiveIssue[];
    /**
     * 그 세션에 발표된 주요 기업 실적(시가총액 상위, 최대 `EARNINGS_OUTCOME_LIMIT`). 못 읽으면 필드가 없고 `missing`에
     * `todayEarnings`가 있다. 새 버전 대신 v3의 선택 필드로 더한 것은 `activeIssues`와 같은 이유다(옛 행이 그대로 유효하다).
     */
    todayEarnings?: EarningsOutcome[];
    /** 그날 인물 발언 요지(그날 00:00 ET부터 글 생성까지의 기사). 없으면 필드가 없다. */
    remarks?: SnapshotRemark[];
    /** 국채 3개월물·30년물(재무부). 못 읽었으면 필드가 없고 `missing`에 `treasuryCurve`가 있다. 선택 필드라 옛 v3 행이 그대로 유효하다. */
    treasuryCurve?: SnapshotTreasuryCurve;
    /** 10년 실질금리·기대인플레이션(FRED). 둘 다 못 읽었으면 필드가 없고 `missing`에 `inflationLinked`가 있다. */
    inflationLinked?: SnapshotInflationLinked;
    /**
     * 마켓 페이지 대형주 중 그 세션 종가 시세(체결 시각이 마감 뒤이거나 모름)가 있는 것의 종가·등락률. 하나도 없으면 필드가 없다(읽기 자체가
     * 실패했으면 `missing`에 `stockMoves`). 선택 필드라 옛 v3 행이 그대로 유효하다.
     */
    stockMoves?: QuoteRow[];
    /**
     * VIX 기간구조의 양끝: 9일물(`^VIX9D`)과 3개월물(`^VIX3M`) 마감 시세(야후). 30일물은 지수 표의 VIX 행이다. 읽은 행만
     * 있고 하나도 못 읽었으면 필드가 없다(둘 중 하나라도 못 읽었으면 `missing`에 `volatilityTerm`이 있다).
     */
    volatilityTerm?: QuoteRow[];
}

/** 글에 박제한 활성 이슈 한 건. 제목·요약은 한국어 원문이고 `summary`는 한 줄(요약의 첫 문장)이다. */
export interface SnapshotActiveIssue {
    slug: string;
    title: string;
    summary: string;
    topic: MarketIssueTopicValue;
    /** 이슈를 처음 보도한 시각(ISO). */
    firstSeenAt: string;
}

/**
 * 장 시작 전 글에 싣는 "전 거래일 마감 글" 한 줄. 제목이 코드가 표에서 만든 문장이라 모델 입력의 요약으로 그대로 쓰고,
 * 화면은 `path`로 그 글에 잇는다.
 */
export interface SnapshotPreviousClose {
    /** 전 거래일 ET 날짜 `YYYY-MM-DD`(마감 글의 `slug`). */
    sessionDate: string;
    title: string;
    /** 마감 글의 경로(로케일 접두사 없음). */
    path: string;
}

/**
 * 미국 장 시작 전 글의 표 스냅샷(`market_articles.data`, `kind: 'preopen'`). 정규장 개장 90분 전에 만든다.
 * 장 마감 글(`UsCloseSnapshot`)과 숫자 출처의 규칙이 같다: 이 스냅샷이 글의 유일한 숫자 출처다.
 */
export interface UsPreopenSnapshotV1 {
    schemaVersion: 1;
    market: 'us';
    kind: 'preopen';
    /** 곧 열리는 세션의 ET 날짜 `YYYY-MM-DD`. 글의 `slug`다. */
    sessionDate: string;
    earlyClose: boolean;
    collectedAt: string;
    /** 지수 선물(`ES=F`, `NQ=F`, `YM=F`, `RTY=F`)과 전 거래일 정산가 대비 등락률. 시세가 없는 선물은 행이 없다. */
    futures: QuoteRow[];
    /** 오늘 일정. `date`는 `sessionDate`와 같고, 실적은 장 시작 전(`bmo`)만 싣는다. */
    today: SnapshotNextSession;
    previousClose: SnapshotPreviousClose | null;
    expectations: SnapshotExpectations | null;
    /** 글을 쓸 때 활성이던 공개 이슈(최대 3건). 마감 글의 `activeIssues`와 같은 규칙: 없거나 못 읽었으면 필드가 없다. */
    activeIssues?: SnapshotActiveIssue[];
    /**
     * 프리마켓 특징 종목(대형주 중 전 거래일 종가 대비 등락이 큰 순, 최대 5건). `price`는 프리마켓 체결가, `changePct`는
     * 직전 정규장 종가 대비이고 `asOf`는 체결 시각이다. 기준을 넘은 종목이 없거나 프리마켓 시세를 못 읽었으면 **필드가 없다**
     * (`[]`로 저장하지 않는다). 새 버전 대신 선택 필드로 더한 것은 옛 행이 그대로 유효하기 때문이다.
     */
    premarketMovers?: QuoteRow[];
    /**
     * 직전에 발표된 주요 기업 실적: 전 거래일 발표분과 오늘 장 시작 전에 이미 나온 것이다(발표 시점으로 거르지 않는다). 반응은
     * 프리마켓 등락률이다. 못 읽으면 필드가 없고 `missing`에 `overnightEarnings`가 있다.
     */
    overnightEarnings?: EarningsOutcome[];
    /** 전 거래일 마감 뒤부터 글 생성까지의 인물 발언 요지. 없으면 필드가 없다. */
    remarks?: SnapshotRemark[];
    /** 전 거래일 마감 뒤부터 지금까지의 일반 뉴스(최대 25건)에 발언 기사가 뒤에 붙는다(`REMARK_APPENDED_SOURCES_LIMIT`건까지). */
    news: MarketArticleSource[];
    /** 못 모은 항목 이름(`premarket`은 프리마켓 시세를 하나도 못 읽었을 때만 들어 있다). */
    missing: string[];
}

export type UsPreopenSnapshot = UsPreopenSnapshotV1;

/**
 * 한국 장 시작 전·마감 글이 맥락으로 싣는 "간밤 미국 장" 한 건. 미국 장 마감 글(`UsCloseSnapshot`)에서 코드가 뽑은 값이라
 * 숫자가 그 글의 표와 같다. `title`은 코드가 표에서 만든 문장이라 모델 입력의 요약 한 줄로 그대로 쓴다. `path`는 화면이 그 글로
 * 잇는 경로(로케일 접두사 없음)다.
 */
export interface SnapshotUsOvernight {
    /** 미국 세션 날짜(ET `YYYY-MM-DD`). 한국 세션 날짜보다 앞선다. */
    sessionDate: string;
    /** 직전 미국 장 마감 글의 제목. 그 글이 없어 시세에서 바로 만든 경우엔 지수 등락으로 만든 한 줄이다. */
    title: string;
    /** 직전 미국 장 마감 글 경로. 그 글이 없어 시세에서 바로 만든 경우 링크할 글이 없어 `null`이다. */
    path: string | null;
    /** 미국 지수 행(S&P 500, 나스닥, 다우). 못 읽은 지수는 행이 없다. */
    rows: QuoteRow[];
    /**
     * 그 미국 글의 표에 있던 유가(WTI)·금 행. 미국 글에서 뽑은 경우에만 있고, 표에 그 행이 없거나 시세에서 바로 만든 경우엔 필드가
     * 없다. 선택 필드라 옛 행이 그대로 유효하다.
     */
    assets?: QuoteRow[];
    /** 그 미국 글 표의 국채 10년물 금리. 표에 없었거나 시세에서 바로 만든 경우엔 필드가 없다. */
    treasury10y?: SnapshotRate;
}

/**
 * 한국 시장 한 곳(코스피·코스닥)의 투자자별 순매수. 단위는 **억원**이고 음수는 순매도다. 네이버 증권 지수 매매동향이 출처이며
 * 장중·장 마감 직후에는 잠정치라 확정치와 조금 다를 수 있다. `sessionDate`는 이 값이 가리키는 한국 거래일(KST)이다 — 마감 글은 그
 * 글의 세션이고, 장 시작 전 글은 전 거래일이다.
 */
export interface KrInvestorFlowRow {
    market: 'kospi' | 'kosdaq';
    sessionDate: string;
    foreignNet: number;
    institutionNet: number;
    individualNet: number;
}

/** 한국 장 마감 글이 싣는 다음 거래일 일정. 한국 경제 캘린더만 있다(실적·배당락 소스가 없다). */
export interface KrNextSession {
    /** 다음 거래일(KST `YYYY-MM-DD`). */
    date: string;
    economic: CalendarRow[];
    /** 이 날이 코스피200 옵션 월물·분기 만기일이면 그 종류. 만기일이 아니면 필드가 없다(`SnapshotNextSession.optionExpiry`와 같다). */
    optionExpiry?: OptionExpiryKind;
}

/**
 * 한국 장 마감 글(`market: 'kr'`, `kind: 'close'`)의 표 스냅샷 — 글의 **유일한 숫자 출처**다(`market_articles.data`).
 * 미국 스냅샷과 같은 규칙이고 시장에 맞게 모양이 다르다: 국채·금·시장 기대·이슈가 없고 환율과 간밤 미국 장이 있다. 투자자별
 * 순매수(`investorFlows`)와 코스피 200 선물(`futures`)은 네이버 증권에서 읽어 오면 싣는 선택 필드다. 스키마가 바뀌면
 * `schemaVersion`을 올리고 옛 행을 읽는 경로를 함께 둔다.
 */
export interface KrCloseSnapshotV1 {
    schemaVersion: 1;
    market: 'kr';
    kind: 'close';
    /** KST 날짜 `YYYY-MM-DD`. 글의 `slug`이자 `session_date`다. */
    sessionDate: string;
    collectedAt: string;
    /** 코스피, 코스닥. */
    indices: QuoteRow[];
    /** 원/달러 환율(전일 종가 대비). */
    fx: QuoteRow[];
    /** KODEX 섹터 ETF(대시보드 `KR_SECTOR_ETFS`). */
    sectors: QuoteRow[];
    usOvernight: SnapshotUsOvernight | null;
    /**
     * 코스피·코스닥 투자자별 순매수(그 세션). 출처를 못 읽었거나 날짜가 세션과 다르면 **필드가 없다**(`[]`로 저장하지 않는다).
     * 새 버전 대신 선택 필드로 더한 것은 옛 행이 그대로 유효하기 때문이다.
     */
    investorFlows?: KrInvestorFlowRow[];
    /** 코스피 200 선물(그 세션 정규장 종가, 전일 정산가 대비). 출처를 못 읽었거나 시각이 세션 밖이면 필드가 없다. */
    futures?: QuoteRow[];
    /**
     * 글을 쓸 때 활성이던 한국 공개 이슈(최대 3건). 미국 글의 `activeIssues`와 같은 규칙이다: 이슈가 없거나 못 읽었거나
     * 한국 이슈 단계(`MARKET_ISSUES_KR_ENABLED`)가 꺼졌으면 필드가 없다. 선택 필드라 옛 행이 그대로 유효하다.
     */
    activeIssues?: SnapshotActiveIssue[];
    /** 그날 인물 발언 요지(미국 연준·대통령과 한국 당국자). 없으면 필드가 없다. */
    remarks?: SnapshotRemark[];
    /**
     * 그 세션 날짜에 DART에 접수된 코스피 200·코스닥 150 종목의 잠정 실적(최대 8건, 그 세션 등락률 포함). 없거나 못 읽었으면
     * 필드가 없다(못 읽었으면 `missing`에 `todayEarnings`). 선택 필드라 옛 행이 그대로 유효하다.
     */
    provisionalEarnings?: KrProvisionalEarning[];
    /**
     * 아시아 주요 지수(닛케이 225·대만 가권·상하이 종합·항셍) 중 그 세션 날짜(KST)에 체결된 시세. `asOf`가 체결 시각이라 아직 장중인
     * 시장(항셍은 17:10 KST 마감)도 그 시각 값으로 싣는다. 하나도 없으면 필드가 없다(읽기가 실패했으면 `missing`에 `asiaIndices`).
     */
    asiaIndices?: QuoteRow[];
    /** 국고채 3년·10년 금리(ECOS). `ECOS_API_KEY`가 없거나 못 읽었으면 필드가 없다(읽기가 실패했으면 `missing`에 `krTreasury`). */
    krTreasury?: SnapshotKrTreasury;
    /**
     * 마켓 페이지 대형주 중 그 세션 날짜(KST)에 체결된 시세의 종가·등락률. 하나도 없으면 필드가 없다(읽기 자체가 실패했으면
     * `missing`에 `stockMoves`).
     */
    stockMoves?: QuoteRow[];
    /** 그 세션에 발표된 한국 지표(중요도 Medium·High, 실제값 있음). */
    releasedToday: CalendarRow[];
    nextSession: KrNextSession;
    briefing: SnapshotBriefing | null;
    newsDigest: SnapshotNewsDigest | null;
    /** 일반 뉴스 최대 25건에 발언 기사가 뒤에 붙는다(`remarks`의 `sourceId`가 가리키는 기사, 새로 붙는 것은 최대 `REMARK_APPENDED_SOURCES_LIMIT`건). */
    news: MarketArticleSource[];
    /** 못 모은 항목 이름. 글이 "없다"고 거짓 서술하지 않게 한다. */
    missing: string[];
}

export type KrCloseSnapshot = KrCloseSnapshotV1;

/**
 * 한국 장 시작 전 글(`market: 'kr'`, `kind: 'preopen'`)의 표 스냅샷. 개장 한 시간 전(08:00 KST)에 만든다. 코스피 200 선물과 전 거래일
 * 투자자별 순매수는 네이버 증권에서 읽어 오면 싣는 선택 필드다(야후 `^KS200`은 마지막 종가에서 멈춘 값이라 쓰지 않는다). 판단 재료는
 * 간밤 미국 장, 환율, 선물, 오늘 일정, 전 거래일 마감 글이다.
 */
export interface KrPreopenSnapshotV1 {
    schemaVersion: 1;
    market: 'kr';
    kind: 'preopen';
    /** 곧 열리는 세션의 KST 날짜 `YYYY-MM-DD`. 글의 `slug`다. */
    sessionDate: string;
    collectedAt: string;
    /** 원/달러 환율(전일 종가 대비). */
    fx: QuoteRow[];
    usOvernight: SnapshotUsOvernight | null;
    /** 전 거래일 코스피·코스닥 투자자별 순매수. 못 읽었거나 날짜가 전 거래일이 아니면 필드가 없다. */
    investorFlows?: KrInvestorFlowRow[];
    /** 코스피 200 선물(야간·정규장 마지막 체결, 전일 정산가 대비). `asOf`가 체결 시각이다. 못 읽었거나 시각이 창 밖이면 필드가 없다. */
    futures?: QuoteRow[];
    /** 글을 쓸 때 활성이던 한국 공개 이슈(최대 3건). 마감 글의 `activeIssues`와 같은 규칙: 없거나 못 읽었으면 필드가 없다. */
    activeIssues?: SnapshotActiveIssue[];
    /** 전 거래일 한국 마감 뒤부터 글 생성까지의 인물 발언 요지. 없으면 필드가 없다. */
    remarks?: SnapshotRemark[];
    /**
     * 전 거래일부터 오늘까지 DART에 접수된 잠정 실적 중 전 거래일 마감 글에 싣지 않은 것(최대 8건). 없거나 못 읽었으면 필드가
     * 없다(못 읽었으면 `missing`에 `todayEarnings`).
     */
    provisionalEarnings?: KrProvisionalEarning[];
    /** 오늘 일정. `date`는 `sessionDate`와 같다. */
    today: KrNextSession;
    previousClose: SnapshotPreviousClose | null;
    /** 전 거래일 마감 뒤부터 지금까지의 한국 시장 뉴스(최대 25건)에 발언 기사가 뒤에 붙는다(`REMARK_APPENDED_SOURCES_LIMIT`건까지). */
    news: MarketArticleSource[];
    missing: string[];
}

export type KrPreopenSnapshot = KrPreopenSnapshotV1;

/** 저장된 스냅샷 — 읽는 경로(화면·메일·제목·모델 입력)는 이 합집합을 받는다. */
export type UsCloseSnapshot =
    | UsCloseSnapshotV1
    | UsCloseSnapshotV2
    | UsCloseSnapshotV3;

/** 서술 단락의 주제. 장 마감 글의 주제 다음에 장 시작 전 글의 주제가 온다. */
export const MARKET_ARTICLE_TOPICS = [
    'drivers',
    'sectors_stocks',
    'macro',
    'expectations',
    'next_session',
    // 장 시작 전 글의 단락 주제(`expectations`는 장 마감 글과 같다).
    'overnight_futures',
    'premarket',
    'today_schedule',
    // 장 마감·장 시작 전 글 공통: 원인 단락에 들지 않은 그날(주말을 낀 창이면 그 사이) 주요 뉴스.
    'news',
] as const;
export type MarketArticleTopic = (typeof MARKET_ARTICLE_TOPICS)[number];

export interface MarketArticleParagraph {
    topic: MarketArticleTopic;
    body: string;
    /** 이 단락이 근거로 삼은 기사 id(`MarketArticleSource.id`). */
    sourceIds: string[];
}

/** AI가 쓴 서술. 요약 2~3문장(해요체)과 3~6개 단락이다. 제목은 여기 없다(코드가 스냅샷으로 만든다). */
export interface MarketArticleNarrative {
    summary: string;
    paragraphs: MarketArticleParagraph[];
}

export const MARKET_ARTICLE_REVIEW_ISSUE_KINDS = [
    'unsupported_fact',
    'unsourced_cause',
    'number',
    'advice_or_prediction',
    'tone',
    /** 문장 수·길이·접속어·줄바꿈 같은 글쓰기 결함. 마지막 시도에 이것만 남으면 글은 발행되고 기록으로 남는다. */
    'writing',
    'other',
] as const;
export type MarketArticleReviewIssueKind =
    (typeof MARKET_ARTICLE_REVIEW_ISSUE_KINDS)[number];

export interface MarketArticleReviewIssue {
    /** `'summary'` 또는 단락 번호(0부터). */
    where: 'summary' | number;
    kind: MarketArticleReviewIssueKind;
    excerpt: string;
    reason: string;
}

/** 검토 호출의 결과. 읽을 수 없는 응답은 `fail`로 취급한다(fail closed). */
export interface MarketArticleReview {
    verdict: 'pass' | 'fail';
    issues: MarketArticleReviewIssue[];
}

/** 서술을 결정적으로 검사한 결과(숫자 근거, 출처 id, 인용부호, 금지 표현, 말투). */
export interface MarketArticleCheck {
    ok: boolean;
    problems: { kind: string; detail: string }[];
}

/** SEO 자가 점검 기록. 색인 대상이 아니면 이유가 운영자 메일에 간다. */
export interface MarketArticleSeoRecord {
    indexable: boolean;
    reasons: string[];
    /** 직전 글들과 서술의 최대 유사도(0~1). 비교할 글이 없으면 `null`. */
    similarity: number | null;
    /** 최근 36시간의 다른 종류·다른 시장 글과의 최대 유사도(0~1). 비교하지 않았거나 비교할 글이 없으면 `null`이거나 필드가 없다(옛 행). */
    crossKindSimilarity?: number | null;
}

/** `market_articles.verification` — 시도마다 검사·검토 결과와 운영 표식. */
export interface MarketArticleVerification {
    attempts: {
        check: MarketArticleCheck | null;
        review: MarketArticleReview | null;
    }[];
    seo?: MarketArticleSeoRecord;
    /** 통과한 초안이 없어 지적받은 문장을 빼고 낸 글의 기록: 몇 번째 시도(0부터)이고 무엇을 뺐는가. */
    trimmed?: { attempt: number; removed: string[] };
    /** 글을 쓴 프롬프트와 검토한 프롬프트의 버전. 서술을 시도하지 않았으면 없다. */
    promptVersions?: { write: string; review: string };
    /** 실패 알림 메일을 이미 보냈는가. 세션당 한 번만 보낸다. */
    alerted?: boolean;
}

/**
 * 저장된 글 한 건. 날짜는 ISO 문자열이다 — 데이터 캐시(`unstable_cache`)는 JSON이라 `Date`가 살아남지 않는다.
 * `data`는 종류마다 다르다: 장 마감 글은 `UsCloseSnapshot`, 장 시작 전 글은 `UsPreopenSnapshot`(`MarketArticleRecordOf`).
 */
export interface MarketArticleRecordOf<Data> {
    id: string;
    kind: MarketArticleKindValue;
    market: MarketArticleMarketValue;
    slug: string;
    sessionDate: string;
    locale: Locale;
    title: string;
    summary: string | null;
    narrative: MarketArticleNarrative | null;
    data: Data;
    sources: MarketArticleSource[];
    status: MarketArticleStatusValue;
    verification: MarketArticleVerification;
    model: string | null;
    promptVersion: string | null;
    indexable: boolean;
    attempts: number;
    publishedAt: string | null;
    createdAt: string;
    updatedAt: string;
}

/** 장 마감 글(`kind: 'close'`). 장 마감 글을 읽는 화면·메일·수집 코드가 쓰는 모양이다. */
export type MarketArticleRecord = MarketArticleRecordOf<UsCloseSnapshot>;

/** 장 시작 전 글(`kind: 'preopen'`). */
export type PreopenArticleRecord = MarketArticleRecordOf<UsPreopenSnapshot>;

/** 한국 장 마감 글(`market: 'kr'`, `kind: 'close'`). */
export type KrCloseArticleRecord = MarketArticleRecordOf<KrCloseSnapshot>;

/** 한국 장 시작 전 글(`market: 'kr'`, `kind: 'preopen'`). */
export type KrPreopenArticleRecord = MarketArticleRecordOf<KrPreopenSnapshot>;

/**
 * 목록·유사도 비교용 가벼운 행 — 표 스냅샷(`data`, 수십 KB)과 검증 기록을 뺀다. 60일치를 데이터 캐시
 * (항목당 2MB 한도)에 담아야 해서다.
 */
export type MarketArticleListItem = Omit<
    MarketArticleRecord,
    'data' | 'sources' | 'verification' | 'createdAt'
>;

/** 사이트맵 한 줄에 필요한 값만. */
export interface MarketArticleIndexEntry {
    kind: MarketArticleKindValue;
    /** 어느 시장의 글인가. 없으면 미국이다(옛 호출부·픽스처). 경로(`marketDailyPathOf`)가 이 값으로 갈린다. */
    market?: MarketArticleMarketValue;
    slug: string;
    sessionDate: string;
    publishedAt: string | null;
    updatedAt: string;
}

/**
 * 이전·다음 글 링크가 읽는 값만. 같은 시장·같은 종류에서 이웃한 **색인 대상** 글이다(주소는 `marketDailyPathOf`가
 * `kind`·`market`·`slug`로 만든다).
 */
export interface MarketArticleAdjacentEntry {
    kind: MarketArticleKindValue;
    market: MarketArticleMarketValue;
    slug: string;
    sessionDate: string;
}

/** 어떤 글의 앞뒤 이웃. 없는 쪽은 `null`이다. */
export interface MarketArticleAdjacent {
    previous: MarketArticleAdjacentEntry | null;
    next: MarketArticleAdjacentEntry | null;
}

/**
 * 한 시장의 한 달치 요약(월별 보관함 입구와 사이트맵이 읽는다). `indexable`은 색인 대상 글 수, `lastChangedAt`은 그 글들 중
 * 가장 늦게 바뀐 시각(`published_at`과 `updated_at` 중 늦은 쪽)이다 — 색인 대상 글이 없으면 `null`.
 */
export interface MarketArticleMonthCount {
    /** `YYYY-MM`. */
    month: string;
    /** 목록에 보이는 글(`published`·`data_only`) 수. */
    total: number;
    indexable: number;
    lastChangedAt: string | null;
}

/** 한 글을 가리키는 키 — `market_articles`의 유니크 키와 같다. */
export interface MarketArticleKey {
    kind: MarketArticleKindValue;
    market: MarketArticleMarketValue;
    slug: string;
    locale: Locale;
}

/** 글을 모아 보여 주는 범위(허브·이전 글 조회). */
export interface MarketArticleScope {
    kind: MarketArticleKindValue;
    market: MarketArticleMarketValue;
    locale: Locale;
}

/** 한국어 미국 장 마감 글. 홈·`/market` 카드·메일·직전 글 유사도가 읽는 범위다. */
export const US_CLOSE_KO_SCOPE: MarketArticleScope = {
    kind: 'close',
    market: 'us',
    locale: 'ko',
};

/** 한국어 미국 장 시작 전 글. */
export const US_PREOPEN_KO_SCOPE: MarketArticleScope = {
    kind: 'preopen',
    market: 'us',
    locale: 'ko',
};

/** 한국어 한국 장 마감 글. */
export const KR_CLOSE_KO_SCOPE: MarketArticleScope = {
    kind: 'close',
    market: 'kr',
    locale: 'ko',
};

/** 한국어 한국 장 시작 전 글. */
export const KR_PREOPEN_KO_SCOPE: MarketArticleScope = {
    kind: 'preopen',
    market: 'kr',
    locale: 'ko',
};

export interface MarketArticleUpsertInput extends MarketArticleKey {
    sessionDate: string;
    title: string;
    summary: string | null;
    narrative: MarketArticleNarrative | null;
    data:
        | UsCloseSnapshot
        | UsPreopenSnapshot
        | KrCloseSnapshot
        | KrPreopenSnapshot;
    sources: MarketArticleSource[];
    status: MarketArticleStatusValue;
    verification: MarketArticleVerification;
    model: string | null;
    promptVersion: string | null;
    indexable: boolean;
    attempts: number;
    publishedAt: Date | null;
}
