import {
    instrumentNoticeOf,
    type AnalysisInstrument,
    type FundamentalProfile,
} from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import { buildSymbolTabBreadcrumbJsonLd } from '@/app/[locale]/[symbol]/_lib/symbolTabBreadcrumb';
import { buildSymbolWebPageJsonLd } from '@/app/[locale]/[symbol]/symbolWebPageJsonLd';
import { hasFundOverview } from '@/entities/fund-profile/lib/fundView';
import { listingHasFundData } from '@/entities/fund-profile/lib/listingHasFundData';
import {
    type FundFacts,
    loadFundFacts,
} from '@/entities/fund-profile/server/loadFundFacts';
import { SuppressSymbolBottomAd } from '@/features/ad-slot/model/SymbolBottomAdContext';
import { AdSlot } from '@/features/ad-slot/ui/AdSlot';
import {
    flagNoindexDegradedRender,
    shortenRevalidateForRuntimeDegrade,
} from '@/shared/cache/buildDegradedRevalidate';
import type {
    MarketProfileId,
    TabKey,
} from '@/shared/config/marketProfile/types';
import type { Locale } from '@/shared/i18n/locales';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { buildSymbolFundSeoContent } from '@/shared/lib/seoSymbol';
import type { AssetInfo } from '@/shared/lib/types';
import { CrossLinkCards } from '@/shared/ui/CrossLinkCards';
import { JsonLd } from '@/shared/ui/JsonLd';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { symbolHeadingName } from '@/views/symbol/ui/SymbolHeadingName';
import { SymbolPageHeading } from '@/views/symbol/ui/SymbolPageHeading';
import { SymbolTabGroupChips } from '@/views/symbol/ui/SymbolTabGroupChips';
import { ChartConclusionStrip } from '@/widgets/analysis/ui/ChartConclusionStrip';
import { InstrumentNoticeLine } from '@/widgets/analysis/ui/InstrumentNoticeLine';
import { FundHoldingsCard } from '@/widgets/fundamental/sections/fund/FundHoldingsCard';
import { FundNoticeCard } from '@/widgets/fundamental/sections/fund/FundNoticeCard';
import { FundOverviewCard } from '@/widgets/fundamental/sections/fund/FundOverviewCard';
import { FundWeightsCard } from '@/widgets/fundamental/sections/fund/FundWeightsCard';
import { PeersTable } from '@/widgets/fundamental/sections/PeersTable';
import { loadPeers, ProfileSection } from './FundamentalSections';

interface FundPageProps {
    /** 대문자 티커. */
    symbol: string;
    locale: Locale;
    displayName: string;
    assetInfo: AssetInfo | null;
    marketProfile: MarketProfileId;
    instrument: AnalysisInstrument | undefined;
    tabKeys: readonly TabKey[];
    /** 공급자 프로필. 읽지 못했으면 `null`이고 `profileDegraded`가 참이다. 없는 종목은 페이지가 404로 끊는다. */
    profile: FundamentalProfile | null;
    profileDegraded: boolean;
}

/** 이름 말고 소개할 것이 있는가. 한국 상장 펀드의 프로필은 이름뿐이라 소개 카드를 그리지 않는다. */
function hasFundIntro(profile: FundamentalProfile | null): boolean {
    return (
        profile !== null &&
        (profile.marketCap > 0 ||
            [
                profile.sector,
                profile.industry,
                profile.website,
                profile.description,
            ].some(value => Boolean(value?.trim())))
    );
}

/** 펀드 전용 블록(개요, 보유 종목, 비중) 가운데 그릴 것이 있는가. 프로필을 읽지 못하면 개요 자리에는 안내를 그린다. */
function hasFundBlocks({ view, profileFailed }: FundFacts): boolean {
    return (
        (!profileFailed && hasFundOverview(view)) ||
        view.holdings.length > 0 ||
        view.assetMix !== null ||
        view.sectorWeights.length > 0 ||
        view.countryWeights.length > 0
    );
}

/**
 * 펀더멘털 탭의 펀드(ETF, ETN) 화면. 온 사람이 하려는 한 가지는 이 펀드가 무엇을 담고 보수가 얼마인지 보는 것이다.
 *
 * 회사의 재무 카드와 AI 펀더멘털 분석(위젯, 스냅샷 글)은 펀드에 없는 값이라 그리지 않는다. 값이 없는 블록은 빈 카드 대신
 * 아예 그리지 않고, 하나도 없으면 한 문장과 차트 링크로 끝낸다(UX.md#UX-4). 읽지 못한 것은 없는 것과 다르게 말하고
 * (SERVER.md#SA-18) 이 렌더의 revalidate를 낮춘다. 그 렌더는 메타데이터도 같은 판정으로 `noindex`다
 * (`getFundamentalIndexability`).
 */
export async function FundPage({
    symbol,
    locale,
    displayName,
    assetInfo,
    marketProfile,
    instrument,
    tabKeys,
    profile,
    profileDegraded,
}: FundPageProps) {
    const [t, tSeo, facts, peers] = await Promise.all([
        getTranslations('app.symbol'),
        getTranslations('shared.seo'),
        loadFundFacts(symbol, assetInfo?.fmpSymbol, instrument),
        loadPeers(symbol),
    ]);
    const { view } = facts;
    const isIncomplete = profileDegraded || !facts.complete;
    if (isIncomplete || facts.weightsFailed)
        await shortenRevalidateForRuntimeDegrade();
    // 창이 지난 뒤 `noindex` 사본을 stale로 내보내지 않게 표시한다(회사 화면의 degrade와 같다).
    if (isIncomplete) await flagNoindexDegradedRender();

    const hasIntro = hasFundIntro(profile);
    const hasContent = hasIntro || hasFundBlocks(facts) || peers.length > 0;
    const notice = instrumentNoticeOf(instrument);
    // 데이터가 없는 상장이면 제목과 메타데이터가 구성과 보수를 약속하지 않는다. 탭 줄에도 없어 주소로 들어온 사람만 본다.
    const hasFundData = listingHasFundData(marketProfile);

    const { fullTitle, description, url } = buildSymbolFundSeoContent(
        symbol,
        tSeo,
        {
            displayName,
            koreanName: assetInfo?.koreanName,
            englishName: assetInfo?.name,
            locale,
            hasFundData,
        }
    );
    const breadcrumbJsonLd = await buildSymbolTabBreadcrumbJsonLd({
        ticker: symbol,
        displayName,
        tab: 'fundGroup',
        tabUrl: url,
        tSeo,
        locale,
    });
    const loadFailedNotice = isIncomplete && (
        <FundNoticeCard message={t('FundPage.loadFailed')} />
    );

    return (
        <>
            <JsonLd
                data={buildSymbolWebPageJsonLd({
                    url,
                    name: fullTitle,
                    description,
                    // 펀드에 맞는 schema.org 타입이 없어 `about`을 싣지 않는다.
                    about: undefined,
                    locale,
                    // AI 스냅샷 글을 그리지 않으므로 신선도를 주장하지 않는다.
                    generatedAt: null,
                })}
            />
            <JsonLd data={breadcrumbJsonLd} />
            <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8">
                {/* 내용 없는 화면에는 광고를 두지 않는다(AdSense 정책, `SymbolDegradedShell`과 같다). */}
                {!hasContent && <SuppressSymbolBottomAd />}
                <SymbolPageHeading
                    name={symbolHeadingName(
                        displayName,
                        symbol,
                        assetInfo?.koreanName
                    )}
                >
                    {hasFundData
                        ? t('FundPage.heading', { v0: displayName })
                        : t('FundPage.headingNoData', { v0: displayName })}
                </SymbolPageHeading>
                <SymbolTabGroupChips
                    symbol={symbol}
                    current="fundamental"
                    tabKeys={tabKeys}
                />
                <ChartConclusionStrip
                    symbol={symbol}
                    marketProfile={marketProfile}
                    instrumentKind={instrument?.kind}
                />
                {/* 일반 펀드에는 차트를 읽는 법만 말하는 문장이라 이 탭에서는 매일 배수를 맞추는 상품에만 둔다. */}
                <InstrumentNoticeLine
                    notice={notice === 'etf' ? null : notice}
                />
                {hasIntro && (
                    <ProfileSection symbol={symbol} locale={locale} isFund />
                )}
                {facts.profileFailed ? (
                    loadFailedNotice
                ) : (
                    <FundOverviewCard
                        symbol={symbol}
                        overview={view.overview}
                        asOf={view.asOf}
                    />
                )}
                <FundHoldingsCard
                    holdings={view.holdings}
                    assetMix={view.assetMix}
                />
                {/* 개요는 읽었고 보유 종목이나 펀드 소개만 읽지 못했으면 개요 다음에 알린다. */}
                {!facts.profileFailed && loadFailedNotice}
                <FundWeightsCard
                    sectorWeights={view.sectorWeights}
                    countryWeights={view.countryWeights}
                />
                {hasContent && <AdSlot placement="symbol-content" />}
                {peers.length > 0 && <PeersTable peers={peers} isFund />}
                {!hasContent && !isIncomplete && (
                    <FundNoticeCard
                        message={t('FundPage.empty')}
                        action={
                            <Link
                                href={`/${symbol}`}
                                prefetch={false}
                                className={LINK_ACTION}
                            >
                                {t('FundPage.chartAction')}
                                <span aria-hidden="true">→</span>
                            </Link>
                        }
                    />
                )}
                <CrossLinkCards
                    tabKeys={tabKeys}
                    symbol={symbol}
                    current="fundamental"
                    marketProfile={marketProfile}
                    isFund
                />
            </main>
        </>
    );
}
