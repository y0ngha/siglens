import { getTranslations } from 'next-intl/server';
import { marketDailyMarketHubPath } from '@/entities/market-article/lib/articlePaths';
import { displayFactsOf } from '@/entities/market-expectations/lib/displayFacts';
import type {
    DisplaySection,
    ExpectationsDisplay,
    SectionId,
} from '@/entities/market-expectations/lib/displayModel';
import { MARKET_EXPECTATIONS_PATH } from '@/entities/market-expectations/lib/expectationsPath';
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
import { READING_COLUMN_CLASSES } from '@/shared/lib/readingColumnStyles';
import type { FaqItem } from '@/shared/lib/seo';
import { AskSiglensAiLink } from '@/shared/ui/AskSiglensAiLink';
import { Breadcrumb } from '@/shared/ui/Breadcrumb';
import { FaqSection } from '@/shared/ui/FaqSection';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { MarketSectionNav } from '@/shared/ui/MarketSectionNav';
import { ExpectationHeadlineCards } from '@/widgets/market-expectations/ExpectationHeadlineCards';
import { ExpectationRow } from '@/widgets/market-expectations/ExpectationRow';
import { ExpectationSection } from '@/widgets/market-expectations/ExpectationSection';
import { formatRateBound } from '@/widgets/market-expectations/lib/expectationText';
import { OpenSectionOnHash } from '@/widgets/market-expectations/OpenSectionOnHash';
import { TrackRecordFold } from '@/widgets/market-expectations/TrackRecordFold';

interface MarketExpectationsPageProps {
    readonly locale: Locale;
    /** 보여 줄 값. `null`이면 읽지 못했거나 아직 수집 전이라 빈 화면이다. */
    readonly display: ExpectationsDisplay | null;
    /** 사건 구역 줄(줄 id)에서 그 사건에 이어진 활성 이슈로 가는 링크. 없으면 빈 객체다. */
    readonly issueLinks?: Readonly<
        Record<string, { readonly slug: string; readonly title: string }>
    >;
}

/**
 * `/market/expectations` — 시장이 지금 금리, 물가와 고용 발표, 주요 가격을 어떻게 보는지 한곳에 모은 화면.
 *
 * 이 화면에 온 사람이 하려는 일은 "지금 시장 전망을 읽는 것"이라 채움 버튼이 없다(`UX.md#UX-1`). 시그렌즈 AI에게
 * 묻는 길은 아래의 테두리 링크 하나다. 빈 화면은 한 문장과 경제 일정 링크로 끝난다(`UX.md#UX-4`).
 *
 * 말할 수 있는 범위: "가격에 반영"은 금리 선물에만 쓰고(`ReflectionBadge`), 예측시장은 "예측시장 참가자 전망"이라고만
 * 적는다. 예측시장 사이트로 가는 링크는 두지 않는다. 광고는 데이터가 있을 때만 구역들 뒤에 한 칸이다.
 *
 * 본문은 항상 한국어(`lang="ko"`)이고 번역자도 기본 로케일로 고정한다. 영어·일본어·중국어 주소로 와도 같은 한국어 본문이
 * 나가며 색인은 막혀 있다(라우트의 robots·canonical). 크롬(머리글·푸터·광고 라벨)만 화면 로케일을 따른다.
 */
export async function MarketExpectationsPage({
    locale,
    display,
    issueLinks = {},
}: MarketExpectationsPageProps) {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-expectations',
    });
    const hasData = display !== null && display.sections.length > 0;

    function headingOf(id: SectionId): string {
        switch (id) {
            case 'rates':
                return t('sectionRates');
            case 'macro':
                return t('sectionMacro');
            case 'prices':
                return t('sectionPrices');
            case 'events':
                return t('sectionEvents');
            case 'bonds':
                return t('sectionBonds');
            case 'positioning':
                return t('sectionPositioning');
            case 'crypto':
                return t('sectionCrypto');
        }
    }

    const asOfOf = (iso: string): string =>
        t('asOf', { time: formatKoreanDateTime(iso, DEFAULT_LOCALE) });

    // 질문과 답은 지금 화면에 있는 값만 약속한다: 선물 행, 예측시장 행, 물가·고용 구역, 1주 전 값이 없으면 그 문장을 쓰지 않는다.
    const facts = displayFactsOf(display);
    const hasRateOutlook = facts.hasFutures || facts.hasRatePredictions;
    const faqItems: readonly FaqItem[] = [
        ...(hasRateOutlook
            ? [
                  {
                      question: t('faqRateQ'),
                      answer: facts.hasFutures
                          ? t('faqRateA')
                          : t('faqRatePredictionA'),
                  },
              ]
            : []),
        ...(facts.hasFutures || facts.hasPredictions
            ? [{ question: t('faqPricedQ'), answer: t('faqPricedA') }]
            : []),
        ...(facts.hasPredictions
            ? [{ question: t('faqPredictionQ'), answer: t('faqPredictionA') }]
            : []),
        ...(facts.hasMacro
            ? [{ question: t('faqCpiQ'), answer: t('faqCpiA') }]
            : []),
        ...(hasRateOutlook
            ? [
                  {
                      question: t('faqChangeQ'),
                      answer: facts.hasWeekAgo
                          ? t('faqChangeA')
                          : t('faqChangeNoWeekAgoA'),
                  },
              ]
            : []),
    ];

    // 질문은 지금 화면에 있는 행으로 만든다: 전체 요약(늘), 다음 FOMC 행이 있으면 금리 질문, 물가(CPI)가 있으면 그 질문, 없고 고용만
    // 있으면 고용 질문.
    const rows = (display?.sections ?? []).flatMap(section => section.rows);
    const hasCpi = rows.some(
        row =>
            row.meaning.kind === 'macro' &&
            row.meaning.series.toLowerCase().includes('cpi')
    );
    const hasPayrolls = rows.some(
        row => row.meaning.kind === 'macro' && row.meaning.series === 'payrolls'
    );
    const askQuestions = [
        t('askQuestion'),
        ...(rows.some(row => row.meaning.kind === 'fomc')
            ? [t('askFomc')]
            : []),
        ...(hasCpi ? [t('askCpi')] : []),
        ...(!hasCpi && hasPayrolls ? [t('askPayrolls')] : []),
    ];

    function renderSection(section: DisplaySection) {
        return (
            <ExpectationSection
                key={section.id}
                id={`market-expectations-${section.id}`}
                heading={headingOf(section.id)}
                asOfLabel={asOfOf(section.asOf)}
            >
                {section.currentTarget !== null && (
                    <p className="mt-2 text-sm text-secondary-300">
                        {t('currentTarget', {
                            lower: formatRateBound(section.currentTarget.lower),
                            upper: formatRateBound(section.currentTarget.upper),
                        })}
                    </p>
                )}
                <ul className="mt-2">
                    {section.rows.map(row => (
                        <ExpectationRow
                            key={row.id}
                            row={row}
                            relatedIssue={issueLinks[row.id]}
                        />
                    ))}
                </ul>
            </ExpectationSection>
        );
    }

    return (
        <main className="page-container flex flex-1 flex-col pt-8 pb-24 sm:pt-12">
            <MarketSectionNav
                item="expectations"
                region="us"
                currentPath={MARKET_EXPECTATIONS_PATH}
                className={cn(READING_COLUMN_CLASSES, 'mb-6')}
            />
            <Breadcrumb
                className={READING_COLUMN_CLASSES}
                trail={[{ label: t('title') }]}
            />
            <div className={READING_COLUMN_CLASSES}>
                <div lang="ko">
                    <h1 className="text-2xl font-bold tracking-tight text-balance text-secondary-50 sm:text-3xl">
                        {t('title')}
                    </h1>
                    <p className="mt-2 text-sm text-secondary-300">
                        {t('intro')}
                    </p>
                    {hasData && display.asOf !== null && (
                        <p className="mt-1 text-xs text-secondary-400">
                            <time dateTime={display.asOf}>
                                {asOfOf(display.asOf)}
                            </time>
                        </p>
                    )}
                </div>

                {hasData ? (
                    <>
                        <div lang="ko">
                            <ExpectationHeadlineCards
                                cards={display.headline}
                                label={t('cardsLabel')}
                            />
                            {display.sections.map(renderSection)}
                            <OpenSectionOnHash />
                            {display.trackRecord !== null && (
                                <TrackRecordFold record={display.trackRecord} />
                            )}
                            <p className="mt-6 text-xs text-secondary-400">
                                {t('notice')}
                            </p>
                        </div>

                        {/* 광고: 데이터가 있는 화면에 구역들 뒤 한 칸. 예약 높이는 `AdSlot`이 서버 HTML에서 잡고, 라벨은 화면 로케일이라 자기 `lang`을 단다. */}
                        <div lang={LOCALE_HREFLANG[locale]}>
                            <AdSlot placement="news" />
                        </div>

                        {faqItems.length > 0 && (
                            <div lang="ko" className="mt-10">
                                <FaqSection
                                    heading={t('faqHeading')}
                                    items={faqItems}
                                    collapsible
                                />
                            </div>
                        )}

                        <nav
                            lang="ko"
                            aria-label={t('linksLabel')}
                            className="mt-10 flex flex-col items-start gap-1"
                        >
                            <Link
                                href="/economy"
                                prefetch={false}
                                className={LINK_ACTION}
                            >
                                {t('linkEconomy')}{' '}
                                <span aria-hidden="true">→</span>
                            </Link>
                            <Link
                                href={marketDailyMarketHubPath('us')}
                                prefetch={false}
                                className={LINK_ACTION}
                            >
                                {t('linkMarketDaily')}{' '}
                                <span aria-hidden="true">→</span>
                            </Link>
                        </nav>

                        {/* 질문은 화면 내용에 맞춰 채워진다. 화면 로케일 라벨을 쓰는 크롬 문구라 `lang="ko"` 밖에 둔다. */}
                        <div className="mt-8">
                            <AskSiglensAiLink
                                questions={askQuestions}
                                localePrefix={localePath(locale, '/')}
                            />
                        </div>
                    </>
                ) : (
                    <div lang="ko" className="mt-8">
                        <p className="text-sm text-secondary-300">
                            {t('empty')}
                        </p>
                        <Link
                            href="/economy"
                            prefetch={false}
                            className={LINK_ACTION}
                        >
                            {t('emptyLink')} <span aria-hidden="true">→</span>
                        </Link>
                    </div>
                )}
            </div>
        </main>
    );
}
