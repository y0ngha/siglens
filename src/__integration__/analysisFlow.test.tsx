import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
    AnalysisResponse,
    ClusteredKeyLevels,
    ModelId,
} from '@y0ngha/siglens-core';
import { koMessage } from '@/shared/test-utils/koMessage';
import { AnalysisPanel } from '@/widgets/analysis/AnalysisPanel';
import { ModelSelector } from '@/widgets/analysis/ModelSelector';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
    usePathname: () => '/AAPL',
    useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: {}, sql: () => null })),
}));

vi.mock('@y0ngha/siglens-core', async importOriginal => {
    const actual =
        await importOriginal<typeof import('@y0ngha/siglens-core')>();
    return {
        ...actual,
        isFreeModel: vi.fn(() => true),
    };
});

// usePopoverToggle는 mock하지 않고 실제 구현을 통과시킨다 — 드롭다운이
// 실제로 열려야 옵션 클릭이 onModelChange를 트리거할 수 있기 때문이다.

// AnalysisPanel을 실제로 렌더하기 위한 인프라 mock. trendUtils·
// buildExpertAnalysisReport·MarkdownText·@/shared/lib/trendline 등 핵심
// 렌더·계약 경로는 mock하지 않고 실제 구현을 통과시킨다.
// 실제 상수를 그대로 쓰고 필요한 값만 고정한다 — 부분 객체로 갈아끼우면 패널이 새로
// 끌어오는 KST 날짜 계산(`etTimeUtils` → `marketSessionDate`)이 없는 상수를 읽다 깨진다.
vi.mock('@/shared/config/time', async importOriginal => ({
    ...(await importOriginal<typeof import('@/shared/config/time')>()),
    MS_PER_SECOND: 1000,
    SECONDS_PER_MINUTE: 60,
    MS_PER_MINUTE: 60000,
}));
vi.mock('@/shared/lib/formatAnalyzedAt', () => ({
    formatAnalyzedAt: () => '1시간 전',
}));
vi.mock('@/entities/analysis/lib/staleThreshold', () => ({
    isAnalysisStale: () => false,
}));
// personalized-analysis 투명성 배지(§FIX 2)가 소비하는 홀딩 소스. 실제
// `useSymbolHolding`은 react-query + 서버 액션 체인을 거치는데, 이 통합 테스트는
// QueryClientProvider 없이 AnalysisPanel을 렌더하므로 그대로 두면 크래시한다.
// 이 파일의 관심사(모델 선택 ↔ 분석 패널 상호작용)와 무관하므로 "홀딩 없음"
// no-op 목으로 대체한다.
vi.mock('@/features/portfolio-holding/hooks/useSymbolHolding', () => ({
    useSymbolHolding: () => ({
        holding: null,
        isHydrated: true,
        isLoading: false,
        isError: false,
        save: {} as never,
    }),
}));
vi.mock('@/widgets/analysis/AnalysisProgress', () => ({
    AnalysisProgress: () => <div data-testid="analysis-progress" />,
}));
vi.mock('@/widgets/analysis/AnalysisToast', () => ({
    AnalysisToast: () => null,
}));
vi.mock('@/widgets/analysis/StaleAnalysisBanner', () => ({
    StaleAnalysisBanner: () => null,
}));

// @y0ngha/siglens-core의 AnalysisResponse 타입에서 구성한 완전한 응답.
function makeFullAnalysis(): AnalysisResponse {
    return {
        summary: '중기 상승 추세가 유지되는 구간입니다.',
        trend: 'bullish',
        riskLevel: 'medium',
        indicatorResults: [
            {
                indicatorName: 'RSI',
                signals: [
                    {
                        type: 'skill',
                        trend: 'neutral',
                        strength: 'moderate',
                        description: 'RSI 58 — 중립 영역입니다.',
                    },
                ],
            },
        ],
        keyLevels: {
            support: [{ price: 200, reason: '20일선' }],
            resistance: [{ price: 220, reason: '직전 고점' }],
        },
        priceTargets: {
            bullish: {
                condition: '220 돌파 시',
                targets: [{ price: 235, basis: '측정 이동' }],
            },
            bearish: null,
        },
        patternSummaries: [
            {
                id: 'pattern-1',
                patternName: 'ascending_triangle',
                skillName: '상승 삼각형',
                detected: true,
                trend: 'bullish',
                summary: '돌파 가능성이 유지됩니다.',
                confidenceWeight: 0.92,
            },
        ],
        strategyResults: [],
        candlePatterns: [],
        trendlines: [
            {
                direction: 'ascending',
                start: { time: 1000, price: 180 },
                end: { time: 2000, price: 205 },
            },
        ],
        actionRecommendation: {
            positionAnalysis: '지지와 저항 사이에 위치합니다.',
            entry: '200 확인 후 분할 매수.',
            exit: '235 분할 청산.',
            riskReward: '손익비 1:2.5.',
            entryRecommendation: 'wait',
        },
        analyzedAt: '2025-01-01T00:00:00Z',
    };
}

function makeFullKeyLevels(): ClusteredKeyLevels {
    return {
        support: [
            {
                price: 200,
                reason: '20일선',
                count: 1,
                sources: [{ price: 200, reason: '20일선' }],
            },
        ],
        resistance: [
            {
                price: 220,
                reason: '직전 고점',
                count: 1,
                sources: [{ price: 220, reason: '직전 고점' }],
            },
        ],
    };
}

describe('Analysis Flow', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renders model selector in analysis panel', () => {
        render(
            <ModelSelector
                selectedModel={'gemini-3.5-flash-lite' as ModelId}
                onModelChange={vi.fn()}
                allowedModels={['gemini-3.5-flash-lite' as ModelId]}
            />
        );
        expect(
            screen.getByLabelText(
                koMessage('widgets.analysis.ModelSelector.1db1df')
            )
        ).toBeInTheDocument();
    });

    it('calls onModelChange when the model selector is used', async () => {
        const onModelChange = vi.fn();
        render(
            <ModelSelector
                selectedModel={'gemini-3.5-flash-lite' as ModelId}
                onModelChange={onModelChange}
                allowedModels={[
                    'gemini-3.5-flash-lite' as ModelId,
                    'deepseek-v4.1-flash' as ModelId,
                ]}
            />
        );
        const user = userEvent.setup();
        await user.click(
            screen.getByLabelText(
                koMessage('widgets.analysis.ModelSelector.1db1df')
            )
        );

        const flashOption = screen
            .getAllByRole('option')
            .find(
                o =>
                    o.textContent?.includes('Flash') &&
                    !o.textContent?.includes('Lite')
            );
        await user.click(flashOption!);

        expect(onModelChange).toHaveBeenCalledTimes(1);
        expect(onModelChange).toHaveBeenCalledWith('deepseek-v4.1-flash');
    });

    // 실제 AnalysisPanel을 완전한 응답으로 렌더해 코어 출력 계약을
    // end-to-end로 단언한다(mock-theater 제거).
    it('renders the real AnalysisPanel with a full response (contract)', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeFullAnalysis()}
                keyLevels={makeFullKeyLevels()}
                timeframe="1Day"
            />
        );

        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.f0cdeb'))
        ).toBeInTheDocument();
        expect(
            screen.getByText('중기 상승 추세가 유지되는 구간입니다.')
        ).toBeInTheDocument();
        // 실제 라벨 맵을 통과한 추세선 라벨.
        expect(screen.getByText('추세선')).toBeInTheDocument();
        expect(screen.getByText('상승 추세선')).toBeInTheDocument();
        // 키레벨 가격(toLocaleString 포맷).
        expect(screen.getByText('220.00')).toBeInTheDocument();
        expect(screen.getByText('200.00')).toBeInTheDocument();
        // 패턴 아코디언.
        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.bdeea2'))
        ).toBeInTheDocument();
        expect(screen.getByText('상승 삼각형')).toBeInTheDocument();
        // 보조지표.
        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.2a1bed'))
        ).toBeInTheDocument();
        expect(screen.getByText('RSI')).toBeInTheDocument();
    });

    // 종목 페이지(`ChartContent`)는 `showCopyReport={false}`로 리포트 복사를 끈다.
    it('omits the copy-report button when showCopyReport is false (symbol page)', () => {
        render(
            <AnalysisPanel
                showCopyReport={false}
                symbol="AAPL"
                analysis={makeFullAnalysis()}
                keyLevels={makeFullKeyLevels()}
                timeframe="1Day"
            />
        );

        expect(
            screen.getByText(koMessage('widgets.analysis.AnalysisPanel.f0cdeb'))
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('button', {
                name: koMessage('widgets.analysis.AnalysisPanel.32f681'),
            })
        ).not.toBeInTheDocument();
    });

    it('shows the loading indicator while analyzing', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeFullAnalysis()}
                keyLevels={makeFullKeyLevels()}
                timeframe="1Day"
                showProgress={true}
            />
        );

        expect(screen.getByTestId('analysis-progress')).toBeInTheDocument();
        // 진행 중에는 본문 섹션이 숨겨진다.
        expect(screen.queryByText('추세선')).not.toBeInTheDocument();
    });

    it('expands a pattern accordion in the real panel', () => {
        render(
            <AnalysisPanel
                showCopyReport
                symbol="AAPL"
                analysis={makeFullAnalysis()}
                keyLevels={makeFullKeyLevels()}
                timeframe="1Day"
            />
        );

        fireEvent.click(screen.getByText('상승 삼각형'));
        expect(
            screen.getByText('돌파 가능성이 유지됩니다.')
        ).toBeInTheDocument();
    });
});
