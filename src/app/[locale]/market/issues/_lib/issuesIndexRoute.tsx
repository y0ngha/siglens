import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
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
    groupIssuesByMarket,
    issueMonthCounts,
    latestIndexableIssueChange,
} from '@/entities/market-issue/lib/issueArchive';
import {
    MARKET_ISSUES_PATH,
    marketIssuePath,
} from '@/entities/market-issue/lib/issuePaths';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { MARKET_ISSUE_MARKETS } from '@/shared/config/marketIssues';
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
 * 인덱스가 읽는 데이터. 메타데이터와 본문이 **같은 입력과 같은 판정**을 보도록 한 곳에 둔다. 전체 목록(`loadAllPublicIssueListStatic`,
 * 두 시장)이 본문이고 시장별 활성 목록은 "지금 이어지는" 구역의 순서만 정한다 — 활성 목록을 못 읽어도(빈 배열) 이슈는 최근 구역에
 * 그대로 선다. 구역은 시장마다 나눈다(미국, 한국 순, 이슈가 있는 시장만).
 */
async function loadIndex(now: Date) {
    const [list, ...activeByMarket] = await Promise.all([
        loadAllPublicIssueListStatic(),
        ...MARKET_ISSUE_MARKETS.map(market => loadActiveIssueSummaries(market)),
    ]);
    if (list.status !== 'found') return { status: 'degraded' as const };
    const markets = groupIssuesByMarket(list.value).flatMap(
        ({ market, items }) => {
            const activeSlugs = (
                activeByMarket[MARKET_ISSUE_MARKETS.indexOf(market)] ?? []
            ).map(summary => summary.slug);
            const { active, recent } = buildIssueIndexSections(
                items,
                activeSlugs,
                now
            );
            return active.length === 0 && recent.length === 0
                ? []
                : [{ market, active, recent }];
        }
    );
    return {
        status: 'found' as const,
        markets,
        months: issueMonthCounts(list.value),
        // 색인 판정은 사이트맵과 같은 함수·같은 입력이다(`buildMarketIssueIndexSitemapEntries`).
        indexable: latestIndexableIssueChange(list.value, now) !== null,
    };
}

/**
 * `/market/issues`의 메타데이터. 최근 60일 안에 색인 대상 이슈가 하나도 없으면(빈 화면, 읽기 실패) noindex다. 본문·구조화 데이터·
 * 사이트맵이 같은 술어(`latestIndexableIssueChange`)를 본다. canonical은 한국어 주소이고 RSS 발견 링크는 시장 전용 피드다.
 */
export async function issuesIndexMetadata(
    params: Promise<{ locale: string }>
): Promise<Metadata> {
    const locale = resolveLocale((await params).locale);
    const [[t, tSeo], index] = await Promise.all([
        translators(),
        loadIndex(new Date()),
    ]);
    const indexable = index.status === 'found' && index.indexable;
    return withMarketRssLink(
        buildDailyMetadata({
            locale,
            path: MARKET_ISSUES_PATH,
            title: t('indexTitle'),
            description: tSeo('indexDescription'),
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
 * `/market/issues` 본문. 읽지 못했으면 안내(이 렌더의 재생성 주기를 짧게 건다 — 빈 화면이 1시간 굳지 않게), 있으면 활성·최근
 * 구역과 달 링크. 구조화 데이터는 색인 대상일 때 한국어 화면에만 낸다.
 */
export async function renderIssuesIndex(locale: Locale) {
    const now = new Date();
    const [[t, tSeo], index] = await Promise.all([
        translators(),
        loadIndex(now),
    ]);
    if (index.status === 'degraded') {
        await shortenRevalidateForRuntimeDegrade();
        return <MarketIssueUnavailablePage />;
    }
    const listed = index.markets
        .flatMap(({ active, recent }) => [...active, ...recent])
        .filter(item => item.indexable);
    return (
        <>
            {locale === DEFAULT_LOCALE && index.indexable && (
                <>
                    <JsonLd
                        data={buildCollectionJsonLd({
                            path: MARKET_ISSUES_PATH,
                            name: t('indexTitle'),
                            description: tSeo('indexDescription'),
                            items: listed.map(item => ({
                                name: item.titleKo,
                                path: marketIssuePath(item.slug),
                            })),
                        })}
                    />
                    <JsonLd
                        data={buildCollectionBreadcrumbJsonLd([
                            {
                                name: t('breadcrumbMarket'),
                                path: '/market',
                            },
                            {
                                name: t('indexTitle'),
                                path: MARKET_ISSUES_PATH,
                            },
                        ])}
                    />
                </>
            )}
            <MarketIssuesIndexPage
                markets={index.markets}
                months={index.months}
            />
        </>
    );
}
