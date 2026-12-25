import type { QuoteRow } from '@/entities/market-article/model';
import { roundTo2Decimals } from '@/shared/lib/roundTo2Decimals';
import { krSessionCloseMs, previousKrTradingDate } from './krTradingDays';

/**
 * 한국 글의 원/달러 행. 한국 언론과 같은 기준을 쓴다: 서울 장 마감(15:30 KST) 가격을 직전 거래일 15:30 가격과 견준다.
 *
 * Yahoo FX의 당일 등락률은 런던의 하루 기준이라 쓰지 않는다. 겨울에는 09:00 KST에 하루가 바뀌어, 마감 글에서는 그날 아침과,
 * 개장 전 글에서는 전날 아침과 견준 값이 "전일 종가 대비"로 실렸다(2026-12-14~24 글 18편 중 6편은 방향까지 반대였다).
 *
 * 직전 마감 값을 못 읽으면 행을 빼고 공급자 등락률로 되돌아가지 않는다 — 틀린 숫자보다 빈 칸이 낫다. 행이 없으면 호출부가 `fx`를
 * `missing`에 적는다.
 */

/** 거래일 `date`(KST)의 장 마감 시각 원/달러. 못 읽으면 `null`이고 던지지 않는다. */
export type ReadFxAtKrClose = (date: string) => Promise<number | null>;

/** 직전 마감 대비 등락률을 단다. 직전 값을 모르면 행을 뺀다. */
function sincePreviousClose(
    rows: readonly QuoteRow[],
    previous: number | null,
    sessionDate: string
): QuoteRow[] {
    if (previous === null) {
        console.warn(
            `[market-report-kr] no fx at the close before ${sessionDate}, dropping the row`
        );
        return [];
    }
    return rows.map(row => ({
        ...row,
        price: roundTo2Decimals(row.price),
        changePct: roundTo2Decimals((row.price / previous - 1) * 100),
    }));
}

/** 개장 전 글: 지금 가격을 직전 장 마감과 견준다. */
export async function toPreopenFxRows(
    rows: readonly QuoteRow[],
    sessionDate: string,
    readFxAtKrClose: ReadFxAtKrClose
): Promise<QuoteRow[]> {
    if (rows.length === 0) return [];
    return sincePreviousClose(
        rows,
        await readFxAtKrClose(previousKrTradingDate(sessionDate)),
        sessionDate
    );
}

/**
 * 마감 글: 가격도 글을 쓰는 시각이 아니라 그 세션의 마감 시각 것으로 바꾼다 — 20분 사이에 0.26%까지 움직인 날이 있었고 본문은 그
 * 숫자를 "마감"이라고 부른다. 마감 시각 가격만 못 읽었으면 지금 가격을 그대로 견준다.
 */
export async function toCloseFxRows(
    rows: readonly QuoteRow[],
    sessionDate: string,
    readFxAtKrClose: ReadFxAtKrClose
): Promise<QuoteRow[]> {
    if (rows.length === 0) return [];
    const [close, previous] = await Promise.all([
        readFxAtKrClose(sessionDate),
        readFxAtKrClose(previousKrTradingDate(sessionDate)),
    ]);
    const asOf = new Date(krSessionCloseMs(sessionDate)).toISOString();
    return sincePreviousClose(
        close === null
            ? rows
            : rows.map(row => ({ ...row, price: close, asOf })),
        previous,
        sessionDate
    );
}
