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
