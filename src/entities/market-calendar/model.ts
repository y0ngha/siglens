/**
 * 다음 거래일의 시장 전체 실적·배당락 일정에서 **주요 종목만** 추린 결과.
 * 시장 글(`entities/market-article`)의 스냅샷 `nextSession`이 이 모양을 그대로 싣는다.
 */

/** 실적 발표 시점. `bmo` 장 시작 전, `amc` 장 마감 후. 모르면 `null`(FMP 캘린더에는 구분이 없다). */
export type EarningsTiming = 'bmo' | 'amc';

export interface NotableEarning {
    /** 앱 정식 표기(`BRK.B`). */
    symbol: string;
    nameKo: string;
    timing: EarningsTiming | null;
    /** 주당순이익 예상치. 컨센서스가 없으면 `null`. */
    epsEstimated: number | null;
}

export interface NotableExDividend {
    symbol: string;
    nameKo: string;
    /** 주당 현금배당(상장 통화, 원 금액). */
    amount: number;
}

/**
 * 한 거래일의 주요 일정. 두 목록은 따로 받아 오므로 한쪽을 못 받았으면 그 목록만 `null`이다
 * (`[]`은 "받았는데 주요 종목이 없다").
 */
export interface NextSessionCalendar {
    /** 일정의 날짜(ET `YYYY-MM-DD`). */
    date: string;
    earnings: NotableEarning[] | null;
    exDividends: NotableExDividend[] | null;
}

/** 실적 발표 직후 주가 반응이 나온 세션. 정규장, 애프터마켓, 프리마켓. */
export type EarningsReactionSession = 'regular' | 'after-hours' | 'pre-market';

/** 실적 발표 뒤 주가 반응. 그 세션의 직전 종가 대비 등락률(%). */
export interface EarningsReaction {
    session: EarningsReactionSession;
    changePct: number;
}

/**
 * 이미 발표된 실적 결과 한 건(시가총액 상위). 숫자는 FMP 실적 캘린더 그대로다(매출은 달러).
 *
 * `timing`은 Yahoo 힌트가 그날을 확정했을 때만 있는 **선택 라벨**이다. 발표 직후 힌트가 다음 분기로 넘어가면 `null`이 되고,
 * 그래도 실적과 반응은 싣는다(시점에 기대지 않는다). 반응은 세션 이름이 붙은 등락률이라 값이 무엇인지는 `session`이 말한다:
 * 마감 글은 `reaction`이 정규장, `afterHoursReaction`이 마감 뒤 애프터마켓 시세가 있을 때의 시간외, 장 시작 전 글은
 * `reaction`이 프리마켓이다. 시세를 못 읽었으면 `null`(또는 필드 없음)이다.
 */
export interface EarningsOutcome {
    symbol: string;
    nameKo: string;
    timing: EarningsTiming | null;
    epsActual: number | null;
    epsEstimated: number | null;
    revenueActual: number | null;
    revenueEstimated: number | null;
    reaction: EarningsReaction | null;
    afterHoursReaction?: EarningsReaction;
    /**
     * 마감 글에서 전 거래일 장 마감 뒤(장후)에 낸 실적이면 `true`다 — `reaction`은 글 날짜 정규장의 첫 반응이다. 옛 스냅샷과
     * 그날 실적에는 없다.
     */
    reportedPriorDay?: true;
}

/** 어느 날의 실적을 볼지: 발표일(ET `YYYY-MM-DD`)에 실제치가 나온 종목이다. 발표 시점(장전·장후)으로 거르지 않는다. */
export interface EarningsSlice {
    date: string;
}

/**
 * `close`: 정규장 등락률(마감 뒤 시세일 때)과, 마감 뒤 애프터마켓 시세가 있으면 시간외 등락률. `preopen`: 프리마켓 등락률.
 */
export type EarningsOutcomeMode = 'close' | 'preopen';

/** 글 수집이 실적 결과를 읽을 때 넘기는 요청. `closeAtMs`는 마감 글에서 정규장 시세의 신선도를 가르는 기준이다. */
export interface EarningsOutcomeRequest {
    slices: EarningsSlice[];
    mode: EarningsOutcomeMode;
    now: Date;
    closeAtMs?: number;
}
