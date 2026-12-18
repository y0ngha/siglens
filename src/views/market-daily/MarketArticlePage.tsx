import { getTranslations } from 'next-intl/server';
import { Fragment } from 'react';
import { marketDailyMarketHubPath } from '@/entities/market-article/lib/articlePaths';
import type {
    MarketArticleAdjacent,
    MarketArticleRecord,
} from '@/entities/market-article/model';
import { AdSlot } from '@/features/ad-slot/ui/AdSlot';
import { MarketWrapMailCard } from '@/features/mail-alert/ui/MarketWrapMailCard';
import { articleAssetPricePrefix } from '@/shared/config/marketArticle';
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
import { TreasuryTable } from '@/widgets/market-article/ui/TreasuryTable';
import { ActiveIssuesStrip } from '@/widgets/market-issues/ActiveIssuesStrip';
import { closeAskQuestions } from './lib/buildAskQuestions';
import { buildExpectationRows } from './lib/buildExpectationRows';
import { optionExpiryNote } from './lib/optionExpiryNote';
import { referencedSources } from './lib/referencedSources';
import { volatilityTermTable } from './lib/volatilityTermTable';
import { ArticleSection as Section } from './ui/ArticleSection';
import { ArticleSiblingNav } from './ui/ArticleSiblingNav';
import { CalendarRowsTable } from './ui/CalendarRowsTable';
import { IndexCardGrid } from './ui/IndexCardGrid';
import { OptionExpiryNote } from './ui/OptionExpiryNote';
import {
    RelatedGuidesSection,
    type RelatedGuideLink,
} from './ui/RelatedGuidesSection';

interface MarketArticlePageProps {
    readonly locale: Locale;
    readonly article: MarketArticleRecord;
    /**
     * 지금 공개 중인 이슈 슬러그(라우트가 캐시된 목록에서 읽어 넘긴다). 글은 발행 당시 활성 이슈를 박제하므로, 그 뒤 비공개가
     * 됐거나 지워진 이슈의 링크는 여기서 뺀다. `null`이면 알 수 없어서 이슈 링크를 모두 뺀다(404로 가는 링크가 낫지 않다).
     * 생략하면 거르지 않는다.
     */
    readonly publicIssueSlugs?: ReadonlySet<string> | null;
    /**
     * 글에 나온 지표(발표된 지표, 다음 일정의 지표)와 이름이 맞는, 가이드에 공개된 용어 해설(라우트가 카탈로그로 확인한다).
     * 없으면 "관련 용어 해설" 구역을 그리지 않는다.
     */
    readonly relatedGuides?: readonly RelatedGuideLink[];
    /** 같은 시장·같은 종류의 이전·다음 글(색인 대상만). 라우트가 읽지 못했으면 생략하고 링크 구역이 없다. */
    readonly adjacent?: MarketArticleAdjacent;
}

/**
 * `/market/daily/us/[date]` — 미국 증시 마감 글 한 편.
 *
 * 화면의 한 가지는 "그날 미국 장이 어땠는지 읽기"다(`UX.md#UX-1`). AI로 이어지는 출구는 테두리 버튼이다(`UX-2`). 구성: 제목 → 서술(요약과 단락) → 지수 카드 → 섹터, 금, 국채 → 오늘 발표 지표 → 시장 기대(v3 글만) → 주요 이슈(글을 쓸 때 활성이던 공개 이슈, 있을 때만) → 광고 → 다음 거래일 일정 →
 * 관련 용어 해설(지표 이름이 맞는 공개 해설, 있을 때만) → 아침 메일 카드 → 참고한 기사 → 다른 화면 링크.
 *
 * 기대하는 행동은 읽기이고, 본문 끝의 아침 메일 카드(`MarketWrapMailCard`)가 이 화면의 유일한 채움 버튼이다. 읽기가
 * 끝난 사람에게 "내일부터 메일로 받기"를 권하는 의도된 예외라 본문 끝(첫 화면 밖)에 둔다. 한국어 화면에서만 두고(메일 항목이 한국어다), 열려 있는지는 카드가 하이드레이션 뒤에 묻는다(정적
 * 페이지에 시각이 굳지 않게).
 *
 * 본문은 항상 한국어(`lang="ko"`)이고 번역자도 기본 로케일로 고정한다. 영어·일본어·중국어 주소로 와도 같은 한국어 본문이
 * 나가며, 색인은 막혀 있다(라우트의 robots·canonical). 크롬(머리글·푸터)만 화면 로케일을 따른다.
 *
 * `data_only` 글은 서술 없이 표만 보인다 — 서술이 없는 페이지에 광고를 얹지 않는다(AdSense는 내용 없는 화면의 광고를 금지한다).
 * 광고는 서술이 있는 글에 한 칸, 본문 표 뒤와 다음 거래일 일정 앞에 둔다. Pro 회원에게는 `AdSlot`이 스스로 그리지 않는다.
 */
export async function MarketArticlePage({
    locale,
    article,
    publicIssueSlugs,
    relatedGuides = [],
    adjacent,
}: MarketArticlePageProps) {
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
    const { treasury, nextSession } = snapshot;
    const hasTreasury =
        treasury !== null &&
        (treasury.year2 !== null || treasury.year10 !== null);
    const hasCorporate =
        nextSession.earnings.length > 0 || nextSession.exDividends.length > 0;
    const expiryNote = optionExpiryNote(nextSession.optionExpiry, {
        monthly: t('optionExpiryUsMonthly'),
        quarterly: t('optionExpiryUsQuarterly'),
    });
    const hasNextSession =
        nextSession.economic.length > 0 || hasCorporate || expiryNote !== null;
    // VIX 기간구조는 v3의 선택 필드다. 옛 글과 못 읽은 날은 이 구역이 없다.
    const vixTerm = volatilityTermTable(
        snapshot.indices,
        snapshot.schemaVersion === 3 ? snapshot.volatilityTerm : undefined,
        t('vixTerm30dName')
    );
    const vixShapeText =
        vixTerm === null || vixTerm.shape === null
            ? null
            : {
                  contango: t('vixTermContango'),
                  backwardation: t('vixTermBackwardation'),
                  flat: t('vixTermFlat'),
              }[vixTerm.shape];
    const sources = referencedSources(narrative, article.sources);
    // 시장 기대는 v3부터 있다. v1·v2 글과 못 모은 글(`null`)은 이 구역이 없다.
    const expectations =
        snapshot.schemaVersion === 3 && snapshot.expectations !== null
            ? snapshot.expectations
            : null;
    const expectationRows: readonly ExpectationsTableRow[] =
        expectations === null
            ? []
            : await buildExpectationRows(expectations.rows);

    // 글을 쓸 때 활성이던 이슈(v3의 선택 필드). 라이브로 다시 읽지 않아 글이 발행된 그대로 남는다.
    // 그 뒤 비공개가 됐거나 지워진 이슈의 링크는 뺀다(메일은 한 번 나가면 그대로지만 글 화면은 지금 상태를 따른다).
    const activeIssues = (
        snapshot.schemaVersion === 3 ? (snapshot.activeIssues ?? []) : []
    ).filter(
        issue =>
            publicIssueSlugs === undefined ||
            (publicIssueSlugs !== null && publicIssueSlugs.has(issue.slug))
    );

    return (
        <main className="page-container flex flex-1 flex-col pt-8 pb-24 sm:pt-12">
            <Breadcrumb
                className={READING_COLUMN_CLASSES}
                trail={[
                    {
                        label: t('hubTitle'),
                        href: marketDailyMarketHubPath('us'),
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
                            currencySymbol="$"
                            linkSymbols
                        />
                    </Section>
                )}

                {snapshot.assets.length > 0 && (
                    <Section
                        id="market-article-assets"
                        heading={
                            // v1은 금만 담는다(저장된 옛 행). 표 내용과 제목이 어긋나지 않게 키를 갈라 둔다.
                            snapshot.schemaVersion === 1
                                ? t('assetsHeading')
                                : t('assetsHeadingV2')
                        }
                    >
                        <QuoteTable
                            labels={{
                                caption:
                                    snapshot.schemaVersion === 1
                                        ? t('assetsCaption')
                                        : t('assetsCaptionV2'),
                                name: t('colName'),
                                price: t('colPrice'),
                                change: t('colChange'),
                                vsSameTime: t('colVsSameTime'),
                            }}
                            rows={snapshot.assets}
                            currencySymbol="$"
                            currencyFor={symbol =>
                                articleAssetPricePrefix(symbol, '$')
                            }
                            linkSymbols={false}
                        />
                    </Section>
                )}

                {vixTerm !== null && (
                    <Section
                        id="market-article-vix-term"
                        heading={t('vixTermHeading')}
                    >
                        {vixShapeText !== null && (
                            <p className="mb-4 text-sm text-secondary-300">
                                {vixShapeText}
                            </p>
                        )}
                        <QuoteTable
                            labels={{
                                caption: t('vixTermCaption'),
                                name: t('colName'),
                                price: t('colPrice'),
                                change: t('colChange'),
                            }}
                            rows={vixTerm.rows}
                            currencySymbol=""
                            linkSymbols={false}
                        />
                    </Section>
                )}

                {hasTreasury && (
                    <Section
                        id="market-article-treasury"
                        heading={t('treasuryHeading')}
                    >
                        <TreasuryTable
                            labels={{
                                caption: t('treasuryCaption'),
                                tenor: t('colTenor'),
                                rate: t('colRate'),
                                previous: t('colPreviousRate'),
                                year2: t('year2'),
                                year10: t('year10'),
                                asOf: t('treasuryAsOf', {
                                    date: formatKoreanDate(
                                        new Date(treasury.asOf),
                                        DEFAULT_LOCALE
                                    ),
                                }),
                            }}
                            treasury={treasury}
                        />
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

                {expectations !== null && expectationRows.length > 0 && (
                    <Section
                        id="market-article-expectations"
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
                            headingId="market-article-issues"
                            heading={t('issuesHeading')}
                        />
                    </div>
                )}

                {/* 광고: 본문(서술과 표) 뒤, 다음 거래일 일정 앞. 한 칸이고 서술이 있는 글에만 둔다. 예약 높이는 `AdSlot`이 서버 HTML에서 잡는다. 광고 라벨은 화면 로케일이라 `lang="ko"` 안에서 자기 `lang`을 단다. */}
                {narrative !== null && (
                    <div lang={LOCALE_HREFLANG[locale]}>
                        <AdSlot placement="news" />
                    </div>
                )}

                <Section id="market-article-next" heading={t('nextHeading')}>
                    {hasNextSession ? (
                        <>
                            <p className="mb-4 text-sm text-secondary-300">
                                {t('nextIntro', { date: nextLabel })}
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
                            {hasCorporate && (
                                <div
                                    className={cn(
                                        nextSession.economic.length > 0 &&
                                            'mt-6'
                                    )}
                                >
                                    <CorporateSchedule
                                        labels={{
                                            earningsHeading:
                                                t('earningsHeading'),
                                            earningsCaption:
                                                t('earningsCaption'),
                                            company: t('colCompany'),
                                            timing: t('colTiming'),
                                            epsEstimate: t('colEps'),
                                            timingBmo: t('timingBmo'),
                                            timingAmc: t('timingAmc'),
                                            timingUnknown: t('timingUnknown'),
                                            exDividendsHeading:
                                                t('exDividendsHeading'),
                                            exDividendsCaption:
                                                t('exDividendsCaption'),
                                            dividendAmount: t('colDividend'),
                                        }}
                                        earnings={nextSession.earnings}
                                        exDividends={nextSession.exDividends}
                                    />
                                </div>
                            )}
                        </>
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
                    <ArticleSiblingNav adjacent={adjacent} kind="close" />
                )}
            </article>

            {/* 질문은 그날 글에 맞춰 채워진다. `<article>` 밖의 크롬 문구라 화면 로케일 라벨을 쓴다. */}
            <div className="mx-auto mt-8 w-full max-w-3xl">
                <AskSiglensAiLink
                    questions={closeAskQuestions(snapshot, sessionLabel).map(
                        spec => {
                            switch (spec.key) {
                                case 'askQuestion':
                                    return t('askQuestion', {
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
