import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import {
    buildCollectionBreadcrumbJsonLd,
    buildCollectionJsonLd,
} from '@/app/[locale]/market/_lib/collectionJsonLd';
import { buildDailyMetadata } from '@/app/[locale]/market/daily/_lib/dailyMetadata';
import {
    loadActiveIssueSummaries,
    loadAllPublicIssueListStatic,
} from '@/entities/market-issue/api/marketIssueStaticCache';
import {
    buildIssueIndexSections,
    issueMonthCounts,
    latestIndexableIssueChange,
} from '@/entities/market-issue/lib/issueArchive';
import {
    marketIssuePath,
    marketIssuesMarketPath,
} from '@/entities/market-issue/lib/issuePaths';
import { isMarketIssuesKrEnabled } from '@/shared/api/marketIssuesEnabled';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import type { MarketIssueMarket } from '@/shared/config/marketIssues';
import {
    DEFAULT_LOCALE,
    resolveLocale,
    type Locale,
} from '@/shared/i18n/locales';
import { withMarketRssLink } from '@/shared/lib/withMarketRssLink';
import { JsonLd } from '@/shared/ui/JsonLd';
import { MarketIssuesIndexPage } from '@/views/market-issues/MarketIssuesIndexPage';
import { MarketIssueUnavailablePage } from '@/views/market-issues/MarketIssueUnavailablePage';

function translators() {
    return Promise.all([
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'views.market-issues',
        }),
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'app.market.issues',
        }),
    ]);
}

/**
 * 한 시장 탭이 읽는 데이터. 메타데이터와 본문이 **같은 입력과 같은 판정**을 보도록 한 곳에 둔다. 전체 목록(`loadAllPublicIssueListStatic`,
 * 두 시장)에서 그 시장의 이슈만 고른 것이 본문이고, 그 시장의 활성 목록은 "지금 이어지는" 구역의 순서만 정한다 — 활성 목록을 못 읽어도
 * (빈 배열) 이슈는 최근 구역에 그대로 선다. 달 링크와 색인 판정도 그 시장의 이슈만 본다(한 탭이 다른 시장 때문에 색인을 받지 않는다).
 */
async function loadIndex(now: Date, market: MarketIssueMarket) {
    const [list, activeSummaries] = await Promise.all([
        loadAllPublicIssueListStatic(),
        loadActiveIssueSummaries(market),
    ]);
    if (list.status !== 'found') return { status: 'degraded' as const };
    const items = list.value.filter(item => item.market === market);
    const { active, recent } = buildIssueIndexSections(
        items,
        activeSummaries.map(summary => summary.slug),
        now
    );
    return {
        status: 'found' as const,
        active,
        recent,
        months: issueMonthCounts(items),
        // 색인 판정은 사이트맵과 같은 함수·같은 입력이다(`buildMarketIssueIndexSitemapEntries`).
        indexable: latestIndexableIssueChange(items, now) !== null,
    };
}

/** 탭마다 제목·설명이 달라 키를 시장별로 분기한다(키는 리터럴이어야 한다, `I18N.md#I18-18`). 미국 제목은 탭이 생기기 전과 같다. */
function copyOf(
    market: MarketIssueMarket,
    t: Awaited<ReturnType<typeof translators>>[0],
    tSeo: Awaited<ReturnType<typeof translators>>[1]
) {
    return market === 'kr'
        ? { title: t('indexTitleKr'), description: tSeo('indexDescriptionKr') }
        : { title: t('indexTitle'), description: tSeo('indexDescriptionUs') };
}

/**
 * 한국 이슈 단계(`MARKET_ISSUES_KR_ENABLED`)가 꺼져 있으면 한국 탭은 없는 주소다(404). 꺼진 동안은 한국 이슈 행이 생기지 않아
 * 빈 화면이 되고, 시장 구역 줄도 같은 스위치로 한국 주요 이슈를 뺀다(`MarketSectionNav`). 사이트맵은 이미 그 스위치로 한국 행을 뺀다.
 */
function assertMarketEnabled(market: MarketIssueMarket): void {
    if (market === 'kr' && !isMarketIssuesKrEnabled()) notFound();
}

/**
 * `/market/issues`(미국)·`/market/issues/kr`(한국)의 메타데이터. 그 시장에서 최근 60일 안에 색인 대상 이슈가 하나도 없으면(빈 화면,
 * 읽기 실패) noindex다. 본문·구조화 데이터·사이트맵이 같은 술어(`latestIndexableIssueChange`)를 본다. canonical은 탭마다 자기 한국어
 * 주소이고 RSS 발견 링크는 시장 전용 피드다.
 */
export async function issuesIndexMetadata(
    params: Promise<{ locale: string }>,
    market: MarketIssueMarket
): Promise<Metadata> {
    assertMarketEnabled(market);
    const locale = resolveLocale((await params).locale);
    const [[t, tSeo], index] = await Promise.all([
        translators(),
        loadIndex(new Date(), market),
    ]);
    const { title, description } = copyOf(market, t, tSeo);
    const indexable = index.status === 'found' && index.indexable;
    return withMarketRssLink(
        buildDailyMetadata({
            locale,
            path: marketIssuesMarketPath(market),
            title,
            description,
            index: indexable,
            type: 'website',
            absoluteTitle: false,
            ownImage: true,
        }),
        locale,
        indexable
    );
}

/**
 * 인덱스 본문(한 시장 탭). 읽지 못했으면 안내(이 렌더의 재생성 주기를 짧게 건다 — 빈 화면이 1시간 굳지 않게), 있으면 활성·최근 구역과
 * 달 링크. 구조화 데이터는 색인 대상일 때 한국어 화면에만 낸다.
 */
export async function renderIssuesIndex(
    locale: Locale,
    market: MarketIssueMarket
) {
    assertMarketEnabled(market);
    const now = new Date();
    const [[t, tSeo], index] = await Promise.all([
        translators(),
        loadIndex(now, market),
    ]);
    if (index.status === 'degraded') {
        await shortenRevalidateForRuntimeDegrade();
        return <MarketIssueUnavailablePage />;
    }
    const { title, description } = copyOf(market, t, tSeo);
    const path = marketIssuesMarketPath(market);
    const listed = [...index.active, ...index.recent].filter(
        item => item.indexable
    );
    return (
        <>
            {locale === DEFAULT_LOCALE && index.indexable && (
                <>
                    <JsonLd
                        data={buildCollectionJsonLd({
                            path,
                            name: title,
                            description,
                            items: listed.map(item => ({
                                name: item.titleKo,
                                path: marketIssuePath(item.slug),
                            })),
                        })}
                    />
                    <JsonLd
                        data={buildCollectionBreadcrumbJsonLd([
                            // 화면 브레드크럼(`MarketIssuesIndexPage`)과 같은 이름: 그 시장의 요약 화면.
                            market === 'kr'
                                ? {
                                      name: t('breadcrumbMarketKr'),
                                      path: '/market/kr',
                                  }
                                : {
                                      name: t('breadcrumbMarketUs'),
                                      path: '/market',
                                  },
                            { name: title, path },
                        ])}
                    />
                </>
            )}
            <MarketIssuesIndexPage
                market={market}
                active={index.active}
                recent={index.recent}
                months={index.months}
            />
        </>
    );
}
