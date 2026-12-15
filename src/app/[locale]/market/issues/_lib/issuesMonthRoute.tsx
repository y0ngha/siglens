import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import {
    buildCollectionBreadcrumbJsonLd,
    buildCollectionJsonLd,
} from '@/app/[locale]/market/_lib/collectionJsonLd';
import { buildDailyMetadata } from '@/app/[locale]/market/daily/_lib/dailyMetadata';
import { loadAllIssueMonthStatic } from '@/entities/market-issue/api/marketIssueStaticCache';
import { parseIssueArchiveMonthParams } from '@/entities/market-issue/lib/issueArchive';
import {
    MARKET_ISSUES_PATH,
    marketIssuePath,
    marketIssuesMonthPath,
} from '@/entities/market-issue/lib/issuePaths';
import type { IssueListItem } from '@/entities/market-issue/lib/issueSummaries';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { notFoundShortLived } from '@/shared/cache/notFoundShortLived';
import {
    DEFAULT_LOCALE,
    resolveLocale,
    type Locale,
} from '@/shared/i18n/locales';
import type { ArchiveMonth } from '@/shared/lib/archiveMonth';
import { withMarketRssLink } from '@/shared/lib/withMarketRssLink';
import { JsonLd } from '@/shared/ui/JsonLd';
import { MarketIssuesMonthPage } from '@/views/market-issues/MarketIssuesMonthPage';
import { MarketIssueUnavailablePage } from '@/views/market-issues/MarketIssueUnavailablePage';

type ResolvedMonth =
    | {
          readonly kind: 'found';
          readonly archive: ArchiveMonth;
          readonly items: IssueListItem[];
      }
    | { readonly kind: 'degraded'; readonly archive: ArchiveMonth };

/**
 * 경로의 연·월로 그 달의 이슈(두 시장)를 찾는다. `generateMetadata`와 페이지가 **같은 판정**을 보도록 한 곳에 둔다.
 *
 * - 연·월 조각은 **DB를 읽기 전에** 검증한다(두 자리 월, 미래 아님, 가장 이른 달 이후). 추측한 주소가 DB 읽기로 번지지 않는다.
 * - 잘못된 달, 이슈가 하나도 없는 달은 `notFound()`다(빈 화면 200은 없다). `notFoundShortLived`로 던져 새 달의 첫 이슈가
 *   나온 뒤에도 엣지에 404가 남지 않게 한다.
 * - 읽기 실패는 `degraded`다 — 일시적인 DB 오류가 재생성 주기 동안 404로 굳지 않게 한다.
 */
async function resolveMonth(
    year: string,
    month: string
): Promise<ResolvedMonth> {
    const archive = parseIssueArchiveMonthParams(year, month, new Date());
    if (archive === null) return notFoundShortLived();
    // 달마다 범위를 직접 읽는다(인덱스용 전체 목록은 상한이 있어 옛 달이 잘린다). 두 시장을 함께 읽어 시장마다 구역을 나눈다.
    const load = await loadAllIssueMonthStatic(archive.year, archive.month);
    if (load.status !== 'found') return { kind: 'degraded', archive };
    if (load.value.length === 0) return notFoundShortLived();
    return { kind: 'found', archive, items: load.value };
}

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
 * `/market/issues/<연>/<월>`의 메타데이터. 색인 대상 이슈가 하나라도 있는 달만 색인이다 — 본문·구조화 데이터·사이트맵
 * (`buildMarketIssueIndexSitemapEntries`)이 같은 판정(`indexable`)이다. 달이 틀렸거나 이슈가 없으면 메타 없이 404이고, 읽기에
 * 실패하면 noindex다.
 */
export async function issuesMonthMetadata(
    params: Promise<{ locale: string; slug: string; month: string }>
): Promise<Metadata> {
    const { locale: rawLocale, slug: year, month } = await params;
    const locale = resolveLocale(rawLocale);
    const resolved = await resolveMonth(year, month);
    const [t, tSeo] = await translators();
    const values = {
        year: resolved.archive.year,
        month: resolved.archive.month,
    };
    const index =
        resolved.kind === 'found' &&
        resolved.items.some(item => item.indexable);
    return withMarketRssLink(
        buildDailyMetadata({
            locale,
            path: marketIssuesMonthPath(resolved.archive),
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

/** 이슈 월별 보관함 본문. 읽지 못했으면 안내(이 렌더의 재생성 주기를 짧게), 있으면 목록. */
export async function renderIssuesMonth(
    locale: Locale,
    year: string,
    month: string
) {
    const resolved = await resolveMonth(year, month);
    if (resolved.kind === 'degraded') {
        await shortenRevalidateForRuntimeDegrade();
        return <MarketIssueUnavailablePage />;
    }
    const { archive, items } = resolved;
    const [t, tSeo] = await translators();
    const values = { year: archive.year, month: archive.month };
    const title = t('monthTitle', values);
    const indexable = items.filter(item => item.indexable);
    return (
        <>
            {locale === DEFAULT_LOCALE && indexable.length > 0 && (
                <>
                    <JsonLd
                        data={buildCollectionJsonLd({
                            path: marketIssuesMonthPath(archive),
                            name: title,
                            description: tSeo('monthDescription', values),
                            items: indexable.map(item => ({
                                name: item.titleKo,
                                path: marketIssuePath(item.slug),
                            })),
                        })}
                    />
                    <JsonLd
                        data={buildCollectionBreadcrumbJsonLd([
                            { name: t('breadcrumbMarket'), path: '/market' },
                            {
                                name: t('indexTitle'),
                                path: MARKET_ISSUES_PATH,
                            },
                            {
                                name: title,
                                path: marketIssuesMonthPath(archive),
                            },
                        ])}
                    />
                </>
            )}
            <MarketIssuesMonthPage archive={archive} items={items} />
        </>
    );
}
