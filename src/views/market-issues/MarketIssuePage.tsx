import { getTranslations } from 'next-intl/server';
import { marketDailyMarketHubPath } from '@/entities/market-article/lib/articlePaths';
import type { ExpectationRowModel } from '@/entities/market-expectations/lib/displayModel';
import { MARKET_EXPECTATIONS_PATH } from '@/entities/market-expectations/lib/expectationsPath';
import { showsKoreaImplication } from '@/entities/market-issue/lib/issueKoreaImplication';
import { issueListPathOf } from '@/entities/market-issue/lib/issuePaths';
import {
    toReactionRows,
    type IssueLabelTranslator,
} from '@/entities/market-issue/lib/issueReactionLabels';
import { hasRelatedExpectations } from '@/entities/market-issue/lib/issueRelated';
import { isIssueIndexable } from '@/entities/market-issue/lib/issueVisibility';
import type {
    IssueTimelineArticle,
    MarketIssueRecord,
} from '@/entities/market-issue/model';
import { AdSlot } from '@/features/ad-slot/ui/AdSlot';
import { MarketWrapMailCard } from '@/features/mail-alert/ui/MarketWrapMailCard';
import { isMarketIssuesKrEnabled } from '@/shared/api/marketIssuesEnabled';
import {
    DEFAULT_LOCALE,
    LOCALE_HREFLANG,
    localePath,
    type Locale,
} from '@/shared/i18n/locales';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { formatKoreanDateTime } from '@/shared/lib/formatKoreanDateTime';
import { READING_COLUMN_CLASSES } from '@/shared/lib/readingColumnStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { AskSiglensAiLink } from '@/shared/ui/AskSiglensAiLink';
import { Breadcrumb } from '@/shared/ui/Breadcrumb';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ExpectationRow } from '@/widgets/market-expectations/ExpectationRow';
import { ReactionTable } from './ui/ReactionTable';

/** 한국 시장 이슈가 마감 시황 대신 건너갈 화면(한국 증시 대시보드). 브레드크럼의 시장 마디도 이 화면이다. */
const KR_MARKET_PATH = '/market/kr';

interface MarketIssuePageProps {
    readonly locale: Locale;
    readonly issue: MarketIssueRecord;
    /** 이슈에 이어진 기사(발행 시각 순). */
    readonly articles: readonly IssueTimelineArticle[];
    /** 이슈 주제와 이어지는 시장 기대 한 줄. 없으면 그 구역을 그리지 않는다. */
    readonly expectation: ExpectationRowModel | null;
    /** 이슈에 이어진 사건 확률(예측시장). 시장 기대 구역에 함께 보인다. 없으면 빈 배열이다. */
    readonly eventOdds: readonly ExpectationRowModel[];
    /** 이슈 주제와 이어지는 거시 용어 해설. 없으면 링크를 두지 않는다. */
    readonly guide: { readonly slug: string; readonly title: string } | null;
    /** 이슈 날짜의 마감 시황 글 경로(한국 이슈는 한국 마감 글). 없으면 미국은 시황 허브로, 한국은 한국 증시로 잇는다. */
    readonly closeArticlePath: string | null;
}

/** 원문 주소가 `http(s)`일 때만 링크로 건다(저장된 주소가 다른 스킴이면 글자만 보인다). */
function isHttpUrl(url: string): boolean {
    return /^https?:\/\//i.test(url);
}

/** 시간순 목록에 싣는 기사 수 상한. 넘으면 가장 최근 쪽을 남긴다. */
const MAX_TIMELINE_ARTICLES = 40;

/**
 * `/market/issues/[slug]` — 주요 이슈 한 건.
 *
 * 화면의 한 가지는 "무슨 일이고 시장이 어떻게 반응했는지 읽기"다(`UX.md#UX-1`). 구성: 제목, 요약(AI가 기사들로 정리한
 * 세 문장), 시장 반응 표, 광고(색인 대상일 때), 한국 시각의 기사 흐름, 같이 볼 화면 링크, 아침 메일 카드, AI 질문.
 *
 * 채움 버튼은 아침 메일 카드(`MarketWrapMailCard`) 하나다. 읽은 사람에게 이슈를 놓치지 않는 길을 권하는 의도된 자리라
 * 본문 끝(첫 화면 밖)에 둔다. AI로 이어지는 출구는 테두리다(`UX-2`). 이 메일은 미국 장 마감 요약뿐이라 한국 이슈에는 카드를
 * 두지 않는다(한국 시황 글 `MarketKrArticlePage`와 같다). 한국 이슈 화면의 다음 행동은 한국 증시·마감 글로 가는 링크다.
 *
 * 본문은 항상 한국어(`lang="ko"`)이고 번역자도 기본 로케일로 고정한다. 영어·일본어·중국어 주소는 같은 한국어 본문을 보여
 * 줄 뿐이며 색인은 막혀 있다(라우트의 robots·canonical). 크롬(머리글·푸터)만 화면 로케일을 따른다.
 */
export async function MarketIssuePage({
    locale,
    issue,
    articles,
    expectation,
    eventOdds,
    guide,
    closeArticlePath,
}: MarketIssuePageProps) {
    const expectationRows = [
        ...(expectation === null ? [] : [expectation]),
        ...eventOdds,
    ];
    const expectationAsOf =
        expectationRows
            .map(row => row.asOf)
            .toSorted()
            .at(-1) ?? null;
    const [t, tDaily, tLabels] = await Promise.all([
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'views.market-issues',
        }),
        // FOMC 질문 문구는 시장 글(`views.market-daily`)과 한 키를 같이 쓴다. 두 곳이 같은 질문을 따로 갖지 않는다.
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'views.market-daily',
        }),
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'entities.market-issue.labels',
        }),
    ]);
    // 키 타입은 카탈로그에서 오고, 라벨 함수는 같은 키 집합을 좁은 시그니처로 받는다.
    const reactionRows = toReactionRows(
        issue.reaction,
        tLabels as IssueLabelTranslator
    );
    const timeline = articles.slice(-MAX_TIMELINE_ARTICLES);
    const withAd = isIssueIndexable(issue);
    const { explainer } = issue.verification;
    // 미국 시장 구조 이슈만 이 칸을 갖는다. 범위 밖 이슈에 옛 브리프가 남긴 문장은 보이지 않게 한다.
    const koreaImplication = showsKoreaImplication(issue)
        ? issue.verification.koreaImplication
        : undefined;

    // 질문은 이 이슈의 데이터로 만든다: 제목(늘), 시장 기대가 이어지는 주제의 금리·지표 질문, 이어 둔 용어 해설이 있으면 그 개념 설명.
    const askQuestions = [
        t('askQuestion', { title: issue.titleKo }),
        ...(issue.topic === 'monetary_policy' ? [tDaily('askFomc')] : []),
        ...(issue.topic === 'macro_surprise' ? [t('askMacro')] : []),
        ...(guide === null ? [] : [t('askGuide', { title: guide.title })]),
    ];

    return (
        <main className="page-container flex flex-1 flex-col pt-8 pb-24 sm:pt-12">
            <Breadcrumb
                className={READING_COLUMN_CLASSES}
                trail={[
                    // 그 이슈의 시장 요약과 그 시장의 이슈 목록(구조화 데이터 `buildMarketIssueBreadcrumbJsonLd`와 같은 마디).
                    issue.market === 'kr'
                        ? {
                              label: t('breadcrumbMarketKr'),
                              href: KR_MARKET_PATH,
                          }
                        : { label: t('breadcrumbMarketUs'), href: '/market' },
                    {
                        label: t('breadcrumbIssues'),
                        href: issueListPathOf(
                            issue.market,
                            isMarketIssuesKrEnabled()
                        ),
                    },
                    { label: issue.titleKo },
                ]}
            />
            <article lang="ko" className={READING_COLUMN_CLASSES}>
                <header>
                    <h1 className="text-2xl font-bold tracking-tight text-balance text-secondary-50 sm:text-3xl">
                        {issue.titleKo}
                    </h1>
                    <p className="mt-2 text-xs text-secondary-400">
                        <time dateTime={issue.lastSeen}>
                            {t('updatedAt', {
                                time: formatKoreanDateTime(
                                    issue.lastSeen,
                                    DEFAULT_LOCALE
                                ),
                            })}
                        </time>
                    </p>
                </header>

                <p className="mt-6 text-base leading-7 font-medium text-pretty whitespace-pre-line text-secondary-100">
                    {issue.summaryKo}
                </p>
                <p className="mt-3 text-xs text-secondary-400">{t('aiNote')}</p>

                {koreaImplication !== undefined && (
                    <section
                        aria-labelledby="market-issue-korea"
                        className="mt-10"
                    >
                        <h2 id="market-issue-korea" className={HEADING_SECTION}>
                            {t('koreaHeading')}
                        </h2>
                        <p className="mt-2 text-base leading-7 text-pretty whitespace-pre-line text-secondary-100">
                            {koreaImplication}
                        </p>
                    </section>
                )}

                {reactionRows.length > 0 && (
                    <section
                        aria-labelledby="market-issue-reaction"
                        className="mt-10"
                    >
                        <h2
                            id="market-issue-reaction"
                            className={HEADING_SECTION}
                        >
                            {t('reactionHeading')}
                        </h2>
                        <p className="mt-1 text-sm text-secondary-300">
                            {t('reactionNote')}
                        </p>
                        <div className="mt-3">
                            <ReactionTable rows={reactionRows} />
                        </div>
                    </section>
                )}

                {expectationRows.length > 0 && expectationAsOf !== null && (
                    <section
                        aria-labelledby="market-issue-expectation"
                        className="mt-10"
                    >
                        <h2
                            id="market-issue-expectation"
                            className={HEADING_SECTION}
                        >
                            {t('expectationHeading')}
                        </h2>
                        <p className="mt-1 text-xs text-secondary-400">
                            <time dateTime={expectationAsOf}>
                                {t('updatedAt', {
                                    time: formatKoreanDateTime(
                                        expectationAsOf,
                                        DEFAULT_LOCALE
                                    ),
                                })}
                            </time>
                        </p>
                        <ul className="mt-1">
                            {expectationRows.map(row => (
                                <ExpectationRow key={row.id} row={row} />
                            ))}
                        </ul>
                    </section>
                )}

                {/* `EXPLAINER_ENABLED`는 생성 크론만 막는다. 이미 저장된 해설은 스위치와 상관없이 그대로 보여 준다. */}
                {explainer !== undefined && (
                    <section
                        aria-labelledby="market-issue-explainer"
                        className="mt-10"
                    >
                        <h2
                            id="market-issue-explainer"
                            className={HEADING_SECTION}
                        >
                            {t('explainerHeading')}
                        </h2>
                        <p className="mt-1 text-xs text-secondary-400">
                            {t('explainerNote')}
                        </p>
                        <p className="mt-3 text-base leading-7 font-medium text-pretty text-secondary-100">
                            {explainer.summaryKo}
                        </p>
                        {explainer.sections.map((section, index) => (
                            <div
                                key={`${section.heading}-${index}`}
                                className="mt-5"
                            >
                                <h3 className="text-base font-semibold text-secondary-50">
                                    {section.heading}
                                </h3>
                                <p className="mt-1 text-base leading-7 text-pretty whitespace-pre-line text-secondary-200">
                                    {section.body}
                                </p>
                            </div>
                        ))}
                        <h3 className="mt-6 text-sm font-semibold text-secondary-300">
                            {t('explainerSources')}
                        </h3>
                        <ul className="mt-1 text-sm leading-6 text-secondary-300">
                            {explainer.sources.map(source => (
                                <li key={source.id}>
                                    {source.publisher},{' '}
                                    {isHttpUrl(source.url) ? (
                                        <a
                                            href={source.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="rounded-sm underline decoration-secondary-600 underline-offset-2 hover:text-secondary-50 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                                        >
                                            {source.title}
                                            <span className="sr-only">
                                                {' '}
                                                {t('opensNewWindow')}
                                            </span>
                                        </a>
                                    ) : (
                                        source.title
                                    )}
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                {/* 광고: 본문(요약과 표) 뒤, 기사 흐름 앞. 색인 대상(기사가 충분한) 이슈에만 둔다. 광고 라벨은 화면 로케일이라 `lang="ko"` 안에서 자기 `lang`을 단다. */}
                {withAd && (
                    <div lang={LOCALE_HREFLANG[locale]}>
                        <AdSlot placement="news" />
                    </div>
                )}

                {timeline.length > 0 && (
                    <section
                        aria-labelledby="market-issue-timeline"
                        className="mt-10"
                    >
                        <h2
                            id="market-issue-timeline"
                            className={HEADING_SECTION}
                        >
                            {t('timelineHeading')}
                        </h2>
                        <ol className="mt-3 divide-y divide-secondary-700">
                            {timeline.map(article => (
                                <li key={article.id} className="py-3">
                                    <p className="text-xs text-secondary-400">
                                        <time dateTime={article.publishedAt}>
                                            {formatKoreanDateTime(
                                                article.publishedAt,
                                                DEFAULT_LOCALE
                                            )}
                                        </time>
                                        <span className="ml-2">
                                            {article.outlet}
                                        </span>
                                    </p>
                                    <p className="mt-1 text-sm leading-6 text-secondary-200">
                                        {isHttpUrl(article.url) ? (
                                            <a
                                                href={article.url}
                                                target="_blank"
                                                rel="nofollow noopener noreferrer"
                                                className="rounded-sm underline decoration-secondary-600 underline-offset-2 hover:text-secondary-50 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                                            >
                                                {article.titleKo}
                                                <span className="sr-only">
                                                    {' '}
                                                    {t('opensNewWindow')}
                                                </span>
                                            </a>
                                        ) : (
                                            article.titleKo
                                        )}
                                    </p>
                                </li>
                            ))}
                        </ol>
                    </section>
                )}

                <nav
                    aria-label={t('linksLabel')}
                    className="mt-10 flex flex-col items-start gap-1"
                >
                    {guide !== null && (
                        <Link
                            href={`/guide/macro/${guide.slug}`}
                            prefetch={false}
                            className={LINK_ACTION}
                        >
                            {t('linkGuide', { title: guide.title })}{' '}
                            <span aria-hidden="true">→</span>
                        </Link>
                    )}
                    {issue.market === 'us' &&
                        hasRelatedExpectations(issue.topic) && (
                            <Link
                                href={MARKET_EXPECTATIONS_PATH}
                                prefetch={false}
                                className={LINK_ACTION}
                            >
                                {t('linkExpectations')}{' '}
                                <span aria-hidden="true">→</span>
                            </Link>
                        )}
                    {/* 한국 이슈는 해당하는 한국 마감 글이 발행됐으면 그 글로, 아니면 한국 증시 화면으로 보낸다. */}
                    {issue.market === 'kr' ? (
                        <Link
                            href={closeArticlePath ?? KR_MARKET_PATH}
                            prefetch={false}
                            className={LINK_ACTION}
                        >
                            {t('linkMarketKr')}{' '}
                            <span aria-hidden="true">→</span>
                        </Link>
                    ) : (
                        <Link
                            href={
                                closeArticlePath ??
                                marketDailyMarketHubPath('us')
                            }
                            prefetch={false}
                            className={LINK_ACTION}
                        >
                            {t('linkMarketDaily')}{' '}
                            <span aria-hidden="true">→</span>
                        </Link>
                    )}
                    <Link href="/news" prefetch={false} className={LINK_ACTION}>
                        {t('linkNews')} <span aria-hidden="true">→</span>
                    </Link>
                </nav>

                {locale === DEFAULT_LOCALE && issue.market === 'us' && (
                    <div className="mt-10">
                        <MarketWrapMailCard />
                    </div>
                )}
            </article>

            {/* 질문은 이슈 제목에 맞춰 채워진다. `<article>` 밖의 크롬 문구라 화면 로케일 라벨을 쓴다. */}
            <div className="mx-auto mt-8 w-full max-w-3xl">
                <AskSiglensAiLink
                    questions={askQuestions}
                    localePrefix={localePath(locale, '/')}
                />
            </div>
        </main>
    );
}
