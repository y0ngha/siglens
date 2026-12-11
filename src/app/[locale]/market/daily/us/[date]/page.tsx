import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import {
    articleSeoDescription,
    buildDailyMetadata,
} from '@/app/[locale]/market/daily/_lib/dailyMetadata';
import { resolveAdjacent } from '@/app/[locale]/market/daily/_lib/resolveAdjacent';
import { resolveArticle } from '@/app/[locale]/market/daily/_lib/resolveArticle';
import { resolveRelatedGuides } from '@/app/[locale]/market/daily/_lib/resolveRelatedGuides';
import { marketDailyArticlePath } from '@/entities/market-article/lib/articlePaths';
import { isArticleIndexable } from '@/entities/market-article/lib/isArticleIndexable';
import { US_CLOSE_KO_SCOPE } from '@/entities/market-article/model';
import { loadPublicIssueSlugSet } from '@/entities/market-issue/api/marketIssueStaticCache';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { DEFAULT_LOCALE, resolveLocale } from '@/shared/i18n/locales';
import { enterLocale } from '@/shared/lib/enterLocale';
import { withMarketRssLink } from '@/shared/lib/withMarketRssLink';
import { JsonLd } from '@/shared/ui/JsonLd';
import {
    buildMarketArticleJsonLd,
    buildMarketDailyBreadcrumbJsonLd,
} from '@/views/market-daily/lib/articleJsonLd';
import { MarketArticlePage } from '@/views/market-daily/MarketArticlePage';
import { MarketArticleUnavailablePage } from '@/views/market-daily/MarketArticleUnavailablePage';

// 24h — 발행된 글은 바뀌지 않고 발행·재검증이 날짜 태그로 바로 무효화한다. 글이 DB에 있어 리터럴이어야 ISR이 걸린다
// (src/app/CLAUDE.md#AP-1).
export const revalidate = 86400;

// 빈 배열 = on-demand ISR. 글은 하루 한 편씩 늘어 빌드에서 미리 굽지 않는다(빌드에는 DB가 없을 수 있다).
export async function generateStaticParams() {
    return [];
}

interface DailyArticleRouteProps {
    readonly params: Promise<{ locale: string; date: string }>;
}

/**
 * 글 메타데이터. 날짜가 틀렸거나 글이 없으면 메타를 내지 않고 404다(페이지만 `notFound()`를 던지면 404 응답에 정상 글의
 * title·og가 얹힌다). 읽기에 실패하면 허브 제목으로 noindex다.
 */
export async function generateMetadata({
    params,
}: DailyArticleRouteProps): Promise<Metadata> {
    const { locale: rawLocale, date } = await params;
    const locale = resolveLocale(rawLocale);
    const resolved = await resolveArticle(date);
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
            path: marketDailyArticlePath(resolved.sessionDate),
            title: t('hubTitle'),
            description: tSeo('hubDescription'),
            index: false,
            type: 'article',
            absoluteTitle: false,
        });
    }
    const { article } = resolved;
    const index = isArticleIndexable(article);
    // 시장 전용 RSS 발견 링크(`/rss/market.xml`)는 색인 대상 한국어 화면에만 건다.
    return withMarketRssLink(
        buildDailyMetadata({
            locale,
            path: marketDailyArticlePath(article.slug),
            title: article.title,
            description: articleSeoDescription(article, date =>
                tSeo('articleDescriptionDataOnly', { date })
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
 * 시장 글 — 글이 없으면 404, 읽지 못했으면 안내(이 렌더의 재생성 주기를 짧게), 있으면 본문.
 * 구조화 데이터는 색인 대상 글에만, 한국어 화면에만 낸다(메타데이터 robots와 같은 술어).
 */
export default async function MarketDailyArticleRoute({
    params,
}: DailyArticleRouteProps) {
    const { locale: rawLocale, date } = await params;
    const locale = enterLocale(rawLocale);
    const resolved = await resolveArticle(date);
    if (resolved.kind === 'degraded') {
        await shortenRevalidateForRuntimeDegrade();
        return <MarketArticleUnavailablePage />;
    }
    const { article } = resolved;

    const [t, tSeo, publicIssueSlugs, relatedGuides, adjacent] =
        await Promise.all([
            getTranslations({
                locale: DEFAULT_LOCALE,
                namespace: 'views.market-daily',
            }),
            getTranslations({
                locale: DEFAULT_LOCALE,
                namespace: 'app.market.daily',
            }),
            // 글에 박제된 이슈 링크가 아직 열리는지 가르는 현재 공개 목록(24시간 캐시, 요청마다 DB를 읽지 않는다).
            loadPublicIssueSlugSet('us'),
            // 발표된 지표와 다음 일정의 지표 이름이 맞는 용어 해설(공개된 것만, 24시간 데이터 캐시).
            resolveRelatedGuides([
                ...article.data.releasedToday,
                ...article.data.nextSession.economic,
            ]),
            // 같은 시장·같은 종류의 이전·다음 글(색인 대상만). 읽지 못했으면 링크만 빠진다.
            resolveAdjacent(US_CLOSE_KO_SCOPE, article.sessionDate),
        ]);
    // AP-1은 선택적 보강의 읽기 실패로 revalidate를 낮추지 않게 하지만 여기는 일부러 낮춘다. 이슈 공개 목록을 못 읽은 렌더는
    // 글의 이슈 링크를 전부 닫은 채 굳는데, 링크가 사라지는 것은 사용자에게 보이는 손실이라 곧 복구되도록 재생성 주기를
    // 줄인다(CM-6).
    if (publicIssueSlugs === null) await shortenRevalidateForRuntimeDegrade();
    const emitJsonLd = locale === DEFAULT_LOCALE && isArticleIndexable(article);
    return (
        <>
            {emitJsonLd && (
                <>
                    <JsonLd
                        data={buildMarketArticleJsonLd(
                            article,
                            articleSeoDescription(article, date =>
                                tSeo('articleDescriptionDataOnly', { date })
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
            <MarketArticlePage
                locale={locale}
                article={article}
                publicIssueSlugs={publicIssueSlugs}
                relatedGuides={relatedGuides}
                adjacent={adjacent}
            />
        </>
    );
}
