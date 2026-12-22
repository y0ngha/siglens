import { fireEvent, render, screen } from '@testing-library/react';
import type { NewsAnalysisResponse } from '@y0ngha/siglens-core';
import {
    ShareableAnalysisProvider,
    useShareable,
} from '@/features/share/model/ShareableAnalysisContext';
import { koMessage } from '@/shared/test-utils/koMessage';
import { NewsAiSummary } from '@/widgets/news/NewsAiSummary';

const ensureNewsCardsAnalyzedActionSpy = vi.hoisted(() =>
    vi.fn().mockResolvedValue(undefined)
);
const mockWaitResult = vi.fn();
const mockAnalysisResult = vi.fn();

const { mockUseAiAutoRunAllowed } = vi.hoisted(() => ({
    mockUseAiAutoRunAllowed: vi.fn(() => ({ allowed: true, grant: vi.fn() })),
}));
vi.mock('@/features/symbol-model/hooks/useAiAutoRunAllowed', () => ({
    useAiAutoRunAllowed: mockUseAiAutoRunAllowed,
}));
vi.mock(
    '@/entities/news-article/actions/ensureNewsCardsAnalyzedAction',
    () => ({
        ensureNewsCardsAnalyzedAction: ensureNewsCardsAnalyzedActionSpy,
    })
);

vi.mock('@/entities/news-article/hooks/useWaitForNewsCards', () => ({
    useWaitForNewsCards: () => mockWaitResult(),
}));

vi.mock('@/widgets/news/hooks/useNewsAnalysis', () => ({
    useNewsAnalysis: () => mockAnalysisResult(),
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

vi.mock('@/shared/lib/cn', () => ({
    cn: (...args: unknown[]) => args.filter(Boolean).join(' '),
}));

// 상수는 이제 표시 문자열이 아니라 `shared.lib.newsPeriod` 키다.
vi.mock('@/shared/lib/news/periodLabels', () => ({
    NEWS_ANALYSIS_PERIOD_KEY: 'last30Days',
}));

const RESULT: NewsAnalysisResponse = {
    overallSentiment: 'bullish' as const,
    currentDriverKo: 'Strong earnings',
    keyEventsKo: ['Earnings beat'],
    upcomingEventsKo: ['Fed meeting'],
};

describe('NewsAiSummary', () => {
    afterEach(() => {
        mockWaitResult.mockReset();
        mockAnalysisResult.mockReset();
    });

    /**
     * 스냅샷 프로즈가 보이는 동안에도 위젯은 마운트된 채 `hideView`로 UI만 끈다.
     * 언마운트하면 `useRegisterShareable`이 돌지 않아 헤더 공유 버튼이 이 탭의
     * 분석 결과를 등록받지 못한다 (review round 2 fix — 이전 XOR 마운트 버전은
     * 이 테스트가 실패했다).
     */
    describe('hideView', () => {
        it('UI를 렌더하지 않는다', () => {
            mockWaitResult.mockReturnValue({ isReady: true, pollError: null });
            mockAnalysisResult.mockReturnValue({
                status: 'done',
                result: RESULT,
                trigger: vi.fn(),
            });

            const { container } = render(
                <NewsAiSummary
                    symbol="AAPL"
                    companyName="Apple"
                    hasEnrichedNews
                    hideView
                />
            );

            expect(container).toBeEmptyDOMElement();
        });

        it('UI를 숨겨도 공유 데이터 등록은 계속된다', () => {
            mockWaitResult.mockReturnValue({ isReady: true, pollError: null });
            mockAnalysisResult.mockReturnValue({
                status: 'done',
                result: RESULT,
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
                    <NewsAiSummary
                        symbol="AAPL"
                        companyName="Apple"
                        hasEnrichedNews
                        hideView
                    />
                    <Probe />
                </ShareableAnalysisProvider>
            );

            expect(screen.getByTestId('probe').textContent).toBe('news');
        });

        /** pollError는 hideView와 무관하게 에러 바운더리로 전파돼야 한다. */
        it('hideView여도 pollError는 전파한다', () => {
            mockWaitResult.mockReturnValue({
                isReady: false,
                pollError: new Error('poll failed'),
            });
            mockAnalysisResult.mockReturnValue({
                status: 'loading',
                trigger: vi.fn(),
            });

            expect(() =>
                render(
                    <NewsAiSummary
                        symbol="AAPL"
                        companyName="Apple"
                        hasEnrichedNews
                        hideView
                    />
                )
            ).toThrow('poll failed');
        });
    });

    it('renders fetching phase while waiting for cards', () => {
        mockWaitResult.mockReturnValue({
            isReady: false,
            pollError: null,
        });
        mockAnalysisResult.mockReturnValue({
            status: 'loading',
            trigger: vi.fn(),
        });

        render(
            <NewsAiSummary
                symbol="AAPL"
                companyName="Apple"
                hasEnrichedNews={false}
            />
        );
        expect(
            screen.getByText(/뉴스 데이터를 수집하고 있어요/)
        ).toBeInTheDocument();
    });

    it('게이트가 닫혀 카드 보강이 미뤄진 동안에는 수집 스피너 대신 "AI 분석 시작"을 보여 준다', () => {
        const grant = vi.fn();
        mockUseAiAutoRunAllowed.mockReturnValue({ allowed: false, grant });
        mockWaitResult.mockReturnValue({
            isReady: false,
            pollError: null,
        });
        mockAnalysisResult.mockReturnValue({
            status: 'loading',
            trigger: vi.fn(),
        });

        render(
            <NewsAiSummary
                symbol="PCLOF"
                companyName="Pacific"
                hasEnrichedNews={false}
            />
        );

        expect(
            screen.queryByText(/뉴스 데이터를 수집하고 있어요/)
        ).not.toBeInTheDocument();
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
            })
        );
        expect(grant).toHaveBeenCalledTimes(1);
        mockUseAiAutoRunAllowed.mockReturnValue({
            allowed: true,
            grant: vi.fn(),
        });
    });

    it('renders analyzing phase when cards ready but analysis loading', () => {
        mockWaitResult.mockReturnValue({
            isReady: true,
            pollError: null,
        });
        mockAnalysisResult.mockReturnValue({
            status: 'loading',
            trigger: vi.fn(),
        });

        render(
            <NewsAiSummary
                symbol="AAPL"
                companyName="Apple"
                hasEnrichedNews={true}
            />
        );
        expect(screen.getByText(/AI 종합 분석 중이에요/)).toBeInTheDocument();
    });

    it('renders result view when analysis is done', () => {
        mockWaitResult.mockReturnValue({
            isReady: true,
            pollError: null,
        });
        mockAnalysisResult.mockReturnValue({
            status: 'done',
            result: RESULT,
            trigger: vi.fn(),
        });

        render(
            <NewsAiSummary
                symbol="AAPL"
                companyName="Apple"
                hasEnrichedNews={true}
            />
        );
        // 결론 문장은 펼쳐져 있고 사건 목록은 접기 안에 있다.
        const [lead] = screen.getAllByText('Strong earnings');
        expect(lead?.closest('details')).toBeNull();
        expect(screen.getByText('Earnings beat').closest('details')).not.toBe(
            null
        );
        expect(screen.getByText('Fed meeting')).toBeInTheDocument();
    });

    it('쉬운 말 글이 있으면 결론 문장을 그 첫 문장에서 뽑는다', () => {
        mockWaitResult.mockReturnValue({
            isReady: true,
            pollError: null,
        });
        mockAnalysisResult.mockReturnValue({
            status: 'done',
            result: RESULT,
            plain: '실적이 좋아 기대가 커졌어요. 다음 발표도 봐요.',
            trigger: vi.fn(),
        });

        render(
            <NewsAiSummary
                symbol="AAPL"
                companyName="Apple"
                hasEnrichedNews={true}
            />
        );

        expect(
            screen.getByText('실적이 좋아 기대가 커졌어요.').closest('details')
        ).toBeNull();
        // 기본 보기가 쉬운 말이라 전문가 원문은 어디에도 나오지 않는다.
        expect(screen.queryByText('Strong earnings')).toBeNull();
    });

    it('renders error state with retry', () => {
        mockWaitResult.mockReturnValue({
            isReady: true,
            pollError: null,
        });
        mockAnalysisResult.mockReturnValue({
            status: 'error',
            error: new Error('Analysis failed'),
            retry: vi.fn(),
            trigger: vi.fn(),
        });

        render(
            <NewsAiSummary
                symbol="AAPL"
                companyName="Apple"
                hasEnrichedNews={true}
            />
        );
        expect(screen.getByText('Analysis failed')).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: /다시 시도/ })
        ).toBeInTheDocument();
    });

    it('throws pollError for error boundary to catch', () => {
        mockWaitResult.mockReturnValue({
            isReady: false,
            pollError: new Error('Poll failure'),
        });
        mockAnalysisResult.mockReturnValue({
            status: 'loading',
            trigger: vi.fn(),
        });

        expect(() =>
            render(
                <NewsAiSummary
                    symbol="AAPL"
                    companyName="Apple"
                    hasEnrichedNews={false}
                />
            )
        ).toThrow('Poll failure');
    });
});

describe('NewsAiSummary mount trigger', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockWaitResult.mockReturnValue({ isReady: false, pollError: null });
        mockAnalysisResult.mockReturnValue({
            status: 'loading',
            trigger: vi.fn(),
        });
    });

    it('마운트 시 ensureNewsCardsAnalyzedAction을 symbol로 1회 호출한다', () => {
        render(
            <NewsAiSummary
                symbol="AAPL"
                companyName="Apple"
                hasEnrichedNews={false}
            />
        );
        expect(ensureNewsCardsAnalyzedActionSpy).toHaveBeenCalledWith('AAPL');
        expect(ensureNewsCardsAnalyzedActionSpy).toHaveBeenCalledTimes(1);
    });
});
