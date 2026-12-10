import { KOREAN_SEARCH_ALIASES } from '@/shared/config/korean-search-aliases';
import { POPULAR_CRYPTOS } from '@/shared/config/popular-cryptos';
import { POPULAR_TICKERS } from '@/shared/config/popular-tickers';
import { koreanSearchKey } from './koreanSearchKey';

export interface ScorableResult {
    symbol: string;
    name: string;
    koreanName?: string;
}

const POPULAR_STOCK_SET = new Set<string>(POPULAR_TICKERS);
const POPULAR_CRYPTO_SET = new Set<string>(POPULAR_CRYPTOS);

export function isPopularSymbol(symbol: string): boolean {
    return POPULAR_STOCK_SET.has(symbol) || POPULAR_CRYPTO_SET.has(symbol);
}

export const EXACT_MATCH_SCORE = 100;
export const PREFIX_MATCH_SCORE = 70;
export const SUBSTRING_MATCH_SCORE = 40;
export const FALLBACK_SCORE = 10;
export const POPULAR_BONUS = 15;
/**
 * 검색 별칭의 접두·부분 일치 점수. 정확 일치(100)와 이름 필드의 부분 일치(40)보다 낮고 폴백(10)보다 높다 —
 * 별칭 줄임말(`엘지엔솔`)의 앞부분만 친 질의(`엘지엔`)로 찾은 종목이 순위에서 꼴찌로 밀리지 않게 하되, 이름 필드로
 * 맞은 종목을 앞지르지는 않게 한다.
 */
export const ALIAS_PARTIAL_MATCH_SCORE = 30;
/**
 * 별칭을 부분 일치로 인정하는 최소 질의 길이(검색 키 기준 글자 수). 한 글자(`삼`)는 별칭(`삼전`·`삼바`)에 닿는 종목이
 * 너무 많아 기존 순위를 흔든다.
 */
export const ALIAS_PARTIAL_MIN_QUERY_LENGTH = 2;

/** 인기 종목 순위 — 주식 → 암호화폐 순으로 `POPULAR_*` 배열의 선언 순서를 따른다. */
const POPULAR_RANK = new Map<string, number>(
    [...POPULAR_TICKERS, ...POPULAR_CRYPTOS].map((symbol, index) => [
        symbol,
        index,
    ])
);

/** 인기 종목이 아니거나 어느 필드도 일치하지 않을 때의 "가장 나쁜" 값. */
const WORST_RANK = Number.MAX_SAFE_INTEGER;

/** 일치한 필드가 없을 때의 길이. 동률 처리에서 가장 뒤로 보낸다. */
const NO_MATCH_LENGTH = Number.MAX_SAFE_INTEGER;

function fieldScore(field: string, q: string): number {
    // Empty query is not a meaningful match — every field startsWith(''), which would
    // incorrectly score everything as PREFIX_MATCH_SCORE; guard before substring tests.
    if (q === '') return 0;
    const f = field.toLowerCase();
    if (f === q) return EXACT_MATCH_SCORE;
    if (f.startsWith(q)) return PREFIX_MATCH_SCORE;
    if (f.includes(q)) return SUBSTRING_MATCH_SCORE;
    return 0;
}

/** 별칭 검색 키 하나가 질의 키에 얻는 점수. 정확 일치 > 접두·부분 일치(두 글자 이상) > 0. */
function aliasScore(aliasKey: string, queryKey: string): number {
    if (queryKey === '') return 0;
    if (aliasKey === queryKey) return EXACT_MATCH_SCORE;
    return queryKey.length >= ALIAS_PARTIAL_MIN_QUERY_LENGTH &&
        aliasKey.includes(queryKey)
        ? ALIAS_PARTIAL_MATCH_SCORE
        : 0;
}

/** 점수와 함께 동률 처리에 쓰는 "가장 잘 맞은 필드의 길이". */
export interface RelevanceMatch {
    score: number;
    /**
     * 최고 점수를 낸 필드 중 **가장 짧은** 필드의 길이. 일치한 필드가 없으면(폴백)
     * `NO_MATCH_LENGTH`.
     *
     * 접두 일치끼리 동점이면(`삼성` → 삼성전자·삼성SDI·삼성바이오로직스가 전부 70) 질의가 이름의
     * 더 큰 부분을 차지하는 쪽이 사용자가 찾는 것일 가능성이 높다 — 그래서 짧은 이름이 먼저다.
     */
    matchLength: number;
}

/**
 * Score a single search result against the query and report how long the best-matching
 * field was (see {@link RelevanceMatch.matchLength}).
 *
 * Scoring rules (case-insensitive), best match wins across all fields
 * (koreanName / symbol / name):
 * - Exact field match       → EXACT_MATCH_SCORE
 * - Field starts with query → PREFIX_MATCH_SCORE
 * - Field contains query    → SUBSTRING_MATCH_SCORE
 * - No match in any field   → FALLBACK_SCORE floor (the upstream search returned this result
 *                             but the displayed fields don't literally contain the query —
 *                             e.g. matched on an English name the user didn't type, or a field
 *                             changed by koreanName enrichment.)
 * - Popular bonus           → +POPULAR_BONUS on top of base
 *
 * Edge case — empty/whitespace-only query: after `.trim()` the query becomes `''`.
 * `fieldScore` guards this early (returns 0 for every field), so the base never rises
 * above FALLBACK_SCORE, and the score is FALLBACK_SCORE (+ popular bonus). The only
 * active caller (`searchTicker`) short-circuits before an empty query reaches here,
 * but the guard makes the function self-defending.
 */
export function matchSearchRelevance(
    result: ScorableResult,
    query: string,
    isPopular: boolean,
    queryKey: string = koreanSearchKey(query)
): RelevanceMatch {
    const q = query.toLowerCase().trim();
    const fields = [result.koreanName, result.symbol, result.name].filter(
        (f): f is string => Boolean(f)
    );

    // 검색 별칭(`엔솔` → LG에너지솔루션)은 후보를 넓힐 뿐 아니라 순위에도 반영돼야 한다.
    // 안 그러면 별칭으로 정확히 찾은 종목이 이름 속에 그 글자를 품은 다른 종목(`케이엔솔`,
    // 부분 일치 40점)에게 밀린다. 정확 일치는 EXACT 점수다. 접두·부분 일치는 질의가 두 글자 이상일 때만
    // 낮은 점수({@link ALIAS_PARTIAL_MATCH_SCORE})를 준다 — 한 글자 질의(`삼`)가 `삼전`에 걸리면 기존 순위가
    // 바뀌고, 낮은 점수는 정확 일치와 이름 필드 일치가 항상 앞서게 한다. 매칭 규칙(`koreanSearchKey`)과 같은
    // 키로 비교하며, 질의 키는 `rankByRelevance`가 질의당 한 번만 만들어 넘긴다.
    const aliasScored = (KOREAN_SEARCH_ALIASES.get(result.symbol) ?? []).map(
        alias => ({
            length: alias.length,
            score: aliasScore(koreanSearchKey(alias), queryKey),
        })
    );
    const scored = [
        ...fields.map(field => ({
            length: field.length,
            score: fieldScore(field, q),
        })),
        ...aliasScored,
    ];
    const base = Math.max(FALLBACK_SCORE, ...scored.map(f => f.score));

    // 폴백(base가 어느 필드 점수와도 같지 않은 경우)에는 일치한 필드가 없다.
    const matchedLengths = scored
        .filter(f => f.score === base)
        .map(f => f.length);
    const popularBonus = isPopular ? POPULAR_BONUS : 0;
    return {
        score: base + popularBonus,
        matchLength:
            matchedLengths.length === 0
                ? NO_MATCH_LENGTH
                : Math.min(...matchedLengths),
    };
}

/** Score only — see {@link matchSearchRelevance} for the rules. */
export function scoreSearchRelevance(
    result: ScorableResult,
    query: string,
    isPopular: boolean
): number {
    return matchSearchRelevance(result, query, isPopular).score;
}

/**
 * Re-rank a deduplicated result list by relevance.
 *
 * Order: score DESC, then — for equal scores — shorter best-matching field first
 * (`삼성` → 삼성전자 before 삼성바이오로직스), then lower index in the popular lists
 * first (`POPULAR_TICKERS`, then `POPULAR_CRYPTOS`), then input order. The last key is
 * explicit rather than leaning on sort stability so the ranking never depends on the
 * engine; it is what keeps DB order for results nothing else can tell apart.
 * Does NOT slice — caller is responsible for capping to MAX_SEARCH_RESULTS.
 *
 * Generic over `T extends ScorableResult` so the input element type flows through to the
 * return (a `TickerSearchResult[]` in, a `TickerSearchResult[]` out), while still accepting
 * any list whose elements expose the scored fields. This keeps `ScorableResult` as the single
 * shared contract between the scorer and the ranker rather than a parallel narrower type.
 */
export function rankByRelevance<T extends ScorableResult>(
    results: T[],
    query: string
): T[] {
    const queryKey = koreanSearchKey(query);
    return results
        .map((result, index) => ({
            result,
            index,
            popularRank: POPULAR_RANK.get(result.symbol) ?? WORST_RANK,
            ...matchSearchRelevance(
                result,
                query,
                isPopularSymbol(result.symbol),
                queryKey
            ),
        }))
        .toSorted(
            (a, b) =>
                b.score - a.score ||
                a.matchLength - b.matchLength ||
                a.popularRank - b.popularRank ||
                a.index - b.index
        )
        .map(s => s.result);
}
