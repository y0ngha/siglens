import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { buildIssueMetadata } from '@/app/[locale]/market/issues/[slug]/_lib/issueMetadata';
import { buildIssueSeo } from '@/app/[locale]/market/issues/[slug]/_lib/issueSeo';
import { resolveIssueCloseArticlePath } from '@/app/[locale]/market/issues/[slug]/_lib/resolveCloseArticle';
import { resolveIssue } from '@/app/[locale]/market/issues/[slug]/_lib/resolveIssue';
import { resolveIssueRelated } from '@/app/[locale]/market/issues/[slug]/_lib/resolveRelated';
import { issueListPathOf } from '@/entities/market-issue/lib/issuePaths';
import {
    issueModifiedAt,
    issuePublishedAt,
} from '@/entities/market-issue/lib/issuePublishedAt';
import { isIssueIndexable } from '@/entities/market-issue/lib/issueVisibility';
import { isMarketIssuesKrEnabled } from '@/shared/api/marketIssuesEnabled';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { DEFAULT_LOCALE, resolveLocale } from '@/shared/i18n/locales';
import { enterLocale } from '@/shared/lib/enterLocale';
import { withMarketRssLink } from '@/shared/lib/withMarketRssLink';
import { JsonLd } from '@/shared/ui/JsonLd';
import {
    buildMarketIssueBreadcrumbJsonLd,
    buildMarketIssueJsonLd,
} from '@/views/market-issues/lib/issueJsonLd';
import { MarketIssuePage } from '@/views/market-issues/MarketIssuePage';
import { MarketIssueUnavailablePage } from '@/views/market-issues/MarketIssueUnavailablePage';

// 30m — 이슈는 기사가 이어지는 동안 같은 주소가 갱신된다(기사 수, 반응, 마지막 기사 시각). 값이 DB에 있어 리터럴이어야 ISR이
// 걸린다(src/app/CLAUDE.md#AP-1). 브리프가 검증되는 순간은 `market-issue:{slug}` 태그가 바로 무효화한다. 데이터 캐시의 수명
// (`MARKET_ISSUE_PAGE_CACHE_SECONDS`)과 같아야 한다.
export const revalidate = 1800;

// 빈 배열 = on-demand ISR. 이슈는 시간이 지나며 생겨 빌드에서 미리 굽지 않는다(빌드에는 DB가 없을 수 있다).
export async function generateStaticParams() {
    return [];
}

interface IssueRouteProps {
    readonly params: Promise<{ locale: string; slug: string }>;
}

/**
 * 이슈 메타데이터. 후보·미검증·없는 슬러그는 메타를 내지 않고 404다(페이지만 `notFound()`를 던지면 404 응답에 정상 이슈의
 * title·og가 얹힌다). 읽기에 실패하면 이슈 이름 없는 고정 제목으로 noindex다.
 */
export async function generateMetadata({
    params,
}: IssueRouteProps): Promise<Metadata> {
    const { locale: rawLocale, slug } = await params;
    const locale = resolveLocale(rawLocale);
    const resolved = await resolveIssue(slug);
    if (resolved.kind === 'degraded') {
        const t = await getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'app.market.issues',
        });
        return buildIssueMetadata({
            locale,
            slug,
            title: t('degradedTitle'),
            description: t('descriptionFallback'),
            index: false,
        });
    }
    const { issue } = resolved.data;
    const seo = await buildIssueSeo(issue);
    const index = isIssueIndexable(issue);
    // 시장 전용 RSS 발견 링크(`/rss/market.xml`)는 색인 대상 한국어 화면에만 건다. 이슈마다 항목이 하나다.
    return withMarketRssLink(
        buildIssueMetadata({
            locale,
            slug,
            title: seo.title,
            description: seo.description,
            index,
            ownImage: true,
            articleTimes: {
                publishedTime: issuePublishedAt(issue),
                modifiedTime: issueModifiedAt(issue),
            },
        }),
        locale,
        index
    );
}

/**
 * 주요 이슈 한 건 — 공개 이슈가 아니면 404, 읽지 못했으면 안내(이 렌더의 재생성 주기를 짧게), 있으면 본문.
 * 구조화 데이터는 메타데이터가 noindex를 거는 것과 같은 판정(`isIssueIndexable`)이고 한국어 화면에만 낸다.
 */
export default async function MarketIssueRoute({ params }: IssueRouteProps) {
    const { locale: rawLocale, slug } = await params;
    const locale = enterLocale(rawLocale);
    const resolved = await resolveIssue(slug);
    if (resolved.kind === 'degraded') {
        await shortenRevalidateForRuntimeDegrade();
        return <MarketIssueUnavailablePage />;
    }
    const { issue, articles } = resolved.data;
    const [seo, t, related, closeArticlePath] = await Promise.all([
        buildIssueSeo(issue),
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'views.market-issues',
        }),
        resolveIssueRelated(issue),
        resolveIssueCloseArticlePath(issue),
    ]);
    const withJsonLd = locale === DEFAULT_LOCALE && isIssueIndexable(issue);
    return (
        <>
            {withJsonLd && (
                <>
                    <JsonLd
                        data={buildMarketIssueJsonLd(issue, seo.description)}
                    />
                    <JsonLd
                        data={buildMarketIssueBreadcrumbJsonLd(
                            // 화면 브레드크럼(`MarketIssuePage`)과 같은 마디: 그 이슈의 시장 요약, 그 시장의 이슈 목록.
                            issue.market === 'kr'
                                ? {
                                      name: t('breadcrumbMarketKr'),
                                      path: '/market/kr',
                                  }
                                : {
                                      name: t('breadcrumbMarketUs'),
                                      path: '/market',
                                  },
                            {
                                name: t('breadcrumbIssues'),
                                path: issueListPathOf(
                                    issue.market,
                                    isMarketIssuesKrEnabled()
                                ),
                            },
                            issue
                        )}
                    />
                </>
            )}
            <MarketIssuePage
                locale={locale}
                issue={issue}
                articles={articles}
                expectation={related.expectation}
                eventOdds={related.eventOdds}
                guide={related.guide}
                closeArticlePath={closeArticlePath}
            />
        </>
    );
}
