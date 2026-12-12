import 'server-only';
import { loadEarningsHintBounded } from '@/entities/analyst-views/server/loadEarningsHint';
import { getTickerDisplayNames } from '@/entities/ticker/server/koreanNameStore';
import { getFundamentalDataProvider } from '@/shared/api/fmp/getFundamentalDataProvider';
import { fetchEarningsCalendar } from '@/shared/api/fmp/marketCalendarClient';
import { EARNINGS_OUTCOME_LIMIT } from '@/shared/config/marketArticle';
import { CURATED_KOREAN_NAMES } from '@/shared/config/popular-tickers';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { withConcurrencyLimit } from '@/shared/lib/withConcurrencyLimit';
import {
    EARNINGS_OUTCOME_CANDIDATE_LIMIT,
    rankByMarketCap,
    reportedCandidates,
    toOutcomes,
    topCandidates,
    type OutcomeBase,
    type SymbolReactions,
} from '../lib/earningsOutcomes';
import { earningsTimingFromHint } from '../lib/earningsTiming';
import type {
    EarningsOutcome,
    EarningsOutcomeMode,
    EarningsReaction,
    EarningsReactionSession,
    EarningsSlice,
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

/**
 * 종목마다의 반응 시세. 시점(장전·장후)에 기대지 않는다: 마감 글은 모든 종목의 정규장 등락률을 읽고(마감 뒤 시세일 때만 값이
 * 있다) 마감 뒤 애프터마켓 시세가 있는 종목은 시간외 등락률도 붙인다. 장 시작 전 글은 프리마켓 등락률이다. 어느 값인지는
 * 반응의 `session`이 말한다. 읽기가 실패하면 그 반응만 `null`이고 경고를 남긴다(실적은 싣는다).
 */
async function readReactions(
    bases: readonly OutcomeBase[],
    mode: EarningsOutcomeMode,
    readers: EarningsReactionReaders
): Promise<Map<string, SymbolReactions>> {
    const symbols = bases.map(base => base.row.symbol);
    const [extended, regular] = await Promise.all([
        symbols.length === 0
            ? Promise.resolve(new Map<string, number | null>())
            : readers.extendedChangePct(symbols).catch(error => {
                  warnReactionFailure(`${mode} extended-hours`, error);
                  return new Map<string, number | null>();
              }),
        mode === 'close'
            ? Promise.all(
                  symbols.map(
                      async symbol =>
                          [
                              symbol,
                              await readers
                                  .regularChangePct(symbol)
                                  .catch((error: unknown) => {
                                      warnReactionFailure('regular', error);
                                      return null;
                                  }),
                          ] as const
                  )
              )
            : Promise.resolve([]),
    ]);
    const regularBySymbol = new Map(regular);
    const extendedSession: EarningsReactionSession =
        mode === 'close' ? 'after-hours' : 'pre-market';
    return new Map(
        symbols.map(symbol => {
            const regularPct = regularBySymbol.get(symbol) ?? null;
            const extendedPct = extended.get(symbol) ?? null;
            const extendedReaction: EarningsReaction | null =
                extendedPct === null
                    ? null
                    : { session: extendedSession, changePct: extendedPct };
            const reactions: SymbolReactions =
                mode === 'close'
                    ? {
                          reaction:
                              regularPct === null
                                  ? null
                                  : {
                                        session: 'regular',
                                        changePct: regularPct,
                                    },
                          afterHoursReaction: extendedReaction,
                      }
                    : { reaction: extendedReaction, afterHoursReaction: null };
            return [symbol, reactions] as const;
        })
    );
}

/**
 * 이미 발표된 주요 기업 실적 결과(시가총액 하한 이상, 큰 순 상위 N). 날짜(ET)에 실제치가 나온 종목이면 장전·장후를 가리지 않고
 * 싣는다 — Yahoo 발표 시점 힌트는 발표 직후 다음 분기로 넘어가 시점이 비는 일이 흔해서 조건으로 쓰지 않고 `timing` 라벨로만 둔다.
 * 캘린더가 실패하거나 비어 있으면(거래일에는 늘 행이 있다) 던진다 — 호출부가 `missing`에 적는다. "하한을 넘는 종목이 없음"은 `[]`다.
 *
 * 호출 예산(한 번에): FMP 실적 캘린더 1회, 후보 프로필 최대 `EARNINGS_OUTCOME_CANDIDATE_LIMIT * 2`회(동시 4), 한글 이름 DB 1회,
 * 그다음은 시가총액 상위 `EARNINGS_OUTCOME_LIMIT`종목에만: Yahoo 힌트(12시간 캐시·시간 제한) 종목당 1회, 반응 시세는 마감 글이
 * 종목당 정규장 1회 + 확장 시세 1회, 장 시작 전 글이 종목당 확장 시세 1회다.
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
    const top: OutcomeBase[] = await Promise.all(
        ranked.map(async row => ({
            row,
            nameKo: names.get(row.symbol) ?? row.symbol,
            timing: earningsTimingFromHint(
                await loadEarningsHintBounded(row.symbol),
                row.date
            ),
        }))
    );
    return toOutcomes(top, await readReactions(top, mode, readers));
}
