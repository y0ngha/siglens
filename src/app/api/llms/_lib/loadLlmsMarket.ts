import 'server-only';
import type { LlmsMarketArticleEntry } from '@/app/api/llms/_lib/model';
import { loadGuideCatalog } from '@/entities/guide/api';
import {
    GUIDE_MACRO_HUB_INDEX_MIN_ENTRIES,
    isGuideCategoryIndexable,
} from '@/entities/guide/types';
import {
    loadRecentKrArticlesStatic,
    loadRecentMarketArticlesStatic,
    MARKET_ARTICLE_LIST_LIMIT,
    type MarketArticleLoad,
} from '@/entities/market-article/api/marketArticleStaticCache';
import { latestIndexableArticle } from '@/entities/market-article/lib/isArticleIndexable';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';

function latestOf(
    load: MarketArticleLoad<MarketArticleListItem[]>
): LlmsMarketArticleEntry[] {
    if (load.status !== 'found') return [];
    const latest = latestIndexableArticle(load.value);
    return latest === null
        ? []
        : [{ market: latest.market, slug: latest.slug, title: latest.title }];
}

/**
 * llms.txt에 싣는 시장별 가장 최근 마감 글(미국, 한국 순서). **색인 대상 글만** 싣는다(noindex인 페이지를 안내 파일이 권하면
 * 색인 지시와 어긋난다). 허브가 읽는 목록과 같은 데이터 캐시 항목이라 DB를 더 치지 않는다. 못 읽어도 던지지 않고 `[]`다 — 안내 파일
 * 전체가 500이 되는 것보다 링크 한두 개가 빠지는 쪽이 낫다.
 */
export async function loadLlmsLatestCloseArticles(): Promise<
    LlmsMarketArticleEntry[]
> {
    try {
        const [us, kr] = await Promise.all([
            loadRecentMarketArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
            loadRecentKrArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
        ]);
        return [...latestOf(us), ...latestOf(kr)];
    } catch (error) {
        console.error(
            '[llms] latest close articles failed:',
            redactDbErrorForLog(error)
        );
        return [];
    }
}

/**
 * 시장 용어 해설 허브(`/guide/macro`)가 색인 대상인가: 색인 대상 해설이 `GUIDE_MACRO_HUB_INDEX_MIN_ENTRIES`개 이상이다. 사이트맵과
 * 허브 페이지의 robots가 보는 판정(`isGuideCategoryIndexable`)과 같다. 카탈로그를 못 읽으면 `false`다.
 */
export async function loadLlmsMacroGuideIndexable(): Promise<boolean> {
    try {
        const catalog = await loadGuideCatalog(DEFAULT_LOCALE);
        if (catalog === null) return false;
        const count = catalog.entries.filter(
            entry => entry.category === 'macro' && entry.indexable
        ).length;
        return (
            count >= GUIDE_MACRO_HUB_INDEX_MIN_ENTRIES &&
            isGuideCategoryIndexable('macro', count)
        );
    } catch (error) {
        console.error('[llms] macro guide failed:', redactDbErrorForLog(error));
        return false;
    }
}
