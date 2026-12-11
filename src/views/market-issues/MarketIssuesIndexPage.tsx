import { getTranslations } from 'next-intl/server';
import type { IssueMonthCount } from '@/entities/market-issue/lib/issueArchive';
import { marketIssuesMonthPath } from '@/entities/market-issue/lib/issuePaths';
import type { IssueListItem } from '@/entities/market-issue/lib/issueSummaries';
import {
    MARKET_ISSUE_MARKETS,
    type MarketIssueMarket,
} from '@/shared/config/marketIssues';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { READING_COLUMN_CLASSES } from '@/shared/lib/readingColumnStyles';
import { ROW_LINK_CLASSES } from '@/shared/lib/rowLinkStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { Breadcrumb } from '@/shared/ui/Breadcrumb';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';
import { IssueRowList } from './ui/IssueRowList';

/** 한 시장의 구역: 지금 이어지는 이슈와 활성이 아닌 최근 이슈. */
export interface MarketIssuesIndexMarket {
    readonly market: MarketIssueMarket;
    readonly active: readonly IssueListItem[];
    readonly recent: readonly IssueListItem[];
}

interface MarketIssuesIndexPageProps {
    /** 이슈가 있는 시장(미국, 한국 순). 시장마다 구역이 따로 선다. 없는 시장은 짧은 안내가 있는 구역이 된다. */
    readonly markets: readonly MarketIssuesIndexMarket[];
    /** 이슈가 있는 달(최근 달이 먼저). 월별 보관함 링크가 된다. */
    readonly months: readonly IssueMonthCount[];
}

/**
 * `/market/issues` — 주요 이슈 인덱스. 화면의 한 가지는 "지금과 최근 이슈 중 읽을 것 고르기"라 시장마다(미국, 한국) 구역을 나누고 그 안에서
 * 지금 이어지는 이슈를 위에, 최근 두 달의 이슈를 아래에 둔다. 맨 끝에는 달마다 보관함 링크가 있다(`UX.md#UX-1`). 시장 이름은 구역
 * 제목으로 드러내서 한국 이슈를 미국 이슈로 읽지 않게 한다. 이슈가 없는 시장도 구역을 남기고 한 줄로 알린다 — 구역이 사라지면 한국 이슈를 아직 안 다루는 건지 없는 건지 알 수 없다. 채움 버튼도 광고도 없는 목록 화면이다.
 *
 * 이슈가 하나도 없으면 한 문장과 `/market` 링크 하나로 끝난다(`UX.md#UX-4`) — 이때 라우트가 noindex를 건다. 이슈 제목과 요약은
 * 한국어 원문이라 `lang="ko"` 영역에 둔다.
 */
export async function MarketIssuesIndexPage({
    markets,
    months,
}: MarketIssuesIndexPageProps) {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-issues',
    });
    const empty = markets.length === 0;
    // 이슈가 하나라도 있으면 두 시장 구역을 항상 세운다. 이슈가 없는 시장은 빈 목록이라 한 줄 안내가 나온다.
    const sections: readonly MarketIssuesIndexMarket[] = empty
        ? []
        : MARKET_ISSUE_MARKETS.map(
              market =>
                  markets.find(entry => entry.market === market) ?? {
                      market,
                      active: [],
                      recent: [],
                  }
          );

    return (
        <main className="page-container flex flex-1 flex-col pt-8 pb-24 sm:pt-12">
            <Breadcrumb
                className={READING_COLUMN_CLASSES}
                trail={[
                    { label: t('breadcrumbMarket'), href: '/market' },
                    { label: t('indexTitle') },
                ]}
            />
            <div lang="ko" className={READING_COLUMN_CLASSES}>
                <h1 className="text-2xl font-bold tracking-tight text-balance text-secondary-50 sm:text-3xl">
                    {t('indexTitle')}
                </h1>
                <p className="mt-2 text-sm text-secondary-300">
                    {t('indexIntro')}
                </p>

                {empty && (
                    <div className="mt-8">
                        <p className="text-sm text-secondary-300">
                            {t('indexEmpty')}
                        </p>
                        <Link
                            href="/market"
                            prefetch={false}
                            className={LINK_ACTION}
                        >
                            {t('indexEmptyLink')}{' '}
                            <span aria-hidden="true">→</span>
                        </Link>
                    </div>
                )}

                {sections.map(({ market, active, recent }, index) => (
                    <section
                        key={market}
                        aria-labelledby={`market-issues-${market}-heading`}
                        className={index === 0 ? 'mt-8' : 'mt-12'}
                    >
                        <h2
                            id={`market-issues-${market}-heading`}
                            className={HEADING_SECTION}
                        >
                            {market === 'kr'
                                ? t('marketHeadingKr')
                                : t('marketHeadingUs')}
                        </h2>
                        {active.length === 0 && recent.length === 0 && (
                            <p className="mt-4 text-sm text-secondary-300">
                                {t('indexMarketEmpty')}
                            </p>
                        )}
                        {active.length > 0 && (
                            <div className="mt-4">
                                <h3 className="text-sm font-semibold text-secondary-300">
                                    {t('indexActiveHeading')}
                                </h3>
                                <IssueRowList items={active} />
                            </div>
                        )}
                        {recent.length > 0 && (
                            <div className="mt-6">
                                <h3 className="text-sm font-semibold text-secondary-300">
                                    {t('indexRecentHeading')}
                                </h3>
                                <IssueRowList items={recent} />
                            </div>
                        )}
                    </section>
                ))}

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
