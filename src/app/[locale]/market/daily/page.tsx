import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { buildDailyMetadata } from '@/app/[locale]/market/daily/_lib/dailyMetadata';
import {
    loadRecentKrArticlesStatic,
    loadRecentKrPreopenArticlesStatic,
    loadRecentMarketArticlesStatic,
    loadRecentPreopenArticlesStatic,
    MARKET_ARTICLE_LIST_LIMIT,
} from '@/entities/market-article/api/marketArticleStaticCache';
import { MARKET_DAILY_PATH } from '@/entities/market-article/lib/articlePaths';
import { hasIndexableArticle } from '@/entities/market-article/lib/isArticleIndexable';
import { mergeHubItems } from '@/entities/market-article/lib/mergeHubItems';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { DEFAULT_LOCALE, resolveLocale } from '@/shared/i18n/locales';
import { enterLocale } from '@/shared/lib/enterLocale';
import { withMarketRssLink } from '@/shared/lib/withMarketRssLink';
import { JsonLd } from '@/shared/ui/JsonLd';
import {
    buildMarketDailyBreadcrumbJsonLd,
    buildMarketDailyHubJsonLd,
} from '@/views/market-daily/lib/articleJsonLd';
import { MarketDailyHubPage } from '@/views/market-daily/MarketDailyHubPage';

// 1h — 새 글은 발행 때 태그로 무효화되므로 시간 기반은 상한선일 뿐이다. 글이 DB에 있어 리터럴이어야 ISR이 걸린다
// (src/app/CLAUDE.md#AP-1: import한 상수로 두면 조용히 무시된다).
export const revalidate = 3600;

interface DailyHubRouteProps {
    readonly params: Promise<{ locale: string }>;
}

/**
 * 허브 목록: 미국·한국의 장 마감 글과 장 시작 전 글을 합친다. 일부 목록이 없어도(스위치가 꺼져 있거나 아직 글이 없다 =
 * `missing`) 허브가 나머지 글로 서므로 그 목록은 빈 것으로 본다. 반대로 어느 한 목록이라도 **읽지 못했으면**(`degraded`)
 * 허브 전체를 `degraded`로 본다 — 못 읽은 목록이 빠진 허브가 1시간 굳으면 한국 글이 그만큼 안 보이므로 재생성 주기를 짧게
 * 건다. 읽기 실패(`degraded`)가 아닌 상태는 허브의 상태를 바꾸지 않는다.
 */
async function loadHubItems() {
    const loads = await Promise.all([
        loadRecentMarketArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
        loadRecentPreopenArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
        loadRecentKrArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
        loadRecentKrPreopenArticlesStatic(MARKET_ARTICLE_LIST_LIMIT),
    ]);
    const items = mergeHubItems(
        ...loads.map(load => (load.status === 'found' ? load.value : []))
    );
    const [close] = loads;
    const degraded = loads.some(load => load.status === 'degraded');
    return { status: degraded ? ('degraded' as const) : close.status, items };
}

/**
 * 허브 메타데이터. 색인 대상 글이 하나도 없으면(빈 화면, 읽기 실패, 표만 있는 글뿐) noindex다 — 본문(`MarketDailyHubPage`)과
 * 구조화 데이터와 사이트맵이 같은 술어와 같은 창(`hasIndexableArticle`, 최근 `MARKET_ARTICLE_SITEMAP_DAYS`일)을 본다.
 */
export async function generateMetadata({
    params,
}: DailyHubRouteProps): Promise<Metadata> {
    const locale = resolveLocale((await params).locale);
    const [t, tSeo, load] = await Promise.all([
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'views.market-daily',
        }),
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'app.market.daily',
        }),
        loadHubItems(),
    ]);
    const index = hasIndexableArticle(load.items);
    // RSS 발견 링크는 시장 전용 피드(`/rss/market.xml`)다 — 허브가 모으는 글이 그 피드에 있다.
    return withMarketRssLink(
        buildDailyMetadata({
            locale,
            path: MARKET_DAILY_PATH,
            title: t('hubTitle'),
            description: tSeo('hubDescription'),
            index,
            type: 'website',
            absoluteTitle: false,
            ownImage: true,
        }),
        locale,
        index
    );
}

/** 시장 글 허브 — 읽기에 실패하면 빈 화면으로 내리고 이 렌더의 재생성 주기를 짧게 건다(빈 화면이 1시간 굳지 않게). */
export default async function MarketDailyHubRoute({
    params,
}: DailyHubRouteProps) {
    const locale = enterLocale((await params).locale);
    const { status, items } = await loadHubItems();
    if (status === 'degraded') await shortenRevalidateForRuntimeDegrade();

    const [t, tSeo] = await Promise.all([
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'views.market-daily',
        }),
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'app.market.daily',
        }),
    ]);
    return (
        <>
            {/* 메타데이터가 noindex를 거는 것과 같은 술어로 구조화 데이터를 끈다. */}
            {hasIndexableArticle(items) && (
                <>
                    <JsonLd
                        data={buildMarketDailyHubJsonLd({
                            name: t('hubTitle'),
                            description: tSeo('hubDescription'),
                            items,
                        })}
                    />
                    <JsonLd
                        data={buildMarketDailyBreadcrumbJsonLd(t('hubTitle'))}
                    />
                </>
            )}
            <MarketDailyHubPage locale={locale} items={items} />
        </>
    );
}
