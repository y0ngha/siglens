import { getTranslations } from 'next-intl/server';
import { groupIssuesByMarket } from '@/entities/market-issue/lib/issueArchive';
import { MARKET_ISSUES_PATH } from '@/entities/market-issue/lib/issuePaths';
import type { IssueListItem } from '@/entities/market-issue/lib/issueSummaries';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import type { ArchiveMonth } from '@/shared/lib/archiveMonth';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { READING_COLUMN_CLASSES } from '@/shared/lib/readingColumnStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { Breadcrumb } from '@/shared/ui/Breadcrumb';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { IssueRowList } from './ui/IssueRowList';

interface MarketIssuesMonthPageProps {
    readonly archive: ArchiveMonth;
    /** 그 달에 처음 보도된 두 시장의 이슈. 시장 안에서는 최근 순이고 라우트가 빈 달을 404로 보내므로 비지 않는다. */
    readonly items: readonly IssueListItem[];
}

/**
 * `/market/issues/<연>/<월>` — 한 달에 처음 보도된 이슈 전부. 화면의 한 가지는 "그 달의 이슈 고르기"라 시장별(미국, 한국) 목록이 본문이고, 출구는 이슈
 * 인덱스로 돌아가는 링크 하나다(`UX.md#UX-5`). 이슈 제목과 요약은 한국어 원문이라 `lang="ko"` 영역에 둔다.
 */
export async function MarketIssuesMonthPage({
    archive,
    items,
}: MarketIssuesMonthPageProps) {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-issues',
    });
    const values = { year: archive.year, month: archive.month };
    const title = t('monthTitle', values);

    return (
        <main className="page-container flex flex-1 flex-col pt-8 pb-24 sm:pt-12">
            <Breadcrumb
                className={READING_COLUMN_CLASSES}
                trail={[
                    { label: t('breadcrumbMarket'), href: '/market' },
                    { label: t('indexTitle'), href: MARKET_ISSUES_PATH },
                    { label: title },
                ]}
            />
            <div lang="ko" className={READING_COLUMN_CLASSES}>
                <h1 className="text-2xl font-bold tracking-tight text-balance text-secondary-50 sm:text-3xl">
                    {title}
                </h1>
                <p className="mt-2 text-sm text-secondary-300">
                    {t('monthIntro', values)}
                </p>
                {groupIssuesByMarket(items).map(({ market, items: group }) => (
                    <section
                        key={market}
                        aria-labelledby={`market-issues-month-${market}-heading`}
                        className="mt-8"
                    >
                        <h2
                            id={`market-issues-month-${market}-heading`}
                            className={HEADING_SECTION}
                        >
                            {market === 'kr'
                                ? t('marketHeadingKr')
                                : t('marketHeadingUs')}
                        </h2>
                        <IssueRowList items={group} />
                    </section>
                ))}
                <Link
                    href={MARKET_ISSUES_PATH}
                    prefetch={false}
                    className={cn(LINK_ACTION, 'mt-8')}
                >
                    {t('monthBackLink')} <span aria-hidden="true">→</span>
                </Link>
            </div>
        </main>
    );
}
