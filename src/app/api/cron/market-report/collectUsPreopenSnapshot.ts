import { REGULAR_CLOSE_MINUTE } from '@y0ngha/siglens-core';
import { etDateOf } from '@/entities/economy/lib/calendarWindow';
import type { EconomicCalendarEventWithAnalysis } from '@/entities/economy/model';
import { US_FIXED_SPEAKERS } from '@/entities/market-article/lib/remarkSpeakers';
import type {
    QuoteRow,
    SnapshotPreviousClose,
    UsPreopenSnapshotV1,
} from '@/entities/market-article/model';
import { EARNINGS_TIMING_LOOKUP_LIMIT } from '@/entities/market-calendar/lib/selectNotable';
import type {
    EarningsOutcome,
    EarningsOutcomeRequest,
    NextSessionCalendar,
} from '@/entities/market-calendar/model';
import type { ExpectationsDisplay } from '@/entities/market-expectations/lib/displayModel';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import type { MarketNewsRow } from '@/entities/market-news/model';
import {
    etDayWallMs,
    isoDateOfEtDay,
    previousTradingEtDay,
    previousTradingIsoDate,
} from '@/shared/api/market/usSessionClock';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { roundTo2Decimals } from '@/shared/lib/roundTo2Decimals';
import { buildSnapshotActiveIssues } from './buildSnapshotActiveIssues';
import { buildSnapshotExpectations } from './buildSnapshotExpectations';
import { buildSnapshotRemarks } from './buildSnapshotRemarks';
import {
    NOTABLE_IMPACTS,
    etDayOf,
    labelIf,
    optional,
    parseEventMs,
    toCalendarRow,
    toSources,
} from './collectUsCloseSnapshot';
import { keepsDayChange, type ReadPreviousClose } from './confirmDayChange';
import { usOptionExpiryField } from './optionExpiry';

/**
 * 장 시작 전 글이 싣는 지수 선물. 순서가 표 순서다. `macro_snapshots`에는 `ES=F`·`NQ=F`만 있고 `YM=F`·`RTY=F`가 없어,
 * 네 개를 같은 출처(야후 `chart()` 시세, 전 거래일 정산가 대비)로 읽는다. 선물은 10분 지연 시세다.
 *
 * `nameKo`는 표 이름이자 글 생성 모델 입력의 라벨(`toMarketPreopenInput`)이다 — 둘이 갈라지면 모델이 표에 없는 이름을 쓴다.
 * 이 파일의 한국어는 저장 데이터이지 화면 문구가 아니다(`macroAssets.ts`와 같은 자리).
 */
export const PREOPEN_FUTURES = [
    { symbol: 'ES=F', nameKo: 'S&P 500 선물', missingKey: 'futuresSpx' },
    { symbol: 'NQ=F', nameKo: '나스닥 100 선물', missingKey: 'futuresNdx' },
    { symbol: 'YM=F', nameKo: '다우 선물', missingKey: 'futuresDow' },
    { symbol: 'RTY=F', nameKo: '러셀 2000 선물', missingKey: 'futuresRut' },
] as const;

/**
 * 이보다 오래된 선물 시세는 "지금 선물이 이렇게 거래된다"가 아니다. CME 선물은 하루 한 시간만 쉬므로 몇 시간 전 시각은
 * 데이터 문제(휴장·공급자 지연)다. 시각을 모르는(`null`) 시세는 거르지 않는다.
 */
export const FUTURES_MAX_AGE_MS = 3 * MS_PER_HOUR;

/**
 * 프리마켓 시세를 하나도 못 읽었을 때 `missing`에 적는 이름. 시세는 읽었는데 기준을 넘은 종목이 없으면 적지 않는다(읽은 결과가
 * "특징 종목 없음"이다). 이름이 `missing`에 있으면 글이 프리마켓을 "없다"고 쓰지 않는다.
 */
const PREMARKET_MISSING = 'premarket';

/**
 * 프리마켓 특징 종목 후보 — 시가총액이 큰 종목. 심볼마다 시세 조회가 한 번 나가므로 짧게 둔다. 그날 장 시작 전 실적을 내는
 * 종목(`NotableEarning`)은 이 목록과 별개로 후보에 더한다. `nameKo`는 표 이름이자 글 생성 모델 입력의 라벨이다(`FUTURES`와
 * 같은 이유로 저장 데이터다).
 */
export const PREMARKET_CANDIDATES = [
    { symbol: 'AAPL', nameKo: '애플' },
    { symbol: 'MSFT', nameKo: '마이크로소프트' },
    { symbol: 'NVDA', nameKo: '엔비디아' },
    { symbol: 'GOOGL', nameKo: '알파벳' },
    { symbol: 'AMZN', nameKo: '아마존' },
    { symbol: 'META', nameKo: '메타' },
    { symbol: 'TSLA', nameKo: '테슬라' },
    { symbol: 'AVGO', nameKo: '브로드컴' },
    { symbol: 'AMD', nameKo: 'AMD' },
    { symbol: 'NFLX', nameKo: '넷플릭스' },
    { symbol: 'ORCL', nameKo: '오라클' },
    { symbol: 'PLTR', nameKo: '팔란티어' },
    { symbol: 'JPM', nameKo: 'JP모건' },
    { symbol: 'V', nameKo: '비자' },
    { symbol: 'LLY', nameKo: '일라이릴리' },
    { symbol: 'WMT', nameKo: '월마트' },
    { symbol: 'XOM', nameKo: '엑슨모빌' },
    { symbol: 'UNH', nameKo: '유나이티드헬스' },
    { symbol: 'COST', nameKo: '코스트코' },
    { symbol: 'CRM', nameKo: '세일즈포스' },
] as const;

/** 프리마켓 등락(직전 정규장 종가 대비)이 이 크기(%) 이상이면 특징 종목이다. 대형주는 프리마켓에서 이만큼 움직이면 소식이 있다. */
export const PREMARKET_MOVER_MIN_PCT = 2;

/** 글과 모델 입력에 싣는 특징 종목 수 상한. 큰 움직임 순이다. */
export const PREMARKET_MOVER_LIMIT = 5;

/**
 * 프리마켓 체결 하나. 등락률은 직전 정규장 종가 대비(%). 이 모양은 `loadPremarketQuotes`(`PremarketQuote`)의 반환과 같고,
 * 여기서 한 번만 선언한다: 표시 전용 가드(`extendedHoursDisplayOnly`)가 확장 시세 entity를 import할 수 있는 파일을 `createDeps.ts`
 * 하나로 묶어 두어 이 파일은 그 타입을 가져오지 않는다. `createDeps.ts`가 `loadPremarketQuotes`를 이 의존성에 꽂을 때 타입
 * 검사가 두 모양이 어긋나는 것을 잡는다.
 */
export interface PremarketQuoteRead {
    price: number;
    changePct: number;
    /** 체결 시각 ISO. */
    tradedAt: string;
}

/**
 * 프리마켓 체결이 이보다 오래됐으면 "지금 프리마켓에서 움직인다"가 아니다. 프리마켓은 04:00 ET에 열리는데, 거래가 뜸한 종목의
 * 마지막 체결은 전날 애프터마켓 것일 수 있다. 글은 장 시작 직전(약 한 시간 전)에 만들어지므로 90분이면 그 세션의 체결만 남는다.
 */
export const PREMARKET_MAX_AGE_MS = 90 * MS_PER_MINUTE;

export interface FuturesQuote {
    price: number;
    /** 전 거래일 정산가 대비 등락률(%). 모르면 `null`. */
    changePct: number | null;
    /** 시세 시각 ISO. 모르면 `null`. */
    timeIso: string | null;
}

/** 이 크론이 읽는 값의 출처. 실제 구현은 `createDeps.ts`, 테스트는 가짜를 넣는다. */
export interface PreopenCollectDeps {
    /** 일반 뉴스를 먼저 적재한다. 실패해도 수집은 이어진다. */
    ingestGeneralNews(): Promise<unknown>;
    /** 선물 시세. 못 읽은 심볼은 `null`이다(던지지 않는다). */
    getFuturesQuotes(
        symbols: readonly string[],
        now: Date
    ): Promise<Map<string, FuturesQuote | null>>;
    /** 선물의 당일 등락률을 검산할 직전 일봉. 던지지 않는다. */
    readPreviousClose: ReadPreviousClose;
    /**
     * 프리마켓 체결 시세. 못 읽은 심볼은 `null`이다(던지지 않는다). 프리마켓이 아니면 전부 `null`이라 글에는 특징 종목이 없다.
     */
    getPremarketQuotes(
        symbols: readonly string[],
        now: Date
    ): Promise<Map<string, PremarketQuoteRead | null>>;
    getCalendar(anchorEt: string): Promise<EconomicCalendarEventWithAnalysis[]>;
    resolveEventLabels(
        events: readonly EconomicCalendarEventWithAnalysis[]
    ): Promise<Record<string, string>>;
    /** 오늘(ET 날짜)의 주요 실적·배당락. 다음 거래일 일정과 같은 조회다. */
    loadScheduleCalendar(date: string): Promise<NextSessionCalendar>;
    listGeneralNews(): Promise<MarketNewsRow[]>;
    /**
     * 한국어 네이버 뉴스(`__NEWS_KR__`). 발언 요지 후보에만 더한다 — 미국 연준 의장·대통령 발언도 한국 매체 기사로 나온다. 글의
     * 기사 목록(`news`)과 `missing`에는 영향이 없다. 없으면 일반 뉴스만 본다.
     */
    listKrNews?(): Promise<MarketNewsRow[]>;
    /**
     * 연준 이사회 공식 연설·증언(연준 RSS)을 기사 행 꼴로 바꾼 것. 발언 요지 후보에만 더한다 — 기사가 아직 안 다룬 연설도
     * 공식 출처로 잡힌다. 글의 기사 목록과 `missing`에는 영향이 없다. 없으면 기사만 본다.
     */
    listFedRemarks?(): Promise<MarketNewsRow[]>;
    readExpectations(now: Date): Promise<ExpectationsDisplay>;
    /** 지금 활성인 공개 이슈. 꺼져 있으면 빈 배열이다(`MARKET_ISSUES_ENABLED`는 호출부가 본다). */
    readActiveIssues(now: Date): Promise<MarketIssueRecord[]>;
    /**
     * `sessionDate` 이전 마지막 **발행된** 장 마감 글의 제목·경로. 없으면 `null`. 그 글이 곧바로 앞선 거래일의 글인지는
     * 수집이 확인한다(며칠 전 글을 "전 거래일"이라고 부르지 않는다).
     */
    findPreviousClose(
        sessionDate: string
    ): Promise<SnapshotPreviousClose | null>;
    /**
     * 직전에 발표된 주요 기업 실적(전 거래일 발표분과 오늘 이미 나온 것)과 프리마켓 반응. 읽기 실패는 던져도 된다 — 글을
     * 막지 않고 `missing`의 `overnightEarnings`로 적는다. 없으면(생략) 싣지 않는다.
     */
    readEarningsOutcomes?(
        request: EarningsOutcomeRequest
    ): Promise<EarningsOutcome[]>;
}

export interface PreopenCollectInput {
    /** 곧 열리는 세션의 ET 날짜 `YYYY-MM-DD`. */
    sessionDate: string;
    earlyClose: boolean;
    now: Date;
}

/** 시세가 지금 거래되는 값인가: 가격이 있고, 전일 대비를 알고, 시각이 너무 낡지 않았다. */
function isUsableFuture(
    quote: FuturesQuote | null,
    nowMs: number
): quote is FuturesQuote & { changePct: number } {
    if (quote === null || !(quote.price > 0)) return false;
    if (quote.changePct === null || !Number.isFinite(quote.changePct))
        return false;
    if (quote.timeIso === null) return true;
    const ageMs = nowMs - Date.parse(quote.timeIso);
    // 읽을 수 없는 시각(NaN)은 거른다. 미래 시각(시계 어긋남)은 신선한 것으로 본다.
    return !Number.isNaN(ageMs) && ageMs <= FUTURES_MAX_AGE_MS;
}

function toFuturesRows(
    quotes: ReadonlyMap<string, FuturesQuote | null>,
    nowMs: number
): { rows: QuoteRow[]; missing: string[] } {
    const built = PREOPEN_FUTURES.map(future => {
        const quote = quotes.get(future.symbol) ?? null;
        if (!isUsableFuture(quote, nowMs)) return { future, row: null };
        const row: QuoteRow = {
            symbol: future.symbol,
            nameKo: future.nameKo,
            price: roundTo2Decimals(quote.price),
            changePct: roundTo2Decimals(quote.changePct),
            asOf: quote.timeIso,
        };
        return { future, row };
    });
    return {
        rows: built.flatMap(({ row }) => (row === null ? [] : [row])),
        missing: built.flatMap(({ future, row }) =>
            row === null ? [future.missingKey] : []
        ),
    };
}

/** 당일 등락률이 일봉과 어긋나는 선물을 `null`로 바꾼다(그 줄은 `missing`에 오른다). */
async function dropMismatchedFutures(
    quotes: ReadonlyMap<string, FuturesQuote | null>,
    sessionDate: string,
    read: ReadPreviousClose
): Promise<Map<string, FuturesQuote | null>> {
    const previousTradingDate = previousTradingIsoDate(sessionDate);
    const checked = await Promise.all(
        [...quotes].map(async ([symbol, quote]) => {
            const keep =
                quote === null ||
                quote.changePct === null ||
                !(quote.price > 0) ||
                (await keepsDayChange(
                    { symbol, quote, sessionDate, previousTradingDate },
                    read
                ));
            return [symbol, keep ? quote : null] as const;
        })
    );
    return new Map(checked);
}

/** 체결 시각이 읽히고 `PREMARKET_MAX_AGE_MS` 안이다. 미래 시각(시계 어긋남)은 신선한 것으로 본다. */
function isFreshPremarketTrade(tradedAt: string, nowMs: number): boolean {
    const ageMs = nowMs - Date.parse(tradedAt);
    return !Number.isNaN(ageMs) && ageMs <= PREMARKET_MAX_AGE_MS;
}

/**
 * 후보 중 프리마켓에서 크게 움직인 종목을 큰 순서로 고른다. 후보는 고정 대형주 목록에 그날 장 시작 전 실적 종목을 더한 것이고,
 * 같은 심볼은 한 번만 센다(실적 쪽 한국어 이름이 아니라 목록의 이름을 먼저 쓴다).
 * 체결이 `PREMARKET_MAX_AGE_MS`보다 오래됐으면 특징 종목에서 뺀다(낡은 체결을 "지금 움직임"으로 싣지 않는다). `read`는 시세를
 * 하나라도 읽었는가(없으면 호출부가 `premarket`을 `missing`에 적는다): 낡은 체결은 읽긴 읽은 것이라 `read`를 막지 않는다.
 */
function selectPremarketMovers(
    candidates: readonly { symbol: string; nameKo: string }[],
    quotes: ReadonlyMap<string, PremarketQuoteRead | null>,
    nowMs: number
): { movers: QuoteRow[]; read: boolean } {
    const usable = candidates.flatMap(candidate => {
        const quote = quotes.get(candidate.symbol) ?? null;
        return quote !== null &&
            quote.price > 0 &&
            Number.isFinite(quote.changePct)
            ? [{ candidate, quote }]
            : [];
    });
    const movers = usable
        .filter(({ quote }) => isFreshPremarketTrade(quote.tradedAt, nowMs))
        .filter(
            ({ quote }) => Math.abs(quote.changePct) >= PREMARKET_MOVER_MIN_PCT
        )
        .toSorted(
            (a, b) => Math.abs(b.quote.changePct) - Math.abs(a.quote.changePct)
        )
        .slice(0, PREMARKET_MOVER_LIMIT)
        .map(({ candidate, quote }): QuoteRow => ({
            symbol: candidate.symbol,
            nameKo: candidate.nameKo,
            price: roundTo2Decimals(quote.price),
            changePct: roundTo2Decimals(quote.changePct),
            asOf: quote.tradedAt,
        }));
    return { movers, read: usable.length > 0 };
}

/**
 * 장 시작 전 실적을 알 수 없는 경우: `bmo`로 확정된 행이 하나도 없는데, 시점을 조회한 앞쪽 행(`EARNINGS_TIMING_LOOKUP_LIMIT`개)
 * 가운데 시점을 모르는 행이 있다. 조회 한도 밖 행의 `null`은 조회하지 않아서 생긴 값이라 "빠졌다"로 보지 않는다 — 운영 일정은
 * 거의 늘 한도를 넘어, 그걸 세면 `earnings`가 매번 `missing`에 오른다.
 */
function isBmoUndetermined(earnings: NextSessionCalendar['earnings']): boolean {
    const rows = earnings ?? [];
    if (rows.some(item => item.timing === 'bmo')) return false;
    return rows
        .slice(0, EARNINGS_TIMING_LOOKUP_LIMIT)
        .some(item => item.timing === null);
}

/**
 * 미국 장 시작 전 표 스냅샷을 모은다 — 글의 **유일한 숫자 출처**다(장 마감 글과 같은 규칙).
 *
 * 선물이 하나도 없으면 던진다(SERVER.md#SA-18: 빈 결과는 "자료 없음"이 아니라 실패). 던지면 호출부가 행을 남기지 않고 다음
 * tick이 다시 시도한다. 나머지(캘린더, 뉴스, 시장 기대, 전 거래일 글)는 못 받아도 글을 막지 않고 `missing`에 이름을 적는다.
 * 프리마켓 시세(`getPremarketQuotes`)를 하나도 못 읽었으면 `premarket`이 `missing`에 들어가고, 읽었으면 큰 움직임
 * 순으로 최대 `PREMARKET_MOVER_LIMIT`개를 `premarketMovers`에 싣는다(기준을 넘은 종목이 없으면 필드가 없다). 체결이
 * `PREMARKET_MAX_AGE_MS`보다 오래된 종목은 뺀다.
 *
 * **FMP 호출 예산**: 한 번 실행에 시세를 읽는 심볼은 `PREMARKET_CANDIDATES`(20개)에 그날 장 시작 전(`bmo`) 실적 종목을 더한 수다.
 * 심볼마다 `aftermarket-trade`와 `/quote`가 각 한 번 나가므로(60초 캐시 적중이면 0, 동시 4개 제한) 최악이면 심볼 수의 두 배다.
 * 크론이 하루 한 번 부르고, 실적 종목 수가 늘면 그만큼 는다.
 *
 * 오늘 일정의 경제지표는 중요도 Medium·High이고 ET 날짜가 세션 날짜인 것이다(아직 발표 전이라 `actual`이 없을 수 있다). 실적은
 * 장 시작 전(`bmo`) 실적이 하나도 확정되지 않았는데 조회한 앞쪽 행에 시점을 모르는 종목이 있으면 `missing`에 `earnings`를 적는다
 * (`isBmoUndetermined`).
 */
export async function collectUsPreopenSnapshot(
    input: PreopenCollectInput,
    deps: PreopenCollectDeps
): Promise<UsPreopenSnapshotV1> {
    await deps.ingestGeneralNews().catch((error: unknown) => {
        console.error(
            '[market-report] preopen news ingest failed:',
            redactDbErrorForLog(error)
        );
    });

    const [
        futuresQuotes,
        calendarResult,
        scheduleResult,
        newsResult,
        expectationsResult,
        previousCloseResult,
        activeIssuesResult,
        earningsResult,
        krNewsResult,
        fedRemarksResult,
    ] = await Promise.all([
        deps.getFuturesQuotes(
            PREOPEN_FUTURES.map(future => future.symbol),
            input.now
        ),
        optional<EconomicCalendarEventWithAnalysis[]>('economic', [], () =>
            deps.getCalendar(input.sessionDate)
        ),
        deps
            .loadScheduleCalendar(input.sessionDate)
            .catch((error: unknown): NextSessionCalendar => {
                console.error(
                    '[market-report] preopen schedule unavailable:',
                    redactDbErrorForLog(error)
                );
                return {
                    date: input.sessionDate,
                    earnings: null,
                    exDividends: null,
                };
            }),
        optional<MarketNewsRow[]>('news', [], () => deps.listGeneralNews()),
        optional<ExpectationsDisplay | null>('expectations', null, () =>
            deps.readExpectations(input.now)
        ),
        optional<SnapshotPreviousClose | null>('previousClose', null, () =>
            deps.findPreviousClose(input.sessionDate)
        ),
        optional<MarketIssueRecord[]>('activeIssues', [], () =>
            deps.readActiveIssues(input.now)
        ),
        optional<EarningsOutcome[]>('overnightEarnings', [], async () => {
            const prior = previousTradingEtDay(etDayOf(input.sessionDate));
            if (deps.readEarningsOutcomes === undefined || prior === null)
                return [];
            return deps.readEarningsOutcomes({
                // 전 거래일에 낸 실적(장후이거나 장중)과 오늘 이미 낸 실적(장전). 실제치가 있는 종목만이고 시점은 묻지 않는다.
                slices: [
                    { date: isoDateOfEtDay(prior) },
                    { date: input.sessionDate },
                ],
                mode: 'preopen',
                now: input.now,
            });
        }),
        optional<MarketNewsRow[]>('krNews', [], async () =>
            deps.listKrNews === undefined ? [] : deps.listKrNews()
        ),
        optional<MarketNewsRow[]>('fedRemarks', [], async () =>
            deps.listFedRemarks === undefined ? [] : deps.listFedRemarks()
        ),
    ]);
    const activeIssues = buildSnapshotActiveIssues(activeIssuesResult.value);
    const etDay = etDayOf(input.sessionDate);
    const previousDay = previousTradingEtDay(etDay);
    // 마감 글이 전 거래일 것이 아니면(그날 글이 실패했다) 한 줄 요약을 싣지 않는다. 선택 재료라 `missing`에 적지 않는다.
    const found = previousCloseResult.value;
    const previousClose =
        found !== null &&
        previousDay !== null &&
        found.sessionDate === isoDateOfEtDay(previousDay)
            ? found
            : null;

    const futures = toFuturesRows(
        await dropMismatchedFutures(
            futuresQuotes,
            input.sessionDate,
            deps.readPreviousClose
        ),
        input.now.getTime()
    );
    if (futures.rows.length === 0)
        throw new Error('[market-report] index futures quotes unavailable');

    const todayRaw = calendarResult.value.filter(
        event =>
            NOTABLE_IMPACTS.has(event.impact) &&
            etDateOf(new Date(parseEventMs(event.date))) === input.sessionDate
    );
    const labels = await deps
        .resolveEventLabels(todayRaw)
        .catch((error: unknown): Record<string, string> => {
            console.error(
                '[market-report] preopen event labels unavailable:',
                redactDbErrorForLog(error)
            );
            return {};
        });

    const earnings = scheduleResult.earnings ?? [];
    const candidates = [
        ...PREMARKET_CANDIDATES,
        ...earnings
            .filter(item => item.timing === 'bmo')
            .map(item => ({ symbol: item.symbol, nameKo: item.nameKo })),
    ].filter(
        (candidate, index, all) =>
            all.findIndex(other => other.symbol === candidate.symbol) === index
    );
    const premarketResult = await optional<
        Map<string, PremarketQuoteRead | null>
    >('premarket', new Map(), () =>
        deps.getPremarketQuotes(
            candidates.map(candidate => candidate.symbol),
            input.now
        )
    );
    const premarket = selectPremarketMovers(
        candidates,
        premarketResult.value,
        input.now.getTime()
    );
    const expectations =
        expectationsResult.value === null
            ? null
            : buildSnapshotExpectations(expectationsResult.value, input.now);

    // 마감 뒤부터 지금까지의 기사만 원인의 근거가 된다. 전 거래일을 못 찾으면 하루 전으로 본다.
    const sinceMs =
        previousDay === null
            ? input.now.getTime() - MS_PER_DAY
            : etDayWallMs(previousDay, REGULAR_CLOSE_MINUTE);
    const newsSources = toSources(
        newsResult.value,
        sinceMs,
        input.now.getTime()
    );
    // 밤사이 발언 요지: 전 거래일 마감 뒤부터 지금까지. 일정은 전 거래일과 오늘의 연설 이벤트다.
    const remarkDates = new Set([
        input.sessionDate,
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — `previousDay`가 `null`이면 `isoDateOfEtDay(null)`은 1970년 날짜라 어떤 일정 날짜와도 겹치지 않아 집합에 들어가도 같은 일정만 남는다(이 분기는 타입 좁히기용이다)
        ...(previousDay === null ? [] : [isoDateOfEtDay(previousDay)]),
    ]);
    const { sources, remarks } = buildSnapshotRemarks({
        fixedSpeakers: US_FIXED_SPEAKERS,
        calendar: calendarResult.value.filter(event =>
            remarkDates.has(etDateOf(new Date(parseEventMs(event.date))))
        ),
        rows: [
            ...newsResult.value,
            ...krNewsResult.value,
            ...fedRemarksResult.value,
        ],
        window: { sinceMs, untilMs: input.now.getTime() },
        sources: newsSources,
    });
    const overnightEarnings = earningsResult.value;

    const missing = [
        ...new Set([
            ...labelIf(!premarket.read, PREMARKET_MISSING),
            ...futures.missing,
            ...calendarResult.missing,
            ...newsResult.missing,
            ...expectationsResult.missing,
            ...labelIf(expectations === null, 'expectations'),
            ...labelIf(calendarResult.value.length === 0, 'economic'),
            ...labelIf(
                scheduleResult.earnings === null || isBmoUndetermined(earnings),
                'earnings'
            ),
            ...labelIf(scheduleResult.exDividends === null, 'exDividends'),
            ...labelIf(newsSources.length === 0, 'news'),
            ...earningsResult.missing,
        ]),
    ].toSorted();

    return {
        schemaVersion: 1,
        market: 'us',
        kind: 'preopen',
        sessionDate: input.sessionDate,
        earlyClose: input.earlyClose,
        collectedAt: input.now.toISOString(),
        futures: futures.rows,
        today: {
            date: input.sessionDate,
            economic: todayRaw.map(event => toCalendarRow(event, labels)),
            earnings,
            exDividends: scheduleResult.exDividends ?? [],
            ...usOptionExpiryField(input.sessionDate),
        },
        previousClose,
        expectations,
        news: sources,
        ...(activeIssues.length === 0 ? {} : { activeIssues }),
        ...(premarket.movers.length === 0
            ? {}
            : { premarketMovers: premarket.movers }),
        ...(overnightEarnings.length === 0 ? {} : { overnightEarnings }),
        ...(remarks.length === 0 ? {} : { remarks }),
        missing,
    };
}
