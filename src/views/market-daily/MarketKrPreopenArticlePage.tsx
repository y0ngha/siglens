import { getTranslations } from 'next-intl/server';
import { marketDailyMarketHubPath } from '@/entities/market-article/lib/articlePaths';
import { isPreviousCloseFutures } from '@/entities/market-article/lib/futuresFreshness';
import type {
    MarketArticleAdjacent,
    KrPreopenArticleRecord,
} from '@/entities/market-article/model';
import { AdSlot } from '@/features/ad-slot/ui/AdSlot';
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
import { QuoteTable } from '@/widgets/market-article/ui/QuoteTable';
import { krPreopenAskQuestions } from './lib/buildKrAskQuestions';
import { optionExpiryNote } from './lib/optionExpiryNote';
import { referencedSources } from './lib/referencedSources';
import { ArticleSection as Section } from './ui/ArticleSection';
import { ArticleSiblingNav } from './ui/ArticleSiblingNav';
import { CalendarRowsTable } from './ui/CalendarRowsTable';
import { IndexCardGrid } from './ui/IndexCardGrid';
import { InvestorFlowsTable } from './ui/InvestorFlowsTable';
import { OptionExpiryNote } from './ui/OptionExpiryNote';
import {
    RelatedGuidesSection,
    type RelatedGuideLink,
} from './ui/RelatedGuidesSection';

interface MarketKrPreopenArticlePageProps {
    readonly locale: Locale;
    readonly article: KrPreopenArticleRecord;
    /** 오늘 일정의 지표 이름이 맞는, 가이드에 공개된 용어 해설(라우트가 카탈로그로 확인한다). 없으면 구역이 없다. */
    readonly relatedGuides?: readonly RelatedGuideLink[];
    /** 같은 시장·같은 종류의 이전·다음 글(색인 대상만). 라우트가 읽지 못했으면 생략하고 링크 구역이 없다. */
    readonly adjacent?: MarketArticleAdjacent;
}

const KRW = '₩';

/**
 * `/market/daily/kr/[date]/preopen` — 한국 증시 개장 전 글 한 편.
 *
 * 화면의 한 가지는 "간밤 미국 장과 환율이 어땠고 오늘 무슨 일정이 있는지 읽기"다(`UX.md#UX-1`). AI로 이어지는 출구는 테두리 버튼이다
 * (`UX-2`). 구성: 제목 → 서술(요약과 단락) → 간밤 미국 장 → 코스피 200 선물(있을 때만) → 전 거래일 투자자별 순매수(있을 때만) → 원/달러 환율 → 광고 → 오늘 일정 → 관련 용어 해설(있을 때만) → 참고한 기사 →
 * 다른 화면 링크. 한국 마감 글(`MarketKrArticlePage`)과 같은 규칙이다: 본문은
 * 항상 한국어(`lang="ko"`), 표만 있는 글(`data_only`)에는 서술도 광고도 없고, 광고는 서술이 있는 글에 한 칸이다.
 *
 * 내부 링크는 본문 끝의 세 링크(`/market/kr`, `/economy/kr`, `/news`)와, 있으면 간밤 미국 장 글·전 거래일 마감 글이다 — 수가
 * `countKrPreopenInternalLinks`와 같아야 한다.
 */
export async function MarketKrPreopenArticlePage({
    locale,
    article,
    relatedGuides = [],
    adjacent,
}: MarketKrPreopenArticlePageProps) {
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
    const { today, previousClose, usOvernight, investorFlows, futures } =
        snapshot;
    const expiryNote = optionExpiryNote(today.optionExpiry, {
        monthly: t('optionExpiryKrMonthly'),
        quarterly: t('optionExpiryKrQuarterly'),
    });
    // 네이버 증권은 야간 체결을 주지 않아 선물은 보통 전 거래일 종가다. 지금 거래 중인 값처럼 보이지 않게 라벨로 밝힌다.
    const futuresAreClose =
        futures !== undefined &&
        futures.length > 0 &&
        futures.every(isPreviousCloseFutures);
    const sources = referencedSources(narrative, article.sources);

    return (
        <main className="page-container flex flex-1 flex-col pt-8 pb-24 sm:pt-12">
            <Breadcrumb
                className={READING_COLUMN_CLASSES}
                trail={[
                    {
                        label: t('hubTitle'),
                        href: marketDailyMarketHubPath('kr'),
                    },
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

                {usOvernight !== null && (
                    <Section
                        id="market-preopen-us-overnight"
                        heading={t('usOvernightHeading')}
                    >
                        <p className="mb-3 text-sm text-secondary-300">
                            {t('usOvernightIntro')}
                        </p>
                        <IndexCardGrid
                            rows={usOvernight.rows}
                            locale={locale}
                        />
                        {usOvernight.path !== null && (
                            <Link
                                href={usOvernight.path}
                                prefetch={false}
                                className={cn(LINK_ACTION, 'mt-3 inline-block')}
                            >
                                {t('usOvernightLink')}{' '}
                                <span aria-hidden="true">→</span>
                            </Link>
                        )}
                    </Section>
                )}

                {futures !== undefined && futures.length > 0 && (
                    <Section
                        id="market-preopen-futures"
                        heading={
                            futuresAreClose
                                ? t('krFuturesHeadingPreviousClose')
                                : t('krFuturesHeading')
                        }
                    >
                        {futures[0].asOf !== null && (
                            <p className="mb-3 text-sm text-secondary-300">
                                {futuresAreClose
                                    ? t('krFuturesIntroPreviousClose', {
                                          time: formatKoreanDateTime(
                                              futures[0].asOf,
                                              DEFAULT_LOCALE
                                          ),
                                      })
                                    : t('krFuturesIntro', {
                                          time: formatKoreanDateTime(
                                              futures[0].asOf,
                                              DEFAULT_LOCALE
                                          ),
                                      })}{' '}
                                {t('sourceNaverFinance')}
                            </p>
                        )}
                        <IndexCardGrid
                            rows={futures}
                            locale={locale}
                            priceFractionDigits={2}
                        />
                    </Section>
                )}

                {investorFlows !== undefined && investorFlows.length > 0 && (
                    <Section
                        id="market-preopen-investor-flows"
                        heading={t('investorFlowsHeading')}
                    >
                        <p className="mb-3 text-sm text-secondary-300">
                            {t('investorFlowsIntroPrevious', {
                                date: formatKoreanDate(
                                    new Date(investorFlows[0].sessionDate),
                                    DEFAULT_LOCALE
                                ),
                            })}{' '}
                            {t('sourceNaverFinance')}
                        </p>
                        <InvestorFlowsTable rows={investorFlows} />
                    </Section>
                )}

                {snapshot.fx.length > 0 && (
                    <Section id="market-preopen-fx" heading={t('fxHeading')}>
                        <QuoteTable
                            labels={{
                                caption: t('fxCaption'),
                                name: t('colName'),
                                price: t('colPrice'),
                                change: t('colChange'),
                            }}
                            rows={snapshot.fx}
                            currencySymbol={KRW}
                            linkSymbols={false}
                        />
                    </Section>
                )}

                {/* 광고: 본문(서술과 표) 뒤, 오늘 일정 앞. 한 칸이고 서술이 있는 글에만 둔다(마감 글과 같은 규칙). */}
                {narrative !== null && (
                    <div lang={LOCALE_HREFLANG[locale]}>
                        <AdSlot placement="news" />
                    </div>
                )}

                <Section id="market-preopen-today" heading={t('todayHeading')}>
                    {today.economic.length > 0 || expiryNote !== null ? (
                        <>
                            <p className="mb-4 text-sm text-secondary-300">
                                {t('krScheduleIntro', { date: sessionLabel })}
                            </p>
                            <OptionExpiryNote text={expiryNote} />
                            {today.economic.length > 0 && (
                                <>
                                    <h3 className="mb-1 text-sm font-medium text-secondary-200">
                                        {t('nextEconomicHeading')}
                                    </h3>
                                    <CalendarRowsTable
                                        rows={today.economic}
                                        variant="upcoming"
                                    />
                                </>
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
                        href="/market/kr"
                        prefetch={false}
                        className={LINK_ACTION}
                    >
                        {t('linkKrMarket')} <span aria-hidden="true">→</span>
                    </Link>
                    <Link
                        href="/economy/kr"
                        prefetch={false}
                        className={LINK_ACTION}
                    >
                        {t('linkKrEconomy')} <span aria-hidden="true">→</span>
                    </Link>
                    <Link
                        href="/news/kr"
                        prefetch={false}
                        className={LINK_ACTION}
                    >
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
                    questions={krPreopenAskQuestions(
                        snapshot,
                        sessionLabel
                    ).map(spec => {
                        switch (spec.key) {
                            case 'krPreopenAskQuestion':
                                return t('krPreopenAskQuestion', {
                                    date: spec.date,
                                });
                            case 'askEvent':
                                return t('askEvent', { event: spec.event });
                        }
                    })}
                    localePrefix={localePath(locale, '/')}
                />
            </div>
        </main>
    );
}
