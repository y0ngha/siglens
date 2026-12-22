'use client';

import type {
    AnalysisResponse,
    KrxTickTable,
    TierInfoDepth,
} from '@y0ngha/siglens-core';
import dynamic from 'next/dynamic';
import { Suspense, useCallback, useMemo, type ReactNode } from 'react';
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
import { MOBILE_VIEWPORT_MEDIA_QUERY } from '@/shared/config/viewport';
import { useHydrated } from '@/shared/hooks/useHydrated';
import { useIsMobileViewport } from '@/shared/hooks/useIsMobileViewport';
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
import { SNAP_FULL } from './constants/mobileSheet';
import { useMobileSheet } from './hooks/useMobileSheet';
import { useTimeframeChange } from './hooks/useTimeframeChange';
import type { MobileAnalysisSheet as MobileAnalysisSheetComponent } from './MobileAnalysisSheet';
import { SymbolPageProvider } from './SymbolPageContext';
import { ChartAnalysisNextActions } from './ui/chart/ChartAnalysisNextActions';
import { ChartTimeframeBar } from './ui/chart/ChartTimeframeBar';
import { symbolFactsSubject } from './utils/factsSubject';
import type { HeaderDisplayName } from './utils/headerDisplayName';
import { assetCategoryOf, tabsFor } from './utils/symbolTabsConfig';

/**
 * `dynamic()`이 기대하는 default-export 모듈 형태. `MobileAnalysisSheet`는 named
 * export라 로더가 default로 감싸 넘겨야 한다.
 */
type MobileAnalysisSheetModule = {
    default: typeof MobileAnalysisSheetComponent;
};

/**
 * 시트 청크 로더. `dynamic()`과 아래 워밍이 **같은** 함수를 공유해야 webpack이
 * 동일 청크로 취급하고, 워밍으로 받아둔 모듈을 `dynamic()`이 재사용한다.
 */
const importMobileAnalysisSheet = (): Promise<MobileAnalysisSheetModule> =>
    import('./MobileAnalysisSheet').then(m => ({
        default: m.MobileAnalysisSheet,
    }));

// vaul의 aria-hidden 주입이 hydration과 겹쳐 mismatch 발생 — ssr: false로 hydration 완료 후 마운트.
const MobileAnalysisSheet = dynamic(importMobileAnalysisSheet, { ssr: false });

/**
 * 시트 청크 **선인출**. 렌더 게이트(`isHydrated && isMobileViewport`)와 무관하게,
 * 이 모듈이 평가되는 즉시 청크를 받아둔다.
 *
 * 이게 없으면 청크 요청이 하이드레이션 완료 이후로 밀린다 — `ssr: false`라 초기
 * 번들에 없고, 조건부 렌더라 Next가 미리 당기지도 못하기 때문이다. iPhone 390×844 /
 * CPU 4배 실측에서 요청 시작이 **4,593ms**였고 다운로드는 190ms뿐이었다. 즉 병목은
 * 네트워크가 아니라 **요청이 시작되기까지의 대기**다.
 *
 * `useHydrated`가 `startTransition`으로 플래그를 올리는 점도 겹친다 — 저우선순위
 * 업데이트라 차트 렌더가 무거우면 React가 시트 마운트를 더 미룬다. 워밍은 그
 * 스케줄링과 독립적으로 네트워크를 먼저 진행시킨다.
 *
 * 모바일 폭에서만 받는다 — 데스크톱은 `md:hidden`으로 시트를 쓰지 않으므로 그냥
 * 낭비다. 실패는 삼킨다: 어차피 `dynamic()`이 렌더 시점에 다시 시도하고, 그때의
 * 실패는 Next의 기존 경로가 처리한다.
 *
 * `matchMedia` 존재 여부까지 확인하는 이유: 이 코드는 컴포넌트 밖 **모듈 최상위**라
 * 여기서 throw하면 모듈 평가 자체가 실패해 페이지 전체가 죽는다. jsdom처럼
 * `matchMedia`가 없는 환경이 실재한다. 워밍은 순수 최적화이므로 판정이 불가능하면
 * 조용히 건너뛰고 렌더 시점 `dynamic()`에 맡긴다.
 */
if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia(MOBILE_VIEWPORT_MEDIA_QUERY).matches
) {
    void importMobileAnalysisSheet().catch(() => {});
}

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
    indicatorCount,
    skillCount,
    marketProfile,
    krxTickTable,
    seedHasFormingBarTrimmed,
    hasBarsSeed = true,
    headingBadge,
}: SymbolPageClientProps) {
    const { tier, isTierHydrated, openTimeframeNudge } = useSymbolModel();
    const {
        sheetSnap,
        setSheetSnap,
        mobileSheetContent,
        setMobileSheetContent,
    } = useMobileSheet();
    const assetInfo = useAssetInfo(symbol);
    const openMobileSheet = useCallback(
        () => setSheetSnap(SNAP_FULL),
        [setSheetSnap]
    );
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
    const isMobileViewport = useIsMobileViewport();
    // seed가 없으면 서버·하이드레이션 렌더에서 차트를 그리지 않는다(`hasBarsSeed` JSDoc).
    const canRenderChart = hasBarsSeed || isHydrated;
    // 차트 탭의 "AI에게 묻기" 링크는 떠 있는 버튼 대신 AI 패널 맨 아래에 흐른다(`globals.css`가
    // 이 링크가 있으면 `AskAiFab`을 숨긴다). 질문의 종목명은 레이아웃의 `AskAiFab`과 같은 식
    // (`pickAssetName`)이고, 질문은 보고 있는 봉 주기의 차트를 묻는다. `ChartContent`가 `analysisContent`
    // 메모의 의존성으로 쓰므로 요소 정체성을 유지한다(`ChartContent.factsMemo.test.tsx`).
    const symbolAssetName = assetInfo
        ? pickAssetName(assetInfo, assetInfo.symbol, locale)
        : symbol.toUpperCase();
    // 종합 탭이 없는 자산(탭 목록이 프로필로 갈린다)에는 채움 링크를 두지 않는다. 프로필을 아직 모르면
    // 미국 주식 프로필로 본다 — 탭 레일과 같은 판정이다.
    const overallHref =
        tabsFor(
            resolvedProfile ?? DEFAULT_MARKET_PROFILE,
            assetCategoryOf(assetInfo)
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
    const panelEndSlot = useMemo(
        () => (
            <ChartAnalysisNextActions
                symbol={symbol.toUpperCase()}
                overallHref={overallHref}
                askAiLink={
                    <AskAiInlineLink
                        name={symbolAssetName}
                        localePrefix={localePath(locale, '/')}
                        timeframeLabel={timeframeLabel(timeframe, locale)}
                    />
                }
                alert={alertTarget}
                questionChips={
                    <AskAiQuestionChips
                        name={symbolAssetName}
                        localePrefix={localePath(locale, '/')}
                    />
                }
            />
        ),
        [symbol, overallHref, symbolAssetName, locale, timeframe, alertTarget]
    );

    return (
        <SymbolPageProvider
            indicatorCount={indicatorCount}
            skillCount={skillCount}
        >
            {/* 모바일: page의 wrapper가 확정한 첫 뷰포트 높이를 flex-1로 받아
                타임프레임 바와 차트 행이 나눈다.
                데스크톱(md+): 높이를 놓는다(`md:flex-none`). 차트 컬럼과 AI 패널이
                각자 `--symbol-chart-h`로 높이를 확정하고 패널은 내부 스크롤하므로
                여기서 확정할 필요가 없다(배경은 ChartContent의 aside 주석). footer는
                jail 형제로 push되어 스크롤 내려야 보인다. */}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-secondary-900 text-secondary-200 md:flex-none md:overflow-visible">
                {/* Chart-only timeframe controls live inside this chart container
                    so the layout header stays free of URL reads. */}
                <ChartTimeframeBar
                    displayName={displayName}
                    headingName={headingName}
                    ticker={symbol.toUpperCase()}
                    headingBadge={headingBadge}
                    timeframe={displayTimeframe}
                    onTimeframeChange={handleTimeframeChange}
                    isFreeTier={isFreeTier}
                    isTierHydrated={isTierHydrated}
                    timeframes={allowedTimeframes}
                    onLockedTimeframeClick={openTimeframeNudge}
                    onOpenAnalysisSheet={openMobileSheet}
                />
                {/* md+: 높이를 놓는다(`md:flex-none`) — 높이는 ChartContent의 차트
                    컬럼과 AI 패널이 `--symbol-chart-h`로 직접 들고 있다. 대신
                    `md:min-h-(--symbol-chart-h)`를 남긴다 — Suspense
                    중에는 자식이 `absolute inset-0` 스켈레톤뿐이라 이 행이 0으로
                    접히고, 그러면 차트가 도착할 때 통째로 CLS가 난다. */}
                <div
                    aria-busy={isTimeframeSwitching || undefined}
                    className="relative flex min-h-0 flex-1 overflow-hidden md:min-h-(--symbol-chart-h) md:flex-none md:overflow-visible"
                >
                    {/* 타임프레임 전환 중엔 새 봉이 올 때까지 이전 차트를 그대로 두고
                        (transition) 그 위를 덮어 "바뀌는 중"임을 즉시 보여준다. */}
                    {isTimeframeSwitching && (
                        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-secondary-900/40">
                            <Spinner size="xl" />
                        </div>
                    )}
                    <ErrorBoundary
                        FallbackComponent={ChartErrorFallback}
                        resetKeys={[timeframe, symbol]}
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
                                    onMobileSheetContent={setMobileSheetContent}
                                    seedHasFormingBarTrimmed={
                                        seedHasFormingBarTrimmed
                                    }
                                    fmpSymbol={assetInfo?.fmpSymbol}
                                    panelEndSlot={panelEndSlot}
                                    onOpenMobileSheet={openMobileSheet}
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
                {/* Suspense 경계 밖에서 렌더링하여 타임프레임 전환 시 바텀시트가 사라지지 않도록 한다 */}
                {isHydrated && isMobileViewport && (
                    <MobileAnalysisSheet
                        activeSnap={sheetSnap}
                        onActiveSnapChange={setSheetSnap}
                    >
                        {mobileSheetContent}
                    </MobileAnalysisSheet>
                )}
            </div>
        </SymbolPageProvider>
    );
}
