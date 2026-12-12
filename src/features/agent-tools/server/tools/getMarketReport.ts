import 'server-only';
import {
    loadKrMarketArticleStatic,
    loadKrMarketPreopenArticleStatic,
    loadMarketArticleStatic,
    loadMarketPreopenArticleStatic,
    loadRecentKrArticlesStatic,
    loadRecentKrPreopenArticlesStatic,
    loadRecentMarketArticlesStatic,
    loadRecentPreopenArticlesStatic,
    MARKET_ARTICLE_LIST_LIMIT,
    type MarketArticleLoad,
} from '@/entities/market-article/api/marketArticleStaticCache';
import {
    marketDailyMarketHubPath,
    marketDailyPathOf,
    parseArticleDateParam,
} from '@/entities/market-article/lib/articlePaths';
import type {
    MarketArticleListItem,
    MarketArticleRecordOf,
} from '@/entities/market-article/model';
import { marketIssuePath } from '@/entities/market-issue/lib/issuePaths';
import {
    buildReportTables,
    fitTablesToBudget,
    type ReportSnapshot,
} from '@/features/agent-tools/lib/marketReportView';
import { AGGREGATE_RESULT_MAX_CHARS } from '@/features/agent-tools/lib/truncate';
import type { ToolExecutor } from '@/features/agent-tools/model';
import { GET_MARKET_REPORT_TOOL } from '@/features/agent-tools/spec/getMarketReport';
import { MARKET_REPORT_RESULT_NOTES } from '@/features/agent-tools/spec/resultNotes';
import type {
    MarketArticleKindValue,
    MarketArticleMarketValue,
} from '@/shared/db/constants';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';
import { SITE_URL } from '@/shared/lib/seo';

const MARKETS: readonly MarketArticleMarketValue[] = ['us', 'kr'];
const KINDS: readonly MarketArticleKindValue[] = ['close', 'preopen'];

type ReportRecord = MarketArticleRecordOf<ReportSnapshot>;

function isMarket(value: unknown): value is MarketArticleMarketValue {
    return MARKETS.some(market => market === value);
}

function isKind(value: unknown): value is MarketArticleKindValue {
    return KINDS.some(kind => kind === value);
}

/** 시장·종류마다 허브와 같은 최근 글 목록 캐시(표 스냅샷 없음). */
function loadList(
    market: MarketArticleMarketValue,
    kind: MarketArticleKindValue
): Promise<MarketArticleLoad<MarketArticleListItem[]>> {
    if (market === 'kr')
        return kind === 'close'
            ? loadRecentKrArticlesStatic(MARKET_ARTICLE_LIST_LIMIT)
            : loadRecentKrPreopenArticlesStatic(MARKET_ARTICLE_LIST_LIMIT);
    return kind === 'close'
        ? loadRecentMarketArticlesStatic(MARKET_ARTICLE_LIST_LIMIT)
        : loadRecentPreopenArticlesStatic(MARKET_ARTICLE_LIST_LIMIT);
}

/** 시장·종류·날짜의 글 한 건(날짜별 정적 캐시). */
function loadRecord(
    market: MarketArticleMarketValue,
    kind: MarketArticleKindValue,
    sessionDate: string
): Promise<MarketArticleLoad<ReportRecord>> {
    if (market === 'kr')
        return kind === 'close'
            ? loadKrMarketArticleStatic(sessionDate)
            : loadKrMarketPreopenArticleStatic(sessionDate);
    return kind === 'close'
        ? loadMarketArticleStatic(sessionDate)
        : loadMarketPreopenArticleStatic(sessionDate);
}

interface Candidate {
    kind: MarketArticleKindValue;
    slug: string;
    publishedAt: string;
}

/**
 * 독자에게 열린 글인가: 발행됐고(`published`, `data_only`·`failed` 제외), 발행 시각이 지금 이전이며, 세션 날짜가 그 시장의
 * 오늘 이후가 아니다(`parseArticleDateParam`이 미래·형식·범위를 거른다).
 */
function isOpenToReaders(
    item: { status: string; publishedAt: string | null; slug: string },
    market: MarketArticleMarketValue,
    now: Date
): item is { status: string; publishedAt: string; slug: string } {
    return (
        item.status === 'published' &&
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — `null`이면 `null <= 문자열`이 거짓(문자열이 NaN이 된다)이라 아래 비교가 같은 판정을 낸다(이 검사는 타입 좁히기용이다)
        item.publishedAt !== null &&
        item.publishedAt <= now.toISOString() &&
        parseArticleDateParam(item.slug, now, market) !== null
    );
}

function latestOf(candidates: readonly Candidate[]): Candidate | undefined {
    return candidates.toSorted((a, b) =>
        b.publishedAt.localeCompare(a.publishedAt)
    )[0];
}

type Selection =
    | { status: 'picked'; candidate: Candidate }
    | { status: 'not_found' }
    | { status: 'unavailable' };

/** 날짜를 못 박은 요청: 그 날짜의 글을 종류별로 읽어 발행 시각이 가장 늦은 것을 고른다. */
async function pickByDate(
    market: MarketArticleMarketValue,
    kinds: readonly MarketArticleKindValue[],
    date: string,
    now: Date
): Promise<Selection> {
    const loads = await Promise.all(
        kinds.map(async kind => ({
            kind,
            load: await loadRecord(market, kind, date),
        }))
    );
    const candidates = loads.flatMap(({ kind, load }) =>
        load.status === 'found' && isOpenToReaders(load.value, market, now)
            ? [
                  {
                      kind,
                      slug: load.value.slug,
                      publishedAt: load.value.publishedAt,
                  },
              ]
            : []
    );
    const best = latestOf(candidates);
    if (best !== undefined) return { status: 'picked', candidate: best };
    return loads.some(({ load }) => load.status === 'degraded')
        ? { status: 'unavailable' }
        : { status: 'not_found' };
}

/** 날짜 없는 요청: 허브와 같은 목록 캐시에서 발행 시각이 가장 늦은 글을 고른다. */
async function pickLatest(
    market: MarketArticleMarketValue,
    kinds: readonly MarketArticleKindValue[],
    now: Date
): Promise<Selection> {
    const loads = await Promise.all(
        kinds.map(async kind => ({ kind, load: await loadList(market, kind) }))
    );
    const candidates = loads.flatMap(({ kind, load }) =>
        load.status === 'found'
            ? load.value.flatMap(item =>
                  isOpenToReaders(item, market, now)
                      ? [
                            {
                                kind,
                                slug: item.slug,
                                publishedAt: item.publishedAt,
                            },
                        ]
                      : []
              )
            : []
    );
    const best = latestOf(candidates);
    if (best !== undefined) return { status: 'picked', candidate: best };
    return loads.some(({ load }) => load.status === 'degraded')
        ? { status: 'unavailable' }
        : { status: 'not_found' };
}

function notesFor(
    summary: string | null,
    missing: readonly string[]
): string[] {
    return [
        ...(summary === null
            ? [MARKET_REPORT_RESULT_NOTES.summaryMissing]
            : []),
        ...(missing.length === 0
            ? []
            : [MARKET_REPORT_RESULT_NOTES.itemsMissing(missing)]),
    ];
}

/**
 * 발행된 시장 글(마감·장 시작 전) 한 건의 요약과 핵심 표. 화면(`/market/daily`)과 같은 정적 캐시 로더를 읽을 뿐이라 새 DB·외부
 * 호출이 없다. 날짜가 없으면 허브와 같은 목록 캐시로 가장 최근 발행 글을 고르고, 있으면 그 날짜의 글을 날짜별 캐시로 읽는다.
 * 읽기가 실패하면 "글이 없다"가 아니라 `unavailable`로 돌려 모델이 없다고 단정하지 않게 한다(SERVER.md#SA-18).
 */
export const getMarketReportTool: ToolExecutor = async args => {
    const { market, kind, date } = args;
    if (
        !isMarket(market) ||
        (kind !== undefined && !isKind(kind)) ||
        (date !== undefined && typeof date !== 'string')
    )
        return { error: 'invalid_args' };
    const now = new Date();
    const asOf = now.toISOString();
    const kinds = kind === undefined ? KINDS : [kind];
    if (date !== undefined && parseArticleDateParam(date, now, market) === null)
        return { asOf, found: false, reason: 'not_found' };
    try {
        const pick =
            date === undefined
                ? await pickLatest(market, kinds, now)
                : await pickByDate(market, kinds, date, now);
        if (pick.status === 'not_found')
            return { asOf, found: false, reason: 'not_found' };
        if (pick.status === 'unavailable')
            return { asOf, found: false, reason: 'unavailable' };
        const { candidate } = pick;
        const load = await loadRecord(market, candidate.kind, candidate.slug);
        if (
            load.status !== 'found' ||
            !isOpenToReaders(load.value, market, now)
        )
            return { asOf, found: false, reason: 'unavailable' };
        const record = load.value;
        const summary = record.summary ?? record.narrative?.summary ?? null;
        const built = buildReportTables(
            record.data,
            slug => `${SITE_URL}${marketIssuePath(slug)}`
        );
        const { missing } = built;
        const assemble = (
            tables: Record<string, unknown>,
            omitted: readonly string[],
            shortened: readonly string[]
        ) => {
            const notes = [
                ...notesFor(summary, missing),
                ...(omitted.length === 0
                    ? []
                    : [MARKET_REPORT_RESULT_NOTES.itemsOmitted(omitted)]),
                ...(shortened.length === 0
                    ? []
                    : [MARKET_REPORT_RESULT_NOTES.listsShortened(shortened)]),
            ];
            return {
                asOf,
                found: true,
                report: {
                    market,
                    kind: candidate.kind,
                    sessionDate: record.sessionDate,
                    title: record.title,
                    publishedAt: candidate.publishedAt,
                    url: `${SITE_URL}${marketDailyPathOf(record)}`,
                    hubUrl: `${SITE_URL}${marketDailyMarketHubPath(market)}`,
                    ...(summary === null ? {} : { summary }),
                    ...tables,
                },
                ...(notes.length > 0 && { notes }),
            };
        };
        const fitted = fitTablesToBudget(
            built.tables,
            (candidate, omitted, shortened) =>
                JSON.stringify(assemble(candidate, omitted, shortened))
                    .length <= AGGREGATE_RESULT_MAX_CHARS
        );
        return assemble(fitted.tables, fitted.omitted, fitted.shortened);
    } catch (error) {
        logToolDegrade(GET_MARKET_REPORT_TOOL, 'market report read', error);
        return { asOf, found: false, reason: 'unavailable' };
    }
};
