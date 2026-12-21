import {
    CRYPTO_FEAR_GREED_FACTOR_KEYS,
    MARKET_FEAR_GREED_FACTOR_KEYS,
} from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { isMailAlertLaunched } from '@/entities/mail-alert/lib/mailAlertConstants';
import { hasPublishableHistory } from '@/entities/market-fear-greed/lib/publishableHistory';
import type {
    MarketFearGreedHubView,
    MarketFearGreedViewSnapshot,
} from '@/entities/market-fear-greed/model';
import { MailAlertCard } from '@/features/mail-alert/ui/MailAlertCard';
import { TickerAutocomplete } from '@/features/ticker-search/ui/TickerAutocomplete';
import { useMarketFactorLabels } from '@/shared/hooks/useMarketFactorLabels';
import type { Locale } from '@/shared/i18n/locales';
import { brandTitle } from '@/shared/lib/brandName';
import { cn } from '@/shared/lib/cn';
import type { FearGreedMarketId } from '@/shared/lib/marketFearGreedLabels';
import {
    buildBreadcrumbJsonLd,
    buildFaqJsonLd,
    buildWebPageJsonLd,
    SITE_URL,
} from '@/shared/lib/seo';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { Breadcrumb } from '@/shared/ui/Breadcrumb';
import { JsonLd } from '@/shared/ui/JsonLd';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { MarketSectionNav } from '@/shared/ui/MarketSectionNav';
import { FearGreedExtremeZoneRecord } from '@/views/symbol/fearGreed/FearGreedExtremeZoneRecord';
import { buildExtremeZoneRecord } from '@/views/symbol/fearGreed/utils/fearGreedFacts';
import { MarketFearGreedPage } from '@/widgets/market-fear-greed/MarketFearGreedPage';
import { FearGreedHistorySection } from './_components/FearGreedHistorySection';
import {
    composeMarketFearGreedReading,
    pickFactorExtremes,
} from './_lib/marketFearGreedAnswer';
import { buildMarketFearGreedDatasetJsonLd } from './_lib/marketFearGreedJsonLd';
import {
    hasViewedSymbol,
    orderBySymbolViews,
    SYMBOL_VIEW_ORDER_LOOKBACK_DAYS,
} from './_lib/symbolViewOrder';
import { FEAR_GREED_BANDS, fearGreedCopyFor } from './copy';
import type { FearGreedSymbolLink } from './fearGreedRoute';

interface FearGreedRouteBodyProps {
    readonly market: FearGreedMarketId;
    readonly view: MarketFearGreedHubView<MarketFearGreedViewSnapshot>;
    /**
     * 훅이 아니라 prop으로 받는다 — 테스트가 이 컴포넌트를 함수로 직접
     * 호출하고 그 자리에는 React 컨텍스트가 없어 `useLocale()`이 던진다.
     */
    readonly locale: Locale;
    /**
     * 허브 하단 "종목별 공포·탐욕 지수" 목록(그 시장의 색인 종목). 서버 페이지가 미리
     * 읽어 넘긴다 — 이 컴포넌트는 함수로 직접 호출되는 동기 컴포넌트라 자기 I/O를 갖지
     * 않는다. 비면 섹션을 생략한다.
     */
    readonly symbolLinks?: readonly FearGreedSymbolLink[];
    /**
     * 종목별 최근 조회수(`loadSymbolViewOrder`). 있으면 위 목록을 많이 본 순으로 세우고 그렇다고 한 줄 밝힌다.
     * 없으면(`null`·생략) 이름순 그대로다.
     */
    readonly symbolViews?: ReadonlyMap<string, number> | null;
}

/**
 * "읽는 법"이 나열할 요인. 판독값이 없어도(표본 부족) 설명은 그대로 보여야 하므로
 * 스냅샷이 아니라 시장에서 정한다. 암호화폐는 요인 집합 자체가 다르다.
 */
const FACTOR_KEYS: Record<FearGreedMarketId, readonly string[]> = {
    us: MARKET_FEAR_GREED_FACTOR_KEYS,
    kr: MARKET_FEAR_GREED_FACTOR_KEYS,
    crypto: CRYPTO_FEAR_GREED_FACTOR_KEYS,
};

/**
 * 미국·한국·암호화폐 공포·탐욕 라우트가 공유하는 본문.
 *
 * 세 페이지는 구조(지역 탭 → h1 → 설명 → 게이지·요인 → 읽는 법 → FAQ → 종목 목록)가 같고
 * 문장만 다르다. 라우트마다 복사하면 한쪽만 고쳐지는 순간 "읽는 법"이 실제 계산과
 * 어긋나는데, 그건 화면상 아무 표시도 나지 않는다. 문장은 `copy.ts`가, 구조는 여기가 소유한다.
 *
 * 서버 컴포넌트 — 활성 지역은 라우트가 알고 있으므로 `usePathname`이 필요 없다.
 */
export function FearGreedRouteBody({
    market,
    view,
    locale,
    symbolLinks = [],
    symbolViews = null,
}: FearGreedRouteBodyProps) {
    const t = useTranslations('app.fear-greed');
    const tSeo = useTranslations('shared.seo');
    const tLabel = useTranslations('shared.enumLabel');
    const tFacts = useTranslations('views.symbol.fearGreedFacts');
    const tAlert = useTranslations('features.mail-alert');
    const alertMarketLabel: Record<FearGreedMarketId, string> = {
        us: tAlert('marketUs'),
        kr: tAlert('marketKr'),
        crypto: tAlert('marketCrypto'),
    };
    const copy = fearGreedCopyFor(market, tSeo);
    const { label: factorLabel, description: factorDescription } =
        useMarketFactorLabels(market);
    const url = `${SITE_URL}${copy.path}`;
    /*
     * 표본이 부족하면 이 페이지는 설명문만 남고 판독값이 없다. 그 상태에서
     * `generateMetadata`는 noindex를 건다(canonical은 self, hreflang 없음) — 구조화데이터가
     * 그대로 나가면 "색인하지 말라"면서 "이 URL이 정식 WebPage"라고 주장하는
     * 모순이 된다. `/news/[category]`가 같은 상태에서 JSON-LD를 통째로 빼는 규칙을
     * 이미 쓴다.
     *
     * FAQ는 예외다 — 질문·답변이 판독값과 무관하게 화면에 그대로 있다.
     */
    const degraded = view.snapshot === null;
    // 목록 중 한 종목이라도 조회가 있을 때만 많이 본 순으로 세우고 그렇다고 밝힌다(아니면 이름순 그대로).
    const orderedByViews =
        symbolViews !== null && hasViewedSymbol(symbolLinks, symbolViews);
    const orderedSymbolLinks =
        orderedByViews && symbolViews !== null
            ? orderBySymbolViews(symbolLinks, symbolViews)
            : symbolLinks;
    // 점수형 제목과 답 문장 — 메타데이터(`fearGreedMetadata`)와 같은 함수·같은 판독값이라
    // 첫 문단·meta 설명·`<title>`·JSON-LD가 같은 문장과 기준일을 말한다.
    const reading = composeMarketFearGreedReading(view, copy, tSeo, tLabel);
    const answer = reading?.answer ?? null;
    const scoreTitle = reading?.title ?? null;
    // 지난 점수 기록·극단 구간 기록은 한 하한(`hasPublishableHistory`)을 통과할 때만 그린다.
    // 파일 내려받기·Dataset 배포 정보와 같은 검사라 세 표면이 서로 다른 날을 말하지 않는다.
    const history = hasPublishableHistory(view) ? view.history : null;
    const extremeZoneRecord =
        history === null
            ? null
            : buildExtremeZoneRecord(history, tLabel, tFacts);
    const extremes =
        reading === null || view.snapshot === null
            ? null
            : pickFactorExtremes(view.snapshot.factors);
    const extremesSentence =
        extremes === null
            ? null
            : t('factorExtremes', {
                  fear: t('factorExtremeItem', {
                      factor: factorLabel(extremes.fear.key),
                      percentile: extremes.fear.percentile,
                  }),
                  greed: t('factorExtremeItem', {
                      factor: factorLabel(extremes.greed.key),
                      percentile: extremes.greed.percentile,
                  }),
              });

    const webPageJsonLd = {
        ...buildWebPageJsonLd({
            url,
            // `<title>`과 같은 이름 — 판독값이 있으면 점수형 제목이다.
            name: brandTitle(scoreTitle ?? copy.title, locale),
            description: answer ?? copy.description,
            locale,
        }),
        // snapshot이 있을 때만 실제 세션 날짜를 노출한다 — 표본 부족(snapshot: null)
        // 상태에서는 가짜 날짜를 지어내지 않고 필드 자체를 생략한다.
        ...(view.snapshot ? { dateModified: view.snapshot.asOf } : {}),
    };

    const datasetJsonLd = buildMarketFearGreedDatasetJsonLd({
        view,
        market,
        name: copy.heading,
        description: copy.description,
        url,
        locale,
    });

    const breadcrumbJsonLd = buildBreadcrumbJsonLd(
        [{ name: copy.heading, url }],
        locale
    );

    // 화면 `<dl>`과 같은 배열(`copy.faq`)에서 만든다 — 두 벌이면 한쪽만 고쳐져 리치 결과 자격을 잃는다.
    const faqJsonLd = buildFaqJsonLd(copy.faq);

    return (
        <>
            {!degraded && (
                <>
                    <JsonLd data={webPageJsonLd} />
                    <JsonLd data={breadcrumbJsonLd} />
                    {datasetJsonLd && <JsonLd data={datasetJsonLd} />}
                </>
            )}
            <JsonLd data={faqJsonLd} />
            <main className="flex-1">
                <div className="page-container pt-6">
                    <MarketSectionNav
                        item="fear-greed"
                        region={market}
                        currentPath={copy.path}
                    />
                </div>
                <div className="page-container pt-6">
                    {/* 가시 브레드크럼 — 텍스트가 BreadcrumbList JSON-LD의 `name`
                        (`copy.heading`)과 같아야 마크업이 무시되지 않는다. */}
                    <Breadcrumb trail={[{ label: copy.heading }]} />
                    <h1 className="text-2xl font-bold tracking-tight text-balance text-secondary-50 sm:text-3xl">
                        {copy.title}
                    </h1>
                </div>
                <section className="page-container space-y-3 pt-4 text-sm leading-relaxed text-secondary-400 sm:text-base">
                    {/* 답 문장이 정의 문단보다 먼저 온다 — 질문에 대한 답을 첫 문장에서 찾는
                        독자·AI 검색 모두를 위해서다. 판독값이 없으면 정의 문단만 남는다. */}
                    {answer && (
                        <p className="font-medium text-secondary-200">
                            {answer}
                        </p>
                    )}
                    {/* 점수의 이유 — 요인 양 끝. 답 문장과 같은 판독값에서 나온다. 요인 항목은
                        `factorExtremeItem`을 `factorExtremes`의 ICU 인자로 넣어 한 문장 키로 만들고,
                        답 문장과는 코드로 잇지 않고 별도 문단으로 둔다(I18N.md#I18-14). 항목 키는
                        "요인 이름(백분위 N)" 명사구라 어순·조사는 문장 키가 정한다(ko는 `{fear} 요인이`). */}
                    {extremesSentence && (
                        <p className="text-secondary-300">{extremesSentence}</p>
                    )}
                    {copy.intro.map(paragraph => (
                        <p key={paragraph}>{paragraph}</p>
                    ))}
                </section>
                <div className="page-container">
                    <MarketFearGreedPage view={view} market={market} />
                </div>
                {/* 시장 점수를 본 다음 하는 일은 "내 종목은?"이다. 게이지 바로 아래에서 종목을 고르면 그 종목의
                    공포 탐욕 탭(`/{symbol}/fear-greed`)으로 간다. 이 화면의 채움 버튼은 이 검색 버튼 하나다.
                    아래 종목 목록(크롤 경로)은 그대로 페이지 끝에 남는다. */}
                <section
                    aria-labelledby="market-fear-greed-symbol-search-heading"
                    className="page-container pt-6"
                >
                    <div className={cn(SURFACE_CARD, 'p-5')}>
                        <h2
                            id="market-fear-greed-symbol-search-heading"
                            className={HEADING_SECTION}
                        >
                            {t('symbolSearchHeading')}
                        </h2>
                        <p className="mt-1 text-sm text-secondary-400">
                            {t('symbolSearchHint')}
                        </p>
                        <TickerAutocomplete
                            className="mt-3"
                            symbolTabPath="/fear-greed"
                        />
                    </div>
                </section>
                {/* 페이지 앞부분(답 문장·게이지) 뒤, 이력 앞에 둔다. 공개 전에는 그리지 않는다. */}
                {isMailAlertLaunched() && (
                    <div className="page-container pt-6">
                        <MailAlertCard
                            target={{
                                kind: 'fear_greed',
                                market,
                                marketLabel: alertMarketLabel[market],
                            }}
                        />
                    </div>
                )}
                {history !== null && (
                    <FearGreedHistorySection
                        market={market}
                        subject={copy.answerSubject}
                        locale={locale}
                        history={history}
                        extremeZone={
                            extremeZoneRecord && (
                                <FearGreedExtremeZoneRecord
                                    record={extremeZoneRecord}
                                    subject="market"
                                    dayUnit={
                                        market === 'crypto'
                                            ? 'calendar'
                                            : 'trading'
                                    }
                                />
                            )
                        }
                    />
                )}
                {/* 컨테이너가 폭과 좌우 여백을 소유하고, 카드 장식(보더·배경·
                    패딩)은 안쪽 div가 갖는다. 컨테이너에 보더를 직접 걸면
                    1200px 전폭을 두르게 되어 형제 섹션과 어긋난다. */}
                <div className="page-container mt-6">
                    <section
                        aria-labelledby="market-fear-greed-guide-heading"
                        className={cn('space-y-4 p-5', SURFACE_CARD)}
                    >
                        <h2
                            id="market-fear-greed-guide-heading"
                            className={HEADING_SECTION}
                        >
                            {t('FearGreedRouteBody.350c3b')}
                        </h2>
                        <ul className="space-y-1 text-sm leading-relaxed text-secondary-400">
                            {FEAR_GREED_BANDS.map(band => (
                                <li key={band.labelKey}>
                                    {t('bandRange', {
                                        v0: band.min,
                                        v1: band.max,
                                        v2: tLabel(band.labelKey),
                                    })}
                                </li>
                            ))}
                        </ul>
                        <ul className="space-y-1 text-sm leading-relaxed text-secondary-400">
                            {FACTOR_KEYS[market].map(key => (
                                <li key={key}>
                                    {factorLabel(key)}: {factorDescription(key)}
                                </li>
                            ))}
                        </ul>
                    </section>
                </div>
                <section
                    aria-labelledby="market-fear-greed-faq-heading"
                    className="page-container pt-6"
                >
                    <h2
                        id="market-fear-greed-faq-heading"
                        className={HEADING_SECTION}
                    >
                        {t('FearGreedRouteBody.ae2ce9')}
                    </h2>
                    <dl className="mt-3 space-y-4 text-sm leading-relaxed text-secondary-400">
                        {copy.faq.map(({ question, answer }) => (
                            <div key={question}>
                                <dt className="font-medium text-secondary-300">
                                    {question}
                                </dt>
                                <dd className="mt-1">{answer}</dd>
                            </div>
                        ))}
                    </dl>
                </section>
                {symbolLinks.length > 0 && (
                    <section
                        aria-labelledby="market-fear-greed-symbols-heading"
                        className="page-container pt-6 pb-8"
                    >
                        <h2
                            id="market-fear-greed-symbols-heading"
                            className={HEADING_SECTION}
                        >
                            {t('symbolListTitle')}
                        </h2>
                        {orderedByViews && (
                            <p className="mt-1 text-xs text-secondary-400">
                                {t('symbolListByViews', {
                                    days: SYMBOL_VIEW_ORDER_LOOKBACK_DAYS,
                                })}
                            </p>
                        )}
                        <ul className="mt-2 grid grid-cols-2 gap-x-4 sm:grid-cols-3 lg:grid-cols-4">
                            {orderedSymbolLinks.map(item => (
                                <li key={item.symbol} className="min-w-0">
                                    <Link
                                        href={`/${item.symbol}/fear-greed`}
                                        // 허브당 수백 개 링크 — prefetch가 붙으면 진입만으로
                                        // 수백 개 `_rsc` 요청이 나간다.
                                        prefetch={false}
                                        // `/symbols`와 같은 줄 규칙: 말줄임 대신 어절 단위로 줄을 바꾼다 — 말줄임은
                                        // 종목을 가르는 끝의 티커부터 지운다. `py-3`으로
                                        // 한 줄 링크도 44px 높이(DESIGN.md#DS-23)라 줄 간격(`gap-y`)을 두지 않는다.
                                        className="block rounded py-3 text-sm wrap-break-word break-keep text-secondary-300 transition-colors hover:text-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                                    >
                                        {item.label}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </main>
        </>
    );
}
