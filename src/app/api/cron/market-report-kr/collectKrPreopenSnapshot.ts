import type { MarketQuote } from '@y0ngha/siglens-core';
import type { EconomicCalendarEventWithAnalysis } from '@/entities/economy/model';
import type { KrProvisionalEarningsWindow } from '@/entities/kr-earnings/api/loadKrProvisionalEarnings';
import type { KrProvisionalEarning } from '@/entities/kr-earnings/model';
import { KR_FIXED_SPEAKERS } from '@/entities/market-article/lib/remarkSpeakers';
import type {
    KrInvestorFlowRow,
    KrPreopenSnapshotV1,
    QuoteRow,
    SnapshotPreviousClose,
    SnapshotUsOvernight,
} from '@/entities/market-article/model';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import type { MarketNewsRow } from '@/entities/market-news/model';
import type {
    NaverIndexInvestorFlow,
    NaverKospi200Futures,
} from '@/shared/api/naver/naverIndexMarket';
import { MS_PER_HOUR, MS_PER_MINUTE } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { kstDateKey } from '@/shared/lib/etTimeUtils';
import { roundTo2Decimals } from '@/shared/lib/roundTo2Decimals';
import { buildSnapshotActiveIssues } from '../market-report/buildSnapshotActiveIssues';
import { buildSnapshotRemarks } from '../market-report/buildSnapshotRemarks';
import {
    NOTABLE_IMPACTS,
    labelIf,
    optional,
    parseEventMs,
    toCalendarRow,
    toSources,
} from '../market-report/collectUsCloseSnapshot';
import { KR_FX_NAME, KR_FX_SYMBOL } from './collectKrCloseSnapshot';
import { toPreopenFxRows, type ReadFxAtKrClose } from './krFxChange';
import { toInvestorFlowRows, toPreopenFuturesRows } from './krMarketExtras';
import { krOptionExpiryField, previousKrTradingDate } from './krTradingDays';

/** 전 거래일 마감(15:30 KST)의 하루 안 오프셋. 뉴스 창의 시작이다. */
const KRX_CLOSE_MS_OFFSET = 15 * MS_PER_HOUR + 30 * MS_PER_MINUTE;

/** 이 크론이 읽는 값의 출처. 실제 구현은 `createDeps.ts`, 테스트는 가짜를 넣는다. */
export interface KrPreopenCollectDeps {
    ingestKrNews(): Promise<unknown>;
    /** 원/달러 현재 시세. 못 읽으면 `null`. 등락률은 쓰지 않는다(`readFxAtKrClose`로 다시 잰다). */
    getFxQuote(): Promise<MarketQuote | null>;
    /** 장 마감 시각의 원/달러. 직전 세션 것을 읽는다. */
    readFxAtKrClose: ReadFxAtKrClose;
    getCalendar(anchor: string): Promise<EconomicCalendarEventWithAnalysis[]>;
    resolveEventLabels(
        events: readonly EconomicCalendarEventWithAnalysis[]
    ): Promise<Record<string, string>>;
    listKrNews(): Promise<MarketNewsRow[]>;
    readUsOvernight(sessionDate: string): Promise<SnapshotUsOvernight | null>;
    /** 지금 활성인 한국 공개 이슈. 한국 이슈 단계가 꺼져 있으면 빈 배열이다. */
    readActiveIssues(now: Date): Promise<MarketIssueRecord[]>;
    /** 코스피·코스닥 투자자별 순매수(네이버 증권, 억원). 장 시작 전에는 전 거래일 값이다. 실패는 던져도 된다. */
    getInvestorFlows(bizdate: string): Promise<NaverIndexInvestorFlow[]>;
    /** 코스피 200 선물 최근월물의 마지막 시세(네이버 증권, 야간 체결이 있으면 그것). 실패는 던져도 된다. */
    getFutures(): Promise<NaverKospi200Futures>;
    /** 전 거래일 한국 마감 글(발행된 것). 없으면 `null`. */
    findPreviousClose(
        sessionDate: string
    ): Promise<SnapshotPreviousClose | null>;
    /** 미국 일반 뉴스(밤사이 연준·대통령 발언 기사). 한국 글의 발언 요지 후보에 더한다. 없으면(생략) 한국 뉴스만 본다. */
    listGlobalNews?(): Promise<MarketNewsRow[]>;
    /**
     * 창 안에 DART에 공시된 지수 종목의 잠정 실적(공정공시). 장 시작 전 글의 창은 전 거래일부터 세션 날짜까지이고, 전 거래일 마감 글에
     * 이미 실은 공시는 구현이 뺀다. 읽기 실패는 던져도 된다 — `missing`에 `todayEarnings`로 적는다. 없으면(생략) 실적 블록 없이 쓴다.
     */
    loadProvisionalEarnings?(
        window: KrProvisionalEarningsWindow
    ): Promise<KrProvisionalEarning[]>;
}

export interface KrPreopenCollectInput {
    /** 곧 열리는 세션의 KST 날짜 `YYYY-MM-DD`. */
    sessionDate: string;
    now: Date;
}

function toFxRow(quote: MarketQuote | null): QuoteRow[] {
    if (quote === null || !(quote.price > 0)) return [];
    return [
        {
            symbol: KR_FX_SYMBOL,
            nameKo: KR_FX_NAME,
            price: roundTo2Decimals(quote.price),
            changePct: roundTo2Decimals(quote.changesPercentage),
            asOf:
                quote.timestamp === undefined
                    ? null
                    : new Date(quote.timestamp * 1000).toISOString(),
        },
    ];
}

/**
 * 한국 장 시작 전 표 스냅샷을 모은다. 판단 재료는 간밤 미국 장, 원/달러, 코스피 200 선물, 전 거래일 투자자별 순매수, 오늘 일정,
 * 전 거래일 마감 글이다. 선물·순매수는 네이버 증권에서 읽고, 시각·날짜가 맞는 것만 싣는다(선물: 전 거래일 마감 뒤~개장 전 체결,
 * 순매수: 전 거래일 값). 환율도 간밤 미국 장도 하나도 없으면 던진다(표가 비어 글이 의미가 없다: 다음 tick이
 * 창 안에서 다시 시도한다). 나머지는 못 받아도 `missing`에 적고 간다.
 */
export async function collectKrPreopenSnapshot(
    input: KrPreopenCollectInput,
    deps: KrPreopenCollectDeps
): Promise<KrPreopenSnapshotV1> {
    await deps.ingestKrNews().catch((error: unknown) => {
        console.error(
            '[market-report-kr] preopen news ingest failed:',
            redactDbErrorForLog(error)
        );
    });

    const previousDate = previousKrTradingDate(input.sessionDate);
    const [
        fxResult,
        calendarResult,
        newsResult,
        overnightResult,
        previousResult,
        flowsResult,
        futuresResult,
        activeIssuesResult,
        globalNewsResult,
        earningsResult,
    ] = await Promise.all([
        optional<MarketQuote | null>('fx', null, () => deps.getFxQuote()),
        optional<EconomicCalendarEventWithAnalysis[]>('economic', [], () =>
            deps.getCalendar(input.sessionDate)
        ),
        optional<MarketNewsRow[]>('news', [], () => deps.listKrNews()),
        optional<SnapshotUsOvernight | null>('usOvernight', null, () =>
            deps.readUsOvernight(input.sessionDate)
        ),
        optional<SnapshotPreviousClose | null>('previousClose', null, () =>
            deps.findPreviousClose(input.sessionDate)
        ),
        optional<NaverIndexInvestorFlow[]>('investorFlows', [], () =>
            deps.getInvestorFlows(previousDate)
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
                      beginDate: previousDate,
                      endDate: input.sessionDate,
                  })
        ),
    ]);
    const provisionalEarnings = earningsResult.value;
    const activeIssues = buildSnapshotActiveIssues(activeIssuesResult.value);

    const fx = await toPreopenFxRows(
        toFxRow(fxResult.value),
        input.sessionDate,
        deps.readFxAtKrClose
    );
    const usOvernight = overnightResult.value;
    const investorFlows: KrInvestorFlowRow[] = toInvestorFlowRows(
        flowsResult.value,
        previousDate
    );
    const futures: QuoteRow[] =
        futuresResult.value === null
            ? []
            : toPreopenFuturesRows(
                  futuresResult.value,
                  input.sessionDate,
                  previousDate
              );
    if (fx.length === 0 && usOvernight === null)
        throw new Error(
            '[market-report-kr] preopen has neither fx nor us overnight'
        );

    const todayRaw = calendarResult.value.filter(
        event =>
            NOTABLE_IMPACTS.has(event.impact) &&
            kstDateKey(new Date(parseEventMs(event.date))) === input.sessionDate
    );
    const labels = await deps
        .resolveEventLabels(todayRaw)
        .catch((error: unknown): Record<string, string> => {
            console.error(
                '[market-report-kr] event labels unavailable:',
                redactDbErrorForLog(error)
            );
            return {};
        });

    const previousCloseMs =
        Date.parse(`${previousDate}T00:00:00+09:00`) + KRX_CLOSE_MS_OFFSET;
    const newsSources = toSources(
        newsResult.value,
        previousCloseMs,
        input.now.getTime()
    );
    // 밤사이 발언 요지: 전 거래일 마감 뒤부터 지금까지.
    const { sources, remarks } = buildSnapshotRemarks({
        fixedSpeakers: KR_FIXED_SPEAKERS,
        calendar: [],
        rows: [...newsResult.value, ...globalNewsResult.value],
        window: { sinceMs: previousCloseMs, untilMs: input.now.getTime() },
        sources: newsSources,
    });
    // 읽기가 실패하면 `optional`이 빈 값을 내므로 아래 `labelIf`의 빈 값 판정이 실패 이름도 함께 낸다(`...Result.missing`과 같은 이름).
    const missing = [
        ...new Set([
            ...fxResult.missing,
            ...calendarResult.missing,
            ...newsResult.missing,
            ...overnightResult.missing,
            ...flowsResult.missing,
            ...futuresResult.missing,
            ...earningsResult.missing,
            ...labelIf(investorFlows.length === 0, 'investorFlows'),
            ...labelIf(futures.length === 0, 'futures'),
            ...labelIf(fx.length === 0, 'fx'),
            ...labelIf(usOvernight === null, 'usOvernight'),
            ...labelIf(calendarResult.value.length === 0, 'economic'),
            ...labelIf(newsSources.length === 0, 'news'),
        ]),
    ].toSorted();

    return {
        schemaVersion: 1,
        market: 'kr',
        kind: 'preopen',
        sessionDate: input.sessionDate,
        collectedAt: input.now.toISOString(),
        fx,
        usOvernight,
        ...(investorFlows.length === 0 ? {} : { investorFlows }),
        ...(futures.length === 0 ? {} : { futures }),
        ...(activeIssues.length === 0 ? {} : { activeIssues }),
        ...(remarks.length === 0 ? {} : { remarks }),
        ...(provisionalEarnings.length === 0 ? {} : { provisionalEarnings }),
        today: {
            date: input.sessionDate,
            economic: todayRaw.map(event => toCalendarRow(event, labels)),
            ...krOptionExpiryField(input.sessionDate),
        },
        previousClose: previousResult.value,
        news: sources,
        missing,
    };
}
