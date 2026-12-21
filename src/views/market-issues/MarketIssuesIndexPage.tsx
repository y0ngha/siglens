import { getTranslations } from 'next-intl/server';
import type { IssueMonthCount } from '@/entities/market-issue/lib/issueArchive';
import {
    marketIssuesMarketPath,
    marketIssuesMonthPath,
} from '@/entities/market-issue/lib/issuePaths';
import type { IssueListItem } from '@/entities/market-issue/lib/issueSummaries';
import type { MarketIssueMarket } from '@/shared/config/marketIssues';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { READING_COLUMN_CLASSES } from '@/shared/lib/readingColumnStyles';
import { ROW_LINK_CLASSES } from '@/shared/lib/rowLinkStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { Breadcrumb } from '@/shared/ui/Breadcrumb';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { MarketSectionNav } from '@/shared/ui/MarketSectionNav';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';
import { IssueRowList } from './ui/IssueRowList';

interface MarketIssuesIndexPageProps {
    /** 지금 보는 시장 탭(미국이 기본). */
    readonly market: MarketIssueMarket;
    /** 그 시장의 지금 이어지는 이슈. */
    readonly active: readonly IssueListItem[];
    /** 그 시장의 활성이 아닌 최근 이슈. */
    readonly recent: readonly IssueListItem[];
    /** 그 시장에 이슈가 있는 달(최근 달이 먼저). 월별 보관함 링크가 된다. */
    readonly months: readonly IssueMonthCount[];
}

/**
 * `/market/issues`(미국, 기본)·`/market/issues/kr`(한국) — 주요 이슈 인덱스. 위에 시장 구역 줄(`MarketSectionNav`)이 있고 지역 전환이
 * 시장을 고른다(한국 이슈 단계가 꺼져 있으면 줄이 한국 주요 이슈를 빼고 한국 요약으로 보낸다). 첫 브레드크럼은 그 시장의 요약 화면이다. 화면의
 * 한 가지는 "지금과 최근 이슈 중 읽을 것 고르기"라 그 시장의 지금 이어지는 이슈를 위에, 최근 두 달의 이슈를 아래에 두고 맨 끝에 달마다
 * 보관함 링크를 둔다(`UX.md#UX-1`). 시장 이름은 구역 제목으로 드러내서 한국 이슈를 미국 이슈로 읽지 않게 한다. 채움 버튼도 광고도 없는
 * 목록 화면이다. 소개 문구도 시장마다 그 시장 것이다.
 *
 * 그 시장에 이슈가 하나도 없으면 한 문장과 그 탭 시장의 오늘 화면 링크(주), 다른 시장의 링크(보조)로 끝난다(`UX.md#UX-4`) — 이때
 * 라우트가 noindex를 건다. 지난 달에만 이슈가 있으면 달 링크는 남긴다. 이슈 제목과 요약은 한국어 원문이라 `lang="ko"` 영역에 둔다.
 */
export async function MarketIssuesIndexPage({
    market,
    active,
    recent,
    months,
}: MarketIssuesIndexPageProps) {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-issues',
    });
    const title = market === 'kr' ? t('indexTitleKr') : t('indexTitle');
    const empty = active.length === 0 && recent.length === 0;
    const links =
        market === 'kr'
            ? ([
                  ['/market/kr', t('indexEmptyLinkKr')],
                  ['/market', t('indexEmptyLink')],
              ] as const)
            : ([
                  ['/market', t('indexEmptyLink')],
                  ['/market/kr', t('indexEmptyLinkKr')],
              ] as const);

    return (
        <main className="page-container flex flex-1 flex-col pt-8 pb-24 sm:pt-12">
            <MarketSectionNav
                item="issues"
                region={market}
                currentPath={marketIssuesMarketPath(market)}
                className={cn(READING_COLUMN_CLASSES, 'mb-6')}
            />
            <Breadcrumb
                className={READING_COLUMN_CLASSES}
                trail={[
                    market === 'kr'
                        ? { label: t('breadcrumbMarketKr'), href: '/market/kr' }
                        : { label: t('breadcrumbMarketUs'), href: '/market' },
                    { label: title },
                ]}
            />
            <div lang="ko" className={READING_COLUMN_CLASSES}>
                <h1 className="text-2xl font-bold tracking-tight text-balance text-secondary-50 sm:text-3xl">
                    {title}
                </h1>
                <p className="mt-2 text-sm text-secondary-300">
                    {market === 'kr' ? t('indexIntroKr') : t('indexIntroUs')}
                </p>

                {empty && (
                    <div className="mt-8">
                        <p className="text-sm text-secondary-300">
                            {months.length === 0
                                ? t('indexEmpty')
                                : t('indexMarketEmpty')}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-6">
                            {links.map(([href, label], index) => (
                                <Link
                                    key={href}
                                    href={href}
                                    prefetch={false}
                                    className={cn(
                                        LINK_ACTION,
                                        index > 0 && 'text-secondary-300'
                                    )}
                                >
                                    {label} <span aria-hidden="true">→</span>
                                </Link>
                            ))}
                        </div>
                    </div>
                )}

                {active.length > 0 && (
                    <section
                        aria-labelledby="market-issues-active-heading"
                        className="mt-8"
                    >
                        <h2
                            id="market-issues-active-heading"
                            className={HEADING_SECTION}
                        >
                            {t('indexActiveHeading')}
                        </h2>
                        <IssueRowList items={active} />
                    </section>
                )}
                {recent.length > 0 && (
                    <section
                        aria-labelledby="market-issues-recent-heading"
                        className={active.length > 0 ? 'mt-10' : 'mt-8'}
                    >
                        <h2
                            id="market-issues-recent-heading"
                            className={HEADING_SECTION}
                        >
                            {t('indexRecentHeading')}
                        </h2>
                        <IssueRowList items={recent} />
                    </section>
                )}

                {months.length > 0 && (
                    <nav
                        aria-labelledby="market-issues-months-heading"
                        className="mt-10"
                    >
                        <h2
                            id="market-issues-months-heading"
                            className={HEADING_SECTION}
                        >
                            {t('indexMonthsHeading')}
                        </h2>
                        <ul className="mt-3">
                            {months.map(({ archive }) => (
                                <li
                                    key={`${archive.year}-${archive.month}`}
                                    className="border-t border-secondary-700 first:border-t-0"
                                >
                                    <Link
                                        href={marketIssuesMonthPath(archive)}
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
            </div>
        </main>
    );
}
