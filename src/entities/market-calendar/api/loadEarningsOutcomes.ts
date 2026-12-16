import 'server-only';
import { loadEarningsHintBounded } from '@/entities/analyst-views/server/loadEarningsHint';
import { getTickerDisplayNames } from '@/entities/ticker/server/koreanNameStore';
import { getFundamentalDataProvider } from '@/shared/api/fmp/getFundamentalDataProvider';
import {
    fetchEarningsCalendar,
    type FmpEarningsCalendarRow,
} from '@/shared/api/fmp/marketCalendarClient';
import { EARNINGS_OUTCOME_LIMIT } from '@/shared/config/marketArticle';
import { CURATED_KOREAN_NAMES } from '@/shared/config/popular-tickers';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { withConcurrencyLimit } from '@/shared/lib/withConcurrencyLimit';
import {
    belongsToArticle,
    EARNINGS_OUTCOME_CANDIDATE_LIMIT,
    isPriorDayReport,
    pickReaction,
    rankByMarketCap,
    reportedCandidates,
    toOutcomes,
    topCandidates,
    type OutcomeBase,
    type SymbolReactions,
} from '../lib/earningsOutcomes';
import {
    earningsTimingFromHint,
    inferTimingFromGaps,
} from '../lib/earningsTiming';
import type {
    EarningsOutcome,
    EarningsOutcomeMode,
    EarningsSlice,
    EarningsTiming,
} from '../model';

/** 프로필(시가총액) 조회 동시 수. */
const PROFILE_CONCURRENCY = 4;

/** 반응 시세 출처. 둘 다 못 읽으면 `null`을 낸다(던지지 않는다). */
export interface EarningsReactionReaders {
    /** 그 거래일 정규장 등락률(%). */
    regularChangePct(symbol: string): Promise<number | null>;
    /** 확장 세션 등락률(%). 읽은 심볼만 값이 있고 못 읽은 심볼은 `null`이다. */
    extendedChangePct(
        symbols: readonly string[]
    ): Promise<ReadonlyMap<string, number | null>>;
    /** 발표일(ET) 시가의 전 거래일 종가 대비 갭(%). 일봉에서 못 찾으면 `null`. */
    openGapPct(symbol: string, date: string): Promise<number | null>;
}

async function koreanNames(
    symbols: readonly string[]
): Promise<ReadonlyMap<string, string>> {
    const stored = await getTickerDisplayNames(symbols);
    return new Map(
        symbols.map(symbol => [
            symbol,
            // 빈 문자열 한글명도 "이름 없음"이다.
            stored[symbol]?.koreanName ||
                CURATED_KOREAN_NAMES.get(symbol) ||
                symbol,
        ])
    );
}

async function marketCaps(
    symbols: readonly string[]
): Promise<ReadonlyMap<string, number>> {
    const settled = await withConcurrencyLimit(
        symbols,
        PROFILE_CONCURRENCY,
        symbol => getFundamentalDataProvider(symbol).getProfile(symbol)
    );
    const caps = new Map(
        settled.flatMap((result, index) =>
            result.status === 'fulfilled' && result.value !== null
                ? [[symbols[index], result.value.marketCap] as const]
                : []
        )
    );
    // 후보가 있는데 하나도 못 읽었으면 "대형주가 없다"가 아니라 조회 실패다(SERVER.md#SA-18).
    if (symbols.length > 0 && caps.size === 0)
        throw new Error('[market-calendar] market cap lookup failed for all');
    return caps;
}

function warnReactionFailure(what: string, error: unknown): void {
    console.warn(
        `[market-calendar] earnings reaction unavailable (${what}):`,
        redactDbErrorForLog(error)
    );
}

/** 확장 세션 등락률(마감 글은 시간외, 장 시작 전 글은 프리마켓). 읽기가 실패하면 빈 맵이고 경고를 남긴다. */
async function readExtended(
    symbols: readonly string[],
    mode: EarningsOutcomeMode,
    readers: EarningsReactionReaders
): Promise<ReadonlyMap<string, number | null>> {
    if (symbols.length === 0) return new Map();
    return readers.extendedChangePct(symbols).catch(error => {
        warnReactionFailure(`${mode} extended-hours`, error);
        return new Map<string, number | null>();
    });
}

/**
 * 마감 글의 전 거래일 실적 시점. 장후 발표의 반응은 다음 거래일(글 날짜) 시가 갭에 실리고 장전 발표의 반응은 발표일 시가 갭에
 * 실리니, 두 갭을 `inferTimingFromGaps`로 견준다(오늘 시간외 시세는 이 행과 상관없다). 어느 쪽도 못 읽으면 `null`이다.
 */
async function priorDayTiming(
    row: FmpEarningsCalendarRow,
    latestDate: string,
    readers: EarningsReactionReaders
): Promise<EarningsTiming | null> {
    const gapOf = (date: string): Promise<number | null> =>
        readers.openGapPct(row.symbol, date).catch((error: unknown) => {
            warnReactionFailure('open gap', error);
            return null;
        });
    const [reportDayGap, nextDayGap] = await Promise.all([
        gapOf(row.date),
        gapOf(latestDate),
    ]);
    return inferTimingFromGaps(reportDayGap, nextDayGap);
}

/**
 * 발표 시점. 순서대로 본다: ① Yahoo 힌트가 그날을 확정했다 ② 장 시작 전 글에서 오늘 날짜(`latestDate`)의 실적은 장전이다(장후
 * 발표는 글이 나간 뒤라 실제치가 아직 없다) ③ 시가 갭과 확장 세션 등락률로 가린다(`inferTimingFromGaps`). 어느 것도 못 정하면
 * `null`이고 그 종목은 반응을 싣지 않는다. 확장 시세가 없으면 ③은 판정할 수 없으니 일봉을 부르지 않는다.
 */
async function resolveTiming(
    row: FmpEarningsCalendarRow,
    hintTiming: EarningsTiming | null,
    ctx: {
        priorDay: boolean;
        mode: EarningsOutcomeMode;
        latestDate: string;
        extended: ReadonlyMap<string, number | null>;
        readers: EarningsReactionReaders;
    }
): Promise<EarningsTiming | null> {
    if (hintTiming !== null) return hintTiming;
    if (ctx.mode === 'preopen' && row.date === ctx.latestDate) return 'bmo';
    if (ctx.priorDay) return priorDayTiming(row, ctx.latestDate, ctx.readers);
    const extendedPct = ctx.extended.get(row.symbol) ?? null;
    if (extendedPct === null) return null;
    const gap = await ctx.readers
        .openGapPct(row.symbol, row.date)
        .catch((error: unknown) => {
            warnReactionFailure('open gap', error);
            return null;
        });
    return inferTimingFromGaps(gap, extendedPct);
}

/**
 * 종목마다의 반응 시세. 발표 시점이 가리키는 세션의 값만 반응이다(`pickReaction`): 시점을 모르는 종목은 반응이 `null`이다.
 * 정규장 시세는 마감 글의 장전 발표 종목만 읽는다. 읽기가 실패하면 그 반응만 `null`이고 경고를 남긴다(실적은 싣는다).
 */
async function readReactions(
    bases: readonly OutcomeBase[],
    mode: EarningsOutcomeMode,
    latestDate: string,
    extended: ReadonlyMap<string, number | null>,
    readers: EarningsReactionReaders
): Promise<Map<string, SymbolReactions>> {
    const entries = await Promise.all(
        bases.map(async ({ row, timing }) => {
            // 마감 글의 정규장 반응: 그날 장전 발표와 전 거래일 장후 발표.
            const regularPct =
                mode === 'close' &&
                (timing === 'bmo' ||
                    (timing === 'amc' && row.date !== latestDate))
                    ? await readers
                          .regularChangePct(row.symbol)
                          .catch((error: unknown) => {
                              warnReactionFailure('regular', error);
                              return null;
                          })
                    : null;
            const reaction = pickReaction({
                timing,
                mode,
                date: row.date,
                latestDate,
                regularPct,
                extendedPct: extended.get(row.symbol) ?? null,
            });
            return [
                row.symbol,
                { reaction, afterHoursReaction: null },
            ] as const;
        })
    );
    return new Map(entries);
}

/**
 * 이미 발표된 주요 기업 실적 결과(시가총액 하한 이상, 큰 순 상위 N). 날짜(ET)에 실제치가 나온 종목이면 장전·장후를 가리지 않고
 * 싣되, 주가 반응은 발표 시점을 안 종목만 싣는다(`resolveTiming`, `pickReaction`): Yahoo 시점 힌트는 발표 직후 다음 분기로 넘어가
 * 비는 일이 흔해서 가격 움직임으로 가리고, 그래도 모르면 숫자만 싣는다. 마감 글의 전 거래일 조각은 장후 발표만 남긴다
 * (`belongsToArticle`) — 그 반응은 글 날짜의 정규장이다.
 * 캘린더가 실패하거나 비어 있으면(거래일에는 늘 행이 있다) 던진다 — 호출부가 `missing`에 적는다. "하한을 넘는 종목이 없음"은 `[]`다.
 *
 * 호출 예산(한 번에): FMP 실적 캘린더 1회, 후보 프로필 최대 `EARNINGS_OUTCOME_CANDIDATE_LIMIT * 2`회(동시 4), 한글 이름 DB 1회,
 * 그다음은 시가총액 상위 `EARNINGS_OUTCOME_LIMIT`종목에만: 확장 시세 묶음 1회, Yahoo 힌트(12시간 캐시·시간 제한) 종목당 1회,
 * 힌트가 비고 확장 시세가 있는 종목은 일봉 1회(마감 글의 전 거래일 종목은 힌트가 비면 일봉 2회), 마감 글은 장전 발표와 전 거래일
 * 장후 발표로 확정된 종목의 정규장 시세 1회다.
 */
export async function loadEarningsOutcomes(
    slices: readonly EarningsSlice[],
    mode: EarningsOutcomeMode,
    readers: EarningsReactionReaders
): Promise<EarningsOutcome[]> {
    const dates = slices.map(slice => slice.date).toSorted();
    const rows = await fetchEarningsCalendar(dates[0], dates[dates.length - 1]);
    if (rows.length === 0)
        throw new Error(
            '[market-calendar] FMP earnings calendar returned an empty response'
        );
    // 주요 종목 우선순위로 자르므로 FMP 응답 순서에 기대지 않는다.
    const candidates = topCandidates(
        slices.flatMap(slice => reportedCandidates(rows, slice.date)),
        EARNINGS_OUTCOME_CANDIDATE_LIMIT * 2
    );
    const caps = await marketCaps(candidates.map(row => row.symbol));
    const ranked = rankByMarketCap(candidates, caps).slice(
        0,
        EARNINGS_OUTCOME_LIMIT
    );
    const names = await koreanNames(ranked.map(row => row.symbol));
    const latestDate = dates[dates.length - 1];
    const extended = await readExtended(
        ranked.map(row => row.symbol),
        mode,
        readers
    );
    const resolved: OutcomeBase[] = await Promise.all(
        ranked.map(async row => {
            const priorDay = isPriorDayReport(row, mode, latestDate);
            return {
                row,
                nameKo: names.get(row.symbol) ?? row.symbol,
                timing: await resolveTiming(
                    row,
                    earningsTimingFromHint(
                        await loadEarningsHintBounded(row.symbol),
                        row.date
                    ),
                    { priorDay, mode, latestDate, extended, readers }
                ),
                ...(priorDay ? { reportedPriorDay: true as const } : {}),
            };
        })
    );
    // 거르기는 자른 뒤에 한다: 전 거래일 행이 장후인지는 종목마다 Yahoo 힌트와 시세를 읽어야 알 수 있어(`resolveTiming`),
    // 자르기 전에 거르면 후보 전체(`EARNINGS_OUTCOME_CANDIDATE_LIMIT * 2`)만큼 읽는다. 그 대신 상위 N 안의 전 거래일 장전·장중
    // 행 자리는 비고, 다음 순위 종목으로 채우지 않는다.
    const top = resolved.filter(base =>
        belongsToArticle(base, mode, latestDate)
    );
    return toOutcomes(
        top,
        await readReactions(top, mode, latestDate, extended, readers)
    );
}
