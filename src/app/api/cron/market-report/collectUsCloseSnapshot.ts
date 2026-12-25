import {
    REGULAR_CLOSE_MINUTE,
    type MarketQuote,
    type MarketSummaryData,
    type NewsAnalysisResponse,
} from '@y0ngha/siglens-core';
import type { FreshTreasuryRates } from '@/entities/economy/api/treasuryRatesCache';
import { etDateOf } from '@/entities/economy/lib/calendarWindow';
import type { EconomicCalendarEventWithAnalysis } from '@/entities/economy/model';
import { US_FIXED_SPEAKERS } from '@/entities/market-article/lib/remarkSpeakers';
import type {
    CalendarRow,
    MarketArticleSource,
    QuoteRow,
    SnapshotInflationLinked,
    SnapshotTreasury,
    SnapshotTreasuryCurve,
    UsCloseSnapshotV3,
} from '@/entities/market-article/model';
import type {
    EarningsOutcome,
    EarningsOutcomeRequest,
    NextSessionCalendar,
} from '@/entities/market-calendar/model';
import type { ExpectationsDisplay } from '@/entities/market-expectations/lib/displayModel';
import {
    isNamedOutlet,
    outletOfArticle,
} from '@/entities/market-issue/lib/normalizeOutlet';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import type { MarketNewsRow } from '@/entities/market-news/model';
import type { LatestMarketBriefing } from '@/entities/market-summary/api/latestMarketBriefing';
import {
    applyOfficialCloses,
    type OfficialCloseRows,
} from '@/entities/market-summary/lib/officialClose';
import { NAVER_NEWS_SOURCE_LABEL } from '@/entities/news-article/lib/toNaverNewsItem';
import {
    etDayWallMs,
    isoDateOfEtDay,
    nextTradingEtDay,
    previousTradingEtDay,
    previousTradingIsoDate,
} from '@/shared/api/market/usSessionClock';
import type { YahooChartQuote } from '@/shared/api/yahoo/yahooChartQuote';
import { GOLD_SYMBOL } from '@/shared/config/marketArticle';
import { MS_PER_DAY, MS_PER_SECOND } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { roundTo2Decimals } from '@/shared/lib/roundTo2Decimals';
import { buildSnapshotActiveIssues } from './buildSnapshotActiveIssues';
import { buildSnapshotExpectations } from './buildSnapshotExpectations';
import { buildSnapshotRemarks } from './buildSnapshotRemarks';
import {
    agreesOnGoldChange,
    keepsDayChange,
    type ReadPreviousClose,
} from './confirmDayChange';
import { MARKET_ARTICLE_MACRO_ASSETS } from './macroAssets';
import { usOptionExpiryField } from './optionExpiry';
import {
    macroInstrumentOf,
    readMacroAtClose,
    withSameTimeChange,
    type MacroAtClose,
    type ReadMacroNearest,
} from './readMacroAtClose';
import { selectSnapshotNews } from './selectSnapshotNews';
import { VOLATILITY_TERM_SERIES, toVolatilityTermRows } from './volatilityTerm';

/** 스냅샷에 싣는 기사 수 상한(plan §1-1). */
export const SNAPSHOT_NEWS_LIMIT = 25;

/** 표에 싣는 지표 중요도. 낮은 중요도는 글의 재료가 아니다. */
export const NOTABLE_IMPACTS: ReadonlySet<string> = new Set(['Medium', 'High']);

/** 이 크론이 읽는 값의 출처. 실제 구현은 `createDeps.ts`, 테스트는 가짜를 넣는다. */
export interface CollectDeps {
    /** 일반 뉴스를 먼저 적재한다(프리웜·방문자만 적재하면 비어 있을 수 있다). 실패해도 수집은 이어진다. */
    ingestGeneralNews(): Promise<unknown>;
    /** 지수(대시보드 + 러셀 2000)와 섹터 ETF 시세. 캐시를 거치지 않고 공급자를 직접 부른다. */
    getMarketSummary(): Promise<MarketSummaryData>;
    getQuote(symbol: string): Promise<MarketQuote | null>;
    getTreasury(): Promise<FreshTreasuryRates | null>;
    /** `date`(새 금리의 기준일) 바로 앞에 공표된 국채 값(전일 대비 계산용). 모르면 `null`. */
    loadPreviousTreasury(date: string): Promise<SnapshotTreasury | null>;
    /**
     * 지수·섹터·대형주의 Yahoo 시세(공식 종가). 한 번에 모아 부른다. 못 읽은 심볼은 `null`이거나 맵에 없다.
     */
    getOfficialQuotes(
        symbols: readonly string[]
    ): Promise<ReadonlyMap<string, YahooChartQuote | null>>;
    /** Yahoo만 주는 행의 당일 등락률을 검산할 직전 일봉. 던지지 않는다. */
    readPreviousClose: ReadPreviousClose;
    /** 금의 당일 등락률을 견줄 Yahoo 금 선물의 등락률(%). 못 읽으면 `null`이고 던지지 않는다. */
    readGoldDayChange(): Promise<number | null>;
    getCalendar(anchorEt: string): Promise<EconomicCalendarEventWithAnalysis[]>;
    resolveEventLabels(
        events: readonly EconomicCalendarEventWithAnalysis[]
    ): Promise<Record<string, string>>;
    loadNextSessionCalendar(date: string): Promise<NextSessionCalendar>;
    readBriefing(): Promise<LatestMarketBriefing | null>;
    readDigest(): Promise<NewsAnalysisResponse | null>;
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
    /**
     * `macro_snapshots`(15분 슬롯)에서 한 종목의 `at` 근처(±`toleranceMin`분) 가장 가까운 행. 마감 슬롯 값(나스닥 100·유가·
     * 천연가스·달러 인덱스·원/달러·비트코인)과 "전 거래일 같은 시각 대비"의 두 점이 여기서 온다. DB 오류는 던진다.
     */
    readMacroNearest: ReadMacroNearest;
    /**
     * `/market/expectations`가 그리는 화면 모델과 같은 것(같은 저장소·같은 조립). 글은 여기서 다음 FOMC와 CPI·고용 줄만
     * 뽑는다. 읽기 실패는 던져도 된다 — 글을 막지 않고 `missing`에 적는다.
     */
    readExpectations(now: Date): Promise<ExpectationsDisplay>;
    /**
     * 지금 활성인 공개 이슈(최대 3건, 저장소의 `listActivePublic`). 이슈 기능이 꺼져 있으면 빈 배열이다. 읽기 실패는 던져도
     * 된다 — 글을 막지 않고 이슈 단락만 빠진다(`missing`에는 적지 않는다: 이슈는 없는 날이 대부분인 덤이다).
     */
    readActiveIssues(now: Date): Promise<MarketIssueRecord[]>;
    /**
     * 그 세션에 발표된 주요 기업 실적 결과(시가총액 상위)와 주가 반응. 읽기 실패는 던져도 된다 — 글을 막지 않고 `missing`의
     * `todayEarnings`로 적는다. 없으면(생략) 실적 결과를 싣지 않는다.
     */
    readEarningsOutcomes?(
        request: EarningsOutcomeRequest
    ): Promise<EarningsOutcome[]>;
    /**
     * 국채 곡선 양끝(3개월물·30년물, 재무부). 쓸 행이 없으면 `null`이다. 읽기 실패나 `null`은 글을 막지 않고 `missing`에
     * `treasuryCurve`로 적는다. 없으면(생략) 곡선 없이 쓴다.
     */
    getTreasuryCurve?(): Promise<SnapshotTreasuryCurve | null>;
    /** 10년 실질금리·기대인플레이션(FRED). 둘 다 못 읽으면 던진다 — `missing`에 `inflationLinked`로 적는다. 없으면(생략) 뺀다. */
    loadInflationLinked?(sessionDate: string): Promise<SnapshotInflationLinked>;
    /**
     * 마켓 페이지 대형주의 그 세션 종가·등락률(`articleStocks.ts`). 종목 하나의 실패는 그 행만 빠진다. 읽기 자체가 던지면 글을
     * 막지 않고 `missing`에 `stockMoves`로 적는다. 없으면(생략) 대형주 없이 쓴다.
     */
    getStockMoves?(): Promise<QuoteRow[]>;
    /**
     * VIX 9일물·3개월물 마감 시세(`VOLATILITY_TERM_SERIES`)의 반올림 전 원값. 읽기 실패나 빠진 줄은 글을 막지 않고 `missing`에
     * `volatilityTerm`으로 적는다. 없으면(생략) 기간구조 없이 쓴다.
     */
    getVolatilityTerm?(
        now: Date
    ): Promise<ReadonlyMap<string, YahooChartQuote | null>>;
}

export interface CollectInput {
    /** ET 세션 날짜 `YYYY-MM-DD`. */
    sessionDate: string;
    earlyClose: boolean;
    /** 이 세션 마감 시각(epoch ms). 브리핑·금 시세의 신선도를 이 시각에 비춘다. */
    closeAtMs: number;
    now: Date;
    /** 지수의 공식 종가가 아직 없으면 던져서 다음 tick을 기다린다. `false`면 FMP 값으로라도 쓴다. */
    waitForOfficialClose: boolean;
}

export function etDayOf(date: string): number {
    return Math.floor(Date.parse(`${date}T00:00:00Z`) / MS_PER_DAY);
}

/**
 * 시세가 0이면 공급자가 못 읽은 것이다(`getMarketSummary`는 실패를 0으로 채운다). 0을 그대로 표에 싣으면
 * "지수가 0"이라는 거짓이 되므로 행을 뺀다.
 */
export function toQuoteRows(
    rows: readonly {
        symbol: string;
        koreanName: string;
        price: number;
        changesPercentage: number;
    }[]
): QuoteRow[] {
    return rows
        .filter(row => row.price > 0)
        .map(row => ({
            symbol: row.symbol,
            nameKo: row.koreanName,
            price: roundTo2Decimals(row.price),
            changePct: roundTo2Decimals(row.changesPercentage),
            asOf: null,
        }));
}

function logOfficialRows(
    { unconfirmed, mismatched }: OfficialCloseRows<unknown>,
    label: string
): void {
    if (unconfirmed.length > 0)
        console.warn(
            `[market-report] official close unconfirmed (${label}), keeping FMP: ${unconfirmed.join(', ')}`
        );
    if (mismatched.length > 0)
        console.error(
            `[market-report] official close mismatch (${label}), rows dropped: ${mismatched.map(row => row.detail).join(', ')}`
        );
}

/** 선택 단계의 결과: 읽은 값과, 못 읽었을 때 `missing`에 적을 항목 이름(읽었으면 빈 배열). */
export interface Optional<T> {
    value: T;
    missing: readonly string[];
}

/** 던지는 선택 단계를 흡수한다: 실패는 로그에 남기고 `missing`에 그 항목을 적는다(조용히 비우지 않는다). */
export async function optional<T>(
    label: string,
    fallback: T,
    load: () => Promise<T>
): Promise<Optional<T>> {
    try {
        return { value: await load(), missing: [] };
    } catch (error) {
        console.error(
            `[market-report] ${label} unavailable:`,
            redactDbErrorForLog(error)
        );
        return { value: fallback, missing: [label] };
    }
}

/**
 * 일봉과 견줄 수 있는 자산. 원/달러·비트코인은 하루 경계가 달라 견주지 않는다.
 *
 * 나스닥 100은 지수지만 공식 종가로 바꾸지 않는다: 마감 슬롯도 Yahoo 값이라 이미 공식 종가다(2026-12-14~24 아홉 세션 모두 일별
 * 종가와 같았다).
 */
const DAY_CHECKED_ASSETS: readonly string[] = [
    '^NDX',
    'CL=F',
    'NG=F',
    'DX-Y.NYB',
];

/** 당일 등락률이 일봉과 어긋나는 자산의 마감 슬롯을 뺀다(그 자산은 `missing`에 오른다). */
async function dropMismatchedAssets(
    macro: MacroAtClose,
    keeps: (
        symbol: string,
        quote: { price: number; changePct: number | null }
    ) => Promise<boolean>
): Promise<MacroAtClose> {
    const dropped = await Promise.all(
        DAY_CHECKED_ASSETS.map(async symbol => {
            const row = macro.current.get(symbol);
            if (row === undefined || row.changePct === null || !(row.price > 0))
                return null;
            return (await keeps(symbol, row)) ? null : symbol;
        })
    );
    return {
        ...macro,
        current: new Map(
            [...macro.current].filter(([symbol]) => !dropped.includes(symbol))
        ),
    };
}

/**
 * 마감 슬롯 값으로 새 자산 행을 만든다. 슬롯이 없거나, 소스가 등락률을 주지 않았거나(`null`), 가격이 0 이하이면 그 자산은
 * 행을 만들지 않고 `missing` 이름을 낸다 — 등락률을 0으로 채우면 "보합"이라는 거짓이 된다. DB를 못 읽은 경우(`macro`가
 * `null`)는 자산별 이름을 내지 않는다(`macro` 하나로 충분하다).
 */
function toMacroAssetRows(macro: MacroAtClose | null): {
    rows: QuoteRow[];
    missing: string[];
} {
    if (macro === null) return { rows: [], missing: [] };
    const built = MARKET_ARTICLE_MACRO_ASSETS.map(asset => {
        const row = macro.current.get(asset.symbol);
        if (row === undefined || row.changePct === null || !(row.price > 0))
            return { asset, quote: null };
        const quote: QuoteRow = {
            symbol: asset.symbol,
            nameKo: asset.nameKo,
            price: roundTo2Decimals(row.price),
            changePct: roundTo2Decimals(row.changePct),
            asOf: (row.quoteAt ?? row.slotAt).toISOString(),
        };
        return { asset, quote: withSameTimeChange(quote, macro) };
    });
    return {
        rows: built.flatMap(({ quote }) => (quote === null ? [] : [quote])),
        missing: built.flatMap(({ asset, quote }) =>
            quote === null ? [asset.missingKey] : []
        ),
    };
}

export function labelIf(condition: boolean, label: string): string[] {
    return condition ? [label] : [];
}

export function parseEventMs(date: string): number {
    return Date.parse(`${date.replace(' ', 'T')}Z`);
}

export function toCalendarRow(
    event: EconomicCalendarEventWithAnalysis,
    labels: Record<string, string>
): CalendarRow {
    return {
        date: new Date(parseEventMs(event.date)).toISOString(),
        event: event.event,
        nameKo: Object.hasOwn(labels, event.event)
            ? labels[event.event]
            : event.event,
        impact: event.impact,
        actual: event.actual,
        estimate: event.estimate,
        previous: event.previous,
        unit: event.unit === '' ? null : event.unit,
        interpretationKo: event.interpretationKo,
        // 분석 전(null)이면 필드를 빼 예전 스냅샷과 같은 모양을 둔다.
        ...(event.sentiment === null ? {} : { sentiment: event.sentiment }),
    };
}

/** 새로 읽은 금리와 전일 값으로 표의 국채 줄을 만든다. 마감 글 수집과 07시 전 표 갱신(`refreshCloseTreasury`)이 같은 규칙을 쓴다. */
export function treasuryOf(
    fresh: FreshTreasuryRates | null,
    previous: SnapshotTreasury | null
): SnapshotTreasury | null {
    if (fresh === null) return null;
    // 전일 값은 기준일이 더 앞설 때만 쓴다: 같은 날 값을 "전일"로 쓰면 변화가 0으로 거짓이 된다.
    const usable = previous !== null && previous.asOf < fresh.treasury.date;
    return {
        asOf: fresh.treasury.date,
        year2: fresh.treasury.year2,
        year10: fresh.treasury.year10,
        prevYear2: usable ? previous.year2 : null,
        prevYear10: usable ? previous.year10 : null,
        source: fresh.source,
    };
}

/**
 * 창(`sinceMs`~`untilMs`) 안에서 분석이 끝나 한국어 제목·요약이 있는 기사를 골라 글의 기사 목록으로 만든다.
 * 최신 25건을 자르지 않고 `selectSnapshotNews`로 고른다: 같은 소식의 받아쓰기를 지우고, 매체·분류가 한쪽으로 몰리지 않게
 * 하고, 주말을 낀 창에서는 날마다 고르게 싣는다.
 */
export function toSources(
    rows: readonly MarketNewsRow[],
    sinceMs: number,
    untilMs: number
): MarketArticleSource[] {
    const candidates = rows
        .filter(row => {
            const publishedMs = Date.parse(row.publishedAt);
            return (
                row.analyzedAt !== null &&
                publishedMs >= sinceMs &&
                publishedMs <= untilMs
            );
        })
        .toSorted(
            (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
        )
        .flatMap(row =>
            row.titleKo === null || row.summaryKo === null
                ? []
                : [
                      {
                          row,
                          titleKo: row.titleKo,
                          summaryKo: row.summaryKo,
                          publishedMs: Date.parse(row.publishedAt),
                          // 네이버 시장 뉴스는 모든 기사의 source가 `Naver News`라 원문 도메인의 매체 이름으로 바꾼다. FMP 기사는 그대로다.
                          outlet: outletOfArticle(row.source, row.url),
                          category: row.category,
                          title: row.titleKo,
                      },
                  ]
        );
    return selectSnapshotNews(candidates, untilMs, SNAPSHOT_NEWS_LIMIT).map(
        (candidate, index) => ({
            id: `news-${index + 1}`,
            // 네이버 기사 중 이름을 모르는 곳(도메인)은 플랫폼 표기로 저장한다: 글 모델(core)은 플랫폼을 매체로 부르지 않고 "보도에
            // 따르면"으로 쓴다. 매체 수 상한은 위의 `outlet`(도메인 포함)으로 센다.
            publisher:
                candidate.row.source === NAVER_NEWS_SOURCE_LABEL &&
                !isNamedOutlet(candidate.outlet)
                    ? NAVER_NEWS_SOURCE_LABEL
                    : candidate.outlet,
            url: candidate.row.url,
            publishedAt: new Date(candidate.row.publishedAt).toISOString(),
            titleKo: candidate.titleKo,
            summaryKo: candidate.summaryKo,
        })
    );
}

/**
 * 미국 장 마감 표 스냅샷을 모은다 — 글과 메일의 **유일한 숫자 출처**다(plan §1-1).
 *
 * 스냅샷은 `schemaVersion: 3`이다: v2에서 자산 표에 `macro_snapshots`의 마감 슬롯 값을 더하고, 지수·금·그 자산 행에 전 거래일
 * **같은 ET 시각** 대비 등락률(`vsPrevSameTimePct`)을 싣는다(연속 선물 행은 제외, `sameTimeChangePct`). `macro_snapshots`를 못 읽거나 슬롯이 없으면 던지지 않고
 * `missing`에 적는다(`macro`: DB 오류, 자산별 이름: 그 자산 슬롯 없음, `sameTime`: 비교값을 하나도 못 만듦). v3는 `expectations`(다음
 * FOMC와 CPI·고용의 시장 기대)를 더한다: 시장 기대 화면과 같은 모델에서 뽑고, 못 읽거나 싣을 줄이 없으면 `null`과
 * `missing`의 `expectations`다. 활성 공개 이슈(`activeIssues`, 최대 3건)는 있을 때만 싣는 선택 필드다.
 *
 * 지수·섹터·대형주는 공식 종가로 바꿔 싣는다(`officialCloseOf`). 지수의 공식 종가가 아직 없으면 `waitForOfficialClose`인
 * 동안은 던진다. Yahoo만 주는 행은 당일 등락률을 일봉으로 검산하고 금은 두 출처의 등락률을 견줘, 어긋나면 뺀다
 * (`confirmDayChange.ts`).
 *
 * 시세(지수·섹터)가 하나도 없으면 던진다(SERVER.md#SA-18: 빈 결과는 "자료 없음"이 아니라 실패). 나머지(금, 국채, 캘린더,
 * 뉴스, 브리핑 등)는 못 받아도 글을 막지 않는다 — 못 받은 항목 이름을 `missing`에 적어 글이 그 부분을 "없다"고
 * 거짓 서술하지 않게 한다. 던지면 호출부가 행을 남기지 않고 다음 tick이 다시 시도한다.
 */
export async function collectUsCloseSnapshot(
    input: CollectInput,
    deps: CollectDeps
): Promise<UsCloseSnapshotV3> {
    const etDay = etDayOf(input.sessionDate);
    const nextDay = nextTradingEtDay(etDay);
    if (nextDay === null)
        throw new Error('[market-report] no next trading day within range');
    const nextDate = isoDateOfEtDay(nextDay);

    // 적재는 실패해도 DB에 있는 기사로 계속한다. 빈 결과는 아래 `news`에서 `missing`으로 남는다.
    await deps.ingestGeneralNews().catch((error: unknown) => {
        console.error(
            '[market-report] news ingest failed:',
            redactDbErrorForLog(error)
        );
    });

    const [
        summary,
        goldResult,
        treasuryResult,
        calendarResult,
        next,
        briefingResult,
        digestResult,
        newsResult,
        expectationsResult,
        activeIssuesResult,
        earningsResult,
        krNewsResult,
        fedRemarksResult,
        curveResult,
        inflationLinkedResult,
        stockMovesResult,
        volatilityTermResult,
    ] = await Promise.all([
        deps.getMarketSummary(),
        optional<MarketQuote | null>('gold', null, () =>
            deps.getQuote(GOLD_SYMBOL)
        ),
        optional<FreshTreasuryRates | null>('treasury', null, () =>
            deps.getTreasury()
        ),
        optional<EconomicCalendarEventWithAnalysis[]>('economic', [], () =>
            deps.getCalendar(input.sessionDate)
        ),
        deps
            .loadNextSessionCalendar(nextDate)
            .catch((error: unknown): NextSessionCalendar => {
                console.error(
                    '[market-report] next-session calendar unavailable:',
                    redactDbErrorForLog(error)
                );
                return { date: nextDate, earnings: null, exDividends: null };
            }),
        optional<LatestMarketBriefing | null>('briefing', null, () =>
            deps.readBriefing()
        ),
        optional<NewsAnalysisResponse | null>('digest', null, () =>
            deps.readDigest()
        ),
        optional<MarketNewsRow[]>('news', [], () => deps.listGeneralNews()),
        optional<ExpectationsDisplay | null>('expectations', null, () =>
            deps.readExpectations(input.now)
        ),
        optional<MarketIssueRecord[]>('activeIssues', [], () =>
            deps.readActiveIssues(input.now)
        ),
        optional<EarningsOutcome[]>('todayEarnings', [], async () => {
            if (deps.readEarningsOutcomes === undefined) return [];
            const prior = previousTradingEtDay(etDayOf(input.sessionDate));
            return deps.readEarningsOutcomes({
                // 오늘 낸 실적과 전 거래일 장 마감 뒤(장후)에 낸 실적. 장후 발표의 첫 정규장 반응이 오늘이라 오늘 글이
                // 다룬다. 전 거래일 행 중 장후가 아닌 것은 `loadEarningsOutcomes`가 뺀다.
                slices: [
                    ...(prior === null
                        ? []
                        : [{ date: isoDateOfEtDay(prior) }]),
                    { date: input.sessionDate },
                ],
                mode: 'close',
                now: input.now,
                closeAtMs: input.closeAtMs,
            });
        }),
        optional<MarketNewsRow[]>('krNews', [], async () =>
            deps.listKrNews === undefined ? [] : deps.listKrNews()
        ),
        optional<MarketNewsRow[]>('fedRemarks', [], async () =>
            deps.listFedRemarks === undefined ? [] : deps.listFedRemarks()
        ),
        optional<SnapshotTreasuryCurve | null>(
            'treasuryCurve',
            null,
            async () =>
                deps.getTreasuryCurve === undefined
                    ? null
                    : deps.getTreasuryCurve()
        ),
        optional<SnapshotInflationLinked | null>(
            'inflationLinked',
            null,
            async () =>
                deps.loadInflationLinked === undefined
                    ? null
                    : deps.loadInflationLinked(input.sessionDate)
        ),
        optional<QuoteRow[]>('stockMoves', [], async () =>
            deps.getStockMoves === undefined ? [] : deps.getStockMoves()
        ),
        optional<ReadonlyMap<string, YahooChartQuote | null>>(
            'volatilityTerm',
            new Map(),
            async () =>
                deps.getVolatilityTerm === undefined
                    ? new Map()
                    : deps.getVolatilityTerm(input.now)
        ),
    ]);
    const treasuryCurve = curveResult.value;
    const inflationLinked = inflationLinkedResult.value;
    const fmpStockMoves = stockMovesResult.value;
    const activeIssues = buildSnapshotActiveIssues(activeIssuesResult.value);
    const todayEarnings = earningsResult.value;
    const goldQuote = goldResult.value;
    const previousCloseDay = previousTradingEtDay(etDay);
    const previousTradingDate = previousTradingIsoDate(input.sessionDate);
    const keeps = (
        symbol: string,
        quote: { price: number; changePct: number | null }
    ): Promise<boolean> =>
        keepsDayChange(
            {
                symbol,
                quote,
                sessionDate: input.sessionDate,
                previousTradingDate,
            },
            deps.readPreviousClose
        );
    const freshTreasury = treasuryResult.value;
    const calendar = calendarResult.value;
    // 브리핑·다이제스트는 선택 재료다 — 못 읽어도 "없다"고 서술할 일이 없어 그 결과의 `missing`은 싣지 않는다.
    const briefing = briefingResult.value;
    const digest = digestResult.value;
    const news = newsResult.value;
    const expectations =
        expectationsResult.value === null
            ? null
            : buildSnapshotExpectations(expectationsResult.value, input.now);

    const officialQuotes = await deps
        .getOfficialQuotes([
            ...summary.indices.map(row => row.fmpSymbol),
            ...summary.sectors.map(row => row.symbol),
            ...fmpStockMoves.map(row => row.symbol),
        ])
        .catch((error: unknown): ReadonlyMap<string, YahooChartQuote> => {
            console.error(
                '[market-report] official quotes unavailable:',
                redactDbErrorForLog(error)
            );
            return new Map();
        });
    const official = {
        quotes: officialQuotes,
        closeAtMs: input.closeAtMs,
        keepMismatched: false,
    };
    const officialIndices = applyOfficialCloses(summary.indices, {
        ...official,
        read: row => ({
            symbol: row.fmpSymbol,
            price: row.price,
            changePct: row.changesPercentage,
        }),
        write: (row, price, changePct) => ({
            ...row,
            price,
            changesPercentage: changePct,
        }),
        isIndex: true,
    });
    // 지수 종가는 글의 뼈대다. 아직 굳지 않았으면 다음 tick이 다시 읽는다. 더 기다리지 않는 tick에서는 확인 못 한 행을
    // FMP 값으로 두고 어긋난 행은 뺀다.
    const notReady = [
        ...officialIndices.unconfirmed,
        ...officialIndices.mismatched.map(row => row.symbol),
    ];
    if (input.waitForOfficialClose && notReady.length > 0)
        throw new Error(
            `[market-report] official close not ready: ${notReady.join(', ')}`
        );
    const officialSectors = applyOfficialCloses(summary.sectors, {
        ...official,
        read: row => ({
            symbol: row.symbol,
            price: row.price,
            changePct: row.changesPercentage,
        }),
        write: (row, price, changePct) => ({
            ...row,
            price,
            changesPercentage: changePct,
        }),
        isIndex: false,
    });
    const officialStocks = applyOfficialCloses(fmpStockMoves, {
        ...official,
        read: row => row,
        write: (row, price, changePct, quote) => ({
            ...row,
            price: roundTo2Decimals(price),
            changePct: roundTo2Decimals(changePct),
            asOf: quote.timeIso,
        }),
        isIndex: false,
    });
    logOfficialRows(officialIndices, 'indices');
    logOfficialRows(officialSectors, 'sectors');
    logOfficialRows(officialStocks, 'stocks');
    const stockMoves = officialStocks.rows;

    const indices = toQuoteRows(officialIndices.rows);
    const sectors = toQuoteRows(officialSectors.rows);
    if (indices.length === 0 || sectors.length === 0)
        throw new Error('[market-report] index or sector quotes unavailable');

    // 마감 슬롯은 금·새 자산의 같은 시각 비교에 쓴다. 못 읽으면 값만 빠지고 글은 나간다. 지수는 13:00에 끝나는 조기 마감일에만
    // 읽는다: 정규 마감일의 "같은 시각"은 종가끼리의 비교라 당일 등락률과 같은 뜻인데, 슬롯의 지수는 마감 직전에 멈춘 FMP
    // 값이라 같은 뜻의 숫자가 0.05%p쯤 다르게 둘 실린다.
    const macroResult = await optional<MacroAtClose | null>('macro', null, () =>
        readMacroAtClose(
            deps.readMacroNearest,
            [
                ...MARKET_ARTICLE_MACRO_ASSETS.map(asset => asset.symbol),
                GOLD_SYMBOL,
                ...(input.earlyClose ? indices : []).flatMap(row => {
                    const instrument = macroInstrumentOf(row.symbol);
                    return instrument === null ? [] : [instrument];
                }),
            ],
            input.closeAtMs
        )
    );
    const macro = macroResult.value;

    const goldAsOfMs =
        goldQuote?.timestamp === undefined
            ? null
            : goldQuote.timestamp * MS_PER_SECOND;
    // 마감보다 앞선 금 시세는 그날 종가가 아니다. 시각을 모르면(null) 거르지 않는다.
    const goldUsable =
        goldQuote !== null &&
        goldQuote.price > 0 &&
        (goldAsOfMs === null || goldAsOfMs >= input.closeAtMs) &&
        agreesOnGoldChange(
            goldQuote.changesPercentage,
            await deps.readGoldDayChange()
        );
    const goldRows: QuoteRow[] = goldUsable
        ? [
              {
                  symbol: GOLD_SYMBOL,
                  nameKo: '금',
                  price: roundTo2Decimals(goldQuote.price),
                  changePct: roundTo2Decimals(goldQuote.changesPercentage),
                  asOf:
                      goldAsOfMs === null
                          ? null
                          : new Date(goldAsOfMs).toISOString(),
              },
          ]
        : [];
    const macroAssetRows = toMacroAssetRows(
        macro === null ? null : await dropMismatchedAssets(macro, keeps)
    );
    const assets: QuoteRow[] =
        macro === null
            ? goldRows
            : [
                  ...goldRows.map(row => withSameTimeChange(row, macro)),
                  ...macroAssetRows.rows,
              ];
    const indexRows =
        macro === null
            ? indices
            : indices.map(row => withSameTimeChange(row, macro));

    // VIX 두 만기는 30분 뒤에야 굳는다. 반올림 전 값으로 일봉과 견준 뒤에 행으로 만든다.
    const termQuotes = volatilityTermResult.value;
    const checkedTerm = new Map(
        await Promise.all(
            [...termQuotes].map(
                async ([symbol, quote]) =>
                    [
                        symbol,
                        quote === null ||
                        quote.changePct === null ||
                        !(quote.price > 0) ||
                        (await keeps(symbol, quote))
                            ? quote
                            : null,
                    ] as const
            )
        )
    );
    const volatilityTerm = toVolatilityTermRows(checkedTerm);

    const previousTreasury =
        freshTreasury === null
            ? null
            : await deps
                  .loadPreviousTreasury(freshTreasury.treasury.date)
                  .catch((error: unknown) => {
                      console.error(
                          '[market-report] previous treasury unavailable:',
                          redactDbErrorForLog(error)
                      );
                      return null;
                  });

    const releasedRaw = calendar.filter(
        event =>
            event.actual !== null &&
            NOTABLE_IMPACTS.has(event.impact) &&
            etDateOf(new Date(parseEventMs(event.date))) === input.sessionDate
    );
    const nextRaw = calendar.filter(
        event =>
            NOTABLE_IMPACTS.has(event.impact) &&
            etDateOf(new Date(parseEventMs(event.date))) === nextDate
    );
    const labels = await deps
        .resolveEventLabels([...releasedRaw, ...nextRaw])
        .catch((error: unknown): Record<string, string> => {
            console.error(
                '[market-report] event labels unavailable:',
                redactDbErrorForLog(error)
            );
            return {};
        });

    // 마감 전 브리핑은 그날 장을 설명하지 못한다(plan 결정 #2): 마감 뒤에 만든 것만 쓴다.
    const afterCloseBriefing =
        briefing !== null && Date.parse(briefing.generatedAt) >= input.closeAtMs
            ? {
                  summary: briefing.briefing.summary,
                  generatedAt: briefing.generatedAt,
                  afterClose: true,
              }
            : null;

    const previousCloseMs =
        previousCloseDay === null
            ? input.closeAtMs - MS_PER_DAY
            : etDayWallMs(previousCloseDay, REGULAR_CLOSE_MINUTE);
    const newsSources = toSources(news, previousCloseMs, input.now.getTime());
    // 발언 요지: 그날 00:00 ET부터 지금까지의 기사. 발언 기사는 글의 기사 목록에 이어 붙어 `sourceId`가 그 id가 된다.
    const { sources, remarks } = buildSnapshotRemarks({
        fixedSpeakers: US_FIXED_SPEAKERS,
        calendar: calendar.filter(
            event =>
                etDateOf(new Date(parseEventMs(event.date))) ===
                input.sessionDate
        ),
        rows: [...news, ...krNewsResult.value, ...fedRemarksResult.value],
        window: {
            sinceMs: etDayWallMs(etDay, 0),
            untilMs: input.now.getTime(),
        },
        sources: newsSources,
    });

    // 못 받은 항목 이름. 같은 항목이 여러 경로(던짐·빈 결과)로 오를 수 있어 집합으로 접는다.
    const missing = [
        ...new Set([
            ...goldResult.missing,
            ...treasuryResult.missing,
            ...calendarResult.missing,
            ...newsResult.missing,
            ...labelIf(expectations === null, 'expectations'),
            ...labelIf(indices.length < summary.indices.length, 'indices'),
            ...labelIf(sectors.length < summary.sectors.length, 'sectors'),
            ...macroResult.missing,
            ...macroAssetRows.missing,
            ...labelIf(
                macro !== null &&
                    ![...indexRows, ...assets].some(
                        row => row.vsPrevSameTimePct !== undefined
                    ),
                'sameTime'
            ),
            ...labelIf(!goldUsable, 'gold'),
            ...labelIf(freshTreasury === null, 'treasury'),
            ...labelIf(calendar.length === 0, 'economic'),
            ...labelIf(next.earnings === null, 'earnings'),
            ...labelIf(next.exDividends === null, 'exDividends'),
            ...labelIf(newsSources.length === 0, 'news'),
            ...earningsResult.missing,
            ...curveResult.missing,
            ...inflationLinkedResult.missing,
            ...stockMovesResult.missing,
            // 읽기 실패(빈 배열)와 일부만 읽은 날을 한 줄로 적는다 — `optional`의 실패 라벨까지 더하면 두 번 적힌다.
            ...labelIf(
                deps.getVolatilityTerm !== undefined &&
                    volatilityTerm.length < VOLATILITY_TERM_SERIES.length,
                'volatilityTerm'
            ),
            ...labelIf(
                deps.getTreasuryCurve !== undefined && treasuryCurve === null,
                'treasuryCurve'
            ),
        ]),
    ].toSorted();

    return {
        schemaVersion: 3,
        market: 'us',
        kind: 'close',
        sessionDate: input.sessionDate,
        earlyClose: input.earlyClose,
        collectedAt: input.now.toISOString(),
        indices: indexRows,
        sectors,
        assets,
        treasury: treasuryOf(freshTreasury, previousTreasury),
        releasedToday: releasedRaw.map(event => toCalendarRow(event, labels)),
        nextSession: {
            date: nextDate,
            economic: nextRaw.map(event => toCalendarRow(event, labels)),
            earnings: next.earnings ?? [],
            exDividends: next.exDividends ?? [],
            ...usOptionExpiryField(nextDate),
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
        expectations,
        // 이슈가 없으면 필드째 생략한다(빈 배열을 저장하지 않는다).
        ...(activeIssues.length === 0 ? {} : { activeIssues }),
        ...(todayEarnings.length === 0 ? {} : { todayEarnings }),
        ...(remarks.length === 0 ? {} : { remarks }),
        ...(treasuryCurve === null ? {} : { treasuryCurve }),
        ...(inflationLinked === null ? {} : { inflationLinked }),
        ...(stockMoves.length === 0 ? {} : { stockMoves }),
        ...(volatilityTerm.length === 0 ? {} : { volatilityTerm }),
        missing,
    };
}
