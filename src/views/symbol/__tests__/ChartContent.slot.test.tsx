import { render, screen } from '@testing-library/react';
import type { AnalysisResponse } from '@y0ngha/siglens-core';
import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest';
import { buildFallbackAnalysis } from '@/entities/analysis/lib/fallbackAnalysis';
import { catalogTranslator } from '@/shared/test-utils/catalogTranslator';
import { ChartContent } from '../ChartContent';
import type { UseAnalysisResult } from '../hooks/useAnalysis';

// 폴백은 이제 로케일별 빌더다 — 예전 `FALLBACK_ANALYSIS` 상수는 한국어 요약을
// 들고 있어 `/en/AAPL`이 영어 화면에 한국어 폴백을 렌더했다.
const FALLBACK_ANALYSIS = buildFallbackAnalysis(
    catalogTranslator('entities.analysis.fallback', 'ko')('unavailable')
);

// 무거운 차트/하위 훅은 stub. 슬롯 분기에 필요한 useBars/useAnalysis만 제어.
// vitest가 vi.mock 호출을 파일 최상단으로 호이스팅하므로, 선언 위치와 무관하게
// 모킹이 적용된다. import 블록을 하나로 이어 두려고 mock 선언을 모두 import 위에 둔다
// (TESTING.md#TE-1).
// StockChart만 스텁으로 바꾼다 — 슬롯이 `headerStartSlot`으로 넘어가는 배선만 본다.
vi.mock('next/dynamic', () => ({
    default: (loader: () => Promise<unknown>) => {
        if (!loader.toString().includes('StockChart')) return () => null;
        const Stub = (props: Record<string, unknown>) => {
            return (
                <div data-testid="stock-chart-stub">
                    {props.headerStartSlot as React.ReactNode}
                </div>
            );
        };
        return Stub;
    },
}));
vi.mock('@/features/ad-slot/ui/AdSlot', () => ({
    AdSlot: ({ placement }: { placement: string }) => (
        <div data-testid="ad-slot" data-placement={placement} />
    ),
}));
vi.mock('@/features/ad-slot/model/SymbolBottomAdContext', () => ({
    SuppressSymbolBottomAd: () => <div data-testid="suppress-bottom-ad" />,
}));
vi.mock('../ui/chart/ChartMobileActionBar', () => ({
    ChartMobileActionBar: (props: { targetId: string; hideAtId: string }) => (
        <div
            data-testid="action-bar"
            data-target={props.targetId}
            data-hide-at={props.hideAtId}
        />
    ),
}));
vi.mock('@/widgets/chart/ChartErrorFallback', () => ({
    ChartErrorFallback: () => null,
}));
vi.mock('@/widgets/chart/ChartSkeleton', () => ({
    ChartSkeleton: () => null,
}));
vi.mock('@/widgets/chart/TimeframeSelector', () => ({
    TimeframeSelector: () => null,
}));
vi.mock('@/widgets/chart/hooks/useChartSync', () => ({
    useChartSync: () => ({
        handleStockChartReady: vi.fn(),
        handleStockChartRemove: vi.fn(),
        handleVolumeChartReady: vi.fn(),
        handleVolumeChartRemove: vi.fn(),
    }),
}));
vi.mock('@/entities/extended-bars/hooks/useExtendedBars', () => ({
    useExtendedBars: () => null,
}));
const barsState = vi.hoisted(() => ({ empty: false }));
const BARS = [
    { time: 0, open: 100, high: 120, low: 90, close: 100, volume: 1 },
    { time: 1, open: 100, high: 115, low: 100, close: 110, volume: 1 },
];
vi.mock('@/entities/bars/hooks/useBars', () => ({
    useBars: () => ({
        bars: barsState.empty ? [] : BARS,
        indicators: { rsi: [null, 55], macd: [] },
    }),
}));
const baseAnalysis = vi.fn();
vi.mock('../hooks/useAnalysis', () => ({
    useAnalysis: () => baseAnalysis(),
}));
// 그 외 ChartContent가 의존하는 훅들 — 슬롯 분기에 무관한 최소 stub
vi.mock('../hooks/usePanelResize', () => ({
    usePanelResize: () => ({
        panelWidth: 360,
        isDragging: false,
        handleDragStart: vi.fn(),
        handleKeyDown: vi.fn(),
    }),
    PANEL_MIN_WIDTH: 280,
    PANEL_MAX_WIDTH: 600,
}));
vi.mock('@/features/symbol-model/model/SymbolModelContext', () => ({
    useSymbolModel: () => ({
        modelId: 'gemini-3.5-flash-lite',
        isHydrated: true,
        reasoning: false,
        isReasoningHydrated: true,
        openSignupNudgeAs: vi.fn(),
    }),
}));
vi.mock('@/features/analysis-nudge/hooks/useAnonAnalysisNudge', () => ({
    useAnonAnalysisNudge: () => ({
        isLoginResolved: false,
        onSymbolAnalyzed: vi.fn(),
    }),
}));
vi.mock('../SymbolPageContext', () => ({
    useSymbolPageContext: () => ({ indicatorCount: 25 }),
}));
vi.mock('../hooks/useAnalysisDerivedData', () => ({
    useAnalysisDerivedData: () => ({
        clusteredKeyLevels: { support: [], resistance: [] },
        validatedActionPrices: [],
        reconciledActionLines: [],
    }),
}));
vi.mock('../hooks/useAnalysisDisplay', () => ({
    useAnalysisDisplay: () => ({
        displayAnalyzing: false,
        handleProgressFinished: vi.fn(),
    }),
}));
vi.mock('@/widgets/analysis/hooks/useAnalysisProgress', () => ({
    useAnalysisProgress: () => ({ phaseIndex: 0, tipIndex: 0 }),
}));
vi.mock('@/widgets/analysis/AnalysisPanel', () => ({
    AnalysisPanel: (props: Record<string, unknown>) => (
        <div data-testid="analysis-panel">
            {props.endActions as React.ReactNode}
        </div>
    ),
}));
// "내 포지션" 요약(PositionStatusSummary)의 소스 — react-query 기반이라
// QueryClientProvider 없는 이 트리에서 그대로 렌더하면 크래시한다. 이 파일의
// 관심사(슬롯 분기)와 무관하므로 "홀딩 없음"으로 고정한다.
vi.mock('@/features/portfolio-holding/hooks/useSymbolHolding', () => ({
    useSymbolHolding: () => ({
        holding: null,
        isHydrated: true,
        isLoading: false,
        isError: false,
        save: {} as never,
    }),
}));

function analysisReturn(analysis: AnalysisResponse): UseAnalysisResult {
    return {
        analysis,
        analysisResult: analysis === FALLBACK_ANALYSIS ? null : analysis,
        lockedInfoDepth: [],
        isAnalyzing: false,
        analysisError: null,
        handleReanalyze: vi.fn(),
        reanalyzeCooldownUntil: 0,
        cooldownNotice: null,
        isPersonalized: false,
        meter: null,
        isAwaitingInteraction: false,
        isInstantResponse: false,
        isSeedRefreshing: false,
        isSeedRequestInFlight: false,
        seedReplacedAt: null,
        syncReanalyzeCooldown: vi.fn(),
        plain: null,
    };
}

const props = {
    symbol: 'AAPL',
    companyName: 'Apple',
    timeframe: '1Day' as const,
    timeframeChangeCount: 0,
    fmpSymbol: 'AAPL',
};

describe('ChartContent 슬롯 규칙', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('FALLBACK(서사 없음)이면 사실 층을 렌더한다', () => {
        baseAnalysis.mockReturnValue(analysisReturn(FALLBACK_ANALYSIS));
        render(
            <ChartContent
                {...props}
                initialAnalysis={FALLBACK_ANALYSIS}
                initialAnalysisFailed={true}
            />
        );
        expect(screen.getAllByText(/기술적 지표 요약/).length).toBe(1);
        expect(screen.queryByTestId('analysis-panel')).toBeNull();
    });

    it('실제 분석(서사 있음)이면 AnalysisPanel과 사실 층을 함께 렌더한다', () => {
        const real = { ...FALLBACK_ANALYSIS, summary: 'AAPL 상승' };
        baseAnalysis.mockReturnValue(analysisReturn(real));
        render(
            <ChartContent
                {...props}
                initialAnalysis={real}
                initialAnalysisFailed={false}
            />
        );
        expect(screen.getAllByTestId('analysis-panel').length).toBe(1);
        // 서사가 있어도 사실 층을 함께 노출한다 — 차트가 그리는 실측값을 크롤 가능한
        // 텍스트로 항상 유지하고, AnalysisPanel은 그 위에 서사를 additive로 얹는다.
        expect(screen.getAllByText(/기술적 지표 요약/).length).toBe(1);
    });
    describe('panelEndSlot (분석을 다 읽은 뒤의 다음 행동 슬롯)', () => {
        const SLOT = <span data-testid="end-slot">slot</span>;
        const real = { ...FALLBACK_ANALYSIS, summary: 'AAPL 상승' };

        const renderWithEndSlot = (analysis: AnalysisResponse) => {
            baseAnalysis.mockReturnValue(analysisReturn(analysis));
            render(
                <ChartContent
                    {...props}
                    initialAnalysis={analysis}
                    initialAnalysisFailed={analysis === FALLBACK_ANALYSIS}
                    panelEndSlot={SLOT}
                />
            );
        };

        it('슬롯을 주지 않으면 아무것도 더하지 않는다', () => {
            baseAnalysis.mockReturnValue(analysisReturn(real));
            render(
                <ChartContent
                    {...props}
                    initialAnalysis={real}
                    initialAnalysisFailed={false}
                />
            );

            expect(screen.queryByTestId('end-slot')).toBeNull();
        });

        it('서사가 없는 분기에서 사실 층 뒤(내용 맨 끝)에 렌더한다', () => {
            renderWithEndSlot(FALLBACK_ANALYSIS);

            const slot = screen.getByTestId('end-slot');
            const facts = screen.getByText(/기술적 지표 요약/);
            expect(
                facts.compareDocumentPosition(slot) &
                    Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
        });

        it('서사가 있는 분기에서 AnalysisPanel의 맨 아래 자리(endActions)로 넘긴다', () => {
            renderWithEndSlot(real);

            expect(screen.getByTestId('analysis-panel')).toContainElement(
                screen.getByTestId('end-slot')
            );
        });
    });

    describe('chartHeaderStartSlot (차트 헤더 띠 왼쪽 칸)', () => {
        const renderWithSlot = (slot?: React.ReactNode) => {
            baseAnalysis.mockReturnValue(analysisReturn(FALLBACK_ANALYSIS));
            return render(
                <ChartContent
                    {...props}
                    initialAnalysis={FALLBACK_ANALYSIS}
                    initialAnalysisFailed={true}
                    chartHeaderStartSlot={slot}
                />
            );
        };

        // 현재가와 전일 대비는 제목 줄이 크게 보인다(`ChartQuoteLine`) — 띠에 한 번 더 적지 않는다.
        it('슬롯이 없으면 StockChart 헤더 칸은 비어 있다', () => {
            renderWithSlot(undefined);

            expect(
                screen.getByTestId('stock-chart-stub')
            ).toBeEmptyDOMElement();
        });

        it('슬롯은 별도 절대 위치 래퍼 없이 StockChart 헤더 띠의 headerStartSlot으로 넘어간다', () => {
            renderWithSlot(<span data-testid="corner-slot">x</span>);

            // 자리는 띠 안의 flex 칸이 정한다 — ChartContent는 inset·z-index·포인터 우회 래퍼를 두지 않는다.
            const host = screen.getByTestId('stock-chart-stub');
            expect(host).toContainElement(screen.getByTestId('corner-slot'));
            expect(
                screen.getByTestId('corner-slot').closest('.absolute')
            ).toBeNull();
        });
    });

    describe('FMP 데이터 출처 표기', () => {
        const ATTRIBUTION = 'Data provided by Financial Modeling Prep';
        const renderFor = (
            marketProfile: 'us-equity' | 'crypto' | 'kr-equity'
        ) => {
            baseAnalysis.mockReturnValue(analysisReturn(FALLBACK_ANALYSIS));
            return render(
                <ChartContent
                    {...props}
                    marketProfile={marketProfile}
                    initialAnalysis={FALLBACK_ANALYSIS}
                    initialAnalysisFailed={true}
                />
            );
        };

        it.each(['us-equity', 'crypto'] as const)(
            '%s는 출처 링크를 새 탭·noopener noreferrer·제휴 파라미터 없는 주소로 보인다',
            marketProfile => {
                renderFor(marketProfile);
                const link = screen.getByRole('link', { name: ATTRIBUTION });
                expect(link).toHaveAttribute(
                    'href',
                    'https://financialmodelingprep.com'
                );
                expect(link).toHaveAttribute('target', '_blank');
                expect(link).toHaveAttribute('rel', 'noopener noreferrer');
            }
        );

        it('한국 주식(Yahoo)에는 출처 표기가 없다', () => {
            renderFor('kr-equity');
            expect(screen.queryByText(ATTRIBUTION)).toBeNull();
        });
    });

    describe('광고 자리', () => {
        const renderWith = (analysis: AnalysisResponse) => {
            baseAnalysis.mockReturnValue(analysisReturn(analysis));
            render(
                <ChartContent
                    {...props}
                    initialAnalysis={analysis}
                    initialAnalysisFailed={analysis === FALLBACK_ANALYSIS}
                />
            );
        };

        afterEach(() => {
            barsState.empty = false;
        });

        it('차트 다음, 분석 영역 바로 앞에 하나만 두고 패널 안에는 넣지 않는다', () => {
            renderWith(FALLBACK_ANALYSIS);

            const ad = screen.getByTestId('ad-slot');
            expect(ad).toHaveAttribute('data-placement', 'symbol-content');
            const analysis = document.getElementById('chart-analysis');
            expect(ad.parentElement?.nextElementSibling).toBe(analysis);
            expect(
                screen
                    .getByTestId('stock-chart-stub')
                    .compareDocumentPosition(ad) &
                    Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
            expect(screen.queryByTestId('suppress-bottom-ad')).toBeNull();
        });

        it('봉이 없으면 광고를 넣지 않고 공통 하단 광고도 끈다', () => {
            barsState.empty = true;
            renderWith(FALLBACK_ANALYSIS);

            expect(screen.queryByTestId('ad-slot')).toBeNull();
            expect(
                screen.getByTestId('suppress-bottom-ad')
            ).toBeInTheDocument();
        });

        it('모바일 액션 바는 분석 영역으로 보내고, 그 위의 광고 자리에서 사라진다', () => {
            renderWith({ ...FALLBACK_ANALYSIS, summary: 'AAPL 상승' });

            const bar = screen.getByTestId('action-bar');
            expect(bar).toHaveAttribute('data-target', 'chart-analysis');
            expect(bar.dataset.hideAt).toBe(
                screen.getByTestId('ad-slot').parentElement?.id
            );
        });
    });
});
