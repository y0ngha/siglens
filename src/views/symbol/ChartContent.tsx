'use client';

import {
    type AnalysisResponse,
    type InstrumentNotice,
    type KrxTickTable,
    type TierInfoDepth,
    type Timeframe,
} from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import dynamic from 'next/dynamic';
import type { CSSProperties, ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ACTION_PRICES_ITEM_KEY,
    buildOverlayMenuItems,
} from '@/entities/analysis/lib/chartOverlays/overlayItems';
import { isFallbackAnalysis } from '@/entities/analysis/lib/fallbackAnalysis';
import { barTimesOf } from '@/entities/analysis/lib/overlayAlignment';
import { useBars } from '@/entities/bars/hooks/useBars';
import { hasFormingBar } from '@/entities/bars/lib/quantizeBars';
import { buildTechnicalFacts } from '@/entities/bars/lib/technicalFacts';
import { useExtendedBars } from '@/entities/extended-bars/hooks/useExtendedBars';
import { pickInstrumentNotice } from '@/entities/ticker/lib/instrumentNotice';
import { SuppressSymbolBottomAd } from '@/features/ad-slot/model/SymbolBottomAdContext';
import { AdSlot } from '@/features/ad-slot/ui/AdSlot';
import { useAnonAnalysisNudge } from '@/features/analysis-nudge/hooks/useAnonAnalysisNudge';
import { useSymbolHolding } from '@/features/portfolio-holding/hooks/useSymbolHolding';
import { deriveChartStatus } from '@/features/share/lib/deriveChartStatus';
import { useRegisterShareable } from '@/features/share/model/ShareableAnalysisContext';
import { useAiAutoRunAllowed } from '@/features/symbol-model/hooks/useAiAutoRunAllowed';
import { useSymbolModel } from '@/features/symbol-model/model/SymbolModelContext';
import {
    NO_EXTENDED_BARS,
    isExtendedBarTimeframe,
    mergeExtendedBars,
} from '@/shared/api/market/extendedBarsSession';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import { DATA_ATTRIBUTION } from '@/shared/config/marketProfile/dataAttribution';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { useHumanInteracted } from '@/shared/hooks/useHumanInteracted';
import { useIsMobileViewport } from '@/shared/hooks/useIsMobileViewport';
import { usePersistentState } from '@/shared/hooks/usePersistentState';
import { useThemeVersion } from '@/shared/hooks/useThemeVersion';
import { useSkillLabel } from '@/shared/i18n/skillLabel';
import { cn } from '@/shared/lib/cn';
import {
    isTargetReferenceOnly,
    resolvePatternBaseRate,
} from '@/shared/lib/patternBaseRate';
import { publishSymbolAnalyzed } from '@/shared/lib/symbolAnalyzedSignal';
import { AiAnalysisAwaitingSection } from '@/shared/ui/AiAnalysisAwaitingSection';
import { AnalysisPanel } from '@/widgets/analysis/AnalysisPanel';
import { AnalysisProgress } from '@/widgets/analysis/AnalysisProgress';
import { useAnalysisProgress } from '@/widgets/analysis/hooks/useAnalysisProgress';
import { useConclusionLockedNotice } from '@/widgets/analysis/hooks/useConclusionLockedNotice';
import { AnalysisConclusionCard } from '@/widgets/analysis/sections/AnalysisConclusionCard';
import {
    ConclusionStrip,
    type ConclusionStripStatus,
} from '@/widgets/analysis/sections/ConclusionStrip';
import { InstrumentNoticeLine } from '@/widgets/analysis/ui/InstrumentNoticeLine';
import { IntradayCoverageLine } from '@/widgets/analysis/ui/IntradayCoverageLine';
import { buildConclusionModel } from '@/widgets/analysis/utils/conclusionModel';
import { resolveLockedSections } from '@/widgets/analysis/utils/lockedSections';
import { ChartSkeleton } from '@/widgets/chart/ChartSkeleton';
import { STORAGE_KEYS } from '@/widgets/chart/constants';
import { useChartSync } from '@/widgets/chart/hooks/useChartSync';
import { useHasStoredChartPreferences } from '@/widgets/chart/hooks/useHasStoredChartPreferences';
import { PositionStatusSummary } from '@/widgets/portfolio-position/ui/PositionStatusSummary';
import { computePositionStatus } from '@/widgets/portfolio-position/utils/positionStatus';
import { useAnalysis } from './hooks/useAnalysis';
import { useAnalysisDerivedData } from './hooks/useAnalysisDerivedData';
import { useAnalysisDisplay } from './hooks/useAnalysisDisplay';
import { useOverlayItemVisibility } from './hooks/useOverlayItemVisibility';
import { PANEL_MIN_WIDTH, usePanelResize } from './hooks/usePanelResize';
import { useSeedRefreshNotice } from './hooks/useSeedRefreshNotice';
import { useSymbolPageContext } from './SymbolPageContext';
import { TechnicalFactsSummary } from './TechnicalFactsSummary';
import { ChartAlertLevelsProvider } from './ui/chart/ChartAlertLevelsContext';
import { ChartMobileActionBar } from './ui/chart/ChartMobileActionBar';
import type { AnalysisStatus } from './utils/analysisStatus';
import { getAnalysisStatus } from './utils/analysisStatus';
import {
    chartAlertLevelsOf,
    chartAlertPricesOf,
} from './utils/chartAlertLevels';
import { shouldRefetchBarsSeed } from './utils/shouldRefetchBarsSeed';

const StockChart = dynamic(
    () => import('@/widgets/chart/StockChart').then(mod => mod.StockChart),
    { ssr: false, loading: () => <ChartSkeleton /> }
);

const VolumeChart = dynamic(
    () => import('@/widgets/chart/VolumeChart').then(mod => mod.VolumeChart),
    { ssr: false, loading: () => <ChartSkeleton /> }
);

/**
 * 모바일 첫 화면 판정 띠(`ConclusionStrip`)의 상태 — 카드와 같은 판정이다. 카드가 없는 갈래(입력 대기·오류)에서도
 * 띠는 같은 높이로 남아 `empty`다.
 */
function conclusionStripStatusOf(
    isPending: boolean,
    hasNarrative: boolean
): ConclusionStripStatus {
    if (isPending) return 'pending';
    return hasNarrative ? 'ready' : 'empty';
}

/** 분석 영역의 `id` — 모바일 액션 바의 목적지다. */
const ANALYSIS_SECTION_ID = 'chart-analysis';
/** 모바일에서 차트와 분석 사이에 오는 광고 자리. 액션 바가 광고를 덮지 않게 이 자리에서 거둔다. */
const AD_REGION_ID = 'chart-ad';

interface ErrorBannerProps {
    message: string;
}

function ErrorBanner({ message }: ErrorBannerProps) {
    return (
        <div className="rounded bg-secondary-700/40 px-3 py-2">
            <span className="text-sm text-ui-danger-text">{message}</span>
        </div>
    );
}

interface AnalysisStatusBannerProps {
    status: AnalysisStatus;
    className?: string;
}

function AnalysisStatusBanner({
    status,
    className,
}: AnalysisStatusBannerProps) {
    // 'analyzing'은 의도적으로 그리지 않는다. 분석이 끝나 화면에 떠 있는 동안의 재분석은
    // AnalysisPanel의 펄스 점·진행 표시가 이미 알리므로, 같은 뜻의 "AI 분석 중…" 줄이
    // 한 번 더 뜨면 중복 신호가 된다. 첫 분석(서사 없음)은
    // 위쪽 분기가 AnalysisProgress를 따로 그린다.
    if (status.type === 'error')
        return (
            <div className={className}>
                <ErrorBanner message={status.message} />
            </div>
        );
    return null;
}

interface ChartContentProps {
    symbol: string;
    companyName: string;
    /** 지표 요약 서술의 주어(`애플(AAPL)`). 생략하면 티커. */
    factsSubject?: string;
    timeframe: Timeframe;
    /** 타임프레임이 변경된 누적 횟수. Suspense remount 시 초기 마운트와 타임프레임 변경을 구분한다. */
    timeframeChangeCount: number;
    initialAnalysis: AnalysisResponse;
    initialLockedInfoDepth?: readonly TierInfoDepth[];
    /** 서버에서 초기 AI 분석이 실패했는지 여부. true이면 마운트 시 자동으로 재분석을 실행한다. */
    initialAnalysisFailed: boolean;
    /**
     * 서버가 진짜 분석(캐시 또는 이력의 지난 분석)을 seed로 그렸는가. 참이면 진행 화면 없이 seed를 결과로 보이고 최신 분석은
     * 뒤에서 조용히 받는다(`useAnalysis`의 `hasCachedSeed`). 생략하면 `false`.
     */
    hasCachedSeed?: boolean;
    /** seed가 지금 창의 분석이 아니라 지난 분석인가. 참이면 새 분석이 실패했을 때 알린다. 생략하면 `false`. */
    isPastSeed?: boolean;
    /**
     * 분석 결과의 `instrumentNotice`가 비었을 때(첫 분석을 기다리는 동안, 필드가 생기기 전이나 자산 정보를 읽지 못한 채
     * 만든 결과) 쓰는 상품 안내.
     * 서버 페이지가 자산 정보로 정한다. 생략하면 안내가 없다.
     */
    fallbackInstrumentNotice?: InstrumentNotice | null;
    fmpSymbol?: string;
    /**
     * Market profile id (resolved from AssetInfo via marketProfileOf upstream).
     * Threads per-asset price precision into the chart series, overlay legend,
     * and technical-facts price. Defaults to 'us-equity'.
     */
    marketProfile?: MarketProfileId;
    /**
     * 종목의 KRX 호가표(주식/ETF) — 서버가 `resolveKrxTickTable`로 한 번 해석해 내려준다.
     * `AnalysisPanel`의 가격 표기에만 쓰인다. 생략하면 'share'.
     */
    krxTickTable?: KrxTickTable;
    /**
     * 서버가 seed를 만든 시점에 정규장이 열려 있었는가(세션 기준). 참이면 입력을 기다리지 않고 seed
     * 복원 재조회를 연다(`shouldRefetchBarsSeed`). 생략하면 참 — 옛 동작(항상 연다)을 유지한다.
     */
    seedHasFormingBarTrimmed?: boolean;
    /**
     * 캔들 차트 상단 띠(StockChart 헤더 `h-8`) 왼쪽에 넣는 슬롯(`StockChart`의 `headerStartSlot`). 띠 안의
     * `flex-1 min-w-0` 칸이라 폭은 오른쪽 메뉴 셋의 실제 폭이 정하고(로케일 무관), 띠는 고정 높이라 슬롯이
     * 나타나거나 사라져도 차트·제목 행이 움직이지 않는다. 호출부가 자산군 판정을 끝낸 뒤 넣는다(프리·애프터마켓 한 줄).
     */
    chartHeaderStartSlot?: ReactNode;
    /**
     * 분석을 다 읽은 뒤의 다음 행동 슬롯. 호출부가 "종합 분석 보기"(채움)와 "AI에게 묻기"
     * (테두리)를 넣는다. 서사가 있으면 `AnalysisPanel`의 맨 아래(`endActions`, "다시 분석하기" 위)에,
     * 서사가 없으면(첫 분석 중·입력 대기·오류) 내용 맨 끝에 흐른다.
     */
    panelEndSlot?: ReactNode;
    /** 모바일 액션 바의 "AI에게 묻기" 링크(`ChartMobileActionBar`). */
    mobileAskAiLink?: ReactNode;
}

export function ChartContent({
    symbol,
    companyName,
    factsSubject,
    timeframe,
    timeframeChangeCount,
    initialAnalysis,
    initialLockedInfoDepth = [],
    initialAnalysisFailed,
    hasCachedSeed = false,
    isPastSeed = false,
    fallbackInstrumentNotice = null,
    fmpSymbol,
    marketProfile = 'us-equity',
    krxTickTable,
    seedHasFormingBarTrimmed = true,
    chartHeaderStartSlot,
    panelEndSlot,
    mobileAskAiLink,
}: ChartContentProps) {
    const t = useTranslations('views.symbol');
    const tFallback = useTranslations('entities.analysis.fallback');
    const fallbackSummary = tFallback('unavailable');
    const skillLabel = useSkillLabel();
    const themeVersion = useThemeVersion();
    // 비회원 회원가입 유도(Part B) — 같은 심볼에 대한 중복 카운트 방지용.
    const notifiedSymbolRef = useRef<string | null>(null);

    // seed의 축소 지표를 전체로 복원하는 재조회는 **seed가 완전할 때만** 사람 입력 이후(또는 저장된
    // 차트 설정이 있는 재방문자)로 미룬다 — 크롤러 렌더마다 나가던 `getBarsAction` POST를 없앤다.
    // 형성 중 봉이 빠진 seed(정규장 중이거나 장중에 만들어진 HTML)는 분석 작도가 맞지 않아
    // 입력 없이도 바로 복원한다(`shouldRefetchBarsSeed`·`useBars` JSDoc).
    const humanInteracted = useHumanInteracted();
    const hasStoredChartPreferences = useHasStoredChartPreferences();
    // 뷰 시점 판정은 마운트 때 한 번이면 충분하다(장 개폐 경계를 넘는 탭은 입력이 게이트를 연다).
    const [formingBarNow] = useState(() =>
        hasFormingBar(sessionSpecFor(marketProfile), new Date())
    );
    const { bars, indicators, earlySessionEnd } = useBars({
        symbol,
        timeframe,
        fmpSymbol,
        refetchEnabled: shouldRefetchBarsSeed({
            humanInteracted,
            hasStoredChartPreferences,
            seedHasFormingBarTrimmed,
            formingBarNow,
        }),
    });

    // 프리·애프터마켓 봉(미국 주식 인트라데이, 기본 꺼짐). 지표·분석·작도는 위 `bars`(정규장)만 쓰고,
    // 이 봉은 캔들·거래량·음영에만 얹는다 — 아래 `StockChart`·`VolumeChart` 주석 참고.
    // 기본 꺼짐: 분석이 보지 않은 봉이 작도 옆에 나란히 서면 선이 그 봉을 뚫는 것처럼 읽힌다.
    // 사용자가 켠 값은 저장돼 그대로 유지된다(기본값은 저장하지 않는다).
    const [extendedHoursOn, setExtendedHoursOn] = usePersistentState(
        STORAGE_KEYS.extendedHours,
        false
    );
    const extendedBarsRaw = useExtendedBars({
        symbol,
        timeframe,
        marketProfile,
        toggledOn: extendedHoursOn,
    });
    const supportsExtendedHours =
        marketProfile === 'us-equity' && isExtendedBarTimeframe(timeframe);
    const { displayBars, extendedBars } = useMemo(
        () =>
            isExtendedBarTimeframe(timeframe)
                ? mergeExtendedBars(bars, extendedBarsRaw, timeframe)
                : { displayBars: bars, extendedBars: NO_EXTENDED_BARS },
        [bars, extendedBarsRaw, timeframe]
    );
    const extendedHoursSetting = useMemo(
        () =>
            supportsExtendedHours
                ? { checked: extendedHoursOn, onChange: setExtendedHoursOn }
                : undefined,
        [supportsExtendedHours, extendedHoursOn, setExtendedHoursOn]
    );

    const rowRef = useRef<HTMLDivElement>(null);
    const {
        panelWidth,
        panelMaxWidth,
        displayWidth,
        isDragging,
        handleDragStart,
        handleKeyDown,
    } = usePanelResize(() => rowRef.current?.clientWidth ?? null);

    const {
        handleStockChartReady,
        handleStockChartRemove,
        handleVolumeChartReady,
        handleVolumeChartRemove,
        setRightOffsetPixels,
        isUserAdjustedView,
        resetUserAdjustedView,
        runVolumeDataUpdate,
    } = useChartSync();

    const {
        modelId,
        isHydrated: isModelHydrated,
        reasoning,
        isReasoningHydrated,
        tier,
        isTierHydrated,
        openSignupNudgeAs,
    } = useSymbolModel();
    // 큐레이션 밖 종목은 SSR 시드가 비었을 때의 자동 재시도를 첫 신뢰 입력 뒤로 미룬다.
    const { allowed: autoRunAllowed, grant: grantAutoRun } =
        useAiAutoRunAllowed(symbol);

    // analysis → symbol-page 역방향 import를 제거하기 위해 여기서 context를 읽어 내려보낸다.
    const { indicatorCount, skillCount } = useSymbolPageContext();
    const { quoteDelayMinutes, dataProvider } = getDescriptor(marketProfile);
    const attribution = DATA_ATTRIBUTION[dataProvider];

    const {
        analysis,
        analysisResult,
        lockedInfoDepth,
        isAnalyzing,
        analysisError,
        handleReanalyze,
        reanalyzeCooldownUntil,
        cooldownNotice,
        isPersonalized,
        meter,
        plain,
        isAwaitingInteraction,
        isInstantResponse,
        isSeedRefreshing,
        isSeedRequestInFlight,
        seedReplacedAt,
        syncReanalyzeCooldown,
    } = useAnalysis({
        symbol,
        companyName,
        timeframe,
        initialAnalysis,
        initialLockedInfoDepth,
        initialAnalysisFailed,
        hasCachedSeed,
        isPastSeed,
        fmpSymbol,
        timeframeChangeCount,
        modelId,
        isModelHydrated,
        reasoning,
        isReasoningHydrated,
        isTierHydrated,
        tier,
        autoRunAllowed,
    });

    const { displayAnalyzing, handleProgressFinished } = useAnalysisDisplay(
        isAnalyzing,
        isInstantResponse
    );
    // 캐시 seed 위 조용한 갱신의 한 줄 알림 — 카드와 모바일 요약 띠가 같은 값을 보인다.
    const refreshNotice = useSeedRefreshNotice(
        isSeedRequestInFlight,
        seedReplacedAt
    );

    // 폴백(서사 없는 placeholder) 분석에는 차트 작도를 넘기지 않는다 — 아직
    // 실제 분석 결과가 아니므로 논리적으로 근거가 없다.
    const chartOverlays = useMemo(
        () =>
            isFallbackAnalysis(analysis, fallbackSummary)
                ? undefined
                : analysis.chartOverlays,
        [analysis, fallbackSummary]
    );

    // 패턴 오버레이는 스킬 색(renderConfig.color)을 우선한다 — sourceRef(=
    // patternSummaries[].id) → 색 맵을 한 번만 계산해 StockChart에 내린다.
    const overlayColors = useMemo(
        () =>
            Object.fromEntries(
                (analysis.patternSummaries ?? []).flatMap(p =>
                    p.renderConfig?.color ? [[p.id, p.renderConfig.color]] : []
                )
            ),
        [analysis.patternSummaries]
    );

    // 목표선을 "참고 목표"로 흐리게 그릴 패턴 카드 — 위약(다른 날에 같은 폭으로 잡은 목표)보다
    // 목표를 더 잘 맞힌다고 확인되지 않은 카드. 판정은 카드 본문의 base rate 줄과 같은
    // 함수(`resolvePatternBaseRate`·`isTargetReferenceOnly`)라 선과 문구가 어긋나지 않는다.
    const referenceOnlyOverlayKeys = useMemo(
        () =>
            new Set(
                (analysis.patternSummaries ?? [])
                    .filter(p =>
                        isTargetReferenceOnly(
                            resolvePatternBaseRate(p, timeframe)
                        )
                    )
                    .map(p => p.id)
            ),
        [analysis.patternSummaries, timeframe]
    );

    // 비회원 첫 분석 회원가입 유도 (member-reasoning-toggle spec Part B, 문턱 1).
    // 회원/로그인 판별 전에는 useAnonAnalysisNudge 내부에서 자체적으로 no-op한다.
    // 모달 자체는 SymbolModelProvider가 단 하나만 렌더하며, 임계값 통과 시
    // 공유 opener(openSignupNudgeAs)로 그 단일 인스턴스를 연다 — 헤더의 잠금 토글
    // 넛지와 동일 인스턴스를 공유해 두 모달이 겹쳐 뜨는 것을 막는다.
    const { isLoginResolved: isNudgeLoginResolved, onSymbolAnalyzed } =
        useAnonAnalysisNudge(openSignupNudgeAs);

    const { phaseIndex: progressPhaseIndex, tipIndex: progressTipIndex } =
        useAnalysisProgress({
            isAnalyzing,
            skipFinishing: isInstantResponse,
            onFinished: handleProgressFinished,
        });

    const analysisStatus = getAnalysisStatus(displayAnalyzing, analysisError);

    // 상태 배너와 지표 요약은 분석 진행 값(단계·팁·쿨다운)과 무관하다. `analysisContent`가 진행
    // 값마다 다시 만들어질 때 이 두 요소까지 새로 만들면 props가 그대로인데도 다시 그려지므로,
    // 자기 props로만 따로 만들어 같은 요소를 재사용하게 한다.
    const statusBanner = useMemo(
        () => <AnalysisStatusBanner status={analysisStatus} />,
        [analysisStatus]
    );
    const factsSummary = useMemo(
        () => (
            <TechnicalFactsSummary
                symbol={symbol}
                subject={factsSubject}
                bars={bars}
                indicators={indicators}
                marketProfile={marketProfile}
            />
        ),
        [symbol, factsSubject, bars, indicators, marketProfile]
    );

    const { clusteredKeyLevels, validatedActionPrices, reconciledActionLines } =
        useAnalysisDerivedData(analysis, bars);

    // 메뉴·패널에 띄울 on/off 항목 — 지금 봉 위에 실제로 그려지는 작도만 담는다.
    // 봉에 안 맞는(다른 timeframe 잔여, 좁아진 봉 창) 작도까지 넣으면 카드에
    // 버튼이 떠도 눌러서 보이는 게 없다.
    const overlayItems = useMemo(() => {
        const labels = new Map<string, string>([
            ...(analysis.patternSummaries ?? []).map((p): [string, string] => [
                p.id,
                skillLabel(p.skillName),
            ]),
            ...(analysis.strategyResults ?? []).map((r): [string, string] => [
                r.id,
                skillLabel(r.strategyName),
            ]),
        ]);
        return buildOverlayMenuItems(chartOverlays ?? [], {
            barTimes: barTimesOf(bars),
            lastBarTime: bars[bars.length - 1]?.time ?? 0,
            labelFor: ref => labels.get(ref),
            hasActionPrices: validatedActionPrices !== undefined,
        });
    }, [
        analysis.patternSummaries,
        analysis.strategyResults,
        skillLabel,
        chartOverlays,
        bars,
        validatedActionPrices,
    ]);
    const isMobileViewport = useIsMobileViewport();
    const chartBoxRef = useRef<HTMLDivElement>(null);
    const overlayItemKeys = useMemo(
        () => overlayItems.map(item => item.key),
        [overlayItems]
    );
    // 차트 작도 on/off — 차트 메뉴와 AI 패널 버튼이 같은 상태를 쓴다. 새 분석이 오면
    // 전부 꺼진 기본 상태로 돌아간다(`useOverlayItemVisibility` JSDoc).
    const {
        hiddenKeys: hiddenOverlayKeys,
        highlightedKey: highlightedOverlayKey,
        setVisible: setOverlayVisible,
        setHighlighted: setHighlightedOverlay,
        clearHighlighted: clearHighlightedOverlay,
    } = useOverlayItemVisibility(
        `${symbol}|${timeframe}|${analysis.analyzedAt ?? ''}`,
        overlayItemKeys
    );
    // 분석 카드의 버튼이 작도를 켜고 끈다. 모바일은 차트가 카드보다 한참 위라, 켠 선이 보이게 차트로 데려간다.
    // 끌 때는 읽던 자리에 둔다. 차트 메뉴는 차트 옆이라 `setOverlayVisible`을 바로 쓴다.
    const setVisibleFromCard = useCallback(
        (key: string, visible: boolean) => {
            setOverlayVisible([key], visible);
            if (visible && isMobileViewport) {
                chartBoxRef.current?.scrollIntoView({ block: 'start' });
            }
        },
        [setOverlayVisible, isMobileViewport]
    );
    const handleToggleOverlay = useCallback(
        (key: string) => setVisibleFromCard(key, hiddenOverlayKeys.has(key)),
        [hiddenOverlayKeys, setVisibleFromCard]
    );
    const actionPricesVisible = !hiddenOverlayKeys.has(ACTION_PRICES_ITEM_KEY);
    const setActionPricesVisible = useCallback(
        (visible: boolean) =>
            setVisibleFromCard(ACTION_PRICES_ITEM_KEY, visible),
        [setVisibleFromCard]
    );

    const overlaySourceRefs = useMemo(
        () =>
            new Set(
                overlayItems
                    .filter(
                        item =>
                            item.kind !== 'action' && item.kind !== 'trendline'
                    )
                    .map(item => item.key)
            ),
        [overlayItems]
    );

    // "내 포지션" 결정적(non-AI) 요약 — "내 평단 기준으로 분석했어요" 배지 옆에
    // 노출한다. useAnalysis가 내부적으로 같은 심볼의 useSymbolHolding을 이미
    // 호출하지만 그 훅의 holding은 반환되지 않으므로 여기서 독립적으로 다시
    // 구독한다 — react-query가 동일 queryKey(QUERY_KEYS.portfolioHoldings())로
    // 중복 조회를 캐시-dedupe하므로 추가 네트워크 요청은 없다(PortfolioChip/
    // PositionTabContent와 동일한 기존 패턴). SSR/비회원 안전성은 hook 자체가
    // 보장한다: hydration 전에는 isHydrated=false, 비회원은 서버 액션이 항상
    // holdings=[]를 반환하므로 두 경우 모두 holding=null → 아래 게이트가 렌더를
    // 막는다(별도 useCurrentUser 체크 불필요).
    const {
        holding: symbolHolding,
        isHydrated: isHoldingHydrated,
        isLoading: isHoldingLoading,
        isError: isHoldingError,
    } = useSymbolHolding(symbol);

    // scope fence: 여기서 만드는 값은 순수 산술(평가손익/수익률/범위 위치/고저점
    // 거리)뿐이다 — 매수/매도 판단·목표가·진입구간 등 core AI 도메인 값은 절대
    // 포함하지 않는다(SCOPE.md §0). low52w/high52w/current는 TechnicalFactsSummary와
    // 동일하게 buildTechnicalFacts(bars, indicators)에서 얻어 캐시-프리(순수 함수,
    // 서버 재조회 없음) 상태를 유지한다. 훅(useMemo)이므로 파생 변수보다
    // 먼저 선언한다(Custom Hook Declaration Order, REACT.md#HK-1).
    const positionStatus = useMemo(() => {
        const isHoldingResolved =
            isHoldingHydrated && !isHoldingLoading && !isHoldingError;
        if (!isHoldingResolved || symbolHolding === null) return null;

        const facts = buildTechnicalFacts(bars, indicators);
        if (facts === null) return null;

        return computePositionStatus({
            avg: Number(symbolHolding.averagePrice),
            quantity: Number(symbolHolding.quantity),
            current: facts.lastClose,
            low52w: facts.low52w,
            high52w: facts.high52w,
        });
    }, [
        isHoldingHydrated,
        isHoldingLoading,
        isHoldingError,
        symbolHolding,
        bars,
        indicators,
    ]);

    // "한눈에 보기" 카드가 잠금 안내와 가입 링크를 보이는가 — 카드와 같은 모델로 정한다. 그 링크가 있으면
    // 쉽게보기의 가입 링크는 빠진다(같은 화면에 같은 안내를 두 번 두지 않는다).
    // 비회원이라도 오늘의 무료 공개로 가격이 열린 결과면 잠긴 행이 없어 그대로다.
    // 카드 상태 판정은 아래 `analysisContent`의 두 갈래와 같다.
    const hasNarrativeForNotice = !isFallbackAnalysis(
        analysis,
        fallbackSummary
    );
    // 결과 없이 분석이 도는 중 — 카드·모바일 요약 띠가 자리표시다. 서사가 있는 카드는 결과가 비어 있을 때만이다
    // (재분석·tier 확정 재시작·모델/보유 변경은 `useAnalysis.onMutate`가 `analysisResult`를 비운다).
    const isConclusionPending =
        displayAnalyzing && (!hasNarrativeForNotice || analysisResult === null);
    const conclusionStripStatus = conclusionStripStatusOf(
        isConclusionPending,
        hasNarrativeForNotice
    );
    // 비회원(무료 tier)으로 확정됐을 때만 결론 카드가 로딩 중에도 잠금 안내 자리를 잡는다.
    const isGuestTier = isTierHydrated && tier === 'free';
    const signupCtaShown = useConclusionLockedNotice({
        pending: isConclusionPending,
        shown: hasNarrativeForNotice || displayAnalyzing,
        analysis,
        keyLevels: clusteredKeyLevels,
        lockedInfoDepth,
        assumeWhilePending: isGuestTier,
    });

    // "이 가격대 알림 받기"가 고르게 할 가격대 — 카드가 가격으로 보여 주는 줄만이다(가려진 값은 목록에 없다).
    // 카드와 같은 모델로 정하고, 결과가 있고 잠긴 줄이 자리표시가 아닐 때만 낸다.
    const { resistance, support, invalidation } = chartAlertPricesOf(
        hasNarrativeForNotice && !isConclusionPending && !isSeedRefreshing
            ? buildConclusionModel({
                  analysis,
                  keyLevels: clusteredKeyLevels,
                  locked: resolveLockedSections(lockedInfoDepth),
              })
            : null
    );
    const alertLevels = useMemo(
        () => chartAlertLevelsOf({ resistance, support, invalidation }),
        [resistance, support, invalidation]
    );

    // 차트가 늘 그리는 세 가격선. 카드가 가격으로 보여 주는 값과 같다.
    const chartKeyLevels = useMemo(
        () => ({ resistance, support, invalidation }),
        [resistance, support, invalidation]
    );

    const currentPrice = bars.at(-1)?.close;
    const instrumentNotice = pickInstrumentNotice(
        analysis.instrumentNotice,
        fallbackInstrumentNotice
    );

    const analysisContent = useMemo(() => {
        const hasNarrative = hasNarrativeForNotice;
        const isGuest = isGuestTier;
        const awaitingOrBanner = (): ReactNode => {
            if (!isAwaitingInteraction) return statusBanner;
            return (
                <AiAnalysisAwaitingSection
                    heading={t('ChartContent.f69071')}
                    idPrefix="chart-analysis"
                    onStart={grantAutoRun}
                />
            );
        };

        const content = !hasNarrative ? (
            <div className="flex flex-col gap-3">
                {/* 차트가 그린 봉에 대한 안내라 분석 상태와 무관하게 보인다(입력 대기와 오류에서도). */}
                <IntradayCoverageLine reading={earlySessionEnd} />
                {/* 첫 분석이 도착하기 전에도 카드 자리를 먼저 잡는다(`pending`) — 결과가 오면 같은 높이
                    그대로 값만 채워져 아래 내용이 밀리지 않는다. 입력을 기다리는 중이거나 오류일 때는
                    보여 줄 결과도 곧 올 결과도 없으므로 카드를 두지 않는다. */}
                {displayAnalyzing && (
                    <>
                        <InstrumentNoticeLine notice={instrumentNotice} />
                        <AnalysisConclusionCard
                            status="pending"
                            analysis={analysis}
                            keyLevels={clusteredKeyLevels}
                            lockedInfoDepth={lockedInfoDepth}
                            symbol={symbol}
                            krxTickTable={krxTickTable}
                            meter={meter}
                            reserveLockedNotice={isGuest}
                            currentPrice={currentPrice}
                            summaryShownAbove
                        />
                    </>
                )}
                {/* 첫 분석(서사 없음) 중에는 작은 텍스트 배너 대신, 캐시된 분석
                    재분석 시 AnalysisPanel이 쓰는 것과 동일한 AnalysisProgress(스피너·
                    페이즈·스켈레톤)를 노출한다. 분석
                    진행 상태를 분명히 인지하게 하고, 로딩 UI를 한 컴포넌트로 일원화한다.
                    분석 중이 아닐 때(에러/idle)는 기존 상태 배너가 에러 또는 무렌더. */}
                {displayAnalyzing ? (
                    <AnalysisProgress
                        phaseIndex={progressPhaseIndex}
                        tipIndex={progressTipIndex}
                        indicatorCount={indicatorCount}
                        skillCount={skillCount}
                    />
                ) : (
                    awaitingOrBanner()
                )}
                {factsSummary}
                {panelEndSlot}
            </div>
        ) : (
            <div className="flex flex-col gap-3">
                {statusBanner}
                <IntradayCoverageLine reading={earlySessionEnd} />
                {/* 결론 카드는 패널 카드 안이 아니라 형제다(DS-17). 추세는 여기가 헤드라인이라 패널의
                    배지는 숨긴다. 지표 요약은 AI 본문이 첫 화면에 오도록 패널 아래로 내렸다.
                    분석이 도는 동안(재분석·tier 확정 재시작·모델/보유 변경 모두 `useAnalysis.onMutate`가
                    `analysisResult`를 비운다) `analysis`는 무료 시드로 되돌아가 레벨·손절이 비어 있다.
                    그 값을 그리면 "없음"·"회원 전용"이 깜빡이므로 결과가 없는 동안은 `pending`이다.
                    결과가 도착한 뒤 마무리 애니메이션이 도는 구간(결과 있음 + `displayAnalyzing`)은
                    실제 값을 그대로 보인다. 서버가 그린 캐시 seed는 마운트 재시도가 조용한 제출이라 결과를 비우지
                    않고 분석 중도 아니므로 바로 `ready`다 — 그동안 잠긴 줄만 자리표시다(`lockedPending`). */}
                <InstrumentNoticeLine notice={instrumentNotice} />
                <AnalysisConclusionCard
                    status={isConclusionPending ? 'pending' : 'ready'}
                    analysis={analysis}
                    keyLevels={clusteredKeyLevels}
                    lockedInfoDepth={lockedInfoDepth}
                    symbol={symbol}
                    krxTickTable={krxTickTable}
                    meter={meter}
                    reserveLockedNotice={isGuest}
                    lockedPending={isSeedRefreshing}
                    refreshNotice={refreshNotice}
                    timeframe={timeframe}
                    currentPrice={currentPrice}
                    summaryShownAbove
                />
                <AnalysisPanel
                    showCopyReport={false}
                    hideTrendBadge
                    hideLockedSignupCta={signupCtaShown}
                    foldPlainText
                    symbol={symbol}
                    krxTickTable={krxTickTable}
                    analysis={analysis}
                    keyLevels={clusteredKeyLevels}
                    timeframe={timeframe}
                    marketProfile={marketProfile}
                    isAnalyzing={isAnalyzing}
                    isReceiving={isSeedRequestInFlight}
                    showProgress={displayAnalyzing}
                    progressPhaseIndex={progressPhaseIndex}
                    progressTipIndex={progressTipIndex}
                    onReanalyze={handleReanalyze}
                    onReanalyzeIntent={syncReanalyzeCooldown}
                    reanalyzeCooldownUntil={reanalyzeCooldownUntil}
                    cooldownNotice={cooldownNotice}
                    actionPricesVisible={actionPricesVisible}
                    onActionPricesVisibilityChange={setActionPricesVisible}
                    indicatorCount={indicatorCount}
                    skillCount={skillCount}
                    lockedInfoDepth={lockedInfoDepth}
                    isPersonalized={isPersonalized}
                    meter={meter}
                    plain={plain}
                    overlaySourceRefs={overlaySourceRefs}
                    hiddenOverlayKeys={hiddenOverlayKeys}
                    onToggleOverlay={handleToggleOverlay}
                    onHighlightOverlay={setHighlightedOverlay}
                    onClearOverlayHighlight={clearHighlightedOverlay}
                    feedbackSettings={{ modelId, reasoning }}
                    endActions={panelEndSlot}
                />
                {factsSummary}
                {/* "내 포지션" 결정적 요약 — 홀딩이 있는 회원에게만, AI 분석
                    바로 옆에 노출한다(personalized-analysis 배지와 동일 이웃).
                    positionStatus가 null이면(비회원/홀딩 없음/가격 데이터 미비)
                    PositionStatusSummary 자체도 null을 렌더하므로 이중 가드다. */}
                {positionStatus !== null && symbolHolding !== null && (
                    <PositionStatusSummary
                        symbol={symbol}
                        status={positionStatus}
                        avgRaw={symbolHolding.averagePrice}
                        quantityRaw={symbolHolding.quantity}
                    />
                )}
            </div>
        );
        // 분석 내용의 알림 버튼이 읽는 가격대를 여기서 공급한다(`ChartAlertLevelsProvider`).
        return (
            <ChartAlertLevelsProvider value={alertLevels}>
                {content}
            </ChartAlertLevelsProvider>
        );
    }, [
        alertLevels,
        isAnalyzing,
        symbol,
        analysis,
        clusteredKeyLevels,
        timeframe,
        displayAnalyzing,
        isAwaitingInteraction,
        grantAutoRun,
        marketProfile,
        t,
        progressPhaseIndex,
        progressTipIndex,
        handleReanalyze,
        syncReanalyzeCooldown,
        reanalyzeCooldownUntil,
        cooldownNotice,
        actionPricesVisible,
        setActionPricesVisible,
        krxTickTable,
        indicatorCount,
        skillCount,
        lockedInfoDepth,
        isPersonalized,
        meter,
        plain,
        positionStatus,
        symbolHolding,
        overlaySourceRefs,
        hiddenOverlayKeys,
        handleToggleOverlay,
        setHighlightedOverlay,
        clearHighlightedOverlay,
        statusBanner,
        factsSummary,
        panelEndSlot,
        hasNarrativeForNotice,
        isGuestTier,
        isConclusionPending,
        isSeedRefreshing,
        isSeedRequestInFlight,
        refreshNotice,
        signupCtaShown,
        modelId,
        reasoning,
        currentPrice,
        instrumentNotice,
        earlySessionEnd,
    ]);

    // 열어 볼 분석이 있거나 도는 중일 때만 액션 바를 둔다(입력 대기·오류에는 없다).
    const showsActionBar = displayAnalyzing || hasNarrativeForNotice;

    useRegisterShareable({
        kind: 'chart',
        status: deriveChartStatus({
            isAnalyzing,
            analysisError: analysisError !== null,
            // Gate on a REAL analysis — the seeded `initialAnalysis` is always
            // non-null (a fallback/no-narrative AnalysisResponse), so checking
            // `(analysisResult ?? analysis) != null` would report 'success' even
            // before the user has triggered an analysis. Instead, require an actual
            // analysisResult or a non-fallback initialAnalysis so an unanalyzed
            // chart yields 'idle' (→ ShareTriggerDialog) rather than snapshotting
            // a fallback shell.
            hasResult:
                analysisResult != null ||
                (analysis != null &&
                    !isFallbackAnalysis(analysis, fallbackSummary)),
        }),
        result: analysisResult ?? analysis ?? null,
        context: {
            symbol,
            displayName: companyName,
            analyzedAt: (analysisResult ?? analysis)?.analyzedAt,
        },
        trigger: handleReanalyze,
        // 공유 스냅샷에 쉽게보기 산문을 함께 싣는다 — 링크를 받은 사람은
        // SSE 라우트를 타지 않아 평이화를 다시 만들 수 없다.
        plain,
        // Thread snapshot-time bars into the registration so ShareButton can
        // embed them in the chart share snapshot. bars is captured via a ref
        // in useRegisterShareable — no re-registration on every render.
        chartBars: bars,
    });

    // 비회원 첫 분석 회원가입 유도(Part B) — 실제 서사가 렌더된 시점("완료/렌더")에
    // 카운트한다. 캐시 HIT으로 즉시 나타나든 새로 생성됐든 동일하게 "봤으면" 카운트한다
    // (spec §1). notifiedSymbolRef는 같은 심볼에 대해 중복 카운트(불필요한 localStorage
    // read/write)를 막는다 — 다운스트림 recordAnonSymbolAnalysis도 심볼 기준 dedup하므로
    // 정확성을 위해 필수는 아니지만, 매 재렌더마다 카운트를 재시도하지 않도록 한다.
    //
    // isNudgeLoginResolved 게이팅이 필수인 이유: useCurrentUser는 마운트 시
    // data === undefined(로그인 판별 전)이고, 이때 onSymbolAnalyzed는 no-op이다.
    // 캐시 HIT으로 initialAnalysis가 마운트 즉시 non-fallback인 케이스에서, 판별 전에
    // notifiedSymbolRef를 먼저 세팅해버리면 로그인 판별이 끝나 onSymbolAnalyzed가
    // "진짜" 함수로 바뀌어도(식별성 변경 → effect 재실행) ref가 이미 symbol로 채워져
    // 있어 조기 return — 그 심볼은 영원히 기록되지 않는다. 판별 완료(isNudgeLoginResolved)
    // 전까지는 ref를 세팅하지도, onSymbolAnalyzed를 호출하지도 않고, 판별이 true로
    // 바뀌는 순간 effect가 재실행되도록 deps에 포함시켜 그때 정확히 한 번 기록한다.
    useEffect(() => {
        if (!isNudgeLoginResolved) return;
        if (isFallbackAnalysis(analysis, fallbackSummary)) return;
        if (notifiedSymbolRef.current === symbol) return;
        notifiedSymbolRef.current = symbol;
        onSymbolAnalyzed(symbol);
        // 루트 레이아웃의 회원 메일 리포트 넛지(`EmailReportNudgeHost`)에 알린다 — 그
        // 호스트는 이 트리 밖이라 신호로 전달한다. 비회원 처리는 위 훅이, 회원 처리는
        // 호스트가 각자 걸러 낸다.
        publishSymbolAnalyzed(symbol);
    }, [
        symbol,
        analysis,
        fallbackSummary,
        isNudgeLoginResolved,
        onSymbolAnalyzed,
    ]);

    return (
        // md+: 차트와 AI 패널이 각자 `--symbol-chart-h`로 같은 높이를 확정한다.
        // 패널이 내용만큼 자라게 두었더니(v0.79.1) 긴 분석에서 패널만 아래로 한참
        // 늘어나 차트와 동떨어진 화면이 됐다(사용자 제보, 2026-09-27). 그래서 패널은
        // 차트 높이에 맞추고 넘치는 분석은 패널 안에서 스크롤한다.
        <div
            ref={rowRef}
            className="flex w-full flex-col md:flex-row md:flex-wrap md:items-start"
        >
            {/* 차트 영역. 모바일은 페이지 한 장이 스크롤한다: 판정 띠(자기 높이), 그 아래 확정 높이
                (`--symbol-mobile-chart-h`)의 캔들·거래량·안내 상자, 그 아래 분석 영역.
                md+: `--symbol-chart-h`로 **자기 높이를 직접 확정한다**. 부모 행은 `items-start`라 stretch로
                높이를 받지 못하므로 차트와 AI 패널이 각자 같은 변수로 높이를 확정한다(배경은 아래 분석 영역
                주석). `flex-1`은 md+에서 main-axis가 width라 폭 배분만 담당한다. lightweight-charts
                컨테이너는 percentage height를 쓰므로 확정 높이가 그 체인의 시작점이다. */}
            <div className="flex shrink-0 flex-col md:h-(--symbol-chart-h) md:min-h-0 md:flex-1 md:overflow-hidden">
                {/* 모바일 첫 화면의 판정 한 줄과 가격 줄. 차트 높이를 줄이지 않고 아래로 내린다(UX-10). 어떤 상태에서도
                    같은 높이(`--symbol-glance-h`)라 결과가 와도 차트가 움직이지 않는다. 데스크톱은 패널의 카드가 같은
                    일을 한다. 서버 렌더에도 나온다. */}
                <ConclusionStrip
                    status={conclusionStripStatus}
                    analysis={analysis}
                    keyLevels={clusteredKeyLevels}
                    lockedInfoDepth={lockedInfoDepth}
                    symbol={symbol}
                    krxTickTable={krxTickTable}
                    lockedPending={isSeedRefreshing}
                    refreshNotice={refreshNotice}
                    currentPrice={currentPrice}
                    meter={meter}
                    className="md:hidden"
                />
                <div
                    ref={chartBoxRef}
                    className="flex h-(--symbol-mobile-chart-h) scroll-mt-16 flex-col overflow-hidden md:h-auto md:min-h-0 md:flex-1"
                >
                    {/* 캔들 차트 */}
                    <div className="relative flex-3">
                        {/*
                         * **테마가 바뀌면 차트를 통째로 remount한다.**
                         *
                         * 차트 인스턴스만 다시 만들어 봤더니 데이터가 안 얹혔다 —
                         * 생성 효과만 `themeVersion`에 반응하고, `setData`를 부르는
                         * 효과와 오버레이 훅 31개는 안정적인 ref에만 의존해 재실행되지
                         * 않는다. 토글 한 번에 차트가 백지가 됐다(감사 실증: createChart
                         * 2회, setData 1회). `key`로 갈면 그 훅들이 전부 함께 다시 돌아
                         * 새 팔레트로 그린다.
                         *
                         * 대가는 토글 순간 줌·스크롤 위치 초기화다. 지표 on/off는
                         * localStorage에 있어 살아남는다. 로드 경로에서는 이 값이 0에서
                         * 변하지 않으므로 remount가 없다.
                         */}
                        <StockChart
                            key={themeVersion}
                            initialView="recent"
                            bars={bars}
                            displayBars={displayBars}
                            extendedBars={extendedBars}
                            extendedHours={extendedHoursSetting}
                            headerStartSlot={chartHeaderStartSlot}
                            isViewAdjusted={isUserAdjustedView}
                            onViewAdjustmentReset={resetUserAdjustedView}
                            timeframe={timeframe}
                            indicators={indicators}
                            actionPrices={validatedActionPrices}
                            reconciledActionPrices={reconciledActionLines}
                            actionPricesVisible={actionPricesVisible}
                            keyLevels={chartKeyLevels}
                            onChartReady={handleStockChartReady}
                            onRightGutterChange={setRightOffsetPixels}
                            onChartRemove={handleStockChartRemove}
                            ticker={symbol}
                            marketProfile={marketProfile}
                            chartOverlays={chartOverlays}
                            overlayColors={overlayColors}
                            overlayItems={overlayItems}
                            referenceOnlyOverlayKeys={referenceOnlyOverlayKeys}
                            hiddenOverlayKeys={hiddenOverlayKeys}
                            highlightedOverlayKey={highlightedOverlayKey}
                            onSetOverlayVisible={setOverlayVisible}
                            onHighlightOverlay={setHighlightedOverlay}
                        />
                    </div>

                    {/* Buy/Sell Volume 차트 */}
                    <div className="relative flex-1 border-t border-secondary-700">
                        <VolumeChart
                            key={themeVersion}
                            bars={bars}
                            extendedBars={extendedBars}
                            timeframe={timeframe}
                            runDataUpdate={runVolumeDataUpdate}
                            buySellVolume={indicators.buySellVolume}
                            onChartReady={handleVolumeChartReady}
                            onChartRemove={handleVolumeChartRemove}
                            ticker={symbol}
                        />
                    </div>

                    {/* 안내 + 데이터 출처. 출처 표기는 `DATA_ATTRIBUTION[dataProvider]`가 정한다 — 시세가
                    FMP에서 오는 시장(미국 주식·암호화폐)에만 있고 Yahoo(한국 주식)는 없다. 안내 `<p>`는 `ml-auto`라
                    출처가 없어도 오른쪽에 붙는다. 서버가 아는 prop에서
                    정해져 첫 페인트부터 있으므로 자리가 늦게 밀리지 않고, 좁은 폭에서는 줄을 바꿔 쌓인다. */}
                    <div className="flex flex-wrap items-center justify-between gap-x-3 px-2 py-1">
                        {attribution !== null && (
                            <a
                                href={attribution.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] text-secondary-400 underline-offset-2 hover:text-secondary-200 hover:underline focus-visible:ring-1 focus-visible:ring-primary-500 focus-visible:outline-none"
                            >
                                {attribution.text}
                            </a>
                        )}
                        <p className="ml-auto text-right text-[10px] text-secondary-500">
                            {/*
                             * 지표, AI 분석, 작도가 정규장 봉만 본다는 안내다. 시간외 봉이 그려지면(미국 주식 인트라데이, 토글 켜짐)
                             * 음영이 시간외 거래라는 설명을 앞에 붙인다. 차트에 무엇이 그려지는지("정규장 주가만")는 토글에 따라
                             * 달라지고 화면이 이미 보여 주므로 말하지 않는다. 암호화폐는 24/7 거래라 정규장이 없어 표시하지 않는다.
                             */}
                            {extendedBars.length > 0
                                ? t('ChartContent.extendedHoursNotice')
                                : marketProfile !== 'crypto' &&
                                  t('ChartContent.regularSessionBasis')}
                            {/* 지연 분(分)은 시장 프로파일이 안다(미국·암호화폐 0, 국내 20).
                        예전에는 전 시장에 "최대 15분 지연"을 박아 실시간인 시장에도
                        지연이라고 말했다. */}
                            {quoteDelayMinutes > 0
                                ? t('ChartContent.quoteDelayed', {
                                      v0: quoteDelayMinutes,
                                  })
                                : t('ChartContent.quoteAsOfLoad')}
                        </p>
                    </div>
                </div>
            </div>

            {/* 드래그 핸들 — flex 형제로 배치 (데스크톱 전용) */}
            <div
                role="separator"
                tabIndex={0}
                aria-orientation="vertical"
                aria-label={t('ChartContent.d1a23e')}
                aria-valuenow={displayWidth}
                aria-valuemin={PANEL_MIN_WIDTH}
                aria-valuemax={panelMaxWidth}
                className={cn(
                    // `self-stretch`: 부모 행이 `items-start`라 이게 없으면 높이 0으로
                    // 접혀 잡을 것이 사라진다. 첫 줄의 높이(= 차트·패널 공통의
                    // `--symbol-chart-h`, 아래 광고 줄은 빼고)를 그대로 덮어, 경계 어디서든 잡아 폭을 조절한다.
                    'border-secondary-700 hover:border-primary-600 focus-visible:border-primary-600 hidden w-1 cursor-col-resize border-l transition-colors outline-none md:block md:self-stretch',
                    isDragging && 'border-primary-500'
                )}
                onMouseDown={handleDragStart}
                onKeyDown={handleKeyDown}
            />

            {/* 광고 — 첫 핵심 블록(판정 띠와 차트) 다음. 모바일은 차트와 분석 사이, md+는 `order-last basis-full`로 차트와
                패널 줄 아래 한 줄을 통째로 쓴다. 패널 안에는 두지 않는다. 따로 스크롤되는 상자이고 재분석 버튼과 붙는다.
                한 자리를 CSS로만 옮겨 광고 단위가 페이지에 하나만 있게 한다(두 벌을 두면 한쪽을 숨겨야 한다).

                봉이 없는 차트("차트 데이터가 없어요")는 내용이 없는 화면이라 하단 광고까지 끈다(AdSense 금지).

                위 여백은 광고가 아니라 이 상자가 든다. 액션 바는 이 상자가 화면에 닿을 때 사라지므로, 여백이 안쪽에 있으면
                광고가 보이기도 전에 바가 없어진다. 광고가 없으면(Pro 등) 여백도 없다. */}
            <div
                id={AD_REGION_ID}
                className="not-empty:mt-8 md:order-last md:basis-full"
            >
                {bars.length > 0 ? (
                    <AdSlot
                        placement="symbol-content"
                        className="mx-4 mt-0 mb-4 md:mb-0"
                    />
                ) : (
                    <SuppressSymbolBottomAd />
                )}
            </div>

            {/* 모바일은 차트 아래에 그대로 흐르는 블록이다(안쪽 스크롤 없음).
                md+: 차트와 같은 `--symbol-chart-h`로 높이를 확정하고, 넘치는 분석은 패널
                안에서 스크롤한다. 내용만큼 자라게 두면(v0.79.1~v0.90.1) 긴 분석에서
                패널이 차트 아래로 한참 늘어나 차트와 동떨어진 화면이 됐다(사용자 제보,
                2026-09-27). v0.79.1이 고친 "스크롤바 셋" 제보(v0.79.0 시점)의 원인
                중 jail·`<main>`은 여전히 스크롤러가 아니다 — 문서 + 이 패널, 둘이다.
                `md:h-full`이 아니라 변수를 쓰는 건 행이 `items-start`라 stretch로
                높이를 받지 못하기 때문이다.
                `md:pb-16`: `--symbol-chrome-h`가 시간 단위 줄을 세지 않아 문서 스크롤 0에서
                패널 아래 끝이 첫 뷰포트보다 약 44px 아래에 있다(1512×823 실측: 패널 bottom
                867px). 이 44px에 여유 12px을 더하면 56px이라 64px(pb-16)로 스크롤 끝에서
                마지막 줄(재분석 버튼)이 뷰포트 안에 들어온다. 예전에는 차트 탭에서도
                Ask-AI FAB(바닥에서 68px)이 패널 위에 떠 있어 pb-32(128px)였지만, 이제
                링크가 패널 안(`panelEndSlot`)으로 들어가 FAB은 차트 탭에서 숨겨진다.

                `<aside>`가 아니라 이름 붙은 `<section>`이다 — AI 분석은 이 페이지의 주 콘텐츠라
                complementary(보조) 랜드마크가 아니다. 패널 전체에 `aria-live`를 걸지 않는다:
                분석 본문이 바뀔 때마다 수백 자가 통째로 낭독됐다. 진행 상태는 작은 상태 영역
                (`AnalysisProgress`·`AnalysisToast`의 `role="status"`)이 알린다. */}
            <section
                id={ANALYSIS_SECTION_ID}
                // 액션 바가 포커스를 이리로 옮긴다(`ChartMobileActionBar`).
                tabIndex={-1}
                aria-label={t('ChartContent.f69071')}
                className="relative flex-none scroll-mt-16 p-4 outline-none md:flex md:h-(--symbol-chart-h) md:w-[min(var(--panel-width),calc(45%-4px))] md:flex-col md:overflow-y-auto md:border-l md:border-secondary-700 md:pb-16 xl:w-(--panel-width)"
                style={
                    {
                        // panelWidth는 드래그 상태에서 런타임에 결정되므로 정적 Tailwind 클래스로 표현 불가
                        '--panel-width': `${panelWidth}px`,
                    } as CSSProperties
                }
            >
                {analysisContent}
            </section>

            {showsActionBar && (
                <ChartMobileActionBar
                    targetId={ANALYSIS_SECTION_ID}
                    hideAtId={AD_REGION_ID}
                    askAiLink={mobileAskAiLink}
                />
            )}

            {/* 드래그 중 전체 화면 오버레이 — 텍스트 선택 방지 */}
            {isDragging && (
                <div className="fixed inset-0 z-50 cursor-col-resize" />
            )}
            {/* 비회원 첫 분석 회원가입 유도 모달(Part B)은 SymbolModelProvider가
                단일 인스턴스로 렌더한다 — 여기서는 openSignupNudgeAs로 열기만 한다. */}
        </div>
    );
}
