import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import {
    buildCollectionBreadcrumbJsonLd,
    buildCollectionJsonLd,
} from '@/app/[locale]/market/_lib/collectionJsonLd';
import { buildDailyMetadata } from '@/app/[locale]/market/daily/_lib/dailyMetadata';
import { loadMarketHubItemsStatic } from '@/entities/market-article/api/loadMarketHubItems';
import { loadMonthCountsStatic } from '@/entities/market-article/api/marketArticleStaticCache';
import {
    marketDailyMarketHubPath,
    marketDailyPathOf,
} from '@/entities/market-article/lib/articlePaths';
import {
    hasIndexableArticle,
    isArticleIndexable,
} from '@/entities/market-article/lib/isArticleIndexable';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import type { MarketArticleMarketValue } from '@/shared/db/constants';
import {
    DEFAULT_LOCALE,
    resolveLocale,
    type Locale,
} from '@/shared/i18n/locales';
import {
    parseArchiveMonthKey,
    type ArchiveMonth,
} from '@/shared/lib/archiveMonth';
import { withMarketRssLink } from '@/shared/lib/withMarketRssLink';
import { JsonLd } from '@/shared/ui/JsonLd';
import { marketName } from '@/views/market-daily/lib/marketName';
import { MarketDailyMarketHubPage } from '@/views/market-daily/MarketDailyMarketHubPage';

async function translators() {
    return Promise.all([
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'views.market-daily',
        }),
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'app.market.daily',
        }),
    ]);
}

/**
 * 시장 허브 설명. 키는 리터럴이라 시장마다 분기한다(`i18n:extract`가 변수로 건넨 키를 못 본다, `I18N.md#I18-18`).
 */
function hubDescription(
    market: MarketArticleMarketValue,
    tSeo: Awaited<ReturnType<typeof translators>>[1]
): string {
    return market === 'kr'
        ? tSeo('marketHubDescriptionKr')
        : tSeo('marketHubDescriptionUs');
}

/**
 * `/market/daily/<시장>`의 메타데이터. 색인 대상 글이 하나도 없으면(빈 화면, 읽기 실패, 표만 있는 글뿐) noindex다 — 본문과 구조화
 * 데이터와 사이트맵(`buildMarketHubSitemapEntries`)이 같은 술어와 같은 창(`hasIndexableArticle`, 최근
 * `MARKET_ARTICLE_SITEMAP_DAYS`일)을 본다. canonical은 한국어 주소이고 RSS 발견 링크는 시장 전용 피드다.
 */
export async function marketHubMetadata(
    params: Promise<{ locale: string }>,
    market: MarketArticleMarketValue
): Promise<Metadata> {
    const locale = resolveLocale((await params).locale);
    const [[t, tSeo], hub] = await Promise.all([
        translators(),
        loadMarketHubItemsStatic(market),
    ]);
    const index = hasIndexableArticle(hub.items);
    return withMarketRssLink(
        buildDailyMetadata({
            locale,
            path: marketDailyMarketHubPath(market),
            title: t('marketHubTitle', { market: marketName(market, t) }),
            description: hubDescription(market, tSeo),
            index,
            type: 'website',
            absoluteTitle: false,
            ownImage: true,
        }),
        locale,
        index
    );
}

/** 글이 있는 달(최근 달이 먼저). 못 읽거나 없으면 빈 배열이라 달 링크 구역만 빠진다(보강이라 재생성 주기를 낮추지 않는다). */
async function loadMonths(
    market: MarketArticleMarketValue
): Promise<ArchiveMonth[]> {
    const load = await loadMonthCountsStatic(market);
    if (load.status !== 'found') return [];
    return load.value.flatMap(count => {
        const archive = parseArchiveMonthKey(count.month);
        return archive === null ? [] : [archive];
    });
}

/**
 * `/market/daily/<시장>` 본문. 목록을 못 읽었으면(`degraded`) 일부가 빠진 허브가 1시간 굳지 않게 이 렌더의 재생성 주기를 짧게 건다.
 * 구조화 데이터는 메타데이터가 noindex를 거는 것과 같은 판정이고 한국어 화면에만 낸다.
 */
export async function renderMarketHub(
    locale: Locale,
    market: MarketArticleMarketValue
) {
    const [[t, tSeo], hub, months] = await Promise.all([
        translators(),
        loadMarketHubItemsStatic(market),
        loadMonths(market),
    ]);
    if (hub.status === 'degraded') await shortenRevalidateForRuntimeDegrade();

    const name = t('marketHubTitle', { market: marketName(market, t) });
    const emitJsonLd =
        locale === DEFAULT_LOCALE && hasIndexableArticle(hub.items);
    return (
        <>
            {emitJsonLd && (
                <>
                    <JsonLd
                        data={buildCollectionJsonLd({
                            path: marketDailyMarketHubPath(market),
                            name,
                            description: hubDescription(market, tSeo),
                            items: hub.items
                                .filter(isArticleIndexable)
                                .map(item => ({
                                    name: item.title,
                                    path: marketDailyPathOf(item),
                                })),
                        })}
                    />
                    <JsonLd
                        data={buildCollectionBreadcrumbJsonLd([
                            {
                                name: t('hubTitle'),
                                path: marketDailyMarketHubPath('us'),
                            },
                            {
                                name,
                                path: marketDailyMarketHubPath(market),
                            },
                        ])}
                    />
                </>
            )}
            <MarketDailyMarketHubPage
                locale={locale}
                market={market}
                items={hub.items}
                months={months}
            />
        </>
    );
}
