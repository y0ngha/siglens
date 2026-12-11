import { getTranslations } from 'next-intl/server';
import { Fragment } from 'react';
import { MARKET_DAILY_PATH } from '@/entities/market-article/lib/articlePaths';
import type {
    MarketArticleAdjacent,
    PreopenArticleRecord,
} from '@/entities/market-article/model';
import { AdSlot } from '@/features/ad-slot/ui/AdSlot';
import { MarketWrapMailCard } from '@/features/mail-alert/ui/MarketWrapMailCard';
import {
    DEFAULT_LOCALE,
    LOCALE_HREFLANG,
    localePath,
    type Locale,
} from '@/shared/i18n/locales';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { formatKoreanDateTime } from '@/shared/lib/formatKoreanDateTime';
import { formatKoreanDate } from '@/shared/lib/legal';
import { READING_COLUMN_CLASSES } from '@/shared/lib/readingColumnStyles';
import { AskSiglensAiLink } from '@/shared/ui/AskSiglensAiLink';
import { Breadcrumb } from '@/shared/ui/Breadcrumb';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ArticleNarrative } from '@/widgets/market-article/ArticleNarrative';
import { ArticleSources } from '@/widgets/market-article/ui/ArticleSources';
import { CorporateSchedule } from '@/widgets/market-article/ui/CorporateSchedule';
import {
    ExpectationsTable,
    type ExpectationsTableRow,
} from '@/widgets/market-article/ui/ExpectationsTable';
import { QuoteTable } from '@/widgets/market-article/ui/QuoteTable';
import { ActiveIssuesStrip } from '@/widgets/market-issues/ActiveIssuesStrip';
import { preopenAskQuestions } from './lib/buildAskQuestions';
import { buildExpectationRows } from './lib/buildExpectationRows';
import { referencedSources } from './lib/referencedSources';
import { ArticleSection as Section } from './ui/ArticleSection';
import { ArticleSiblingNav } from './ui/ArticleSiblingNav';
import { CalendarRowsTable } from './ui/CalendarRowsTable';
import {
    RelatedGuidesSection,
    type RelatedGuideLink,
} from './ui/RelatedGuidesSection';

interface MarketPreopenArticlePageProps {
    readonly locale: Locale;
    readonly article: PreopenArticleRecord;
    /** 오늘 일정의 지표 이름이 맞는, 가이드에 공개된 용어 해설(라우트가 카탈로그로 확인한다). 없으면 구역이 없다. */
    readonly relatedGuides?: readonly RelatedGuideLink[];
    /** 같은 시장·같은 종류의 이전·다음 글(색인 대상만). 라우트가 읽지 못했으면 생략하고 링크 구역이 없다. */
    readonly adjacent?: MarketArticleAdjacent;
}

/**
 * 프리마켓 시세 출처가 없던 때 만든 글은 이 항목이 늘 `missing`에 있다(지금 글은 프리마켓 시세를 하나도 못 읽었을 때만 적는다).
 * 옛 글에서 "받지 못한 자료" 안내가 매일 뜨는 잡음이 되지 않게, 다른 항목이 빠졌을 때만 안내한다(수집 쪽 `PREMARKET_MISSING`과
 * 같은 이름).
 */
const ALWAYS_MISSING = 'premarket';

/**
 * `/market/daily/us/[date]/preopen` — 미국 증시 개장 전 글 한 편.
 *
 * 화면의 한 가지는 "간밤 선물이 어떻고 오늘 무슨 일정이 있는지 읽기"다(`UX.md#UX-1`). AI로 이어지는 출구는 테두리 버튼이다
 * (`UX-2`). 구성: 제목 → 서술(요약과 단락) → 지수 선물 → 프리마켓 특징 종목(있을 때만) → 시장 기대 → 광고 → 오늘 일정 → 관련 용어 해설(있을 때만) → 아침 메일 카드 → 참고한 기사 → 다른 화면
 * 링크. 마감 글(`MarketArticlePage`)과 같은 규칙이다: 본문은 항상 한국어(`lang="ko"`), 표만 있는 글(`data_only`)에는
 * 서술도 광고도 없고, 광고는 서술이 있는 글에 한 칸이다. 메일 카드는 이 화면의 유일한 채움 버튼이라 본문 끝에 둔다.
 *
 * 내부 링크는 본문 끝의 세 링크(`/market`, `/economy`, `/news`)와, 있으면 전 거래일 마감 글이다 — 수가
 * `countPreopenInternalLinks`와 같아야 한다. 프리마켓 표의 종목 링크와 관련 용어 해설 링크는 스냅샷·카탈로그에 따라 늘어나는
 * 덤이라 그 수에 넣지 않는다(SEO 자가 점검은 늘 있는 링크만 센다).
 */
export async function MarketPreopenArticlePage({
    locale,
    article,
    relatedGuides = [],
    adjacent,
}: MarketPreopenArticlePageProps) {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-daily',
    });
    const snapshot = article.data;
    const narrative = article.status === 'published' ? article.narrative : null;
    const sessionLabel = formatKoreanDate(
        new Date(article.sessionDate),
        DEFAULT_LOCALE
    );
    const { today, previousClose, expectations } = snapshot;
    // 글을 쓸 때 활성이던 이슈. 라이브로 다시 읽지 않아 글이 발행된 그대로 남는다(마감 글과 같다).
    const activeIssues = snapshot.activeIssues ?? [];
    const premarketMovers = snapshot.premarketMovers ?? [];
    const hasCorporate =
        today.earnings.length > 0 || today.exDividends.length > 0;
    const hasSchedule = today.economic.length > 0 || hasCorporate;
    const sources = referencedSources(narrative, article.sources);
    const expectationRows: readonly ExpectationsTableRow[] =
        expectations === null
            ? []
            : await buildExpectationRows(expectations.rows);
    const hasMissingNote = snapshot.missing.some(
        name => name !== ALWAYS_MISSING
    );

    return (
        <main className="page-container flex flex-1 flex-col pt-8 pb-24 sm:pt-12">
            <Breadcrumb
                className={READING_COLUMN_CLASSES}
                trail={[
                    { label: t('hubTitle'), href: MARKET_DAILY_PATH },
                    { label: article.title },
                ]}
            />
            <article lang="ko" className={READING_COLUMN_CLASSES}>
                <header>
                    <h1 className="text-2xl font-bold tracking-tight text-balance text-secondary-50 sm:text-3xl">
                        {article.title}
                    </h1>
                    {article.publishedAt !== null && (
                        <p className="mt-2 text-xs text-secondary-400">
                            <time dateTime={article.publishedAt}>
                                {t('publishedAt', {
                                    time: formatKoreanDateTime(
                                        article.publishedAt,
                                        DEFAULT_LOCALE
                                    ),
                                })}
                            </time>
                        </p>
                    )}
                </header>

                <div className="mt-6">
                    {narrative === null ? (
                        <p className="text-sm leading-6 text-secondary-300">
                            {t('preopenDataOnlyNotice', { date: sessionLabel })}
                        </p>
                    ) : (
                        <ArticleNarrative narrative={narrative} />
                    )}
                </div>

                {hasMissingNote && (
                    <p className="mt-4 text-xs text-secondary-400">
                        {t('missingNote')}
                    </p>
                )}

                {snapshot.futures.length > 0 && (
                    <Section
                        id="market-preopen-futures"
                        heading={t('futuresHeading')}
                    >
                        <QuoteTable
                            labels={{
                                caption: t('futuresCaption'),
                                name: t('colName'),
                                price: t('colPrice'),
                                change: t('colChange'),
                            }}
                            rows={snapshot.futures}
                            currencySymbol=""
                            linkSymbols={false}
                        />
                    </Section>
                )}

                {premarketMovers.length > 0 && (
                    <Section
                        id="market-preopen-premarket"
                        heading={t('premarketHeading')}
                    >
                        <QuoteTable
                            labels={{
                                caption: t('premarketCaption'),
                                name: t('colName'),
                                price: t('colPrice'),
                                change: t('colChange'),
                            }}
                            rows={premarketMovers}
                            currencySymbol="$"
                            linkSymbols
                        />
                    </Section>
                )}

                {expectations !== null && expectationRows.length > 0 && (
                    <Section
                        id="market-preopen-expectations"
                        heading={t('expectationsHeading')}
                    >
                        <p className="mb-3 text-sm text-secondary-300">
                            {t('expectationsIntro', {
                                time: formatKoreanDateTime(
                                    expectations.asOf,
                                    DEFAULT_LOCALE
                                ),
                            })}
                        </p>
                        <ExpectationsTable
                            labels={{
                                caption: t('expectationsCaption'),
                                subject: t('colExpectationSubject'),
                                source: t('colExpectationSource'),
                                outlook: t('colExpectationOutlook'),
                            }}
                            rows={expectationRows}
                        />
                        <Link
                            href="/market/expectations"
                            prefetch={false}
                            className={cn(LINK_ACTION, 'mt-3 inline-block')}
                        >
                            {t('linkExpectations')}{' '}
                            <span aria-hidden="true">→</span>
                        </Link>
                    </Section>
                )}

                {activeIssues.length > 0 && (
                    <div className="mt-10">
                        <ActiveIssuesStrip
                            issues={activeIssues.map(issue => ({
                                slug: issue.slug,
                                titleKo: issue.title,
                                summaryKo: issue.summary,
                            }))}
                            variant="embedded"
                            headingId="market-preopen-issues"
                            heading={t('issuesHeading')}
                        />
                    </div>
                )}

                {/* 광고: 본문(서술과 표) 뒤, 오늘 일정 앞. 한 칸이고 서술이 있는 글에만 둔다(마감 글과 같은 규칙). 광고 라벨은 화면 로케일이라 `lang="ko"` 안에서 자기 `lang`을 단다. */}
                {narrative !== null && (
                    <div lang={LOCALE_HREFLANG[locale]}>
                        <AdSlot placement="news" />
                    </div>
                )}

                <Section id="market-preopen-today" heading={t('todayHeading')}>
                    {hasSchedule ? (
                        <>
                            <p className="mb-4 text-sm text-secondary-300">
                                {t('todayIntro', { date: sessionLabel })}
                            </p>
                            {today.economic.length > 0 && (
                                <Fragment>
                                    <h3 className="mb-1 text-sm font-medium text-secondary-200">
                                        {t('nextEconomicHeading')}
                                    </h3>
                                    <CalendarRowsTable
                                        rows={today.economic}
                                        variant="upcoming"
                                    />
                                </Fragment>
                            )}
                            {hasCorporate && (
                                <div
                                    className={cn(
                                        today.economic.length > 0 && 'mt-6'
                                    )}
                                >
                                    <CorporateSchedule
                                        labels={{
                                            earningsHeading:
                                                t('earningsHeading'),
                                            earningsCaption: t(
                                                'preopenEarningsCaption'
                                            ),
                                            company: t('colCompany'),
                                            timing: t('colTiming'),
                                            epsEstimate: t('colEps'),
                                            timingBmo: t('timingBmo'),
                                            timingAmc: t('timingAmc'),
                                            timingUnknown: t('timingUnknown'),
                                            exDividendsHeading:
                                                t('exDividendsHeading'),
                                            exDividendsCaption: t(
                                                'preopenExDividendsCaption'
                                            ),
                                            dividendAmount: t('colDividend'),
                                        }}
                                        earnings={today.earnings}
                                        exDividends={today.exDividends}
                                    />
                                </div>
                            )}
                        </>
                    ) : (
                        <p className="text-sm text-secondary-300">
                            {t('noSchedule', { date: sessionLabel })}
                        </p>
                    )}
                </Section>

                <RelatedGuidesSection
                    id="market-preopen-guides"
                    heading={t('relatedGuidesHeading')}
                    guides={relatedGuides}
                />

                {locale === DEFAULT_LOCALE && (
                    <div className="mt-10">
                        <MarketWrapMailCard />
                    </div>
                )}

                {sources.length > 0 && (
                    <div className="mt-10">
                        <ArticleSources
                            heading={t('sourcesHeading')}
                            sources={sources}
                        />
                    </div>
                )}

                <nav
                    aria-label={t('linksLabel')}
                    className="mt-10 flex flex-col items-start gap-1"
                >
                    {previousClose !== null && (
                        <Link
                            href={previousClose.path}
                            prefetch={false}
                            className={LINK_ACTION}
                        >
                            {t('linkPreviousClose')}{' '}
                            <span aria-hidden="true">→</span>
                        </Link>
                    )}
                    <Link
                        href="/market"
                        prefetch={false}
                        className={LINK_ACTION}
                    >
                        {t('linkMarket')} <span aria-hidden="true">→</span>
                    </Link>
                    <Link
                        href="/economy"
                        prefetch={false}
                        className={LINK_ACTION}
                    >
                        {t('linkEconomy')} <span aria-hidden="true">→</span>
                    </Link>
                    <Link href="/news" prefetch={false} className={LINK_ACTION}>
                        {t('linkNews')} <span aria-hidden="true">→</span>
                    </Link>
                </nav>

                {/* 같은 시장·같은 종류의 이웃한 글로 잇는다. 라우트가 색인 대상 글만 찾아 넘기고, 못 읽었으면 생략한다. */}
                {adjacent !== undefined && (
                    <ArticleSiblingNav adjacent={adjacent} kind="preopen" />
                )}
            </article>

            {/* 질문은 그날 글에 맞춰 채워진다. `<article>` 밖의 크롬 문구라 화면 로케일 라벨을 쓴다. */}
            <div className="mx-auto mt-8 w-full max-w-3xl">
                <AskSiglensAiLink
                    questions={preopenAskQuestions(snapshot, sessionLabel).map(
                        spec => {
                            switch (spec.key) {
                                case 'preopenAskQuestion':
                                    return t('preopenAskQuestion', {
                                        date: spec.date,
                                    });
                                case 'askPremarketMover':
                                    return t('askPremarketMover', {
                                        name: spec.name,
                                    });
                                case 'askFomc':
                                    return t('askFomc');
                                case 'askEvent':
                                    return t('askEvent', {
                                        event: spec.event,
                                    });
                            }
                        }
                    )}
                    localePrefix={localePath(locale, '/')}
                />
            </div>
        </main>
    );
}
