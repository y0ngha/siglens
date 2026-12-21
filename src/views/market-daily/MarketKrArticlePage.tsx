import { getTranslations } from 'next-intl/server';
import { Fragment } from 'react';
import { marketDailyMarketHubPath } from '@/entities/market-article/lib/articlePaths';
import type {
    MarketArticleAdjacent,
    KrCloseArticleRecord,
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
import { krCloseAskQuestions } from './lib/buildKrAskQuestions';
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

interface MarketKrArticlePageProps {
    readonly locale: Locale;
    readonly article: KrCloseArticleRecord;
    /** 글에 나온 지표와 이름이 맞는, 가이드에 공개된 용어 해설(라우트가 카탈로그로 확인한다). 없으면 구역이 없다. */
    readonly relatedGuides?: readonly RelatedGuideLink[];
    /** 같은 시장·같은 종류의 이전·다음 글(색인 대상만). 라우트가 읽지 못했으면 생략하고 링크 구역이 없다. */
    readonly adjacent?: MarketArticleAdjacent;
}

/** 한국 시세 표의 가격 앞 기호. 섹터 ETF와 환율 모두 원화다. */
const KRW = '₩';

/**
 * `/market/daily/kr/[date]` — 한국 증시 마감 글 한 편.
 *
 * 화면의 한 가지는 "그날 한국 장이 어땠는지 읽기"다(`UX.md#UX-1`). AI로 이어지는 출구는 테두리 버튼이다(`UX-2`). 구성: 제목 → 서술(요약과
 * 단락) → 지수 카드(코스피, 코스닥) → 투자자별 순매수(있을 때만) → 코스피 200 선물(있을 때만) → 원/달러 환율 → 섹터 → 간밤 미국 장(있을 때만) → 오늘 발표 지표 → 광고 → 다음 거래일 일정 → 관련 용어
 * 해설(있을 때만) → 참고한 기사 → 다른 화면 링크.
 *
 * 미국 글(`MarketArticlePage`)과 같은 규칙이다: 본문은 항상 한국어(`lang="ko"`)이고 번역자도 기본 로케일로 고정한다. 표만 있는 글
 * (`data_only`)에는 서술도 광고도 없고, 광고는 서술이 있는 글에 한 칸이다. 아침 메일 카드(`MarketWrapMailCard`)는 미국 시황 메일이라
 * 한국 글에는 두지 않는다.
 */
export async function MarketKrArticlePage({
    locale,
    article,
    relatedGuides = [],
    adjacent,
}: MarketKrArticlePageProps) {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-daily',
    });
    const snapshot = article.data;
    // 표만 있는 글(`data_only`)은 서술이 저장돼 있어도 보이지 않는다.
    const narrative = article.status === 'published' ? article.narrative : null;
    const sessionLabel = formatKoreanDate(
        new Date(article.sessionDate),
        DEFAULT_LOCALE
    );
    const nextLabel = formatKoreanDate(
        new Date(snapshot.nextSession.date),
        DEFAULT_LOCALE
    );
    const { nextSession, usOvernight, investorFlows, futures } = snapshot;
    const expiryNote = optionExpiryNote(nextSession.optionExpiry, {
        monthly: t('optionExpiryKrMonthly'),
        quarterly: t('optionExpiryKrQuarterly'),
    });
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
                            {t('dataOnlyNotice', { date: sessionLabel })}
                        </p>
                    ) : (
                        <ArticleNarrative narrative={narrative} />
                    )}
                </div>

                {snapshot.indices.length > 0 && (
                    <Section
                        id="market-article-indices"
                        heading={t('indicesHeading')}
                    >
                        <IndexCardGrid
                            rows={snapshot.indices}
                            locale={locale}
                        />
                    </Section>
                )}

                {investorFlows !== undefined && investorFlows.length > 0 && (
                    <Section
                        id="market-article-investor-flows"
                        heading={t('investorFlowsHeading')}
                    >
                        <p className="mb-3 text-sm text-secondary-300">
                            {t('investorFlowsIntroClose', {
                                date: sessionLabel,
                            })}{' '}
                            {t('sourceNaverFinance')}
                        </p>
                        <InvestorFlowsTable rows={investorFlows} />
                    </Section>
                )}

                {futures !== undefined && futures.length > 0 && (
                    <Section
                        id="market-article-futures"
                        heading={t('krFuturesHeading')}
                    >
                        {futures[0].asOf !== null && (
                            <p className="mb-3 text-sm text-secondary-300">
                                {t('krFuturesIntro', {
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

                {snapshot.fx.length > 0 && (
                    <Section id="market-article-fx" heading={t('fxHeading')}>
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

                {snapshot.sectors.length > 0 && (
                    <Section
                        id="market-article-sectors"
                        heading={t('sectorsHeading')}
                    >
                        <QuoteTable
                            labels={{
                                caption: t('sectorsCaption'),
                                name: t('colName'),
                                price: t('colClose'),
                                change: t('colChange'),
                            }}
                            rows={snapshot.sectors}
                            currencySymbol={KRW}
                            linkSymbols={false}
                            priceFractionDigits={0}
                            showSymbolCode={false}
                        />
                    </Section>
                )}

                {usOvernight !== null && (
                    <Section
                        id="market-article-us-overnight"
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

                {snapshot.releasedToday.length > 0 && (
                    <Section
                        id="market-article-released"
                        heading={t('releasedHeading')}
                    >
                        <CalendarRowsTable
                            rows={snapshot.releasedToday}
                            variant="released"
                        />
                    </Section>
                )}

                {/* 광고: 본문(서술과 표) 뒤, 다음 거래일 일정 앞. 한 칸이고 서술이 있는 글에만 둔다(미국 글과 같다). */}
                {narrative !== null && (
                    <div lang={LOCALE_HREFLANG[locale]}>
                        <AdSlot placement="news" />
                    </div>
                )}

                <Section id="market-article-next" heading={t('nextHeading')}>
                    {nextSession.economic.length > 0 || expiryNote !== null ? (
                        <Fragment>
                            <p className="mb-4 text-sm text-secondary-300">
                                {t('krScheduleIntro', { date: nextLabel })}
                            </p>
                            <OptionExpiryNote text={expiryNote} />
                            {nextSession.economic.length > 0 && (
                                <Fragment>
                                    <h3 className="mb-1 text-sm font-medium text-secondary-200">
                                        {t('nextEconomicHeading')}
                                    </h3>
                                    <CalendarRowsTable
                                        rows={nextSession.economic}
                                        variant="upcoming"
                                    />
                                </Fragment>
                            )}
                        </Fragment>
                    ) : (
                        <p className="text-sm text-secondary-300">
                            {t('noSchedule', { date: nextLabel })}
                        </p>
                    )}
                </Section>

                <RelatedGuidesSection
                    id="market-article-guides"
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
                    {/* 한국 시황을 읽은 사람이 이어 볼 뉴스는 한국 뉴스다. 세 지역 허브(`/news`)로 보내지 않는다. */}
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
                    <ArticleSiblingNav adjacent={adjacent} kind="close" />
                )}
            </article>

            {/* 질문은 그날 글에 맞춰 채워진다. `<article>` 밖의 크롬 문구라 화면 로케일 라벨을 쓴다. */}
            <div className="mx-auto mt-8 w-full max-w-3xl">
                <AskSiglensAiLink
                    questions={krCloseAskQuestions(snapshot, sessionLabel).map(
                        spec => {
                            switch (spec.key) {
                                case 'krAskQuestion':
                                    return t('krAskQuestion', {
                                        date: spec.date,
                                    });
                                case 'askSectorUp':
                                    return t('askSectorUp', {
                                        date: spec.date,
                                        sector: spec.sector,
                                    });
                                case 'askSectorDown':
                                    return t('askSectorDown', {
                                        date: spec.date,
                                        sector: spec.sector,
                                    });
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
