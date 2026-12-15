import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import {
    buildCollectionBreadcrumbJsonLd,
    buildCollectionJsonLd,
} from '@/app/[locale]/market/_lib/collectionJsonLd';
import { buildDailyMetadata } from '@/app/[locale]/market/daily/_lib/dailyMetadata';
import {
    loadMonthArticlesStatic,
    type MarketArticleLoad,
} from '@/entities/market-article/api/marketArticleStaticCache';
import {
    marketDailyMarketHubPath,
    marketDailyMonthPath,
    marketDailyPathOf,
    parseArchiveMonthParams,
} from '@/entities/market-article/lib/articlePaths';
import { isArticleIndexable } from '@/entities/market-article/lib/isArticleIndexable';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { notFoundShortLived } from '@/shared/cache/notFoundShortLived';
import type { MarketArticleMarketValue } from '@/shared/db/constants';
import {
    DEFAULT_LOCALE,
    resolveLocale,
    type Locale,
} from '@/shared/i18n/locales';
import type { ArchiveMonth } from '@/shared/lib/archiveMonth';
import { withMarketRssLink } from '@/shared/lib/withMarketRssLink';
import { JsonLd } from '@/shared/ui/JsonLd';
import { marketName } from '@/views/market-daily/lib/marketName';
import { MarketArticleUnavailablePage } from '@/views/market-daily/MarketArticleUnavailablePage';
import { MarketDailyMonthPage } from '@/views/market-daily/MarketDailyMonthPage';

/**
 * 경로의 연·월로 그 달의 글을 찾는다. `generateMetadata`와 페이지가 **같은 판정**을 보도록 한 곳에 둔다.
 *
 * - 연·월 조각은 **DB를 읽기 전에** 검증한다(`parseArchiveMonthParams`: 두 자리 월, 미래 아님, 가장 이른 달 이후). 추측한 주소가
 *   DB 읽기로 번지지 않는다.
 * - 잘못된 달, 글이 하나도 없는 달은 `notFound()`다(빈 화면 200은 없다). `notFoundShortLived`로 던져 새 달의 첫 글이
 *   나온 뒤에도 엣지에 404가 남지 않게 한다.
 * - 읽기 실패는 `degraded`다 — 일시적인 DB 오류가 재생성 주기 동안 404로 굳지 않게 한다.
 *
 * 읽기는 `react.cache`로 감싼 정적 캐시라 한 요청 안에서 두 번 불러도 DB를 한 번만 친다.
 */
async function resolveMonth(
    market: MarketArticleMarketValue,
    year: string,
    month: string
): Promise<
    | {
          readonly kind: 'found';
          readonly archive: ArchiveMonth;
          readonly items: MarketArticleListItem[];
      }
    | { readonly kind: 'degraded'; readonly archive: ArchiveMonth }
> {
    const archive = parseArchiveMonthParams(year, month, new Date(), market);
    if (archive === null) return notFoundShortLived();
    const load: MarketArticleLoad<MarketArticleListItem[]> =
        await loadMonthArticlesStatic(market, archive.year, archive.month);
    if (load.status === 'missing') return notFoundShortLived();
    if (load.status === 'degraded') return { kind: 'degraded', archive };
    return { kind: 'found', archive, items: load.value };
}

function translators() {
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
 * `/market/daily/<시장>/<연>/<월>`의 메타데이터. 색인 대상 글이 하나라도 있는 달만 색인이다 — 본문·구조화 데이터·사이트맵
 * (`buildMarketMonthSitemapEntries`)이 같은 판정(`isArticleIndexable`)이다. 달이 틀렸거나 글이 없으면 메타 없이 404이고(페이지만
 * `notFound()`를 던지면 404 응답에 정상 제목이 얹힌다), 읽기에 실패하면 noindex다.
 */
export async function monthMetadata(
    params: Promise<{ locale: string; date: string; month: string }>,
    market: MarketArticleMarketValue
): Promise<Metadata> {
    const { locale: rawLocale, date: year, month } = await params;
    const locale = resolveLocale(rawLocale);
    const resolved = await resolveMonth(market, year, month);
    const [t, tSeo] = await translators();
    const name = marketName(market, t);
    const values = {
        year: resolved.archive.year,
        month: resolved.archive.month,
        market: name,
    };
    const index =
        resolved.kind === 'found' && resolved.items.some(isArticleIndexable);
    return withMarketRssLink(
        buildDailyMetadata({
            locale,
            path: marketDailyMonthPath(market, resolved.archive),
            title: t('monthTitle', values),
            description: tSeo('monthDescription', values),
            index,
            type: 'website',
            absoluteTitle: false,
        }),
        locale,
        index
    );
}

/** 월별 보관함 본문. 읽지 못했으면 안내(이 렌더의 재생성 주기를 짧게), 있으면 목록. 구조화 데이터는 색인 대상일 때 한국어 화면에만 낸다. */
export async function renderMonth(
    locale: Locale,
    market: MarketArticleMarketValue,
    year: string,
    month: string
) {
    const resolved = await resolveMonth(market, year, month);
    if (resolved.kind === 'degraded') {
        await shortenRevalidateForRuntimeDegrade();
        return <MarketArticleUnavailablePage />;
    }
    const { archive, items } = resolved;
    const [t, tSeo] = await translators();
    const name = marketName(market, t);
    const values = { year: archive.year, month: archive.month, market: name };
    const title = t('monthTitle', values);
    const indexable = items.filter(isArticleIndexable);
    return (
        <>
            {locale === DEFAULT_LOCALE && indexable.length > 0 && (
                <>
                    <JsonLd
                        data={buildCollectionJsonLd({
                            path: marketDailyMonthPath(market, archive),
                            name: title,
                            description: tSeo('monthDescription', values),
                            items: indexable.map(item => ({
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
                                name: t('marketHubTitle', { market: name }),
                                path: marketDailyMarketHubPath(market),
                            },
                            {
                                name: title,
                                path: marketDailyMonthPath(market, archive),
                            },
                        ])}
                    />
                </>
            )}
            <MarketDailyMonthPage
                market={market}
                archive={archive}
                items={items}
            />
        </>
    );
}
