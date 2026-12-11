import { loadGuideCatalog } from '@/entities/guide/api';
import type { RssItem } from '@/entities/rss-feed/model';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { guideEntryPath } from '@/shared/lib/guidePaths';
import { SITE_URL } from '@/shared/lib/seo';
import { MARKET_FEED_CATEGORY, MARKET_FEED_CREATOR } from '../marketFeedLabels';
import { toDescription } from './buildRssItem';

/** 피드에 싣는 시장 용어 해설 수. */
export const MACRO_EXPLAINER_RSS_LIMIT = 30;

/**
 * 생성된 시장 용어 해설(`/guide/macro/<slug>`)의 RSS 항목. 색인 대상(`indexable`)이고 사이트맵이 선언한 주소인 해설만 싣는다.
 * `pubDate`는 해설의 갱신 시각이다. **못 읽어도 던지지 않고 빈 배열이다**(카탈로그가 없으면 항목이 없는 것과 같다).
 */
export async function loadMacroExplainerRssItems(
    declaredUrls: ReadonlySet<string>
): Promise<RssItem[]> {
    try {
        const catalog = await loadGuideCatalog(DEFAULT_LOCALE);
        if (catalog === null) return [];
        return catalog.entries
            .filter(entry => entry.category === 'macro' && entry.indexable)
            .flatMap((entry): RssItem[] => {
                const link = `${SITE_URL}${guideEntryPath(entry.category, entry.slug)}`;
                const pubDate = new Date(entry.updatedAt);
                const description = toDescription(entry.summary);
                if (
                    !declaredUrls.has(link) ||
                    Number.isNaN(pubDate.getTime()) ||
                    description === ''
                )
                    return [];
                return [
                    {
                        title: entry.title,
                        link,
                        guid: link,
                        pubDate,
                        description,
                        categories: [MARKET_FEED_CATEGORY.glossary],
                        creator: MARKET_FEED_CREATOR,
                    },
                ];
            })
            .toSorted((a, b) => b.pubDate.getTime() - a.pubDate.getTime())
            .slice(0, MACRO_EXPLAINER_RSS_LIMIT);
    } catch (error) {
        console.error(
            '[rss] macro explainers failed:',
            redactDbErrorForLog(error)
        );
        return [];
    }
}
