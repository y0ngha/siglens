import { REGULAR_CLOSE_MINUTE } from '@y0ngha/siglens-core';
import { etDateOf } from '@/entities/economy/lib/calendarWindow';
import type { EconomicCalendarEventWithAnalysis } from '@/entities/economy/model';
import type {
    QuoteRow,
    SnapshotPreviousClose,
    UsPreopenSnapshotV1,
} from '@/entities/market-article/model';
import { EARNINGS_TIMING_LOOKUP_LIMIT } from '@/entities/market-calendar/lib/selectNotable';
import type { NextSessionCalendar } from '@/entities/market-calendar/model';
import type { ExpectationsDisplay } from '@/entities/market-expectations/lib/displayModel';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import type { MarketNewsRow } from '@/entities/market-news/model';
import {
    etDayWallMs,
    isoDateOfEtDay,
    previousTradingEtDay,
} from '@/shared/api/market/usSessionClock';
import { MS_PER_DAY, MS_PER_HOUR } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { roundTo2Decimals } from '@/shared/lib/roundTo2Decimals';
import { buildSnapshotActiveIssues } from './buildSnapshotActiveIssues';
import { buildSnapshotExpectations } from './buildSnapshotExpectations';
import {
    NOTABLE_IMPACTS,
    etDayOf,
    labelIf,
    optional,
    parseEventMs,
    toCalendarRow,
    toSources,
} from './collectUsCloseSnapshot';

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

/** 못 싣는 항목: 프리마켓 시세 출처가 아직 없다. 늘 `missing`에 있어 글이 프리마켓을 "없다"고 쓰지 않는다. */
const PREMARKET_MISSING = 'premarket';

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
    getCalendar(anchorEt: string): Promise<EconomicCalendarEventWithAnalysis[]>;
    resolveEventLabels(
        events: readonly EconomicCalendarEventWithAnalysis[]
    ): Promise<Record<string, string>>;
    /** 오늘(ET 날짜)의 주요 실적·배당락. 다음 거래일 일정과 같은 조회다. */
    loadScheduleCalendar(date: string): Promise<NextSessionCalendar>;
    listGeneralNews(): Promise<MarketNewsRow[]>;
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
 * 프리마켓 시세 출처가 아직 없어 `premarket`은 늘 `missing`이다.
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

    const futures = toFuturesRows(futuresQuotes, input.now.getTime());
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
    const expectations =
        expectationsResult.value === null
            ? null
            : buildSnapshotExpectations(expectationsResult.value, input.now);

    // 마감 뒤부터 지금까지의 기사만 원인의 근거가 된다. 전 거래일을 못 찾으면 하루 전으로 본다.
    const sinceMs =
        previousDay === null
            ? input.now.getTime() - MS_PER_DAY
            : etDayWallMs(previousDay, REGULAR_CLOSE_MINUTE);
    const sources = toSources(newsResult.value, sinceMs, input.now.getTime());

    const missing = [
        ...new Set([
            PREMARKET_MISSING,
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
            ...labelIf(sources.length === 0, 'news'),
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
        },
        previousClose,
        expectations,
        news: sources,
        ...(activeIssues.length === 0 ? {} : { activeIssues }),
        missing,
    };
}
