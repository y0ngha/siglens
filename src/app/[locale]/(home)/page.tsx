import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { isMailAlertLaunched } from '@/entities/mail-alert/lib/mailAlertConstants';
import { MailAlertCard } from '@/features/mail-alert/ui/MailAlertCard';
import { popularNameKey } from '@/features/ticker-search/lib/popularPreview';
import { HomeWatchlistCard } from '@/features/watchlist/ui/HomeWatchlistCard';
import { RSS_ALTERNATE_TYPES } from '@/shared/config/rssFeed';
import { HOME_POPULAR_ANCHOR_ID } from '@/shared/config/watchlist';
import { DEFAULT_LOCALE, resolveLocale } from '@/shared/i18n/locales';
import { brandName } from '@/shared/lib/brandName';
import { enterLocale } from '@/shared/lib/enterLocale';
import {
    brandIntroName,
    buildFaqJsonLd,
    localizedAbsoluteUrl,
    SITE_URL,
} from '@/shared/lib/seo';
import {
    localeAlternatesFrom,
    localeOpenGraph,
} from '@/shared/lib/seoAlternates';
import { buildTwitterMetadata } from '@/shared/lib/twitterMetadata';
import { FaqDisclosureList } from '@/shared/ui/FaqDisclosureList';
import { JsonLd } from '@/shared/ui/JsonLd';
import { loadGuideCategoryCopy } from '@/views/guide/lib/guideCopy';
import { resolveMeterDailySymbols } from '@/widgets/analysis/utils/meterDailySymbols';
import { PopularTickers } from '@/widgets/home/PopularTickers';
import { SkillsShowcase } from '@/widgets/home/SkillsShowcase';
import { toSkillShowcaseItems } from '@/widgets/home/utils/toSkillShowcaseItems';
import { HomeAnalysisCards } from './_components/HomeAnalysisCards';
import { HomeDisclosure } from './_components/HomeDisclosure';
import { HomeHero } from './_components/HomeHero';
import { HomeMarketReports } from './_components/HomeMarketReports';
import { HomeMethodBand } from './_components/HomeMethodBand';
import { HomeTodayMarket } from './_components/HomeTodayMarket';
import { HERO_POPULAR_SYMBOLS } from './_lib/heroPopularSymbols';
import { buildHomeFaq } from './_lib/homeJsonLd';
import { buildHomeJsonLdNodes } from './_lib/homeJsonLdNodes';
import { splitLeadReports } from './_lib/homeMarketReports';
import { loadShowcase, loadSkillCounts } from './_lib/homeSkills';
import { loadHomeAnalysisCards } from './_lib/loadHomeAnalysisCards';
import { loadHomeMarketReports } from './_lib/loadHomeMarketReports';
import { loadHomeTodayMarket } from './_lib/loadHomeTodayMarket';
import { toTodayMarketView } from './_lib/todayMarketView';

interface HomeRouteProps {
    readonly params: Promise<{ locale: string }>;
}

/** 접힌 줄 제목의 id. 안쪽 목록이 이 제목으로 이름을 얻는다. */
const ROW_HEADING_ID = {
    reports: 'home-market-reports-heading',
    method: 'home-method-band-heading',
    skills: 'home-skills-heading',
    popular: 'home-popular-heading',
    faq: 'faq-heading',
} as const;

/**
 * 홈 메타데이터. 루트 레이아웃은 canonical을 깔지 않으므로 홈이 self-canonical을 직접 선언한다.
 *
 * `openGraph`/`twitter`는 **완전히** 선언한다 — Next는 이 최상위 키를 부모와 병합하지 않고
 * 교체하므로, 부분 선언하면 `type`·`url`이 통째로 빠진다. 이미지는 선언하지 않고 같은 세그먼트의
 * `opengraph-image.tsx`·`twitter-image.tsx` 파일 컨벤션이 로케일별 카드를 채운다.
 */
export async function generateMetadata({
    params,
}: HomeRouteProps): Promise<Metadata> {
    const { locale: rawLocale } = await params;
    const locale = resolveLocale(rawLocale);
    const tSeo = await getTranslations({
        locale,
        namespace: 'shared.seo',
    });
    // 브랜드는 인자로 넘긴다 — 한글 표기를 카탈로그 문구에 직접 적으면 ko 문장만 길어져
    // 번역 검증의 길이 게이트가 다른 로케일을 잘린 번역으로 본다(`brandIntroName` 주석).
    const title = tSeo('root.title', { v0: brandIntroName(locale) });
    const description = tSeo('root.description');
    return {
        // `absolute`가 없으면 루트 레이아웃의 `title.template`(ko `%s | 시그렌즈`)이 붙는다 —
        // 홈 제목은 SERP 폭을 위해 접미사 없이 브랜드를 앞에 둔 문구 그대로 나간다.
        title: { absolute: title },
        description,
        // RSS 발견 링크는 색인 로케일(ko)에만 건다. 레이아웃에 두면 이 페이지가
        // `alternates`를 선언하면서 교체해 버려 홈 head에 나가지 않는다.
        alternates: await localeAlternatesFrom(params, '/', {
            types: locale === DEFAULT_LOCALE ? RSS_ALTERNATE_TYPES : undefined,
        }),
        openGraph: {
            type: 'website',
            siteName: brandName(locale),
            title,
            description,
            // 로케일마다 다른 문서다 — 전 로케일이 `og:url`로 ko 루트를 가리키면
            // 공유 카드가 어느 언어에서 눌러도 한국어 페이지로 간다.
            url: localizedAbsoluteUrl(SITE_URL, locale),
            ...localeOpenGraph(locale),
            // `images`는 선언하지 않는다 — 같은 세그먼트의 `opengraph-image.tsx`
            // 파일 컨벤션이 로케일별 공유 카드를 채운다(`twitter-image.tsx`도 같다).
        },
        twitter: buildTwitterMetadata({ title, description }),
    };
}

// 랜딩은 ISR 정적 페이지다 — `?q=` 딥링크는 proxy.ts가 redirect로 처리하므로 이 페이지는
// searchParams 등 dynamic 의존성이 없다. 소비하면 라우트가 dynamic으로 바뀌어 ISR이 꺼진다.
// 5분 — 엣지(Cloudflare)는 HTML을 `s-maxage` 동안 보관하는데 발행의 태그 무효화는 오리진 캐시만 비운다. 그래서 이 주기가
// 새 글이 홈에 보이기까지의 지연을 정한다. 캐시된 데이터(`unstable_cache`, 1시간 이상)는 그대로 읽으므로 짧은 주기가
// 늘리는 것은 페이지 렌더다(실패나 빈 결과처럼 캐시에 남지 않는 읽기만 재생성 때 다시 나간다).
// 스킬 수는 배포 시 갱신. 리터럴 강제(src/app/CLAUDE.md#AP-1).
export const revalidate = 300;

/**
 * 홈(`/`). 데이터(스킬 개수·기법 목록·오늘의 시장·번역)를 모으고 섹션을 배치한다.
 *
 * 펼쳐 두는 것은 검색(히어로) → 넘겨 보는 종목 카드 10장 → 오늘의 시장(한 문장·공포탐욕·신호 허브·메일 카드 자리) →
 * 내 관심종목(회원과 본 종목이 있는 사람은 CSS로 검색 바로 아래)까지다. 찾아볼 때만 읽는 구역(지난 시황, 가격대 산정
 * 방식, 기법 목록, 인기 종목, FAQ)은 그 아래 접힌 줄(`HomeDisclosure`)로 모은다. **내부 링크와 본문은 서버 HTML에 그대로
 * 둔다** — 접힘은 `<details>`와 `display:none`뿐이다.
 *
 * 기법 목록은 `<Suspense>`로 감싼 별도 async 컴포넌트가 아니라 본문에서 스킬 개수와 함께
 * 읽는다 — 서버 데이터 경계는 raw HTML에 스켈레톤과 숨김 청크를 남겨 JS 없는 크롤러에게 본문을
 * 뒤로 밀고 하이드레이션 때 레이아웃을 흔든다. 로드는 파일시스템 읽기라 짧고 ISR이라 문서 셸이
 * 기다려도 비용이 없다.
 *
 * 간격은 한 규칙이다: 히어로 아래 모든 블록 사이는 `mt-8 sm:mt-10`(32px, 40px)이다. 첫 섹션과 접힌 줄 사이는 같은 값을
 * 섹션의 `pb-6`과 다음 블록의 `pt-2 sm:pt-4`로 나눠 갖는다.
 */
export default async function Home({ params }: HomeRouteProps) {
    const { locale: rawLocale } = await params;
    const locale = enterLocale(rawLocale);
    // 서로 독립이라 병렬로 푼다.
    const [t, tSeo, tJsonLd, tMail, tPopular, tHome] = await Promise.all([
        getTranslations('app.home'),
        getTranslations('shared.seo'),
        getTranslations('app.home.jsonLd'),
        getTranslations('features.mail-alert'),
        // 인기 종목 이름은 검색 빈 화면과 같은 9개짜리 표다(`popularPreview.ts`의 드리프트 테스트가 묶는다).
        getTranslations('features.ticker-search.popularName'),
        getTranslations('widgets.home'),
    ]);
    // 번역 묶음과 합치지 않는다 — 가드(`serverDataSuspenseBoundaries`)가 스킬 개수와 기법 목록을
    // 한 `Promise.all`에서 읽는 구조를 고정하고, 이미 각 묶음 안에서 병렬이다.
    // "오늘의 시장"·가이드 분류 라벨·종목 카드는 그 묶음 바깥에서 병렬로 함께 기다린다 — 안쪽 묶음 모양은 그대로다.
    // react-doctor-disable-next-line react-doctor/server-sequential-independent-await
    const [
        [skillCounts, showcaseSkills],
        todayMarket,
        marketReports,
        guideCopy,
        analysisCards,
    ] = await Promise.all([
        Promise.all([loadSkillCounts(), loadShowcase()]),
        loadHomeTodayMarket(),
        loadHomeMarketReports(),
        loadGuideCategoryCopy(locale),
        loadHomeAnalysisCards(locale),
    ]);
    // 표에 없는 심볼은 티커로 둔다 — 누락 자체는 `popularPreview.test.ts`가 네 로케일에서 막는다.
    const popularName = (symbol: string): string => {
        const key = popularNameKey(symbol);
        return tPopular.has(key) ? tPopular(key) : symbol;
    };
    const showcaseItems = toSkillShowcaseItems(showcaseSkills);

    const todayMarketView = toTodayMarketView(todayMarket);
    // 시황 글 제목은 한국어 원문이라 한국어 화면에서만 "오늘의 시장" 첫 줄로 쓴다. 나머지는 접힌 시황 줄에 남는다.
    const reports = splitLeadReports(
        marketReports,
        todayMarketView !== null && locale === DEFAULT_LOCALE
    );
    // JSON-LD와 화면 `<FaqSection>`의 단일 소스 — 두 번 만들지 않는다.
    const homeFaq = buildHomeFaq(tJsonLd, locale);
    const jsonLd = buildHomeJsonLdNodes({
        locale,
        title: tSeo('root.title', { v0: brandIntroName(locale) }),
        description: tSeo('root.description'),
        headline: tSeo('root.headline'),
    });

    return (
        <>
            <JsonLd data={jsonLd.webApplication} />
            <JsonLd data={jsonLd.webPage} />
            <JsonLd data={jsonLd.organization} />
            <JsonLd data={buildFaqJsonLd(homeFaq)} />
            {/* 대상(`#search`)은 `HomeHero`의 검색 영역이다. */}
            <a
                href="#search"
                className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:top-4 focus-visible:left-4 focus-visible:z-50 focus-visible:rounded focus-visible:bg-primary-600 focus-visible:px-4 focus-visible:py-2 focus-visible:text-white"
            >
                {t('page.24e60c')}
            </a>
            <main className="flex flex-1 flex-col">
                {/* 아래 여백은 마지막 카드의 그림자가 `overflow-hidden`에 잘리지 않을 만큼 두고, 다음 블록의 위 여백에서 뺀다. */}
                <section className="page-container relative overflow-hidden pt-5 pb-6 sm:pt-12">
                    <div
                        aria-hidden="true"
                        className="hero-report-lines pointer-events-none absolute inset-0"
                    />
                    <HomeHero
                        locale={locale}
                        copy={{
                            headline: t('page.headline'),
                            intro: t('page.intro', {
                                v0: skillCounts.indicators,
                            }),
                            popularLabel: t('page.popularLabel'),
                            popularAll: t('page.popularAll'),
                        }}
                        popular={HERO_POPULAR_SYMBOLS.map(symbol => ({
                            symbol,
                            name: popularName(symbol),
                        }))}
                        hasCardsBelow={analysisCards.length > 0}
                    />
                    {/* 종목 카드·오늘의 시장·메일 카드·내 관심종목은 한 flex 열이다. 회원이거나 이 기기에 관심종목이나 최근 본
                        종목이 있으면(`<html>`에 첫 페인트 전에 찍히는 표식) CSS가 관심종목 카드를 맨 앞(검색 바로 아래)으로
                        올린다(`globals.css`의 `[data-home-watchlist]`). DOM 순서는 모두 같아서 크롤러와 처음 온 사람은 종목
                        카드와 오늘의 시장을 먼저 보고, 표식은 본문보다 먼저 서므로 하이드레이션 전후로 자리가 바뀌지 않는다. */}
                    <div className="flex flex-col">
                        {/* 넘겨 보는 종목 카드 — 처음 온 사람이 누르기 전에 무엇을 얻는지 본다. 저장된 값만 읽고, 없으면 그리지 않는다. */}
                        {analysisCards.length > 0 && (
                            <div className="relative mt-4 sm:mt-8">
                                <HomeAnalysisCards
                                    cards={analysisCards}
                                    locale={locale}
                                />
                            </div>
                        )}
                        {/* 오늘의 시장 — 날마다 바뀌는 서버 렌더 블록. 검색 다음 두 번째 행동(오늘 무엇이
                        움직였나)을 히어로 아래 둔다. 데이터가 하나도 없으면 아무것도 그리지 않는다. */}
                        {todayMarketView !== null && (
                            <div className="relative mt-8 sm:mt-10">
                                <HomeTodayMarket
                                    locale={locale}
                                    view={todayMarketView}
                                    leadReports={reports.lead}
                                    activeIssues={todayMarket.activeIssues}
                                />
                            </div>
                        )}
                        {/* 메일 카드 — 공개 전에는 아무것도 그리지 않는다. 오늘의 시장 카드 안이 아니라 그
                        뒤의 형제 블록이다(카드 안의 카드 금지). 주 행동은 버튼 하나다: 공포 탐욕 미국과 한국을 한 번에
                        받는다(크립토는 `/fear-greed/crypto`에서). 종목별 공포 탐욕 알림은 종목마다 켜는 것이라 홈에서는
                        버튼 없이 한 줄과 링크로 종목 화면의 알림 버튼과 그리로 가는 길(위의 검색 상자 `#search`)만 알린다. */}
                        {isMailAlertLaunched() && (
                            <div className="relative mt-4">
                                <MailAlertCard
                                    target={{
                                        kind: 'fear_greed_markets',
                                        markets: ['us', 'kr'],
                                    }}
                                    hint={{
                                        text: tMail('cardSymbolHint'),
                                        linkLabel: tMail('cardSymbolHintLink'),
                                        href: '#search',
                                    }}
                                />
                            </div>
                        )}
                        {/* 내 관심종목 — DOM에서는 오늘의 시장 아래, 회원과 본 종목이 있는 사람에게는 CSS로 맨 위. 담기는 아래 인기 종목
                        알약의 ★가 맡고, 이 카드는 담은 종목·최근 본 종목의 시세를 보여 준다. 클라이언트 아일랜드라
                        서버 HTML에는 자리표시자만 있다 — 크롤러가 따라갈 종목 링크는 인기 종목 줄이 서버 렌더로 낸다. */}
                        <div
                            data-home-watchlist=""
                            className="relative mt-8 sm:mt-10"
                        >
                            <HomeWatchlistCard />
                        </div>
                    </div>
                </section>
                {/* 찾아볼 때만 읽는 구역. 줄마다 닫혀 있지만 본문과 링크는 서버 HTML에 있다(`HomeDisclosure`). */}
                <div className="page-container pt-2 pb-12 sm:pt-4">
                    <div className="divide-y divide-secondary-700 border-y border-secondary-700">
                        {(reports.rest.us.length > 0 ||
                            reports.rest.kr.length > 0) && (
                            <HomeDisclosure
                                headingId={ROW_HEADING_ID.reports}
                                heading={t('marketReports.heading')}
                            >
                                <HomeMarketReports
                                    locale={locale}
                                    reports={reports.rest}
                                />
                            </HomeDisclosure>
                        )}
                        <HomeDisclosure
                            headingId={ROW_HEADING_ID.method}
                            heading={t('methodBand.heading')}
                        >
                            <HomeMethodBand
                                counts={skillCounts}
                                guestDailySymbols={resolveMeterDailySymbols()}
                                categoryLabels={guideCopy.label}
                            />
                        </HomeDisclosure>
                        {/* 프로젝션이 **필수**다 — 왜인지는 `toSkillShowcaseItems`의 JSDoc에 있다. 목록이 비면(읽기 실패
                            폴백) 열어 볼 것이 없으니 줄 자체를 두지 않는다. 카드마다 가이드 항목으로 가는 링크라 홈에서
                            빼지 않고 접기만 한다. */}
                        {showcaseItems.length > 0 && (
                            <HomeDisclosure
                                headingId={ROW_HEADING_ID.skills}
                                heading={t('page.skillsSummary', {
                                    count: showcaseItems.length,
                                })}
                            >
                                <SkillsShowcase
                                    skills={showcaseItems}
                                    labelledBy={ROW_HEADING_ID.skills}
                                />
                            </HomeDisclosure>
                        )}
                        <HomeDisclosure
                            id={HOME_POPULAR_ANCHOR_ID}
                            headingId={ROW_HEADING_ID.popular}
                            heading={tHome('PopularTickers.heading')}
                        >
                            <PopularTickers
                                labelledBy={ROW_HEADING_ID.popular}
                            />
                        </HomeDisclosure>
                        {/* FAQPage 구조화데이터의 가시 표면 — 같은 배열이 위 JSON-LD를 만든다. 첫 문항(브랜드 소개)은
                            줄을 펼치면 바로 읽힌다. */}
                        <HomeDisclosure
                            headingId={ROW_HEADING_ID.faq}
                            heading={tSeo('faqHeading.home')}
                        >
                            <FaqDisclosureList
                                items={homeFaq}
                                labelledBy={ROW_HEADING_ID.faq}
                                defaultOpenCount={1}
                                linkifyPaths
                            />
                        </HomeDisclosure>
                    </div>
                </div>
            </main>
        </>
    );
}
