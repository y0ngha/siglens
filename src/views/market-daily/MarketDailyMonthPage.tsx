import { getTranslations } from 'next-intl/server';
import { marketDailyMarketHubPath } from '@/entities/market-article/lib/articlePaths';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import type { MarketArticleMarketValue } from '@/shared/db/constants';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import type { ArchiveMonth } from '@/shared/lib/archiveMonth';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { READING_COLUMN_CLASSES } from '@/shared/lib/readingColumnStyles';
import { Breadcrumb } from '@/shared/ui/Breadcrumb';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { marketName } from './lib/marketName';
import { ArticleRowList } from './ui/ArticleRowList';

interface MarketDailyMonthPageProps {
    readonly market: MarketArticleMarketValue;
    readonly archive: ArchiveMonth;
    /** 그 달의 마감 글과 장 시작 전 글, 최신순. 라우트가 빈 달을 404로 보내므로 비지 않는다. */
    readonly items: readonly MarketArticleListItem[];
}

/**
 * `/market/daily/<시장>/<연>/<월>` — 한 달의 시황 전부(마감, 개장 전). 화면의 한 가지는 "그 달의 날짜별 시황 고르기"라 날짜순 목록이
 * 본문이고, 출구는 시장 허브로 돌아가는 링크 하나다(`UX.md#UX-5`). 최신 글 카드는 두지 않는다 — 시장 허브가 그 역할이다.
 * 글 제목과 목록 문구는 한국어 원문이라 `lang="ko"` 영역에 둔다.
 */
export async function MarketDailyMonthPage({
    market,
    archive,
    items,
}: MarketDailyMonthPageProps) {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-daily',
    });
    const name = marketName(market, t);
    const hubTitle = t('marketHubTitle', { market: name });
    const title = t('monthTitle', {
        year: archive.year,
        month: archive.month,
        market: name,
    });

    return (
        <main className="page-container flex flex-1 flex-col pt-8 pb-24 sm:pt-12">
            <Breadcrumb
                className={READING_COLUMN_CLASSES}
                trail={[
                    {
                        label: t('hubTitle'),
                        href: marketDailyMarketHubPath('us'),
                    },
                    { label: hubTitle, href: marketDailyMarketHubPath(market) },
                    { label: title },
                ]}
            />
            <div lang="ko" className={READING_COLUMN_CLASSES}>
                <h1 className="text-2xl font-bold tracking-tight text-balance text-secondary-50 sm:text-3xl">
                    {title}
                </h1>
                <p className="mt-2 text-sm text-secondary-300">
                    {t('monthIntro', {
                        year: archive.year,
                        month: archive.month,
                        market: name,
                    })}
                </p>
                <div className="mt-8">
                    <ArticleRowList items={items} t={t} />
                </div>
                <Link
                    href={marketDailyMarketHubPath(market)}
                    prefetch={false}
                    className={cn(LINK_ACTION, 'mt-8')}
                >
                    {t('monthBackLink', { market: name })}{' '}
                    <span aria-hidden="true">→</span>
                </Link>
            </div>
        </main>
    );
}
