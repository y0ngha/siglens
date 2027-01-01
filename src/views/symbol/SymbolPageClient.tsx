'use client';

import type {
    AnalysisResponse,
    InstrumentNotice,
    KrxTickTable,
    TierInfoDepth,
} from '@y0ngha/siglens-core';
import { Suspense, useMemo, useState, type ReactNode } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { alertMarketOf } from '@/entities/mail-alert/lib/chartPriceAlert';
import { useAssetInfo } from '@/entities/ticker/hooks/useAssetInfo';
import { pickAssetName } from '@/entities/ticker/lib/ticker';
import { useSymbolModel } from '@/features/symbol-model/model/SymbolModelContext';
import {
    DEFAULT_MARKET_PROFILE,
    getDescriptor,
    marketProfileOf,
} from '@/shared/config/marketProfile/registry';
import { type MarketProfileId } from '@/shared/config/marketProfile/types';
import { useHydrated } from '@/shared/hooks/useHydrated';
import { localePath } from '@/shared/i18n/locales';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { timeframeLabel } from '@/shared/lib/timeframeLabel';
import { Spinner } from '@/shared/ui/Spinner';
import { AskAiInlineLink } from '@/widgets/ask-ai-fab/ui/AskAiInlineLink';
import { AskAiQuestionChips } from '@/widgets/ask-ai-fab/ui/AskAiQuestionChips';
import { ChartErrorFallback } from '@/widgets/chart/ChartErrorFallback';
import { ChartSkeleton } from '@/widgets/chart/ChartSkeleton';
import { ExtendedHoursQuoteLine } from '@/widgets/extended-hours/ui/ExtendedHoursQuoteLine';
import { ChartContent } from './ChartContent';
import { useTimeframeChange } from './hooks/useTimeframeChange';
import { SymbolPageProvider } from './SymbolPageContext';
import { ChartAnalysisNextActions } from './ui/chart/ChartAnalysisNextActions';
import { ChartQuoteLine } from './ui/chart/ChartQuoteLine';
import { ChartTimeframeBar } from './ui/chart/ChartTimeframeBar';
import { symbolFactsSubject } from './utils/factsSubject';
import type { HeaderDisplayName } from './utils/headerDisplayName';
import { assetCategoryOf, tabsFor } from './utils/symbolTabsConfig';

interface SymbolPageClientProps {
    symbol: string;
    /** 분석 요청에 싣는 회사명. */
    companyName: string;
    /** 한국어명 + 영문사명을 합친 표시 문자열 (예: "애플, Apple Inc. (AAPL)"). */
    displayName: string;
    /**
     * 같은 이름의 조각(`resolveHeaderDisplayName`). 넘기면 h1이 모바일에서 한국어명만 보이고 영문명·티커는 sm
     * 이상에서 보인다(DOM 글자는 `displayName`과 같다).
     */
    headingName?: HeaderDisplayName;
    /** 서버가 seed한 초기 분석(캐시 peek). */
    initialAnalysis: AnalysisResponse;
    /** 초기 분석에서 잠긴 정보 깊이(비회원). */
    initialLockedInfoDepth?: readonly TierInfoDepth[];
    /** 서버 초기 분석이 실패했는가 — 참이면 마운트 뒤 자동 재시도한다. */
    initialAnalysisFailed: boolean;
    /**
     * `initialAnalysis`가 진짜 분석인가(캐시 또는 이력에서 읽었고 폴백이 아닌가). 참이면 진행 화면 없이 바로 결과로 보이고
     * 최신 분석은 뒤에서 조용히 받는다(`ChartContent`). 생략하면 `false`.
     */
    hasCachedSeed?: boolean;
    /** seed가 지금 창의 분석이 아니라 지난 분석인가. 참이면 새 분석이 실패했을 때 알린다. 생략하면 `false`. */
    isPastSeed?: boolean;
    /** 결과에 상품 안내 필드가 없을 때 쓰는 값(`ChartContent`의 같은 prop). 생략하면 안내가 없다. */
    fallbackInstrumentNotice?: InstrumentNotice | null;
    /** 가입 유도 카드의 지표 수. */
    indicatorCount: number;
    /** 가입 유도 카드의 스킬 수. */
    skillCount: number;
    /**
     * Market profile resolved server-side from AssetInfo — passed down to avoid
     * recomputing marketProfileOf(assetInfo) on the client for ChartContent.
     * Defaults to 'us-equity' when omitted (backward compat).
     */
    marketProfile?: MarketProfileId;
    /** 종목의 KRX 호가표(주식/ETF) — 서버에서 해석해 `ChartContent`→`AnalysisPanel`로 내려간다. 생략하면 'share'. */
    krxTickTable?: KrxTickTable;
    /**
     * 서버가 seed를 만든 시점에 정규장이 열려 있었는가(`hasFormingBar` — 세션 기준이며 quantize가
     * 실제로 봉을 뗐는지가 아니다). 장중 생성 seed는 그날 봉이 빠졌을 수 있어 `ChartContent`가
     * 입력 전에도 seed 복원 재조회를 열지 정하는 입력이다. 생략하면 `true`(옛 동작: 항상 연다).
     */
    seedHasFormingBarTrimmed?: boolean;
    /**
     * 서버가 기본 타임프레임 봉을 React Query에 seed했는가. 생략하면 `true`.
     *
     * 이 컴포넌트는 이제 서버에서도 렌더된다(`useUrlSearchParam` — CSR bailout 없음).
     * seed가 없는 채로 `ChartContent`를 SSR하면 그 안의 `useSuspenseQuery`가 **서버
     * 렌더 중에** 봉 Server Action을 부르게 된다. 그래서 seed가 없으면 하이드레이션이
     * 끝날 때까지 `ChartSkeleton`만 그리고, 차트는 브라우저에서 처음 마운트한다.
     */
    hasBarsSeed?: boolean;
    /**
     * 타임프레임 바(h1 행)에 붙는 서버 렌더 배지 — 지금은 증자·희석 배지(`DilutionRiskBadge`)뿐이다. 페이지(RSC)가
     * 데이터·대상 판정까지 끝내고 엘리먼트로 넘기므로 첫 HTML에 이미 있다(하이드레이션 뒤 나타나 밀리는 일이 없다).
     * 없으면 자리도 잡지 않는다.
     */
    headingBadge?: ReactNode;
}

/** 차트 탭 클라이언트 셸. 서버에서도 렌더된다(`useUrlSearchParam` — CSR bailout 없음). */
export function SymbolPageClient({
    symbol,
    companyName,
    displayName,
    headingName,
    initialAnalysis,
    initialLockedInfoDepth = [],
    initialAnalysisFailed,
    hasCachedSeed = false,
    isPastSeed = false,
    fallbackInstrumentNotice = null,
    indicatorCount,
    skillCount,
    marketProfile,
    krxTickTable,
    seedHasFormingBarTrimmed,
    hasBarsSeed = true,
    headingBadge,
}: SymbolPageClientProps) {
    const { tier, isTierHydrated, openTimeframeNudge } = useSymbolModel();
    const assetInfo = useAssetInfo(symbol);
    // 서버가 넘긴 프로필이 우선이고, 없으면 자산 정보로 해석한다(미도착이면 undefined).
    // 프리·애프터마켓 한 줄은 미국 주식에만 붙는다 — 프로필을 확정할 수 없으면 붙이지
    // 않는다(서버 액션도 같은 판정을 다시 하지만 호출 자체를 아낀다).
    //
    // isFreeTier와 allowedTimeframes는 useTimeframeChange의 인자로 필요해 훅 선언 순서
    // 예외(REACT.md#HK-1)로 그 호출 직전에 둔다. 그 외 훅은 모두 이 파생 변수들보다
    // 앞선다. 프로필을 아직 모르면 미국 주식 프로필로 본다 — 셀렉터와 `?tf=` 게이트가
    // 같은 목록을 쓴다.
    const resolvedProfile =
        marketProfile ?? (assetInfo ? marketProfileOf(assetInfo) : undefined);
    const allowedTimeframes = getDescriptor(
        resolvedProfile ?? DEFAULT_MARKET_PROFILE
    ).allowedTimeframes;
    const isFreeTier = isTierHydrated && tier === 'free';
    const {
        timeframe,
        displayTimeframe,
        isTimeframeSwitching,
        timeframeChangeCount,
        handleTimeframeChange,
    } = useTimeframeChange(
        symbol,
        isFreeTier,
        isTierHydrated,
        allowedTimeframes
    );
    const locale = useResolvedLocale();
    const isHydrated = useHydrated();
    // 큰 시세와 차트는 같은 봉을 읽지만 오류 경계가 따로다. 차트의 "다시 시도"가 시세 경계도 함께 되살리게 횟수를 나눠 갖는다.
    const [chartRetries, setChartRetries] = useState(0);
    // seed가 없으면 서버·하이드레이션 렌더에서 차트를 그리지 않는다(`hasBarsSeed` JSDoc).
    const canRenderChart = hasBarsSeed || isHydrated;
    // 차트 탭의 "AI에게 묻기" 링크는 떠 있는 버튼 대신 AI 패널 맨 아래에 흐른다(`globals.css`가
    // 이 링크가 있으면 `AskAiFab`을 숨긴다). 질문의 종목명은 레이아웃의 `AskAiFab`과 같은 식
    // (`pickAssetName`)이고, 질문은 보고 있는 봉 주기의 차트를 묻는다. `ChartContent`가 `analysisContent`
    // 메모의 의존성으로 쓰므로 요소 정체성을 유지한다(`ChartContent.factsMemo.test.tsx`).
    const symbolAssetName = assetInfo
        ? pickAssetName(assetInfo, assetInfo.symbol, locale)
        : symbol.toUpperCase();
    const symbolTicker = assetInfo?.symbol ?? symbol.toUpperCase();
    // 종합 탭이 없는 자산(탭 목록이 프로필로 갈린다)에는 채움 링크를 두지 않는다. 프로필을 아직 모르면
    // 미국 주식 프로필로 본다. 종합 탭은 상품 종류와 무관해서 종류를 넘기지 않는다.
    const overallHref =
        tabsFor(
            resolvedProfile ?? DEFAULT_MARKET_PROFILE,
            assetCategoryOf(assetInfo, undefined)
        )
            .find(tab => tab.key === 'overall')
            ?.hrefBuilder(symbol.toUpperCase()) ?? null;
    // 가격대 알림은 미국·한국 주식만 걸 수 있다 — 프로필을 아직 모르거나 코인이면 버튼을 그리지 않는다.
    const alertMarket =
        resolvedProfile === undefined ? null : alertMarketOf(resolvedProfile);
    const alertTarget = useMemo(
        () =>
            // 알림은 일봉 종가 기준이고 서버가 일봉 분석을 읽으므로 일봉에서만 둔다.
            alertMarket === null || timeframe !== '1Day'
                ? null
                : { symbol: symbol.toUpperCase(), market: alertMarket },
        [alertMarket, symbol, timeframe]
    );
    // 패널 끝과 모바일 액션 바가 같은 링크를 쓴다.
    const askAiLink = useMemo(
        () => (
            <AskAiInlineLink
                name={symbolAssetName}
                ticker={symbolTicker}
                localePrefix={localePath(locale, '/')}
                timeframeLabel={timeframeLabel(timeframe, locale)}
            />
        ),
        [symbolAssetName, symbolTicker, locale, timeframe]
    );
    const panelEndSlot = useMemo(
        () => (
            <ChartAnalysisNextActions
                symbol={symbol.toUpperCase()}
                overallHref={overallHref}
                askAiLink={askAiLink}
                alert={alertTarget}
                questionChips={
                    <AskAiQuestionChips
                        name={symbolAssetName}
                        ticker={symbolTicker}
                        localePrefix={localePath(locale, '/')}
                    />
                }
            />
        ),
        [
            symbol,
            overallHref,
            askAiLink,
            symbolAssetName,
            symbolTicker,
            locale,
            alertTarget,
        ]
    );

    return (
        <SymbolPageProvider
            indicatorCount={indicatorCount}
            skillCount={skillCount}
        >
            {/* 모바일은 높이를 잡지 않고 페이지 한 장이 스크롤한다. md+: 차트 컬럼과 AI 패널이 각자
                `--symbol-chart-h`로 높이를 확정하고 패널은 내부 스크롤한다(배경은 ChartContent의 분석 영역 주석). */}
            <div className="flex flex-col bg-secondary-900 text-secondary-200">
                {/* Chart-only timeframe controls live inside this chart container
                    so the layout header stays free of URL reads. */}
                <ChartTimeframeBar
                    displayName={displayName}
                    headingName={headingName}
                    ticker={symbol.toUpperCase()}
                    headingBadge={headingBadge}
                    quote={
                        // 시세가 없어도 제목 줄과 셀렉터는 살아 있어야 한다. 봉 seed가 없으면 차트와 같이 하이드레이션
                        // 뒤에 그린다.
                        <ErrorBoundary
                            fallback={null}
                            resetKeys={[timeframe, symbol, chartRetries]}
                        >
                            <Suspense fallback={null}>
                                {canRenderChart && (
                                    <ChartQuoteLine
                                        symbol={symbol}
                                        timeframe={timeframe}
                                        fmpSymbol={assetInfo?.fmpSymbol}
                                        marketProfile={
                                            resolvedProfile ??
                                            DEFAULT_MARKET_PROFILE
                                        }
                                    />
                                )}
                            </Suspense>
                        </ErrorBoundary>
                    }
                    timeframe={displayTimeframe}
                    onTimeframeChange={handleTimeframeChange}
                    isFreeTier={isFreeTier}
                    isTierHydrated={isTierHydrated}
                    timeframes={allowedTimeframes}
                    onLockedTimeframeClick={openTimeframeNudge}
                />
                {/* 높이는 ChartContent의 차트 영역이 직접 들고 있다. 대신 min-height를 남긴다 — Suspense
                    중에는 자식이 `absolute inset-0` 스켈레톤뿐이라 이 행이 0으로 접히고, 그러면 차트가 도착할 때
                    통째로 CLS가 난다. 모바일은 판정 띠 + 차트 상자 높이다. */}
                <div
                    aria-busy={isTimeframeSwitching || undefined}
                    className="relative flex min-h-[calc(var(--symbol-glance-h)+var(--symbol-mobile-chart-h))] md:min-h-(--symbol-chart-h)"
                >
                    {/* 타임프레임 전환 중엔 새 봉이 올 때까지 이전 차트를 그대로 두고
                        (transition) 그 위를 덮어 "바뀌는 중"임을 즉시 보여준다. */}
                    {isTimeframeSwitching && (
                        // 행이 차트보다 길다(모바일은 분석 본문, md+는 아래 광고 줄). 차트 높이만 덮어 스피너가 화면 밖으로 가거나
                        // 광고를 가리지 않게 한다.
                        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex h-[calc(var(--symbol-glance-h)+var(--symbol-mobile-chart-h))] items-center justify-center bg-secondary-900/40 md:h-(--symbol-chart-h)">
                            <Spinner size="xl" />
                        </div>
                    )}
                    <ErrorBoundary
                        FallbackComponent={ChartErrorFallback}
                        resetKeys={[timeframe, symbol]}
                        onReset={() => setChartRetries(count => count + 1)}
                    >
                        <Suspense fallback={<ChartSkeleton />}>
                            {canRenderChart ? (
                                <ChartContent
                                    symbol={symbol}
                                    companyName={companyName}
                                    factsSubject={symbolFactsSubject(
                                        symbol,
                                        assetInfo?.koreanName,
                                        locale
                                    )}
                                    timeframe={timeframe}
                                    timeframeChangeCount={timeframeChangeCount}
                                    initialAnalysis={initialAnalysis}
                                    initialLockedInfoDepth={
                                        initialLockedInfoDepth
                                    }
                                    initialAnalysisFailed={
                                        initialAnalysisFailed
                                    }
                                    hasCachedSeed={hasCachedSeed}
                                    isPastSeed={isPastSeed}
                                    fallbackInstrumentNotice={
                                        fallbackInstrumentNotice
                                    }
                                    seedHasFormingBarTrimmed={
                                        seedHasFormingBarTrimmed
                                    }
                                    fmpSymbol={assetInfo?.fmpSymbol}
                                    panelEndSlot={panelEndSlot}
                                    mobileAskAiLink={askAiLink}
                                    // 프리·애프터마켓 시세(표시 전용)는 `StockChart` 헤더 띠 안의
                                    // flex 칸(왼쪽, 메뉴 셋 앞)으로 렌더한다 — 제목 `h1` 행에 형제로
                                    // 두면 캡션이 나타날 때 h1 폭이 줄어 줄바꿈이 바뀐다. 호출은 사용자 입력이 있은 뒤에만 나간다
                                    // (`useExtendedHoursQuote`), 크롤러 렌더는 FMP를 건드리지 않는다.
                                    chartHeaderStartSlot={
                                        resolvedProfile === 'us-equity' ? (
                                            <ExtendedHoursQuoteLine
                                                symbol={symbol}
                                            />
                                        ) : undefined
                                    }
                                    marketProfile={resolvedProfile}
                                    krxTickTable={krxTickTable}
                                />
                            ) : (
                                <ChartSkeleton />
                            )}
                        </Suspense>
                    </ErrorBoundary>
                </div>
            </div>
        </SymbolPageProvider>
    );
}
