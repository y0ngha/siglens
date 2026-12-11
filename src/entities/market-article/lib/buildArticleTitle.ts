import type {
    KrCloseSnapshotV1,
    KrPreopenSnapshotV1,
    UsCloseSnapshotV1,
    UsPreopenSnapshotV1,
} from '../model';
import { isPreviousCloseFutures } from './futuresFreshness';

/** 이 값 미만의 등락(절댓값, %)은 "보합"이다. 소수 둘째 자리로 반올림하면 0.00~0.04가 되는 범위다. */
export const FLAT_CHANGE_THRESHOLD_PCT = 0.05;

/**
 * 제목 문구 키(`entities.market-article.title.*`). 호출부가 같은 네임스페이스의 번역자를 넘긴다
 * (서버에서는 `getTranslations({ locale: DEFAULT_LOCALE, namespace })`).
 */
export type ArticleTitleKey =
    | 'close'
    | 'closeWithOne'
    | 'closeWithTwo'
    | 'date'
    | 'down'
    | 'flat'
    | 'futuresKospi200'
    | 'futuresKospi200Previous'
    | 'futuresNdx'
    | 'futuresSpx'
    | 'fxUsdKrw'
    | 'indexChange'
    | 'indexKosdaq'
    | 'indexKospi'
    | 'indexNdx'
    | 'indexSpx'
    | 'krClose'
    | 'krCloseWithOne'
    | 'krCloseWithTwo'
    | 'krPreopen'
    | 'krPreopenLead'
    | 'krPreopenLeadOnly'
    | 'krPreopenWithOne'
    | 'krPreopenWithTwo'
    | 'preopen'
    | 'preopenWithOne'
    | 'preopenWithTwo'
    | 'up';

/** next-intl 번역자의 좁은 부분집합. 순수 함수로 두려고 번역 라이브러리를 직접 받지 않는다. */
export type ArticleTitleTranslator = (
    key: ArticleTitleKey,
    values?: Record<string, string | number>
) => string;

/** `^GSPC`와 `GSPC`를 같은 지수로 본다. */
function indexKey(symbol: string): string {
    return symbol.replace(/^\^/, '');
}

/** `0.159999` → `보합`이 아니면 `0.16% 상승`. 부호는 방향 낱말이 맡는다(제목에 `+`·`-`를 쓰지 않는다). */
export function describeChange(
    changePct: number,
    t: ArticleTitleTranslator
): string {
    if (Math.abs(changePct) < FLAT_CHANGE_THRESHOLD_PCT) return t('flat');
    const pct = Math.abs(changePct).toFixed(2);
    return changePct > 0 ? t('up', { pct }) : t('down', { pct });
}

/** `2026-12-09` → `12월 9일`(0을 채우지 않는다). */
function dayLabel(sessionDate: string, t: ArticleTitleTranslator): string {
    const [, month, day] = sessionDate.split('-');
    return t('date', { month: Number(month), day: Number(day) });
}

/**
 * 글 제목을 스냅샷에서 만든다 — 모델이 쓰지 않는다(제목의 숫자는 표와 어긋날 수 없어야 한다).
 *
 * `12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승`
 *
 * 날짜와 핵심 수치가 제목에 있어야 검색 결과와 AI 답변이 그대로 인용한다. 지수 시세가 없으면 그 지수는 빼고,
 * 둘 다 없으면 날짜만 남긴다. 구분은 콜론과 쉼표뿐이다(`UX_WRITING.md#UW-6`: 줄표·가운뎃점 금지).
 * 지수 수에 따라 문장 전체가 다른 키라(`close`·`closeWithOne`·`closeWithTwo`) 로케일이 어순과 구분 기호를 정한다.
 */
export function buildArticleTitle(
    snapshot: Pick<UsCloseSnapshotV1, 'sessionDate' | 'indices'>,
    t: ArticleTitleTranslator
): string {
    const date = dayLabel(snapshot.sessionDate, t);
    const titleIndices = [
        { symbol: 'GSPC', name: t('indexSpx') },
        { symbol: 'IXIC', name: t('indexNdx') },
    ];
    const parts = titleIndices.flatMap(({ symbol, name }) => {
        const row = snapshot.indices.find(
            index => indexKey(index.symbol) === symbol
        );
        return row === undefined
            ? []
            : [
                  t('indexChange', {
                      name,
                      change: describeChange(row.changePct, t),
                  }),
              ];
    });
    const [first, second] = parts;
    if (first === undefined) return t('close', { date });
    if (second === undefined) return t('closeWithOne', { date, index: first });
    return t('closeWithTwo', { date, first, second });
}

/**
 * 장 시작 전 글 제목을 스냅샷에서 만든다. 장 마감 글과 같은 규칙이다(모델이 쓰지 않고, 날짜와 핵심 수치가 제목에 있다).
 *
 * `12월 10일 미국 증시 개장 전: S&P 500 선물 0.30% 상승, 나스닥 100 선물 0.45% 상승`
 *
 * S&P 500 선물(`ES=F`)과 나스닥 100 선물(`NQ=F`)만 제목에 올린다. 시세가 없는 선물은 빼고 둘 다 없으면 날짜만 남긴다.
 */
export function buildPreopenTitle(
    snapshot: Pick<UsPreopenSnapshotV1, 'sessionDate' | 'futures'>,
    t: ArticleTitleTranslator
): string {
    const date = dayLabel(snapshot.sessionDate, t);
    const titleFutures = [
        { symbol: 'ES=F', name: t('futuresSpx') },
        { symbol: 'NQ=F', name: t('futuresNdx') },
    ];
    // 더 크게 움직인 선물을 앞에 둔다(같으면 S&P 500 선물이 먼저). 제목은 그날 가장 큰 움직임으로 시작해야 한다.
    const moved = titleFutures
        .flatMap(({ symbol, name }) => {
            const row = snapshot.futures.find(
                future => future.symbol === symbol
            );
            return row === undefined ? [] : [{ name, row }];
        })
        .toSorted(
            (a, b) => Math.abs(b.row.changePct) - Math.abs(a.row.changePct)
        );
    const [first, second] = moved.map(({ name, row }) =>
        t('indexChange', { name, change: describeChange(row.changePct, t) })
    );
    if (first === undefined) return t('preopen', { date });
    if (second === undefined)
        return t('preopenWithOne', { date, index: first });
    return t('preopenWithTwo', { date, first, second });
}

/**
 * 한국 장 마감 글 제목. 미국 글과 같은 규칙이다(모델이 쓰지 않고, 날짜와 핵심 수치가 제목에 있다).
 *
 * `12월 11일 코스피 마감: 코스피 1.20% 상승, 코스닥 0.80% 하락`
 *
 * 코스피(`KS11`)와 코스닥(`KQ11`)만 올린다. 시세가 없는 지수는 빼고 둘 다 없으면 날짜만 남긴다.
 */
export function buildKrCloseTitle(
    snapshot: Pick<KrCloseSnapshotV1, 'sessionDate' | 'indices'>,
    t: ArticleTitleTranslator
): string {
    const date = dayLabel(snapshot.sessionDate, t);
    const titleIndices = [
        { symbol: 'KS11', name: t('indexKospi') },
        { symbol: 'KQ11', name: t('indexKosdaq') },
    ];
    const parts = titleIndices.flatMap(({ symbol, name }) => {
        const row = snapshot.indices.find(
            index => indexKey(index.symbol) === symbol
        );
        return row === undefined
            ? []
            : [
                  t('indexChange', {
                      name,
                      change: describeChange(row.changePct, t),
                  }),
              ];
    });
    const [first, second] = parts;
    if (first === undefined) return t('krClose', { date });
    if (second === undefined)
        return t('krCloseWithOne', { date, index: first });
    return t('krCloseWithTwo', { date, first, second });
}

/** 한국 개장 전 글이 제목 맨 앞에 올리는 한국 지표: 야간 체결이 있는 코스피 200 선물(`KS200FUT`)이 있으면 그것이다. 환율(`USDKRW`)은 뚜렷한 소식일 때만 앞선다(아래). */
const KR_KOSPI200_FUTURES_SYMBOL = 'KS200FUT';
const KR_USDKRW_SYMBOL = 'USDKRW';

/**
 * 환율이 제목을 이끌려면 이 값(절댓값, %) 이상 움직여야 한다. 원/달러는 하루 0.5% 안팎이 흔한 등락이라 그 정도로는 "오늘의 소식"이
 * 아니다. 전 거래일 종가에 멈춘 코스피 200 선물이 -5.55%인 날 환율 0.44% 하락이 제목을 차지한 일이 있었다.
 */
const KR_FX_LEAD_MIN_PCT = 1;

/**
 * 한국 장 시작 전 글 제목. **한국 지표를 앞세운다**: 야간 체결이 있는 코스피 200 선물이면 그 등락을, 아니면(전 거래일 종가에 멈춘 선물 포함) 원/달러 환율을 먼저 올리고 뒤에
 * 간밤 S&P 500을 붙인다. 간밤 미국 지수만 담은 제목은 미국 마감 글 제목과 거의 같아 서로 근접 중복으로 보였다(검색 결과에서 같은
 * 날 같은 숫자의 두 제목).
 *
 * `12월 11일 코스피 개장 전: 코스피 200 선물 0.30% 상승, 간밤 S&P 500 0.45% 상승`
 *
 * 한국 지표가 하나도 없으면(선물·환율 시세 모두 없음) 예전처럼 간밤 S&P 500과 나스닥을 올리고, 미국 지수도 없으면 날짜만 남긴다.
 */
export function buildKrPreopenTitle(
    snapshot: Pick<KrPreopenSnapshotV1, 'sessionDate' | 'usOvernight'> &
        Partial<Pick<KrPreopenSnapshotV1, 'futures' | 'fx'>>,
    t: ArticleTitleTranslator
): string {
    const date = dayLabel(snapshot.sessionDate, t);
    const rows = snapshot.usOvernight?.rows ?? [];
    const findUs = (symbol: string) =>
        rows.find(index => indexKey(index.symbol) === symbol);
    const change = (name: string, row: { changePct: number }) =>
        t('indexChange', { name, change: describeChange(row.changePct, t) });

    // 전 거래일 종가에 멈춘 선물은 "지금"의 움직임이 아니라 제목 맨 앞에 올리지 않는다(월요일 아침에 금요일 등락이 오늘처럼 읽힌다).
    const futuresRow = snapshot.futures?.find(
        row =>
            row.symbol === KR_KOSPI200_FUTURES_SYMBOL &&
            !isPreviousCloseFutures(row)
    );
    // 멈춘 선물이 환율보다 크게 움직였으면 환율을 앞세우지 않는다(제목 맨 앞은 가장 큰 움직임이어야 한다).
    const staleFuturesRow = snapshot.futures?.find(
        row =>
            row.symbol === KR_KOSPI200_FUTURES_SYMBOL &&
            isPreviousCloseFutures(row)
    );
    const staleFuturesMove = Math.abs(staleFuturesRow?.changePct ?? 0);
    const fxRow = snapshot.fx?.find(row => row.symbol === KR_USDKRW_SYMBOL);
    const fxIsClearStory =
        fxRow !== undefined &&
        Math.abs(fxRow.changePct) >= KR_FX_LEAD_MIN_PCT &&
        Math.abs(fxRow.changePct) >= staleFuturesMove;
    const krFigure = ((): string | null => {
        if (futuresRow !== undefined)
            return change(t('futuresKospi200'), futuresRow);
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — `fxIsClearStory`가 참이면 `fxRow`는 이미 있다. `fxRow !== undefined`는 타입을 좁히려는 검사다
        if (fxRow !== undefined && fxIsClearStory)
            return change(t('fxUsdKrw'), fxRow);
        return null;
    })();

    if (krFigure !== null) {
        const spx = findUs('GSPC');
        return spx === undefined
            ? t('krPreopenLeadOnly', { date, kr: krFigure })
            : t('krPreopenLead', {
                  date,
                  kr: krFigure,
                  us: change(t('indexSpx'), spx),
              });
    }

    const titleIndices = [
        { symbol: 'GSPC', name: t('indexSpx') },
        { symbol: 'IXIC', name: t('indexNdx') },
    ];
    const parts = titleIndices.flatMap(({ symbol, name }) => {
        const row = findUs(symbol);
        return row === undefined ? [] : [change(name, row)];
    });
    const [first, second] = parts;
    // 간밤 미국 지수도 없으면 한국 지표라도 앞세운다(날짜만 남기는 것보다 낫다). 전 거래일 종가에 멈춘 선물이 환율 이상으로 움직였으면
    // 그 움직임이 그날의 이야기다. "전 거래일"을 이름에 붙여 지금 거래 중인 값처럼 읽히지 않게 한다. 환율이 더 크게 움직였으면 환율이다.
    if (
        first === undefined &&
        staleFuturesRow !== undefined &&
        (fxRow === undefined ||
            Math.abs(staleFuturesRow.changePct) >= Math.abs(fxRow.changePct))
    )
        return t('krPreopenLeadOnly', {
            date,
            kr: change(t('futuresKospi200Previous'), staleFuturesRow),
        });
    if (first === undefined && fxRow !== undefined)
        return t('krPreopenLeadOnly', {
            date,
            kr: change(t('fxUsdKrw'), fxRow),
        });
    if (first === undefined) return t('krPreopen', { date });
    if (second === undefined)
        return t('krPreopenWithOne', { date, index: first });
    return t('krPreopenWithTwo', { date, first, second });
}
