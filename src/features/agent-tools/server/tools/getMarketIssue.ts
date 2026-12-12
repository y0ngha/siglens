import 'server-only';
import { getTranslations } from 'next-intl/server';
import {
    loadActiveIssuesStatic,
    loadIssuePageStatic,
    loadPublicIssueListStatic,
    type IssuePageData,
} from '@/entities/market-issue/api/marketIssueStaticCache';
import {
    isValidIssueSlug,
    marketIssuePath,
} from '@/entities/market-issue/lib/issuePaths';
import type { IssueLabelTranslator } from '@/entities/market-issue/lib/issueReactionLabels';
import {
    firstSentence,
    type IssueListItem,
} from '@/entities/market-issue/lib/issueSummaries';
import { buildIssueDetail } from '@/features/agent-tools/lib/marketIssueView';
import type { ToolExecutor } from '@/features/agent-tools/model';
import {
    GET_MARKET_ISSUE_TOOL,
    MARKET_ISSUE_QUERY_MAX_CHARS,
} from '@/features/agent-tools/spec/getMarketIssue';
import { MARKET_ISSUE_RESULT_NOTES } from '@/features/agent-tools/spec/resultNotes';
import {
    MARKET_ISSUE_MARKETS,
    type MarketIssueMarket,
} from '@/shared/config/marketIssues';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';
import { SITE_URL } from '@/shared/lib/seo';

/** 질의 일치 결과 중 `others`로 알리는 수. 가장 잘 맞는 한 건은 상세로 싣는다. */
const OTHER_MATCHES_LIMIT = 3;

const issueUrl = (slug: string): string =>
    `${SITE_URL}${marketIssuePath(slug)}`;

function isMarket(value: unknown): value is MarketIssueMarket {
    return MARKET_ISSUE_MARKETS.some(market => market === value);
}

/** 질의어를 소문자 낱말로 나눈다. 한 글자 낱말은 두 글자 이상 낱말이 있을 때만 버린다(`금`처럼 한 글자가 뜻일 수 있다). */
function queryTokens(query: string): string[] {
    const tokens = query
        .normalize('NFC')
        .toLowerCase()
        .split(/\s+/u)
        .filter(token => token !== '');
    const long = tokens.filter(token => [...token].length >= 2);
    return long.length > 0 ? long : tokens;
}

interface Scored {
    item: IssueListItem;
    titleHits: number;
    hits: number;
}

/**
 * 제목·요약에서 질의어가 맞은 낱말 수로 줄 세운다. 낱말의 절반 이상(올림)이 제목이나 요약에 있어야 일치로 본다 —
 * "연준 금리 인상"처럼 모델이 덧붙인 낱말 하나가 이슈를 놓치게 하지 않는다. 같은 점수면 마지막 기사가 늦은 이슈가 앞선다.
 */
function matchIssues(
    items: readonly IssueListItem[],
    query: string
): IssueListItem[] {
    // 호출부가 `query.trim() !== ''`를 먼저 검사하므로 낱말이 하나는 있다(`trim`과 `\s`는 같은 공백 집합이다).
    const tokens = queryTokens(query);
    const needed = Math.ceil(tokens.length / 2);
    return items
        .map((item): Scored => {
            const title = item.titleKo.normalize('NFC').toLowerCase();
            const summary = item.summaryKo.normalize('NFC').toLowerCase();
            return {
                item,
                titleHits: tokens.filter(token => title.includes(token)).length,
                hits: tokens.filter(
                    token => title.includes(token) || summary.includes(token)
                ).length,
            };
        })
        .filter(scored => scored.hits >= needed)
        .toSorted(
            (a, b) =>
                b.titleHits - a.titleHits ||
                b.hits - a.hits ||
                b.item.lastSeen.localeCompare(a.item.lastSeen)
        )
        .map(scored => scored.item);
}

/** 반응 표 라벨 번역자. 못 읽으면 지표 키를 그대로 쓰는 번역자로 낮춘다(이슈 본문은 한국어 전용이다). */
async function labelTranslator(): Promise<IssueLabelTranslator> {
    try {
        const t = await getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'entities.market-issue.labels',
        });
        return t as IssueLabelTranslator;
    } catch (error) {
        logToolDegrade(GET_MARKET_ISSUE_TOOL, 'reaction labels', error);
        return key => key;
    }
}

async function detailOf(
    asOf: string,
    page: IssuePageData,
    mode: 'slug' | 'query',
    others: readonly IssueListItem[]
): Promise<Record<string, unknown>> {
    const labels = await labelTranslator();
    const { issue, hasExplainer, hasReaction } = buildIssueDetail({
        issue: page.issue,
        articles: page.articles,
        url: issueUrl(page.issue.slug),
        labels,
    });
    const notes = [
        ...(hasExplainer ? [] : [MARKET_ISSUE_RESULT_NOTES.explainerAbsent]),
        ...(hasReaction ? [] : [MARKET_ISSUE_RESULT_NOTES.reactionAbsent]),
    ];
    return {
        asOf,
        found: true,
        mode,
        issue,
        ...(others.length === 0
            ? {}
            : {
                  others: others.slice(0, OTHER_MATCHES_LIMIT).map(item => ({
                      slug: item.slug,
                      title: item.titleKo,
                      url: issueUrl(item.slug),
                  })),
              }),
        ...(notes.length > 0 && { notes }),
    };
}

function marketsOf(market: unknown): readonly MarketIssueMarket[] {
    return isMarket(market) ? [market] : MARKET_ISSUE_MARKETS;
}

/** 활성 이슈 목록(시장별 최대 3건, 띠와 같은 캐시). */
async function activeList(
    asOf: string,
    markets: readonly MarketIssueMarket[]
): Promise<Record<string, unknown>> {
    const loads = await Promise.all(
        markets.map(async market => ({
            market,
            load: await loadActiveIssuesStatic(market),
        }))
    );
    const issues = loads.flatMap(({ market, load }) =>
        load.status === 'found'
            ? load.value.map(issue => ({
                  market,
                  slug: issue.slug,
                  title: issue.titleKo,
                  summary: firstSentence(issue.summaryKo),
                  url: issueUrl(issue.slug),
              }))
            : []
    );
    if (
        issues.length === 0 &&
        loads.some(({ load }) => load.status === 'degraded')
    )
        return { asOf, found: false, reason: 'unavailable' };
    return { asOf, found: true, mode: 'active', issues };
}

/** 질의로 이슈 한 건을 찾는다: 시장별 공개 이슈 목록(데이터 캐시)에서 제목·요약 일치 순으로 고른다. */
async function byQuery(
    asOf: string,
    query: string,
    markets: readonly MarketIssueMarket[]
): Promise<Record<string, unknown>> {
    const loads = await Promise.all(
        markets.map(market => loadPublicIssueListStatic(market))
    );
    const items = loads.flatMap(load =>
        load.status === 'found' ? load.value : []
    );
    const [best, ...rest] = matchIssues(items, query);
    if (best === undefined)
        return {
            asOf,
            found: false,
            reason: loads.some(load => load.status === 'degraded')
                ? 'unavailable'
                : 'no_match',
        };
    const page = await loadIssuePageStatic(best.slug);
    if (page.status === 'degraded')
        return { asOf, found: false, reason: 'unavailable' };
    if (page.status === 'missing')
        return { asOf, found: false, reason: 'not_found' };
    return detailOf(asOf, page.value, 'query', rest);
}

/**
 * 공개된 주요 이슈. 인자가 없으면 활성 이슈 목록, `slug`면 그 이슈, `query`면 제목·요약이 가장 잘 맞는 이슈 한 건과 다른 일치를
 * 돌려준다. 화면(`/market/issues`)과 같은 정적 캐시 로더만 읽고(공개 이슈만: 후보·미검증은 `missing`) 새 DB·외부 호출이 없다.
 * 읽기가 실패하면 "이슈가 없다"가 아니라 `unavailable`로 돌려 모델이 없다고 단정하지 않게 한다(SERVER.md#SA-18).
 */
export const getMarketIssueTool: ToolExecutor = async args => {
    const { slug, query, market } = args;
    if (
        (slug !== undefined &&
            (typeof slug !== 'string' || !isValidIssueSlug(slug))) ||
        (query !== undefined &&
            (typeof query !== 'string' ||
                query.trim() === '' ||
                query.length > MARKET_ISSUE_QUERY_MAX_CHARS)) ||
        (market !== undefined && !isMarket(market))
    )
        return { error: 'invalid_args' };
    const asOf = new Date().toISOString();
    try {
        if (typeof slug === 'string') {
            const page = await loadIssuePageStatic(slug);
            if (page.status === 'degraded')
                return { asOf, found: false, reason: 'unavailable' };
            if (page.status === 'missing')
                return { asOf, found: false, reason: 'not_found' };
            return await detailOf(asOf, page.value, 'slug', []);
        }
        if (typeof query === 'string')
            return await byQuery(asOf, query, marketsOf(market));
        return await activeList(asOf, marketsOf(market));
    } catch (error) {
        logToolDegrade(GET_MARKET_ISSUE_TOOL, 'market issue read', error);
        return { asOf, found: false, reason: 'unavailable' };
    }
};
