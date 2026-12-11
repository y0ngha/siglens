import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import type { DashboardScope } from '@/shared/config/dashboardScope';
import {
    isMarketReportEnabled,
    isMarketReportKrEnabled,
} from '@/shared/config/marketArticle';
import {
    marketRssAlternateTypes,
    rssAlternateTypes,
} from '@/shared/config/rssFeed';
import type { Locale } from '@/shared/i18n/locales';
import { resolveLocale } from '@/shared/i18n/locales';
import { buildHubMetadata, localeCanonical } from '@/shared/lib/seoAlternates';
import { marketCopyFor } from './copy';
import { loadMarketSignals } from './loadMarketSignals';

/**
 * RSS 발견 링크. 시장 글이 켜진 시장은 시장 전용 피드(`/rss/market.xml`)를 건다 — `/rss.xml`은 그 시장의 허브 브리핑 항목을 뺀다
 * (`supersededHubSurfaces`와 같은 스위치). 꺼진 시장은 허브 브리핑이 `/rss.xml`에 남으므로 거기를 건다.
 */
function rssTypesFor(scopeId: DashboardScope['id'], locale: Locale) {
    const marketFeed =
        scopeId === 'kr' ? isMarketReportKrEnabled() : isMarketReportEnabled();
    return marketFeed
        ? marketRssAlternateTypes(locale)
        : rssAlternateTypes(locale);
}

/**
 * `/market`·`/market/kr`의 `generateMetadata` 본체. 두 라우트는 scope만 다르다.
 *
 * variant URL(?sector=, ?timeframe=)은 noindex 대신 clean canonical(/market)로
 * 색인 통합한다 — canonical과 noindex를 동시에 거는 신호 충돌을 제거. 단, 두
 * loader가 모두 실패해 본문이 빈 렌더로 떨어지면 economy/fear-greed와 동일하게
 * noindex + self-canonical(hreflang 없음)로 임시 상태를 색인하지 않는다.
 */
export async function marketMetadata(
    params: Promise<{ locale: string }>,
    scope: DashboardScope
): Promise<Metadata> {
    const locale = resolveLocale((await params).locale);
    const t = await getTranslations({ locale, namespace: 'shared.seo' });
    const copy = marketCopyFor(scope.id, t);
    // metadata·본문·구조화데이터가 **같은 술어**를 본다 — `loadMarketSignals` JSDoc 참조.
    const { degraded } = await loadMarketSignals(scope);
    return buildHubMetadata({
        params,
        locale,
        path: copy.path,
        title: copy.title,
        description: copy.description,
        keywords: copy.keywords,
        degraded,
        alternateTypes: rssTypesFor(scope.id, locale),
        // 허브 옆 `opengraph-image`는 로케일별 제목을 그린다 — 접두사도 그 로케일의 주소다.
        image: localeCanonical(locale, `${copy.path}/opengraph-image`),
    });
}
