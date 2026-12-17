/**
 * 한국 상장사가 DART에 낸 잠정 실적 공시(`영업(잠정)실적(공정공시)`) 한 건. 한국 시황 글의 실적 단락 재료이고, 글의
 * 스냅샷(`market_articles.data`)에 그대로 저장된다. 컨센서스가 없어 예상치 비교 필드는 없다.
 *
 * 금액은 **원** 단위로 환산한 값이다(공시의 단위 줄 `백만원`·`억원` 등을 곱한 값). 공시가 `-`로 비워 둔 값은 `null`이다.
 */
export interface KrProvisionalEarning {
    /** 시세 심볼(`005930.KS`, `035720.KQ`). */
    symbol: string;
    /** 한국어 종목명(지수 유니버스의 이름, 없으면 DART 회사명). */
    nameKo: string;
    /** DART 접수번호 14자리. 같은 공시를 두 글에 싣지 않는 기준이다. */
    rceptNo: string;
    /** 접수일(KST `YYYY-MM-DD`). DART 목록에는 접수 시각이 없다. */
    rceptDate: string;
    /** `consolidated` 연결재무제표 기준, `separate` 별도(개별) 기준. 보고서명에서 읽는다. */
    basis: 'consolidated' | 'separate';
    /** 당기 기간 표시(`2026년 4분기`). 공시 표에서 못 읽으면 `null`. */
    periodLabel: string | null;
    revenue: KrEarningFigure | null;
    operatingIncome: KrEarningFigure | null;
    netIncome: KrEarningFigure | null;
    /**
     * 그 세션 정규장 등락률(%) — 장 마감 글에만 있고, 시세 시각이 그 세션일 때만 싣는다. 공시 시각을 몰라 "반응"이 아니라
     * 그날의 움직임이다.
     */
    sessionChangePct?: number;
}

/** 당해(분기) 실적의 한 항목. */
export interface KrEarningFigure {
    /** 당기 실적(원). */
    value: number | null;
    /** 전년 동기 대비 증감률(%). 공시가 흑자·적자 전환처럼 말로 적었으면 `null`이고 `yoyTurn`이 있다. */
    yoyPct: number | null;
    /** 전년 동기 대비가 말로 적힌 경우. */
    yoyTurn: KrEarningTurn | null;
}

export type KrEarningTurn = 'to_profit' | 'to_loss' | 'loss_continued';

export const KR_EARNING_TURNS: readonly KrEarningTurn[] = [
    'to_profit',
    'to_loss',
    'loss_continued',
];
