import { getTranslations } from 'next-intl/server';
import {
    MARKET_DAILY_PATH,
    marketDailyMonthPath,
} from '@/entities/market-article/lib/articlePaths';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import type { MarketArticleMarketValue } from '@/shared/db/constants';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import type { ArchiveMonth } from '@/shared/lib/archiveMonth';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { READING_COLUMN_CLASSES } from '@/shared/lib/readingColumnStyles';
import { ROW_LINK_CLASSES } from '@/shared/lib/rowLinkStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { Breadcrumb } from '@/shared/ui/Breadcrumb';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';
import { LatestMarketArticleCard } from '@/widgets/market-article/LatestMarketArticleCard';
import { marketName } from './lib/marketName';
import { ArticleRowList } from './ui/ArticleRowList';

interface MarketDailyMarketHubPageProps {
    readonly market: MarketArticleMarketValue;
    /** 그 시장의 장 마감 글과 장 시작 전 글, 최신순. 비면 빈 화면이다. */
    readonly items: readonly MarketArticleListItem[];
    /** 글이 있는 달(최근 달이 먼저). 월별 보관함 링크가 된다. */
    readonly months: readonly ArchiveMonth[];
}

/**
 * `/market/daily/us`, `/market/daily/kr` — 한 시장의 마감 시황과 개장 전 시황 목록. 화면의 한 가지는 "그 시장의 지난 시황 찾아 읽기"라
 * 가장 최근 글을 카드로 앞에 두고, 나머지는 날짜순 목록, 그 아래에 달마다 보관함 링크를 둔다(`UX.md#UX-1`). 전체 허브
 * (`MarketDailyHubPage`)와 달리 아침 메일 카드는 두지 않는다 — 그 허브가 이 화면의 부모다. 광고도 없다(목록 화면).
 *
 * 글이 하나도 없으면 한 문장과 전체 허브 링크로 끝난다(`UX.md#UX-4`) — 이때 라우트가 noindex를 건다. 글 제목과 목록 문구는 한국어
 * 원문이라 `lang="ko"` 영역에 둔다. 최신 글 카드 라벨만 화면 로케일을 따른다.
 */
export async function MarketDailyMarketHubPage({
    market,
    items,
    months,
}: MarketDailyMarketHubPageProps) {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-daily',
    });
    const title = t('marketHubTitle', { market: marketName(market, t) });
    const [latest, ...earlier] = items;

    return (
        <main className="page-container flex flex-1 flex-col pt-8 pb-24 sm:pt-12">
            <Breadcrumb
                className={READING_COLUMN_CLASSES}
                trail={[
                    { label: t('hubTitle'), href: MARKET_DAILY_PATH },
                    { label: title },
                ]}
            />
            <div className={READING_COLUMN_CLASSES}>
                <div lang="ko">
                    <h1 className="text-2xl font-bold tracking-tight text-balance text-secondary-50 sm:text-3xl">
                        {title}
                    </h1>
                    <p className="mt-2 text-sm text-secondary-300">
                        {t('marketHubIntro', {
                            market: marketName(market, t),
                        })}
                    </p>
                </div>

                {latest === undefined ? (
                    <div lang="ko" className="mt-8">
                        <p className="text-sm text-secondary-300">
                            {t('hubEmpty')}
                        </p>
                        <Link
                            href={MARKET_DAILY_PATH}
                            prefetch={false}
                            className={LINK_ACTION}
                        >
                            {t('marketHubEmptyLink')}{' '}
                            <span aria-hidden="true">→</span>
                        </Link>
                    </div>
                ) : (
                    <>
                        {/* 카드 라벨은 화면 로케일을 따르므로 `lang="ko"` 영역 밖에 둔다(카드가 제목·요약에만 `lang="ko"`를 단다). */}
                        <div className="mt-8">
                            <LatestMarketArticleCard
                                article={latest}
                                variant="card"
                            />
                        </div>
                        {earlier.length > 0 && (
                            <section
                                lang="ko"
                                aria-labelledby="market-hub-list-heading"
                                className="mt-10"
                            >
                                <h2
                                    id="market-hub-list-heading"
                                    className={HEADING_SECTION}
                                >
                                    {t('hubListHeading')}
                                </h2>
                                <ArticleRowList items={earlier} t={t} />
                            </section>
                        )}
                        {months.length > 0 && (
                            <nav
                                lang="ko"
                                aria-labelledby="market-hub-months-heading"
                                className="mt-10"
                            >
                                <h2
                                    id="market-hub-months-heading"
                                    className={HEADING_SECTION}
                                >
                                    {t('marketHubMonthsHeading')}
                                </h2>
                                <ul className="mt-3">
                                    {months.map(archive => (
                                        <li
                                            key={`${archive.year}-${archive.month}`}
                                            className="border-t border-secondary-700 first:border-t-0"
                                        >
                                            <Link
                                                href={marketDailyMonthPath(
                                                    market,
                                                    archive
                                                )}
                                                prefetch={false}
                                                className={ROW_LINK_CLASSES}
                                            >
                                                <span className="min-w-0 flex-1 text-sm font-medium text-secondary-100">
                                                    {t('monthLinkLabel', {
                                                        year: archive.year,
                                                        month: archive.month,
                                                    })}
                                                </span>
                                                <ChevronDownIcon className="size-4 shrink-0 -rotate-90 text-secondary-500" />
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </nav>
                        )}
                    </>
                )}
            </div>
        </main>
    );
}
