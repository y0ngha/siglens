import 'server-only';
import {
    loadRecentMarketArticlesStatic,
    loadRecentPreopenArticlesStatic,
    MARKET_ARTICLE_LIST_LIMIT,
} from '@/entities/market-article/api/marketArticleStaticCache';
import { marketDailyPathOf } from '@/entities/market-article/lib/articlePaths';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import { loadActiveIssuesStatic } from '@/entities/market-issue/api/marketIssueStaticCache';
import { marketIssuePath } from '@/entities/market-issue/lib/issuePaths';
import { firstSentence } from '@/entities/market-issue/lib/issueSummaries';
import type { MarketIssueMarket } from '@/shared/config/marketIssues';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';
import { SITE_URL } from '@/shared/lib/seo';

/** 시장 개요에 싣는 활성 이슈 수 상한. 화면의 띠(`MARKET_ISSUE_ACTIVE_LIMIT`)와 같다. */
const ACTIVE_ISSUES_MAX = 3;

/** `activeIssues`의 한 건: 제목과 한 줄 요약과 주소. 모델이 시장을 요약하다 이슈를 링크로 건넨다. */
export interface ActiveIssueField {
    readonly title: string;
    readonly summary: string;
    readonly url: string;
}

/** `latestArticle`: 가장 최근에 발행된 시장 글(마감 또는 장 시작 전). */
export interface LatestArticleField {
    readonly title: string;
    readonly url: string;
    readonly publishedAt: string;
}

/**
 * 지금 시장을 움직이는 공개 이슈(최대 3건). 읽지 못했거나 이슈가 없으면 빈 배열이고 호출한 도구의 나머지 결과는 막지
 * 않는다(실패는 기록만 한다). 이슈 목록은 데이터 캐시를 거치는 읽기라 LLM·외부 호출이 없다.
 */
export async function readActiveIssuesField(
    tool: string,
    market: MarketIssueMarket
): Promise<ActiveIssueField[]> {
    try {
        const load = await loadActiveIssuesStatic(market);
        if (load.status !== 'found') return [];
        return load.value.slice(0, ACTIVE_ISSUES_MAX).map(issue => ({
            title: issue.titleKo,
            summary: firstSentence(issue.summaryKo),
            url: `${SITE_URL}${marketIssuePath(issue.slug)}`,
        }));
    } catch (error) {
        logToolDegrade(tool, 'active issues', error);
        return [];
    }
}

function publishedAtOf(article: MarketArticleListItem): string | null {
    return article.status === 'published' ? article.publishedAt : null;
}

/**
 * 가장 최근에 발행된 시장 글. 마감 글과 장 시작 전 글 중 발행 시각이 늦은 쪽이다(`data_only`처럼 본문이 없는 글은
 * 링크로 권하지 않는다). 허브와 같은 목록 캐시를 읽는다. 없거나 읽지 못하면 `null`이다.
 */
export async function readLatestArticleField(
    tool: string
): Promise<LatestArticleField | null> {
    try {
        const [close, preopen] = await Promise.all([
            loadRecentMarketArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
            loadRecentPreopenArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
        ]);
        const candidates = [close, preopen].flatMap(load =>
            load.status === 'found' ? load.value : []
        );
        const latest = candidates
            .flatMap(article => {
                const publishedAt = publishedAtOf(article);
                return publishedAt === null ? [] : [{ article, publishedAt }];
            })
            .toSorted((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0];
        if (latest === undefined) return null;
        return {
            title: latest.article.title,
            url: `${SITE_URL}${marketDailyPathOf(latest.article)}`,
            publishedAt: latest.publishedAt,
        };
    } catch (error) {
        logToolDegrade(tool, 'latest market article', error);
        return null;
    }
}
