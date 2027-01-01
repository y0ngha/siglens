import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { loadSymbolNewsList } from '@/app/[locale]/[symbol]/_lib/symbolNewsList';
import { buildSymbolTabBreadcrumbJsonLd } from '@/app/[locale]/[symbol]/_lib/symbolTabBreadcrumb';
import {
    enterSymbolTabMetadata,
    enterSymbolTabPage,
    type SymbolTabParams,
} from '@/app/[locale]/[symbol]/_lib/symbolTabEntry';
import { requireResolvableAsset } from '@/app/[locale]/[symbol]/requireResolvableAsset';
import { getBlockedSymbolMetadata } from '@/app/[locale]/[symbol]/symbolIndexabilityMetadata';
import { buildSymbolWebPageJsonLd } from '@/app/[locale]/[symbol]/symbolWebPageJsonLd';
import { findSnapshotForLocale } from '@/entities/seo-snapshot/lib/findSnapshotForLocale';
import { hasOverallProse } from '@/entities/seo-snapshot/lib/overallContent';
import { getSeoSnapshotsStatic } from '@/entities/seo-snapshot/server/getSnapshotStatic';
import { buildAssetAboutNode } from '@/entities/ticker/lib/assetClassification';
import { isFundKind } from '@/entities/ticker/lib/fundKind';
import { buildDisplayName, pickAssetName } from '@/entities/ticker/lib/ticker';
import {
    loadPageInstrument,
    loadPageInstrumentProfile,
} from '@/entities/ticker/server/loadPageInstrumentProfile';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { SymbolRouteParams } from '@/shared/config/market';
import {
    getDescriptor,
    marketProfileOf,
} from '@/shared/config/marketProfile/registry';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { ALWAYS_NOINDEX_TAB_ROBOTS } from '@/shared/lib/seo';
import { resolveSymbolOverallSeoContent } from '@/shared/lib/seoSymbol';
import { symbolMetadataFromSeo } from '@/shared/lib/symbolMetadata';
import { CrossLinkCards } from '@/shared/ui/CrossLinkCards';
import { JsonLd } from '@/shared/ui/JsonLd';
import { OverallSnapshotProse } from '@/views/symbol/snapshot/renderers/OverallSnapshotProse';
import { symbolHeadingName } from '@/views/symbol/ui/SymbolHeadingName';
import { SymbolPageHeading } from '@/views/symbol/ui/SymbolPageHeading';
import { symbolTabKeys } from '@/views/symbol/utils/symbolTabsConfig';
import { OverallContent } from '@/widgets/overall/OverallContent';
import { overallServerFallback } from './_components/overallServerFallback';
import { buildOverallHeading } from './_lib/overallHeading';
import { loadOverallPeek } from './_lib/overallPeek';

/** 종합 결론 다음에 권하는 탭. 결론의 근거(가격 흐름·뉴스)를 더 보는 곳이다. */
const OVERALL_NEXT_LINKS = ['chart', 'news'] as const;

/** ISR 상한. AI 분석은 느리게 변하고 클라가 마운트 시 재요청한다. */
export const revalidate = 43200; // 12h

/**
 * 빈 배열 = 빌드 시 prebuild 없이 첫 요청에 렌더+캐시하는 on-demand ISR. 없으면 동적 세그먼트가
 * 매 요청 동적 렌더돼 `revalidate`가 무력화된다.
 */
export async function generateStaticParams(): Promise<SymbolRouteParams[]> {
    return [];
}

interface Props {
    params: SymbolTabParams;
}

/**
 * 종합 탭 메타데이터 — **항상 noindex**. 이 탭의 산문은 프리웜되지 않아, "산문 또는 엿본 캐시가 있으면
 * 색인" 같은 조건부 게이트는 사용자 방문이 캐시를 채웠는지에 따라 색인 여부를 날마다 뒤집는다. 종합
 * 결론은 다른 탭의 요약이라 같은 검색어를 두고 차트 페이지와 경쟁하기도 한다.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const {
        locale,
        ticker: upper,
        tSeo,
        assetInfo,
        degraded,
    } = await enterSymbolTabMetadata(params);
    const blockedMetadata = await getBlockedSymbolMetadata({
        locale,
        symbol: upper,
        assetInfo,
        degraded,
        revalidateSeconds: revalidate,
        tab: 'overall',
    });
    if (blockedMetadata) return blockedMetadata;

    const displayName = buildDisplayName(assetInfo, upper, locale);
    const assetClass = getDescriptor(marketProfileOf(assetInfo)).assetClass;
    // 본문과 레이아웃이 읽는 것과 같은 캐시 항목이다.
    const instrument = await loadPageInstrumentProfile(upper, assetInfo);
    const seo = resolveSymbolOverallSeoContent(upper, assetClass, tSeo, {
        displayName,
        koreanName: assetInfo.koreanName,
        englishName: assetInfo.name,
        locale,
        isFund: isFundKind(instrument?.kind),
    });
    return {
        ...symbolMetadataFromSeo(seo, locale),
        robots: ALWAYS_NOINDEX_TAB_ROBOTS,
    };
}

/**
 * 종합 탭 본문 — 스냅샷 산문(있으면) + 종합 위젯. `?tf=`는 클라가 `useUrlSearchParam`으로 읽어 CSR
 * bailout이 없고, canonical은 쿼리를 빼 페이지당 URL이 하나다.
 *
 * 스냅샷 산문의 게이트는 "행 존재"가 아니라 "렌더 가능"(`hasOverallProse` — 프로즈 컴포넌트와 같은
 * 판정)이다. 행은 있는데 content가 손상돼 산문이 null을 그리면, 행 존재로 게이트했을 때 엿보기·
 * placeholder 체인까지 건너뛰어 섹션이 통째로 빈다.
 */
export default async function OverallPage({ params }: Props) {
    const { locale, ticker: upper } = await enterSymbolTabPage(params);
    // 번역과 존재 판정은 서로 독립이다(존재하지 않으면 `notFound()`로 함께 끊긴다).
    const [t, tSeo, { assetInfo }] = await Promise.all([
        getTranslations('app.symbol'),
        getTranslations('shared.seo'),
        requireResolvableAsset(upper),
    ]);

    // 펀드의 종합 분석은 다른 캐시 키에 있다. 레이아웃이 탭 줄에 쓰는 것과 같은 캐시 항목이라 새로 부르는 곳이 없다.
    const instrumentPromise = loadPageInstrument(upper, assetInfo);
    // 엿보기만 상품 종류를 기다리고(키가 종류에 달려 있다) 나머지는 서로 독립이다. 목록(`[]`), 엿보기(`null`), 스냅샷
    // (fail-open), 상품 종류(`settled: false`)는 읽기 실패를 스스로 흡수한다. 엿보기가 비면 위젯은
    // idle CTA로, 목록이 비면 클라의 `useWaitForNewsCards`가 폴링으로 회복한다.
    const [
        newsItems,
        cachedOverall,
        snapshots,
        { instrument, settled: isKindSettled },
    ] = await Promise.all([
        loadSymbolNewsList(upper, locale),
        instrumentPromise.then(loaded =>
            loadOverallPeek(
                upper,
                assetInfo.name,
                locale,
                loaded.instrument?.kind
            )
        ),
        // revalidate는 이 페이지 선언과 같은 값이라 색인 게이트의 읽기와 캐시를 공유한다.
        getSeoSnapshotsStatic(upper, revalidate, locale),
        instrumentPromise,
    ]);
    const instrumentKind = instrument?.kind;
    const isFund = isFundKind(instrumentKind);
    // 상품 종류를 읽지 못해 회사로 본 렌더(제목, 엿보기 키, 안내)가 12h 굳지 않게 한다. 이 탭은 늘 noindex라 펀더멘털
    // 탭과 달리 `flagNoindexDegradedRender`는 필요 없다.
    if (!isKindSettled) await shortenRevalidateForRuntimeDegrade();
    // 종합 분석은 AI 반영 뉴스 카드가 하나라도 있을 때 의미가 있다 — SSR 시점 여부를 넘겨 클라의
    // 폴링 게이트를 즉시 통과시키거나 폴링을 시작하게 한다.
    const hasEnrichedNews = newsItems.some(item => item.sentiment !== null);
    const overallSnapshot = findSnapshotForLocale(snapshots, 'overall', locale);
    const showSnapshotProse = hasOverallProse(overallSnapshot?.content);

    // 아래 위젯이 저장된 분석을 쉬운 글과 함께 바로 보여 준다 — 스냅샷 산문까지 펼치면 같은 글이 두 번 나온다.
    const hasStoredPlain = (cachedOverall?.plain ?? null) !== null;

    const displayName = buildDisplayName(assetInfo, upper, locale);
    const marketProfile = marketProfileOf(assetInfo);
    const descriptor = getDescriptor(marketProfile);
    const assetClass = descriptor.assetClass;
    // 옵션 문구는 탭 화이트리스트로 판정한다 — 한국 개별주식은 유동성 있는 옵션 시장이 없어 옵션 탭이
    // 없는데, assetClass(equity)만 보면 미국 종목과 같은 "옵션 시장" 문구가 나간다.
    const hasOptions = descriptor.tabs.includes('options');
    const heading = buildOverallHeading(
        marketProfile,
        instrumentKind,
        displayName,
        t
    );
    const { fullTitle, description, url } = resolveSymbolOverallSeoContent(
        upper,
        assetClass,
        tSeo,
        {
            displayName,
            koreanName: assetInfo.koreanName,
            englishName: assetInfo.name,
            locale,
            isFund,
        }
    );

    // about 노드는 stock으로 분류된 경우만 채워지고, ETF·지수·모호한 종목과 crypto(schema.org 표준
    // 타입 없음)는 undefined로 생략된다.
    const aboutNode = buildAssetAboutNode(
        upper,
        pickAssetName(assetInfo, upper, locale),
        assetInfo.fmpSymbol,
        assetClass
    );
    const jsonLd = buildSymbolWebPageJsonLd({
        url,
        name: fullTitle,
        description,
        about: aboutNode,
        locale,
        // 화면에 실제로 그려지는 스냅샷일 때만 신선도를 주장한다.
        generatedAt: showSnapshotProse ? overallSnapshot?.generatedAt : null,
    });
    const breadcrumbJsonLd = await buildSymbolTabBreadcrumbJsonLd({
        ticker: upper,
        displayName,
        tab: 'overall',
        tabUrl: url,
        tSeo,
        locale,
    });

    return (
        <>
            <JsonLd data={jsonLd} />
            <JsonLd data={breadcrumbJsonLd} />
            <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8">
                <SymbolPageHeading
                    name={symbolHeadingName(
                        displayName,
                        upper,
                        assetInfo?.koreanName
                    )}
                >
                    {heading}
                </SymbolPageHeading>
                {/* 스냅샷 산문은 Suspense fallback이 아니라 영구 SSR sibling이다 — fallback 안이면
                    경계가 풀릴 때 React가 그 서브트리를 지워, JS를 실행하는 크롤러에게서 사라진다. */}
                {showSnapshotProse && (
                    <OverallSnapshotProse
                        content={overallSnapshot?.content}
                        symbol={upper}
                        displayName={displayName}
                        marketProfile={marketProfile}
                        instrumentKind={instrumentKind}
                        generatedAt={overallSnapshot?.generatedAt}
                        plain={overallSnapshot?.plain}
                        duplicatesLiveWidget={hasStoredPlain}
                    />
                )}
                {/* `OverallContent`는 서버에서 렌더된다(`useUrlSearchParam`이라 CSR bailout 없음).
                    fallback은 서버 렌더가 예외적으로 suspend할 때만 HTML에 남는 안전망이다. */}
                <Suspense
                    fallback={overallServerFallback({
                        showSnapshotProse,
                        cachedOverall,
                        symbol: upper,
                        displayName,
                        marketProfile,
                        instrumentKind,
                        newsItems,
                    })}
                >
                    <OverallContent
                        symbol={upper}
                        companyName={assetInfo.name}
                        initialAnalysis={
                            // 캐시된 분석 산문은 한국어다. 비기본 로케일에 시드하면 스트림 요청이 아예
                            // 일어나지 않아(`staleTime: Infinity`) 번역이 붙을 기회가 없고, 재분석 말고는
                            // 한국어 분석문을 벗어날 길이 없다.
                            locale === DEFAULT_LOCALE
                                ? (cachedOverall ?? undefined)
                                : undefined
                        }
                        hasEnrichedNews={hasEnrichedNews}
                        assetClass={assetClass}
                        hasOptions={hasOptions}
                        marketProfile={marketProfile}
                        instrumentKind={instrumentKind}
                    />
                </Suspense>
                {/* 결론을 읽은 다음 한 걸음 — 근거를 더 보는 차트·뉴스 두 곳만 화살표 링크로 낸다.
                    다른 탭은 상단 탭 바가 모두 링크한다. */}
                <CrossLinkCards
                    tabKeys={symbolTabKeys(
                        marketProfile,
                        assetInfo,
                        instrumentKind
                    )}
                    symbol={upper}
                    current="overall"
                    marketProfile={marketProfile}
                    links={OVERALL_NEXT_LINKS}
                    isFund={isFund}
                />
            </main>
        </>
    );
}
