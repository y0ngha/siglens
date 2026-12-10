const { mockUseAiAutoRunAllowed } = vi.hoisted(() => ({
    mockUseAiAutoRunAllowed: vi.fn(() => ({ allowed: true, grant: vi.fn() })),
}));
vi.mock('@/entities/feedback/actions/submitAiFeedbackAction', () => ({
    submitAiFeedbackAction: vi.fn(),
}));
vi.mock('@/entities/feedback/actions/updateAiFeedbackAction', () => ({
    updateAiFeedbackAction: vi.fn(),
}));
vi.mock('@/features/symbol-model/hooks/useAiAutoRunAllowed', () => ({
    useAiAutoRunAllowed: mockUseAiAutoRunAllowed,
}));
vi.mock('@/shared/lib/cn', () => ({
    cn: (...args: unknown[]) =>
        args
            .flat()
            .filter(a => typeof a === 'string' && a.length > 0)
            .join(' '),
}));
vi.mock('@/features/symbol-model/hooks/useDefaultModelId', () => ({
    useDefaultModelId: () => 'gemini-3.5-flash-lite',
}));
vi.mock('@/features/symbol-model/hooks/useAnalysisSettingsHydrated', () => ({
    useAnalysisSettingsHydrated: () => true,
}));
vi.mock('@/features/symbol-model/hooks/useDefaultReasoning', () => ({
    useDefaultReasoning: () => false,
}));
vi.mock('../hooks/useFundamentalAnalysis', () => ({
    useFundamentalAnalysis: vi.fn(),
}));
vi.mock('../FundamentalAiSummaryError', () => ({
    FundamentalAiSummaryError: () => <div data-testid="error" />,
}));
vi.mock('../FundamentalAiSummarySkeleton', () => ({
    FundamentalAiSummarySkeleton: () => <div data-testid="skeleton" />,
}));

import { fireEvent, render, screen, within } from '@testing-library/react';
import type { FundamentalAnalysisResponse } from '@y0ngha/siglens-core';
import {
    ShareableAnalysisProvider,
    useShareable,
} from '@/features/share/model/ShareableAnalysisContext';
import { koMessage } from '@/shared/test-utils/koMessage';
import { FundamentalAiSummary } from '../FundamentalAiSummary';
import { useFundamentalAnalysis } from '../hooks/useFundamentalAnalysis';

describe('FundamentalAiSummary', () => {
    /**
     * 페이지가 SSR 스냅샷 프로즈를 보여줄 때 이 위젯은 `hideView`로 마운트된다.
     * UI는 내지 않지만 `useRegisterShareable`은 계속 돌아야 한다 — 위젯을 아예
     * 렌더하지 않으면 헤더 공유 버튼이 이 탭의 분석 결과를 등록받지 못한다
     * (review round 2 fix).
     */
    describe('hideView', () => {
        it('UI는 렌더하지 않는다', () => {
            vi.mocked(useFundamentalAnalysis).mockReturnValue({
                status: 'loading',
                trigger: vi.fn(),
            });

            const { container } = render(
                <FundamentalAiSummary symbol="AAPL" hideView />
            );

            expect(container).toBeEmptyDOMElement();
            expect(screen.queryByTestId('skeleton')).not.toBeInTheDocument();
        });

        it('UI를 숨겨도 공유 데이터 등록은 계속된다', () => {
            vi.mocked(useFundamentalAnalysis).mockReturnValue({
                status: 'done',
                plain: null,
                result: {} as never,
                trigger: vi.fn(),
            });

            function Probe() {
                const reg = useShareable();
                return (
                    <div data-testid="probe">
                        {reg === null ? 'NULL' : reg.kind}
                    </div>
                );
            }

            render(
                <ShareableAnalysisProvider>
                    <FundamentalAiSummary symbol="AAPL" hideView />
                    <Probe />
                </ShareableAnalysisProvider>
            );

            expect(screen.getByTestId('probe').textContent).toBe('fundamental');
        });
    });

    it('renders skeleton during loading', () => {
        vi.mocked(useFundamentalAnalysis).mockReturnValue({
            status: 'loading',
            trigger: vi.fn(),
        });

        render(<FundamentalAiSummary symbol="AAPL" />);

        expect(screen.getByTestId('skeleton')).toBeInTheDocument();
    });

    it('대기 상태면 "AI 분석 시작" 버튼을 렌더하고, 누르면 게이트를 연다', () => {
        const grant = vi.fn();
        mockUseAiAutoRunAllowed.mockReturnValue({ allowed: false, grant });
        vi.mocked(useFundamentalAnalysis).mockReturnValue({
            status: 'awaiting_interaction',
            trigger: vi.fn(),
        });

        render(<FundamentalAiSummary symbol="PCLOF" />);

        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
            })
        );
        expect(grant).toHaveBeenCalledTimes(1);
        // 게이트 값이 훅에 그대로 전달되는지 — 위젯이 값을 잃으면 미허용 종목도 생성한다.
        expect(vi.mocked(useFundamentalAnalysis)).toHaveBeenCalledWith(
            'PCLOF',
            expect.anything(),
            expect.anything(),
            expect.anything(),
            false
        );
        mockUseAiAutoRunAllowed.mockReturnValue({
            allowed: true,
            grant: vi.fn(),
        });
    });

    it('renders error component on error', () => {
        vi.mocked(useFundamentalAnalysis).mockReturnValue({
            status: 'error',
            error: new Error('test'),
            retry: vi.fn(),
            trigger: vi.fn(),
        });

        render(<FundamentalAiSummary symbol="AAPL" />);

        expect(screen.getByTestId('error')).toBeInTheDocument();
    });

    it('renders the analysis result on success', () => {
        vi.mocked(useFundamentalAnalysis).mockReturnValue({
            status: 'done',
            plain: null,
            result: {
                overallSentiment: 'bullish',
                overallConclusionKo: '강세 전망입니다',
                categoryAssessments: [],
                riskFactorsKo: [],
            },
            trigger: vi.fn(),
        });

        render(<FundamentalAiSummary symbol="AAPL" />);

        expect(screen.getByText('강세 전망입니다')).toBeInTheDocument();
        expect(screen.getByText('긍정')).toBeInTheDocument();
    });

    it('renders category assessments with per-category sentiment and rationale', () => {
        vi.mocked(useFundamentalAnalysis).mockReturnValue({
            status: 'done',
            plain: null,
            result: {
                overallSentiment: 'bullish',
                overallConclusionKo: '강세 전망입니다',
                categoryAssessments: [
                    {
                        category: 'profitability',
                        sentiment: 'bullish',
                        rationaleKo: '영업이익률이 개선되고 있습니다',
                    },
                    {
                        category: 'valuation',
                        sentiment: 'bearish',
                        rationaleKo: 'PER이 업종 평균 대비 높습니다',
                    },
                ],
                riskFactorsKo: [],
            },
            trigger: vi.fn(),
        });

        render(<FundamentalAiSummary symbol="AAPL" />);

        const list = screen.getByRole('list', {
            name: koMessage('widgets.fundamental.FundamentalAiSummary.74f3b1'),
        });
        expect(list).toBeInTheDocument();
        expect(
            screen.getByText('영업이익률이 개선되고 있습니다')
        ).toBeInTheDocument();
        expect(
            screen.getByText('PER이 업종 평균 대비 높습니다')
        ).toBeInTheDocument();
        // two category rows -> two sentiment badges, one per assessment.
        expect(within(list).getAllByText('긍정')).toHaveLength(1);
        expect(within(list).getAllByText('부정')).toHaveLength(1);
    });

    it('does not render the category list when categoryAssessments is empty', () => {
        vi.mocked(useFundamentalAnalysis).mockReturnValue({
            status: 'done',
            plain: null,
            result: {
                overallSentiment: 'neutral',
                overallConclusionKo: '중립적인 전망입니다',
                categoryAssessments: [],
                riskFactorsKo: [],
            },
            trigger: vi.fn(),
        });

        render(<FundamentalAiSummary symbol="AAPL" />);

        expect(
            screen.queryByRole('list', {
                name: koMessage(
                    'widgets.fundamental.FundamentalAiSummary.74f3b1'
                ),
            })
        ).not.toBeInTheDocument();
    });

    it('renders risk factors as a bullet list when present', () => {
        vi.mocked(useFundamentalAnalysis).mockReturnValue({
            status: 'done',
            plain: null,
            result: {
                overallSentiment: 'bearish',
                overallConclusionKo: '약세 전망입니다',
                categoryAssessments: [],
                riskFactorsKo: ['원자재 가격 상승', '경쟁 심화'],
            },
            trigger: vi.fn(),
        });

        render(<FundamentalAiSummary symbol="AAPL" />);

        expect(screen.getByText('원자재 가격 상승')).toBeInTheDocument();
        expect(screen.getByText('경쟁 심화')).toBeInTheDocument();
    });

    it('does not render the risk factors section when riskFactorsKo is empty', () => {
        vi.mocked(useFundamentalAnalysis).mockReturnValue({
            status: 'done',
            plain: null,
            result: {
                overallSentiment: 'neutral',
                overallConclusionKo: '중립적인 전망입니다',
                categoryAssessments: [],
                riskFactorsKo: [],
            },
            trigger: vi.fn(),
        });

        render(<FundamentalAiSummary symbol="AAPL" />);

        expect(screen.queryByText('원자재 가격 상승')).not.toBeInTheDocument();
    });

    describe('👍/👎 평가 버튼', () => {
        const DONE_RESULT: FundamentalAnalysisResponse = {
            overallSentiment: 'bullish',
            overallConclusionKo: '강세 전망입니다',
            categoryAssessments: [],
            riskFactorsKo: [],
        };
        const feedbackUp = () =>
            screen.queryByRole('button', {
                name: koMessage('features.ai-feedback.AiFeedbackButtons.up'),
            });

        it('끝난 결과 아래에만 붙는다', () => {
            vi.mocked(useFundamentalAnalysis).mockReturnValue({
                status: 'done',
                plain: null,
                result: DONE_RESULT,
                trigger: vi.fn(),
            });

            render(<FundamentalAiSummary symbol="AAPL" />);

            expect(feedbackUp()).toBeInTheDocument();
        });

        it.each([
            ['loading', { status: 'loading', trigger: vi.fn() }],
            [
                'awaiting_interaction',
                { status: 'awaiting_interaction', trigger: vi.fn() },
            ],
            [
                'error',
                {
                    status: 'error',
                    error: new Error('x'),
                    retry: vi.fn(),
                    trigger: vi.fn(),
                },
            ],
        ] as const)('%s 상태에는 붙지 않는다', (_status, state) => {
            vi.mocked(useFundamentalAnalysis).mockReturnValue(state as never);

            render(<FundamentalAiSummary symbol="AAPL" />);

            expect(feedbackUp()).not.toBeInTheDocument();
        });

        it('UI를 숨기면(hideView) 붙지 않는다', () => {
            vi.mocked(useFundamentalAnalysis).mockReturnValue({
                status: 'done',
                plain: null,
                result: DONE_RESULT,
                trigger: vi.fn(),
            });

            render(<FundamentalAiSummary symbol="AAPL" hideView />);

            expect(feedbackUp()).not.toBeInTheDocument();
        });
    });
});
