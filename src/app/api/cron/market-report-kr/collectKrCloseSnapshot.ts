import type {
    MarketSummaryData,
    NewsAnalysisResponse,
} from '@y0ngha/siglens-core';
import type { EconomicCalendarEventWithAnalysis } from '@/entities/economy/model';
import type { KrProvisionalEarningsWindow } from '@/entities/kr-earnings/api/loadKrProvisionalEarnings';
import type { KrProvisionalEarning } from '@/entities/kr-earnings/model';
import { KR_FIXED_SPEAKERS } from '@/entities/market-article/lib/remarkSpeakers';
import type {
    CalendarRow,
    KrCloseSnapshotV1,
    KrInvestorFlowRow,
    QuoteRow,
    SnapshotKrTreasury,
    SnapshotUsOvernight,
} from '@/entities/market-article/model';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import type { MarketNewsRow } from '@/entities/market-news/model';
import type { KrOfficialIndexCloses } from '@/entities/market-summary/api/krOfficialIndexCloses';
import type { LatestMarketBriefing } from '@/entities/market-summary/api/latestMarketBriefing';
import { krOfficialCloseOf } from '@/entities/market-summary/lib/krOfficialIndex';
import type {
    NaverIndexInvestorFlow,
    NaverKospi200Futures,
} from '@/shared/api/naver/naverIndexMarket';
import {
    MS_PER_HOUR,
    MS_PER_MINUTE,
    MS_PER_SECOND,
} from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { kstDateKey } from '@/shared/lib/etTimeUtils';
import { buildSnapshotActiveIssues } from '../market-report/buildSnapshotActiveIssues';
import { buildSnapshotRemarks } from '../market-report/buildSnapshotRemarks';
import {
    NOTABLE_IMPACTS,
    labelIf,
    optional,
    parseEventMs,
    toCalendarRow,
    toQuoteRows,
    toSources,
} from '../market-report/collectUsCloseSnapshot';
import { toCloseFxRows, type ReadFxAtKrClose } from './krFxChange';
import {
    isQuotedOnKstDate,
    toCloseFuturesRows,
    toInvestorFlowRows,
} from './krMarketExtras';
import {
    krOptionExpiryField,
    nextKrTradingDate,
    previousKrTradingDate,
} from './krTradingDays';

/** 한국 지수 표에 싣는 심볼(대시보드 `KR_MARKET_INDICES`의 `symbol`). 환율 `USDKRW`는 따로 `fx`로 간다. */
export const KR_ARTICLE_INDEX_SYMBOLS: ReadonlySet<string> = new Set([
    'KS11',
    'KQ11',
]);

/** 환율 행의 심볼과 글에서 부르는 이름. 대시보드의 `원/달러 환율`은 화면용이라 글에서는 `원/달러`다(미국 글의 자산 표와 같다). */
export const KR_FX_SYMBOL = 'USDKRW';
export const KR_FX_NAME = '원/달러';

/** 한국 장 마감 후 글이 쓰는 시각 상수: 전 거래일 마감(15:30 KST). 뉴스 창의 시작이다. */
const KRX_CLOSE_MS_OFFSET = 15 * MS_PER_HOUR + 30 * MS_PER_MINUTE;

/**
 * 시세 요약과 행마다의 시세 시각. `quotedAtSec`의 키는 요약 행의 `symbol`(지수는 `KS11`, 섹터는 ETF 심볼)이고 값은 공급자가
 * 알려 준 시세 시각(unix 초)이다. 공급자가 시각을 주지 않았으면 키가 없다 — 그 행은 낡은 것으로 본다.
 */
export interface KrQuotedSummary {
    summary: MarketSummaryData;
    quotedAtSec: Readonly<Record<string, number | undefined>>;
}

/** 이 크론이 읽는 값의 출처. 실제 구현은 `createDeps.ts`, 테스트는 가짜를 넣는다. */
export interface KrCloseCollectDeps {
    /** 한국 시장 뉴스(네이버)를 먼저 적재한다. 실패해도 수집은 이어진다. */
    ingestKrNews(): Promise<unknown>;
    /** 장 마감 시각의 원/달러. 이 세션과 직전 세션 것을 읽는다. */
    readFxAtKrClose: ReadFxAtKrClose;
    /** 코스피·코스닥·원/달러와 KODEX 섹터 ETF 시세(야후)와 시세 시각. 실패한 종목은 0으로 채워져 온다. */
    getMarketSummary(): Promise<KrQuotedSummary>;
    /** 코스피·코스닥의 지연 없는 지수 값(네이버 증권). 던지지 않는다 — 못 읽은 지수는 키가 없어 야후 값이 남는다. */
    getOfficialIndexCloses(): Promise<KrOfficialIndexCloses>;
    /** 코스피·코스닥 투자자별 순매수(네이버 증권, 억원). 실패는 던져도 된다 — 글을 막지 않고 `missing`에 적는다. */
    getInvestorFlows(sessionDate: string): Promise<NaverIndexInvestorFlow[]>;
    /** 코스피 200 선물 최근월물의 마지막 시세(네이버 증권). 실패는 던져도 된다. */
    getFutures(): Promise<NaverKospi200Futures>;
    /** 한국 경제 캘린더(앵커는 세션 날짜, 윈도는 앞뒤 14일). */
    getCalendar(anchor: string): Promise<EconomicCalendarEventWithAnalysis[]>;
    resolveEventLabels(
        events: readonly EconomicCalendarEventWithAnalysis[]
    ): Promise<Record<string, string>>;
    readBriefing(): Promise<LatestMarketBriefing | null>;
    readDigest(): Promise<NewsAnalysisResponse | null>;
    listKrNews(): Promise<MarketNewsRow[]>;
    /** 간밤 미국 장 맥락(직전 미국 마감 글에서). 읽기 실패는 던져도 된다 — 글을 막지 않고 `missing`에 적는다. */
    readUsOvernight(sessionDate: string): Promise<SnapshotUsOvernight | null>;
    /** 지금 활성인 한국 공개 이슈. 한국 이슈 단계가 꺼져 있으면 빈 배열이다(호출부가 `MARKET_ISSUES_KR_ENABLED`를 본다). */
    readActiveIssues(now: Date): Promise<MarketIssueRecord[]>;
    /**
     * 미국 일반 뉴스(연준·대통령 발언 기사가 여기 있다). 한국 글의 발언 요지가 한국 뉴스와 함께 후보로 본다. 읽기 실패는 던져도
     * 된다 — 미국 발언만 빠진다. 없으면(생략) 한국 뉴스만 본다.
     */
    listGlobalNews?(): Promise<MarketNewsRow[]>;
    /**
     * 창 안에 DART에 공시된 지수 종목의 잠정 실적(공정공시). 마감 글의 창은 그 세션 날짜 하루다. 읽기 실패는 던져도 된다 — 글을
     * 막지 않고 `missing`에 `todayEarnings`로 적는다. 없으면(생략) 실적 블록 없이 글을 쓴다.
     */
    loadProvisionalEarnings?(
        window: KrProvisionalEarningsWindow
    ): Promise<KrProvisionalEarning[]>;
    /**
     * 아시아 주요 지수(닛케이·대만·상하이·항셍) 중 그 세션 날짜(KST)에 체결된 시세 행(`toAsiaIndexRows`). 읽기 실패는 던져도
     * 된다 — 글을 막지 않고 `missing`에 `asiaIndices`로 적는다. 없으면(생략) 아시아 지수 없이 글을 쓴다.
     */
    getAsiaIndices?(sessionDate: string): Promise<QuoteRow[]>;
    /**
     * 국고채 3년·10년(ECOS). `ECOS_API_KEY`가 없으면 의존성을 넘기지 않는다 — 국고채가 빠질 뿐 `missing`에 적지 않는다(꺼진 기능이지
     * 실패가 아니다). 읽기 실패는 던져도 된다 — `missing`에 `krTreasury`로 적는다.
     */
    loadKrTreasury?(sessionDate: string): Promise<SnapshotKrTreasury>;
    /**
     * 마켓 페이지 대형주 중 그 세션 날짜(KST)에 체결된 시세 행(`articleStocks.ts`). 종목 하나의 실패는 그 행만 빠진다. 읽기 자체가
     * 던지면 글을 막지 않고 `missing`에 `stockMoves`로 적는다. 없으면(생략) 대형주 없이 쓴다.
     */
    getStockMoves?(sessionDate: string): Promise<QuoteRow[]>;
}

export interface KrCloseCollectInput {
    /** KST 세션 날짜 `YYYY-MM-DD`. */
    sessionDate: string;
    /** 이 세션 마감 시각(epoch ms). 마감 전 브리핑을 입력에서 빼는 기준이다. */
    closeAtMs: number;
    now: Date;
}

/** 환율 행은 글에서 `원/달러`로 부르고 표에는 `₩` 값이 그대로 실린다. */
function toFxRows(rows: readonly QuoteRow[]): QuoteRow[] {
    return rows
        .filter(row => row.symbol === KR_FX_SYMBOL)
        .map(row => ({ ...row, nameKo: KR_FX_NAME }));
}

/** KST 날짜가 `date`인 행만. 캘린더의 `date`는 UTC 벽시계 문자열이라 한국 날짜로 바꿔 본다. */
function onKstDate(
    events: readonly EconomicCalendarEventWithAnalysis[],
    date: string
): EconomicCalendarEventWithAnalysis[] {
    return events.filter(
        event => kstDateKey(new Date(parseEventMs(event.date))) === date
    );
}

/**
 * 지수 행의 야후 값(20분 지연)을 네이버의 공식 종가로 바꾼다. 확인하지 못했거나 어긋나면 야후 행을 둔다 — 차이는 0.02포인트
 * 안팎이고 글은 나가야 한다.
 */
function toOfficialIndexRow(
    row: QuoteRow,
    closes: KrOfficialIndexCloses,
    closeAtMs: number
): QuoteRow {
    const naver = closes.get(row.symbol);
    const result = krOfficialCloseOf({ provider: row, naver, closeAtMs });
    const detail = `${row.symbol} yahoo ${row.price} (${row.changePct}%) naver ${
        naver === undefined
            ? 'none'
            : `${naver.price} (${naver.changePct}%) at ${naver.tradedAt}`
    }`;
    switch (result.status) {
        case 'official':
            return {
                ...row,
                price: result.price,
                changePct: result.changePct,
                asOf: result.tradedAt,
            };
        case 'unconfirmed':
            console.warn(
                `[market-report-kr] official close not confirmed, keeping Yahoo: ${detail}`
            );
            return row;
        case 'mismatch':
            console.error(
                `[market-report-kr] official close mismatch, keeping Yahoo: ${detail}`
            );
            return row;
    }
}

/**
 * 한국 장 마감 표 스냅샷을 모은다 — 글의 **유일한 숫자 출처**다. 시세(지수·섹터)가 하나도 없으면 던진다(빈 결과는 "자료
 * 없음"이 아니라 실패, SERVER.md#SA-18). 나머지(환율, 간밤 미국 장, 캘린더, 뉴스, 브리핑)는 못 받아도 글을 막지 않는다 — 못
 * 받은 항목 이름을 `missing`에 적어 글이 그 부분을 "없다"고 거짓 서술하지 않게 한다. 던지면 호출부가 행을 남기지 않고 다음
 * tick이 다시 시도한다.
 *
 * 시세는 **그 세션 날짜(KST)에 체결된 것만** 싣는다: 공급자가 알려 준 시세 시각이 세션 날짜가 아니거나 시각을 모르는 행은 낡은
 * 것으로 보고 뺀다(전 거래일 값을 그날 값이라 싣는 것이 빈 칸보다 나쁘다). 뺀 행은 `missing`(`indices`·`sectors`)에 적고, 남은 지수나
 * 섹터가 하나도 없으면 던져 글을 만들지 않는다(다음 tick이 다시 본다). 그렇게 남은 코스피·코스닥 행은 지연 없는 네이버 값으로
 * 바꾼다(`toOfficialIndexRow`). 투자자별 순매수와 코스피 200 선물은 네이버 증권에서 읽고,
 * 날짜·시각이 세션과 맞는 것만 싣는다(야후 `^KS200`은 마지막 종가에서 멈춘 값이라 쓰지 않는다).
 */
export async function collectKrCloseSnapshot(
    input: KrCloseCollectInput,
    deps: KrCloseCollectDeps
): Promise<KrCloseSnapshotV1> {
    const nextDate = nextKrTradingDate(input.sessionDate);
    if (nextDate === null)
        throw new Error('[market-report-kr] no next trading day within range');

    await deps.ingestKrNews().catch((error: unknown) => {
        console.error(
            '[market-report-kr] news ingest failed:',
            redactDbErrorForLog(error)
        );
    });

    const [
        quoted,
        calendarResult,
        briefingResult,
        digestResult,
        newsResult,
        overnightResult,
        flowsResult,
        futuresResult,
        activeIssuesResult,
        globalNewsResult,
        earningsResult,
        asiaResult,
        krTreasuryResult,
        stockMovesResult,
        officialCloses,
    ] = await Promise.all([
        deps.getMarketSummary(),
        optional<EconomicCalendarEventWithAnalysis[]>('economic', [], () =>
            deps.getCalendar(input.sessionDate)
        ),
        optional<LatestMarketBriefing | null>('briefing', null, () =>
            deps.readBriefing()
        ),
        optional<NewsAnalysisResponse | null>('digest', null, () =>
            deps.readDigest()
        ),
        optional<MarketNewsRow[]>('news', [], () => deps.listKrNews()),
        optional<SnapshotUsOvernight | null>('usOvernight', null, () =>
            deps.readUsOvernight(input.sessionDate)
        ),
        optional<NaverIndexInvestorFlow[]>('investorFlows', [], () =>
            deps.getInvestorFlows(input.sessionDate)
        ),
        optional<NaverKospi200Futures | null>('futures', null, () =>
            deps.getFutures()
        ),
        optional<MarketIssueRecord[]>('activeIssues', [], () =>
            deps.readActiveIssues(input.now)
        ),
        optional<MarketNewsRow[]>('globalNews', [], async () =>
            // Stryker disable next-line ConditionalExpression: 결과가 같음 — `listGlobalNews`가 없을 때 호출하면 던지지만 `optional`이 빈 목록으로 받고 `globalNews`는 `missing`에 오르지 않는 선택 재료라 같은 스냅샷이 나온다
            deps.listGlobalNews === undefined ? [] : deps.listGlobalNews()
        ),
        optional<KrProvisionalEarning[]>('todayEarnings', [], async () =>
            deps.loadProvisionalEarnings === undefined
                ? []
                : deps.loadProvisionalEarnings({
                      beginDate: input.sessionDate,
                      endDate: input.sessionDate,
                  })
        ),
        optional<QuoteRow[]>('asiaIndices', [], async () =>
            deps.getAsiaIndices === undefined
                ? []
                : deps.getAsiaIndices(input.sessionDate)
        ),
        optional<SnapshotKrTreasury | null>('krTreasury', null, async () =>
            deps.loadKrTreasury === undefined
                ? null
                : deps.loadKrTreasury(input.sessionDate)
        ),
        optional<QuoteRow[]>('stockMoves', [], async () =>
            deps.getStockMoves === undefined
                ? []
                : deps.getStockMoves(input.sessionDate)
        ),
        deps.getOfficialIndexCloses(),
    ]);
    const asiaIndices = asiaResult.value;
    const stockMoves = stockMovesResult.value;
    const krTreasury = krTreasuryResult.value;
    const provisionalEarnings = earningsResult.value;
    const activeIssues = buildSnapshotActiveIssues(activeIssuesResult.value);

    const { summary, quotedAtSec } = quoted;
    const isCurrent = (row: QuoteRow): boolean =>
        isQuotedOnKstDate(quotedAtSec[row.symbol], input.sessionDate);
    const withQuoteTime = (row: QuoteRow): QuoteRow => {
        const at = quotedAtSec[row.symbol];
        return at === undefined
            ? row
            : { ...row, asOf: new Date(at * MS_PER_SECOND).toISOString() };
    };
    const quoteRows = toQuoteRows(summary.indices).map(withQuoteTime);
    const indices = quoteRows
        .filter(
            row => KR_ARTICLE_INDEX_SYMBOLS.has(row.symbol) && isCurrent(row)
        )
        .map(row => toOfficialIndexRow(row, officialCloses, input.closeAtMs));
    const fx = await toCloseFxRows(
        toFxRows(quoteRows),
        input.sessionDate,
        deps.readFxAtKrClose
    );
    const sectors = toQuoteRows(summary.sectors)
        .map(withQuoteTime)
        .filter(isCurrent);
    if (indices.length === 0 || sectors.length === 0)
        throw new Error(
            '[market-report-kr] index or sector quotes unavailable or not from this session'
        );

    const calendar = calendarResult.value;
    const notable = calendar.filter(event => NOTABLE_IMPACTS.has(event.impact));
    const releasedRaw = onKstDate(notable, input.sessionDate).filter(
        event => event.actual !== null
    );
    const nextRaw = onKstDate(notable, nextDate);
    const labels = await deps
        .resolveEventLabels([...releasedRaw, ...nextRaw])
        .catch((error: unknown): Record<string, string> => {
            console.error(
                '[market-report-kr] event labels unavailable:',
                redactDbErrorForLog(error)
            );
            return {};
        });

    const briefing = briefingResult.value;
    // 마감 전 브리핑은 그날 장을 설명하지 못한다: 마감 뒤에 만든 것만 쓴다(미국 글과 같은 규칙).
    const afterCloseBriefing =
        briefing !== null && Date.parse(briefing.generatedAt) >= input.closeAtMs
            ? {
                  summary: briefing.briefing.summary,
                  generatedAt: briefing.generatedAt,
                  afterClose: true,
              }
            : null;
    const digest = digestResult.value;

    const previousDate = previousKrTradingDate(input.sessionDate);
    const previousCloseMs =
        Date.parse(`${previousDate}T00:00:00+09:00`) + KRX_CLOSE_MS_OFFSET;
    const newsSources = toSources(
        newsResult.value,
        previousCloseMs,
        input.now.getTime()
    );
    // 발언 요지: 그날 00:00 KST부터 지금까지. 미국 연준·대통령 기사는 미국 뉴스 쪽에 있다.
    const { sources, remarks } = buildSnapshotRemarks({
        fixedSpeakers: KR_FIXED_SPEAKERS,
        calendar: [],
        rows: [...newsResult.value, ...globalNewsResult.value],
        window: {
            sinceMs: Date.parse(`${input.sessionDate}T00:00:00+09:00`),
            untilMs: input.now.getTime(),
        },
        sources: newsSources,
    });

    const usOvernight = overnightResult.value;
    const investorFlows: KrInvestorFlowRow[] = toInvestorFlowRows(
        flowsResult.value,
        input.sessionDate
    );
    const futures: QuoteRow[] =
        futuresResult.value === null
            ? []
            : toCloseFuturesRows(futuresResult.value, input.sessionDate);
    // 읽기가 실패하면 `optional`이 빈 값을 내므로 아래 `labelIf`의 빈 값 판정이 실패 이름도 함께 낸다(`...Result.missing`과 같은 이름).
    const missing = [
        ...new Set([
            ...calendarResult.missing,
            ...newsResult.missing,
            ...overnightResult.missing,
            ...flowsResult.missing,
            ...futuresResult.missing,
            ...earningsResult.missing,
            ...asiaResult.missing,
            ...stockMovesResult.missing,
            ...krTreasuryResult.missing,
            ...labelIf(investorFlows.length === 0, 'investorFlows'),
            ...labelIf(futures.length === 0, 'futures'),
            ...labelIf(
                indices.length < KR_ARTICLE_INDEX_SYMBOLS.size,
                'indices'
            ),
            ...labelIf(sectors.length < summary.sectors.length, 'sectors'),
            ...labelIf(fx.length === 0, 'fx'),
            ...labelIf(usOvernight === null, 'usOvernight'),
            ...labelIf(calendar.length === 0, 'economic'),
            ...labelIf(newsSources.length === 0, 'news'),
        ]),
    ].toSorted();

    const toRows = (
        events: readonly EconomicCalendarEventWithAnalysis[]
    ): CalendarRow[] => events.map(event => toCalendarRow(event, labels));

    return {
        schemaVersion: 1,
        market: 'kr',
        kind: 'close',
        sessionDate: input.sessionDate,
        collectedAt: input.now.toISOString(),
        indices,
        fx,
        sectors,
        usOvernight,
        ...(investorFlows.length === 0 ? {} : { investorFlows }),
        ...(futures.length === 0 ? {} : { futures }),
        ...(activeIssues.length === 0 ? {} : { activeIssues }),
        ...(remarks.length === 0 ? {} : { remarks }),
        ...(provisionalEarnings.length === 0 ? {} : { provisionalEarnings }),
        ...(asiaIndices.length === 0 ? {} : { asiaIndices }),
        ...(stockMoves.length === 0 ? {} : { stockMoves }),
        ...(krTreasury === null ? {} : { krTreasury }),
        releasedToday: toRows(releasedRaw),
        nextSession: {
            date: nextDate,
            economic: toRows(nextRaw),
            ...krOptionExpiryField(nextDate),
        },
        briefing: afterCloseBriefing,
        newsDigest:
            digest === null
                ? null
                : {
                      currentDriverKo: digest.currentDriverKo,
                      keyEventsKo: digest.keyEventsKo,
                  },
        news: sources,
        missing,
    };
}
