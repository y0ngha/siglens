/** CFTC 주간 포지션(Commitments of Traders). 계약 수 기준이다. */
export interface CftcPositionRow {
    /** 집계 기준일(화요일) `YYYY-MM-DD`. 금요일 15:30 ET에 공개된다. */
    readonly reportDate: string;
    readonly code: string;
    readonly name: string;
    readonly openInterest: number;
    /** TFF는 레버리지 펀드(`lev_money`), Disaggregated는 운용역(`m_money`). */
    readonly speculatorLong: number;
    readonly speculatorShort: number;
    /** `speculatorLong - speculatorShort`. */
    readonly speculatorNet: number;
    /** 직전 주 대비 변화(계약 수). */
    readonly changeLong: number | null;
    readonly changeShort: number | null;
}
