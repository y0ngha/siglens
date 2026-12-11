import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import {
    articleSeoDescription,
    buildDailyMetadata,
} from '@/app/[locale]/market/daily/_lib/dailyMetadata';
import { resolveAdjacent } from '@/app/[locale]/market/daily/_lib/resolveAdjacent';
import { resolvePreopenArticle } from '@/app/[locale]/market/daily/_lib/resolveArticle';
import { resolveRelatedGuides } from '@/app/[locale]/market/daily/_lib/resolveRelatedGuides';
import { marketDailyPreopenPath } from '@/entities/market-article/lib/articlePaths';
import { isArticleIndexable } from '@/entities/market-article/lib/isArticleIndexable';
import { US_PREOPEN_KO_SCOPE } from '@/entities/market-article/model';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { DEFAULT_LOCALE, resolveLocale } from '@/shared/i18n/locales';
import { enterLocale } from '@/shared/lib/enterLocale';
import { withMarketRssLink } from '@/shared/lib/withMarketRssLink';
import { JsonLd } from '@/shared/ui/JsonLd';
import {
    buildMarketArticleJsonLd,
    buildMarketDailyBreadcrumbJsonLd,
} from '@/views/market-daily/lib/articleJsonLd';
import { MarketArticleUnavailablePage } from '@/views/market-daily/MarketArticleUnavailablePage';
import { MarketPreopenArticlePage } from '@/views/market-daily/MarketPreopenArticlePage';

// 24h — 발행된 글은 바뀌지 않고 발행이 날짜 태그로 바로 무효화한다. 글이 DB에 있어 리터럴이어야 ISR이 걸린다
// (src/app/CLAUDE.md#AP-1). 마감 글 페이지와 같은 값이다.
export const revalidate = 86400;

// 빈 배열 = on-demand ISR. 글은 하루 한 편씩 늘어 빌드에서 미리 굽지 않는다(빌드에는 DB가 없을 수 있다).
export async function generateStaticParams() {
    return [];
}

interface PreopenArticleRouteProps {
    readonly params: Promise<{ locale: string; date: string }>;
}

/**
 * 개장 전 글 메타데이터. 마감 글(`../page.tsx`)과 같은 규칙이다: 날짜가 틀렸거나 글이 없으면 메타 없이 404이고,
 * 읽기에 실패하면 허브 제목으로 noindex다.
 */
export async function generateMetadata({
    params,
}: PreopenArticleRouteProps): Promise<Metadata> {
    const { locale: rawLocale, date } = await params;
    const locale = resolveLocale(rawLocale);
    const resolved = await resolvePreopenArticle(date);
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
    if (resolved.kind === 'degraded') {
        return buildDailyMetadata({
            locale,
            path: marketDailyPreopenPath(resolved.sessionDate),
            title: t('hubTitle'),
            description: tSeo('hubDescription'),
            index: false,
            type: 'article',
        });
    }
    const { article } = resolved;
    const index = isArticleIndexable(article);
    // 시장 전용 RSS 발견 링크(`/rss/market.xml`)는 색인 대상 한국어 화면에만 건다.
    return withMarketRssLink(
        buildDailyMetadata({
            locale,
            path: marketDailyPreopenPath(article.slug),
            title: article.title,
            description: articleSeoDescription(article, date =>
                tSeo('preopenDescriptionDataOnly', { date })
            ),
            index,
            type: 'article',
            ownImage: true,
            articleTimes: {
                publishedAt: article.publishedAt,
                updatedAt: article.updatedAt,
            },
        }),
        locale,
        index
    );
}

/**
 * 미국 증시 개장 전 글 — 글이 없으면 404, 읽지 못했으면 안내(이 렌더의 재생성 주기를 짧게), 있으면 본문.
 * 구조화 데이터는 색인 대상 글에만, 한국어 화면에만 낸다(메타데이터 robots와 같은 술어).
 */
export default async function MarketDailyPreopenRoute({
    params,
}: PreopenArticleRouteProps) {
    const { locale: rawLocale, date } = await params;
    const locale = enterLocale(rawLocale);
    const resolved = await resolvePreopenArticle(date);
    if (resolved.kind === 'degraded') {
        await shortenRevalidateForRuntimeDegrade();
        return <MarketArticleUnavailablePage />;
    }
    const { article } = resolved;

    const [t, tSeo, relatedGuides, adjacent] = await Promise.all([
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'views.market-daily',
        }),
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'app.market.daily',
        }),
        // 오늘 일정의 지표 이름이 맞는 용어 해설(공개된 것만, 24시간 데이터 캐시).
        resolveRelatedGuides(article.data.today.economic),
        // 같은 시장·같은 종류의 이전·다음 글(색인 대상만). 읽지 못했으면 링크만 빠진다.
        resolveAdjacent(US_PREOPEN_KO_SCOPE, article.sessionDate),
    ]);
    const emitJsonLd = locale === DEFAULT_LOCALE && isArticleIndexable(article);
    return (
        <>
            {emitJsonLd && (
                <>
                    <JsonLd
                        data={buildMarketArticleJsonLd(
                            article,
                            articleSeoDescription(article, date =>
                                tSeo('preopenDescriptionDataOnly', { date })
                            )
                        )}
                    />
                    <JsonLd
                        data={buildMarketDailyBreadcrumbJsonLd(
                            t('hubTitle'),
                            article
                        )}
                    />
                </>
            )}
            <MarketPreopenArticlePage
                locale={locale}
                article={article}
                relatedGuides={relatedGuides}
                adjacent={adjacent}
            />
        </>
    );
}
