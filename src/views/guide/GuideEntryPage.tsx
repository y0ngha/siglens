import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { isChartGuideCategory, type GuideEntry } from '@/entities/guide/types';
import { AdSlot } from '@/features/ad-slot/ui/AdSlot';
import { LIVE_ANCHOR_HEADING } from '@/shared/config/guideLive';
import { localePath, type Locale } from '@/shared/i18n/locales';
import { GUIDE_PATH, guideCategoryPath } from '@/shared/lib/guidePaths';
import { formatKoreanDate } from '@/shared/lib/legal';
import { extractToc } from '@/shared/lib/legal-toc';
import { Breadcrumb } from '@/shared/ui/Breadcrumb';
import { AskAiFab } from '@/widgets/ask-ai-fab/AskAiFab';
import { getGuideDemo } from './demos/registry';
import { DEMO_LABEL_KEYS, localizeDemoLabels } from './lib/demoLabels';
import {
    guideNeighbors,
    resolveAnsweredBy,
    resolveRelated,
} from './lib/guideBrowse';
import { loadGuideCategoryCopy } from './lib/guideCopy';
import { patternTitlesByPath, resolveDemoSource } from './lib/guideEntry';
import { hubSlugsFor, type LiveSymbolGroup } from './lib/liveSymbols';
import {
    splitMarkdownAfterBodySections,
    splitMarkdownAtHeading,
} from './lib/splitMarkdown';
import { GuideEntryAside } from './ui/entry/GuideEntryAside';
import { GuideEntryCardSection } from './ui/entry/GuideEntryCardSection';
import { GuideEntryCta } from './ui/entry/GuideEntryCta';
import { GuideEntryHeader } from './ui/entry/GuideEntryHeader';
import { GuideEntryMacroCta } from './ui/entry/GuideEntryMacroCta';
import { GuidePager } from './ui/entry/GuidePager';
import { GuideDemoChart } from './ui/GuideDemoChart';
import { GuideFaq } from './ui/GuideFaq';
import { GuideLiveSymbols } from './ui/GuideLiveSymbols';
import { GuideMarkdown } from './ui/GuideMarkdown';

interface GuideEntryPageProps {
    readonly locale: Locale;
    readonly entry: GuideEntry;
    /** 같은 로케일의 카탈로그 전체 — 이전·다음과 관련 항목을 찾는 데 쓴다. */
    readonly catalog: readonly GuideEntry[];
    /** 라우트 로더(`loadGuideLiveSymbols`)의 결과. null이면 모듈을 그리지 않는다. */
    readonly liveSymbols: readonly LiveSymbolGroup[] | null;
    /**
     * 이 항목이 설명하는 신호의 과거 기록 표(라우트가 `views/signal-record`로 만들어 넘긴다 — 뷰끼리는
     * 서로 import하지 않는다). 비어 있으면 그리지 않는다. 라이브 종목 모듈 바로 뒤에 놓인다.
     */
    readonly signalRecords?: readonly ReactNode[];
}

const ANSWERED_BY_HEADING_ID = 'guide-answered-by-heading';
const RELATED_HEADING_ID = 'guide-related-heading';

/**
 * `/guide/[category]/[slug]` — 항목 한 편.
 *
 * 구성: 브레드크럼 → 제목·다른 이름·요약 → 데모 차트 → 본문(앵커 절) → 라이브 종목 → 본문 나머지 →
 * FAQ → 답하는 질문 → 관련 항목·이전/다음 → 종목 검색 안내 → 투자 고지. 넓은 화면에서는 오른쪽에 본문 차례가 따라온다.
 *
 * 마크업은 크롤러가 읽는 순서 그대로다(h1 하나, 본문 h2, FAQ·관련 h2). JSON-LD는 라우트가 만든다.
 */
export async function GuideEntryPage({
    locale,
    entry,
    catalog,
    liveSymbols,
    signalRecords = [],
}: GuideEntryPageProps) {
    const [t, tDemo, tFab, copy] = await Promise.all([
        getTranslations({ locale, namespace: 'views.guide' }),
        getTranslations({ locale, namespace: 'views.guide.demoLabel' }),
        getTranslations({ locale, namespace: 'widgets.ask-ai-fab' }),
        loadGuideCategoryCopy(locale),
    ]);
    const categoryLabel = copy.label[entry.category];
    // "이 항목을 다루는 실전 가이드" 제목을 항목 종류에 맞춘다(지표·캔들 패턴·차트 패턴·전략). howto는
    // 이 섹션이 비어(`resolveAnsweredBy`) 제목을 쓰지 않는다. 키는 리터럴로 부른다(I18N.md#I18-18).
    const answeredByHeading: Record<GuideEntry['category'], string> = {
        howto: t('answeredByIndicator'),
        indicators: t('answeredByIndicator'),
        candlesticks: t('answeredByCandlestick'),
        'chart-patterns': t('answeredByChartPattern'),
        strategies: t('answeredByStrategy'),
        // 해설 글은 `about`이 비어 이 섹션이 비므로 제목을 쓰지 않는다. 키만 채운다.
        macro: t('answeredByIndicator'),
    };
    const demoSource = resolveDemoSource(entry, catalog);
    const rawDemo = getGuideDemo(demoSource.category, demoSource.slug);
    // 시연 차트 라벨(영어 원문)을 로케일 문구로 바꾼다(ko "Open" → "시가"). 키를 변수로 읽어 보존 목록에 올렸다.
    const demo =
        rawDemo === null
            ? null
            : localizeDemoLabels(rawDemo, label => {
                  const key = DEMO_LABEL_KEYS[label];
                  return key !== undefined && tDemo.has(key)
                      ? tDemo(key)
                      : label;
              });
    const anchored = splitMarkdownAtHeading(entry.bodyMd, LIVE_ANCHOR_HEADING);
    // 앵커 절이 없는 시장 용어 해설은 본문 절 사이(둘째 절 뒤)에서 나눠 광고 한 칸을 끼운다. 차트 가이드는 그대로다.
    const body =
        anchored.after === null && entry.category === 'macro'
            ? splitMarkdownAfterBodySections(entry.bodyMd)
            : anchored;
    const { previous, next } = guideNeighbors(catalog, entry);
    // 이름과 달리 로케일을 따른다(`INTL_LOCALE[locale]`). 타임존만 KST로 고정해 `updatedAt`의
    // 같은 순간이 어느 서버 타임존에서도 같은 날짜로 찍힌다(발행 기준일은 한국 날짜).
    const updatedAt = formatKoreanDate(new Date(entry.updatedAt), locale);

    return (
        <main className="page-container flex flex-1 flex-col pt-8 pb-24 sm:pt-12">
            <Breadcrumb
                trail={[
                    // 시장 용어 해설은 차트 가이드가 아니라 "차트 가이드" 마디를 건너뛴다.
                    ...(isChartGuideCategory(entry.category)
                        ? [{ label: t('hubTitle'), href: GUIDE_PATH }]
                        : []),
                    {
                        label: categoryLabel,
                        href: guideCategoryPath(entry.category),
                    },
                    { label: entry.title },
                ]}
            />

            <div className="lg:grid lg:grid-cols-[minmax(0,42rem)_15rem] lg:justify-center lg:gap-14">
                <article className="min-w-0">
                    <GuideEntryHeader
                        entry={entry}
                        categoryLabel={categoryLabel}
                        aliasesLabel={t('aliasesLabel')}
                        updatedAtLabel={t('updatedAt', { date: updatedAt })}
                    />

                    {demo === null ? null : (
                        <div className="mt-8">
                            <GuideDemoChart
                                demo={demo}
                                title={entry.title}
                                caption={entry.demoCaption}
                            />
                        </div>
                    )}

                    <div className="mt-10">
                        <GuideMarkdown markdown={body.before} />
                    </div>
                    {/* 광고 — 본문 앞부분을 읽은 뒤, 실시간 종목 예시 앞(시장 용어 해설은 둘째 본문 절 뒤, 출처 절 앞). 본문이 앞뒤로 나뉘는 글에만 넣는다.
                        실시간 종목 블록은 제목(h2)과 설명으로 시작해 광고가 종목 칩에 바로 붙지 않는다. FAQ
                        뒤는 관련 가이드 카드·이전/다음 링크와 붙어 있어 쓰지 않는다. */}
                    {body.after === null ? null : <AdSlot placement="guide" />}
                    {liveSymbols === null ? null : (
                        <GuideLiveSymbols
                            locale={locale}
                            groups={liveSymbols}
                            patternTitles={patternTitlesByPath(catalog)}
                            hubSlugs={hubSlugsFor(entry, catalog)}
                        />
                    )}
                    {signalRecords}
                    {body.after === null ? null : (
                        // GuideMarkdown은 첫 자식의 위 여백을 지운다(`[&>:first-child]:mt-0`).
                        // 둘째 조각의 첫 h2는 분할 전엔 첫 자식이 아니었으니 h2 기본 여백
                        // (`mt-12`, GuideMarkdown)을 이 래퍼가 되돌려 준다.
                        <div className="mt-12">
                            <GuideMarkdown markdown={body.after} />
                        </div>
                    )}

                    <GuideFaq heading={t('faqHeading')} items={entry.faq} />

                    <GuideEntryCardSection
                        headingId={ANSWERED_BY_HEADING_ID}
                        heading={answeredByHeading[entry.category]}
                        entries={resolveAnsweredBy(catalog, entry)}
                        categoryLabels={copy.label}
                    />
                    <GuideEntryCardSection
                        headingId={RELATED_HEADING_ID}
                        heading={t('relatedHeading')}
                        entries={resolveRelated(catalog, entry)}
                        categoryLabels={copy.label}
                    />

                    <GuidePager
                        label={t('paginationLabel')}
                        previousLabel={t('previousLabel')}
                        nextLabel={t('nextLabel')}
                        previous={previous}
                        next={next}
                    />

                    {isChartGuideCategory(entry.category) ? (
                        <GuideEntryCta
                            heading={t('ctaHeading')}
                            body={t('ctaBody')}
                        />
                    ) : (
                        <GuideEntryMacroCta
                            heading={t('ctaHeadingMacro')}
                            body={t('ctaBodyMacro')}
                            expectationsLabel={t('ctaLinkExpectationsMacro')}
                            economyLabel={t('ctaLinkEconomyMacro')}
                        />
                    )}

                    {/* 투자 고지는 전 페이지 푸터(`FooterDisclaimer`)가 싣는다 — 본문에 또 두면 같은 문장이 두 번 보인다. */}
                </article>

                <GuideEntryAside
                    toc={extractToc(entry.bodyMd)}
                    tocLabel={t('tocLabel')}
                    category={entry.category}
                    backLabel={t('backToCategory', { name: categoryLabel })}
                />
            </div>

            <AskAiFab
                question={tFab('guideQuestion', { title: entry.title })}
                localePrefix={localePath(locale, '/')}
                iconOnlyOnMobile
            />
        </main>
    );
}
