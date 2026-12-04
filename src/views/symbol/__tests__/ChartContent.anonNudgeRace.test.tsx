import type { UseQueryResult } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import type { AnalysisResponse, Timeframe } from '@y0ngha/siglens-core';
import { useCurrentUser } from '@/entities/auth/hooks/useCurrentUser';
import {
    recordAnonSymbolAnalysis,
    hasNudgeShownToday,
    markNudgeShownToday,
} from '@/shared/lib/anonAnalysisCount';
import type { AuthUserRecord } from '@/shared/lib/auth/types';
import { ChartContent } from '@/views/symbol/ChartContent';

// Regression test for the anonymous-nudge missed-fire on cache-HIT + cold
// currentUser (member-reasoning-toggle spec Part B code review finding #1).
//
// Unlike ChartContent.test.tsx, this file does NOT mock `@/features/analysis-nudge`
// — it exercises the REAL `useAnonAnalysisNudge` hook wired into the REAL
// ChartContent effect (notifiedSymbolRef). Mocking the feature (as the sibling
// test file does) gives `onSymbolAnalyzed` a stable identity across renders,
// which hides the race entirely: the bug only manifests when `onSymbolAnalyzed`
// changes identity (member no-op → real anonymous fn) AFTER the ref has
// already been set.

vi.mock('next/dynamic', () => ({
    default: (_loader: () => Promise<{ default: React.FC }>) => {
        const Component = (_props: Record<string, unknown>) => (
            <div data-testid="dynamic-component" />
        );
        Component.displayName = 'DynamicMock';
        return Component;
    },
}));

vi.mock('@/shared/lib/cn', () => ({
    cn: (...args: unknown[]) => args.filter(Boolean).join(' '),
}));

vi.mock('@/widgets/chart/ChartSkeleton', () => ({
    ChartSkeleton: () => <div data-testid="chart-skeleton" />,
}));
vi.mock('@/widgets/chart/hooks/useChartSync', () => ({
    useChartSync: () => ({
        handleStockChartReady: vi.fn(),
        handleStockChartRemove: vi.fn(),
        handleVolumeChartReady: vi.fn(),
        handleVolumeChartRemove: vi.fn(),
    }),
}));

vi.mock('@/widgets/analysis/AnalysisPanel', () => ({
    AnalysisPanel: () => <div data-testid="analysis-panel" />,
}));

vi.mock('@/entities/extended-bars/hooks/useExtendedBars', () => ({
    useExtendedBars: () => null,
}));
vi.mock('@/entities/bars/hooks/useBars', () => ({
    useBars: vi.fn(() => ({
        bars: [
            { time: 1, open: 100, high: 110, low: 90, close: 105, volume: 500 },
        ],
        indicators: { buySellVolume: [] },
    })),
}));

// `analysis: {}` — a non-fallback narrative present from the very first
// render, standing in for a cache-HIT `initialAnalysis` that is already a
// real narrative on mount (the exact scenario in the finding).
vi.mock('@/views/symbol/hooks/useAnalysis', () => ({
    useAnalysis: vi.fn(() => ({
        analysis: {} as AnalysisResponse,
        analysisResult: null,
        lockedInfoDepth: [],
        isAnalyzing: false,
        analysisError: null,
        handleReanalyze: vi.fn(),
        reanalyzeCooldownUntil: 0,
        cooldownNotice: null,
        isPersonalized: false,
    })),
}));

vi.mock('@/views/symbol/hooks/useAnalysisDerivedData', () => ({
    useAnalysisDerivedData: vi.fn(() => ({
        clusteredKeyLevels: { support: [], resistance: [], poc: undefined },
        validatedActionPrices: undefined,
        reconciledActionLines: undefined,
    })),
}));

vi.mock('@/views/symbol/hooks/useAnalysisDisplay', () => ({
    useAnalysisDisplay: vi.fn(() => ({
        displayAnalyzing: false,
        handleProgressFinished: vi.fn(),
    })),
}));

// Stable shared opener — in production this is the provider's memoized
// `openSignupNudgeAs`. It must keep a stable identity across renders so the real
// hook's `onSymbolAnalyzed` only changes identity when login resolution flips
// (the exact seam this race test exercises via notifiedSymbolRef).
const { mockOpenSignupNudge } = vi.hoisted(() => ({
    mockOpenSignupNudge: vi.fn(),
}));

vi.mock('@/features/symbol-model/model/SymbolModelContext', () => ({
    useSymbolModel: vi.fn(() => ({
        modelId: 'gemini-3.5-flash-lite',
        isHydrated: true,
        reasoning: false,
        isReasoningHydrated: true,
        openSignupNudgeAs: mockOpenSignupNudge,
    })),
}));

vi.mock('@/views/symbol/SymbolPageContext', () => ({
    useSymbolPageContext: vi.fn(() => ({ indicatorCount: 25 })),
}));

vi.mock('@/views/symbol/hooks/usePanelResize', () => ({
    usePanelResize: vi.fn(() => ({
        panelWidth: 640,
        isDragging: false,
        handleDragStart: vi.fn(),
        handleKeyDown: vi.fn(),
    })),
    PANEL_MIN_WIDTH: 240,
    PANEL_MAX_WIDTH: 640,
}));

vi.mock('@/widgets/analysis/hooks/useAnalysisProgress', () => ({
    useAnalysisProgress: vi.fn(() => ({
        phaseIndex: 0,
        tipIndex: 0,
    })),
}));

// "내 포지션" 요약(PositionStatusSummary)의 소스 — react-query 기반이라
// QueryClientProvider 없는 이 트리에서 그대로 렌더하면 크래시한다. 이 파일의
// 관심사(비회원 넛지 race)와 무관하므로 "홀딩 없음"으로 고정한다.
vi.mock('@/features/portfolio-holding/hooks/useSymbolHolding', () => ({
    useSymbolHolding: vi.fn(() => ({
        holding: null,
        isHydrated: true,
        isLoading: false,
        isError: false,
        save: {} as never,
    })),
}));

// The two seams the real bug lives in: login-state resolution
// (`useCurrentUser`) and the localStorage-backed distinct-symbol counter
// (`anonAnalysisCount`). `@/features/analysis-nudge` itself is left unmocked.
vi.mock('@/entities/auth/hooks/useCurrentUser', () => ({
    useCurrentUser: vi.fn(),
}));

vi.mock('@/shared/lib/anonAnalysisCount', () => ({
    // 이 파일의 시나리오는 "세 번째 서로 다른 종목에서 연다"를 전제로 한다. 실제 문턱(1)이 아니라 3으로 둬
    // 경합이 카운트를 한 번 빠뜨리면 열리는 시점이 밀리는 회귀를 그대로 잡는다.
    ANON_DISTINCT_SYMBOL_NUDGE_THRESHOLD: 3,
    recordAnonSymbolAnalysis: vi.fn(),
    hasNudgeShownToday: vi.fn(),
    markNudgeShownToday: vi.fn(),
    claimNextAnonNudgeVariant: vi.fn(() => 'emailReport'),
}));

// 자동 넛지는 재방문일에만 열린다. 이 파일은 경합을 보는 것이라 재방문일로 고정한다.
vi.mock('@/features/visitor-ping/lib/visitHistoryStorage', () => ({
    readIsReturnVisitDay: vi.fn(() => true),
}));

const mockUseCurrentUser = vi.mocked(useCurrentUser);
const mockRecord = vi.mocked(recordAnonSymbolAnalysis);
const mockHasShown = vi.mocked(hasNudgeShownToday);
const mockMarkShown = vi.mocked(markNudgeShownToday);

function queryResult(
    data: AuthUserRecord | null | undefined
): UseQueryResult<AuthUserRecord | null> {
    return { data } as UseQueryResult<AuthUserRecord | null>;
}

describe('ChartContent × useAnonAnalysisNudge integration (real hook, race between login-resolve and cache-HIT render)', () => {
    const baseProps = {
        companyName: 'Test Co.',
        timeframe: '1Day' as Timeframe,
        timeframeChangeCount: 0,
        initialAnalysis: {} as AnalysisResponse,
        initialAnalysisFailed: false,
        onMobileSheetContent: vi.fn(),
    };

    beforeEach(() => {
        mockRecord.mockReset();
        mockHasShown.mockReset();
        mockMarkShown.mockReset();
        mockOpenSignupNudge.mockReset();
        mockHasShown.mockReturnValue(false);
        // 한 탭 세션 넛지 상한(`nudgeSession`)은 실제 sessionStorage를 쓴다 — 테스트끼리 새지 않게 비운다.
        sessionStorage.clear();
        // 이용 기록이 없는 방문자다 - 첫 분석으로는 VOC 별점 모달이 물어볼 때가 되지 않아 가입
        // 넛지가 양보하지 않는다.
        localStorage.clear();
    });

    afterEach(() => {
        localStorage.clear();
        vi.clearAllMocks();
    });

    it('records the cache-HIT symbol exactly once after a cold session resolves from unresolved to anonymous, instead of being silently dropped by the notifiedSymbolRef race', async () => {
        // Cold session: useCurrentUser has not settled yet (data === undefined).
        mockUseCurrentUser.mockReturnValue(queryResult(undefined));
        mockRecord.mockReturnValueOnce({
            distinctCount: 1,
            crossedThreshold: false,
        });

        const { rerender } = render(
            <ChartContent {...baseProps} symbol="RACE" />
        );

        // Login unresolved — must not have recorded anything yet (neither the
        // no-op branch nor the real one).
        expect(mockRecord).not.toHaveBeenCalled();

        // Login settles: anonymous visitor. This is the state transition that
        // flips `onSymbolAnalyzed`'s identity from the no-op variant to the
        // real one inside useAnonAnalysisNudge.
        mockUseCurrentUser.mockReturnValue(queryResult(null));
        rerender(<ChartContent {...baseProps} symbol="RACE" />);

        // With the fix, ChartContent's effect re-runs once isNudgeLoginResolved
        // flips true and records the already-rendered (cache-HIT) symbol.
        // Against the pre-fix code, `notifiedSymbolRef.current` was already set
        // to 'RACE' during the unresolved render, so this call never happens —
        // making this assertion fail on the old code.
        await waitFor(() => {
            expect(mockRecord).toHaveBeenCalledWith('RACE');
        });
        expect(mockRecord).toHaveBeenCalledTimes(1);
    });

    it('opens the signup nudge at the 3rd distinct symbol (not the 4th) when the first symbol only resolved after a cold-session race', async () => {
        // Three distinct real `recordAnonSymbolAnalysis` calls are expected in
        // symbol order: RACE1 (after the cold-session race resolves), then
        // SYM2, then SYM3. Queueing them FIFO means that if RACE1's call is
        // silently dropped (the pre-fix bug), SYM2 consumes RACE1's queued
        // result and SYM3 consumes SYM2's (crossedThreshold: false) — so the
        // nudge never opens by SYM3 against the old code, exactly mirroring
        // the "3rd shifts to 4th" regression described in the finding.
        mockRecord.mockReturnValueOnce({
            distinctCount: 1,
            crossedThreshold: false,
        });
        mockRecord.mockReturnValueOnce({
            distinctCount: 2,
            crossedThreshold: false,
        });
        mockRecord.mockReturnValueOnce({
            distinctCount: 3,
            crossedThreshold: true,
        });

        // Symbol 1: cache-HIT + cold-session race (undefined -> null).
        mockUseCurrentUser.mockReturnValue(queryResult(undefined));
        const race = render(<ChartContent {...baseProps} symbol="RACE1" />);
        expect(mockRecord).not.toHaveBeenCalled();

        mockUseCurrentUser.mockReturnValue(queryResult(null));
        race.rerender(<ChartContent {...baseProps} symbol="RACE1" />);
        await waitFor(() => {
            expect(mockRecord).toHaveBeenCalledWith('RACE1');
        });
        race.unmount();

        // Symbol 2: a fresh page visit — login is already resolved by mount.
        const sym2 = render(<ChartContent {...baseProps} symbol="SYM2" />);
        await waitFor(() => {
            expect(mockRecord).toHaveBeenCalledWith('SYM2');
        });
        sym2.unmount();

        // Symbol 3: crosses the threshold — this is the 3rd DISTINCT symbol
        // only if RACE1 was actually counted.
        render(<ChartContent {...baseProps} symbol="SYM3" />);
        await waitFor(() => {
            expect(mockRecord).toHaveBeenCalledWith('SYM3');
        });
        expect(mockRecord).toHaveBeenCalledTimes(3);

        // The nudge now opens via the provider's shared opener (the single
        // modal instance is rendered by SymbolModelProvider, not ChartContent),
        // so we assert the opener fired exactly once at the 3rd distinct symbol.
        await waitFor(() => {
            expect(mockOpenSignupNudge).toHaveBeenCalledTimes(1);
        });
        expect(mockOpenSignupNudge).toHaveBeenCalledWith('emailReport');
        expect(mockMarkShown).toHaveBeenCalledTimes(1);
    });
});
