/**
 * OverallContent done branch만 검증하는 테스트. hook은 mock 처리해
 * 다양한 state shape를 강제로 주입하고, 4축 layout(특히 OptionsSummary 위치,
 * IntegratedConclusion rename, ReanalyzeButton 노출 + amber 강조 조건)을 확인한다.
 */

/**
 * vi.mock은 vitest가 import 위로 hoist하지만, 가독성을 위해 소스 코드에서도 모든 import보다 위에 둔다.
 *
 * 대부분의 describe는 useOverallAnalysis를 mock해 임의 state shape를 주입하지만,
 * 'OverallContent SSR seed' describe는 mockImplementation으로 실제 훅을 복원해
 * initialAnalysis prop → done 서사로 흐르는 전체 경로를 검증한다(아래 참고).
 */
const { mockUseAiAutoRunAllowed } = vi.hoisted(() => ({
    mockUseAiAutoRunAllowed: vi.fn(() => ({ allowed: true, grant: vi.fn() })),
}));
vi.mock('@/features/symbol-model/hooks/useAiAutoRunAllowed', () => ({
    useAiAutoRunAllowed: mockUseAiAutoRunAllowed,
}));
vi.mock('@/widgets/overall/hooks/useOverallAnalysis', async importOriginal => {
    const actual =
        await importOriginal<
            typeof import('@/widgets/overall/hooks/useOverallAnalysis')
        >();
    return {
        ...actual,
        useOverallAnalysis: vi.fn(),
    };
});
// 공유 등록 인자를 관찰하기 위한 통과형 spy — 실제 구현은 그대로 돈다.
vi.mock(
    '@/features/share/model/ShareableAnalysisContext',
    async importOriginal => {
        const actual =
            await importOriginal<
                typeof import('@/features/share/model/ShareableAnalysisContext')
            >();
        return {
            ...actual,
            useRegisterShareable: vi.fn(actual.useRegisterShareable),
        };
    }
);
vi.mock('@/features/symbol-model/hooks/useDefaultModelId', () => ({
    useDefaultModelId: vi.fn(() => 'gemini-3.5-flash-lite'),
}));
vi.mock('@/features/symbol-model/hooks/useDefaultReasoning', () => ({
    useDefaultReasoning: vi.fn(() => false),
}));
vi.mock('@/features/symbol-model/hooks/useAnalysisSettingsHydrated', () => ({
    useAnalysisSettingsHydrated: vi.fn(() => true),
}));
vi.mock('@/features/symbol-model/model/SymbolModelContext', () => ({
    useSymbolModel: vi.fn(() => ({ tier: 'member', isTierHydrated: true })),
}));
// /news와 동일 게이트 적용 — 두 훅을 단순화해 효과만 검증한다.
// useNewsAnalysisTrigger는 fire-and-forget mount effect이므로 no-op.
// useWaitForNewsCards는 prop으로 받은 initialReady를 그대로 isReady로 노출한다.
// production이 import하는 정의 파일(@/widgets/news/hooks/*)을 mock한다.
vi.mock(
    '@/entities/news-article/hooks/useNewsAnalysisTrigger',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/news-article/hooks/useNewsAnalysisTrigger')
        >()),
        useNewsAnalysisTrigger: vi.fn(),
    })
);
vi.mock(
    '@/entities/news-article/hooks/useWaitForNewsCards',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/news-article/hooks/useWaitForNewsCards')
        >()),
        useWaitForNewsCards: vi.fn(
            (_symbol: string, initiallyReady: boolean) => ({
                isReady: initiallyReady,
                hasEnded: false,
                pollError: null,
            })
        ),
    })
);
// react-markdown은 ESM-only라 Jest 환경에서 직접 로드하면 실패한다. 본 테스트는
// markdown rendering이 아니라 OverallContent의 layout과 trigger 동작을 검증하므로
// MarkdownText를 단순 wrapper로 대체한다.
vi.mock('@/shared/ui/MarkdownText', () => ({
    MarkdownText: ({ children }: { children: ReactNode }) => (
        <div>{children}</div>
    ),
}));
// Server Action 묶음 — SSR seed describe가 실제 useOverallAnalysis를 사용할 때
// 훅이 import하는 server-only 체인을 끊기 위해 mock한다. seed(done) 경로에서는
// submitOverallAnalysisAction이 호출되지 않음을 검증한다.
// 마운트 엿보기(GET 라우트). 기본은 미스 — 실제 네트워크로 새지 않게 막는다.
vi.mock('@/widgets/overall/utils/fetchOverallPeek', () => ({
    fetchOverallPeek: vi.fn(() => Promise.resolve(null)),
}));
vi.mock('@/entities/analysis/actions/runOverallAnalysisAction', () => ({
    runOverallAnalysisAction: vi.fn(),
}));
vi.mock('@/entities/news-article/actions/submitNewsAnalysisAction', () => ({
    submitNewsAnalysisAction: vi.fn(),
}));
vi.mock('@/entities/options-chain/actions/optionsActions', () => ({
    submitOptionsAnalysisAction: vi.fn(),
}));
vi.mock('@/entities/feedback/actions/submitAiFeedbackAction', () => ({
    submitAiFeedbackAction: vi.fn(),
}));
vi.mock('@/entities/feedback/actions/updateAiFeedbackAction', () => ({
    updateAiFeedbackAction: vi.fn(),
}));
vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn() }),
    usePathname: () => '/AAPL/overall',
}));

import { act, render, screen, fireEvent, within } from '@testing-library/react';
import type { OverallAnalysisResponse } from '@y0ngha/siglens-core';
import type { ReactNode } from 'react';
import type { MockedFunction } from 'vitest';
import { createQueryClientWrapper } from '@/__tests__/utils/createQueryClientWrapper';
import { runOverallAnalysisAction } from '@/entities/analysis/actions/runOverallAnalysisAction';
import { useNewsAnalysisTrigger } from '@/entities/news-article/hooks/useNewsAnalysisTrigger';
import { useWaitForNewsCards } from '@/entities/news-article/hooks/useWaitForNewsCards';
import { useRegisterShareable } from '@/features/share/model/ShareableAnalysisContext';
import { DEFAULT_TIMEFRAME } from '@/shared/config/market';
import { koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import {
    useOverallAnalysis,
    type UseOverallAnalysisReturn,
} from '@/widgets/overall/hooks/useOverallAnalysis';
import { OverallContent } from '@/widgets/overall/OverallContent';
import type { OverallAnalysisNotice } from '@/widgets/overall/types';
import {
    clearOverallAnalysisRequest,
    requestOverallAnalysis,
} from '@/widgets/overall/utils/overallAnalysisRequest';

/**
 * `OverallContent`는 `tf`를 `useUrlSearchParam`(window.location)으로 읽는다 —
 * 테스트별 쿼리는 실제 주소로 세팅한다.
 */
/** 결과 없이 끝난 일반 실패 — 다시 시도를 권한다. */
const FAILED = { kind: 'failed' } as const;

function setSearch(search: string): void {
    window.history.replaceState(
        null,
        '',
        search === '' ? '/AAPL/overall' : `/AAPL/overall?${search}`
    );
}

const mockUseOverallAnalysis = useOverallAnalysis as MockedFunction<
    typeof useOverallAnalysis
>;
const mockSubmit = runOverallAnalysisAction as MockedFunction<
    typeof runOverallAnalysisAction
>;

function makeDoneResult(
    overrides: Partial<OverallAnalysisResponse> = {}
): OverallAnalysisResponse {
    return {
        headlineKo: '헤드라인',
        technicalBulletsKo: ['기술적 신호'],
        fundamentalBulletsKo: ['펀더멘털 신호'],
        newsBulletsKo: ['뉴스 신호'],
        optionsBulletsKo: ['감마 상승'],
        financialsBulletsKo: [],
        integratedConclusionKo: '통합 결론 텍스트',
        scenarios: [],
        riskFactorsKo: [],
        ...overrides,
    };
}

function mockDoneState(
    result: OverallAnalysisResponse,
    overrides: Partial<UseOverallAnalysisReturn> & {
        reanalyzing?: boolean;
        notice?: OverallAnalysisNotice | null;
    } = {}
) {
    const { reanalyzing = false, notice = null, ...hookOverrides } = overrides;
    mockUseOverallAnalysis.mockReturnValue({
        state: { status: 'done', plain: null, result, reanalyzing, notice },
        trigger: vi.fn(),
        reanalyze: vi.fn(),
        ...hookOverrides,
    });
}

describe('OverallContent tf 쿼리 파라미터 처리 (§18 분기)', () => {
    beforeEach(() => {
        mockUseOverallAnalysis.mockReset();
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'idle' },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        setSearch('');
    });

    afterEach(() => {
        setSearch('');
    });

    it('유효한 tf가 있으면 그 timeframe으로 useOverallAnalysis를 호출한다 (참 분기)', () => {
        setSearch('tf=1Hour');
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(mockUseOverallAnalysis).toHaveBeenCalledWith(
            'AAPL',
            'Apple Inc.',
            '1Hour',
            'gemini-3.5-flash-lite',
            undefined,
            false,
            true,
            true,
            'member'
        );
    });

    it('유효하지 않은 tf는 DEFAULT_TIMEFRAME(1Day)으로 폴백한다 (거짓 분기)', () => {
        setSearch('tf=not-a-timeframe');
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(mockUseOverallAnalysis).toHaveBeenCalledWith(
            'AAPL',
            'Apple Inc.',
            DEFAULT_TIMEFRAME,
            'gemini-3.5-flash-lite',
            undefined,
            false,
            true,
            true,
            'member'
        );
    });
});

describe('OverallContent 공유 등록의 분석 기준 시각', () => {
    const ANALYZED_AT = '2026-11-26T03:21:09.000Z';

    function lastRegistration() {
        const calls = vi.mocked(useRegisterShareable).mock.calls;
        return calls[calls.length - 1][0];
    }

    beforeEach(() => {
        mockUseOverallAnalysis.mockReset();
        vi.mocked(useRegisterShareable).mockClear();
        setSearch('');
    });

    it('결과에 analyzedAt이 있으면 공유 context에 그대로 싣는다', () => {
        mockDoneState(makeDoneResult({ analyzedAt: ANALYZED_AT }));
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple"
                marketProfile="us-equity"
                hasEnrichedNews={true}
                hasOptions={true}
            />
        );

        expect(lastRegistration().context.analyzedAt).toBe(ANALYZED_AT);
    });

    it('옛 캐시 항목처럼 analyzedAt이 없으면 undefined로 둔다(resolveAsOf가 createdAt으로 대체)', () => {
        mockDoneState(makeDoneResult());
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple"
                marketProfile="us-equity"
                hasEnrichedNews={true}
                hasOptions={true}
            />
        );

        expect(lastRegistration().context.analyzedAt).toBeUndefined();
    });

    it('저장된 분석을 찾는 중(checking)에는 공유가 생성을 시작하지 못하게 진행 중(pending)으로 등록한다', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'checking' },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple"
                marketProfile="us-equity"
                hasEnrichedNews={true}
                hasOptions={true}
            />
        );

        expect(lastRegistration().status).toBe('pending');
    });

    it('결과가 없는 상태(idle)에서는 undefined다', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'idle' },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple"
                marketProfile="us-equity"
                hasEnrichedNews={true}
                hasOptions={true}
            />
        );

        expect(lastRegistration().context.analyzedAt).toBeUndefined();
    });
});

describe('OverallContent non-done branches', () => {
    beforeEach(() => {
        mockUseOverallAnalysis.mockReset();
    });

    it('renders trigger CTA in idle state', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'idle' },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(
            screen.getByRole('button', {
                name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
            })
        ).toBeInTheDocument();
    });

    it('renders submitting loading state', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'submitting' },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(
            screen.getByText('종합 분석을 만들고 있어요. 1분쯤 걸려요.')
        ).toBeInTheDocument();
    });

    it('renders error state with default message', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: {
                status: 'error',
                error: '분석하는 중에 문제가 생겼어요.',
                reason: FAILED,
            },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(
            screen.getByText(/분석하는 중에 문제가 생겼어요/)
        ).toBeInTheDocument();
    });

    it('renders error state with custom error message', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'error', error: '커스텀 에러', reason: FAILED },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(screen.getByText(/커스텀 에러/)).toBeInTheDocument();
    });

    it('renders error state with axis info', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: {
                status: 'error',
                error: '분석 오류',
                axis: 'technical',
                reason: FAILED,
            },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(screen.getByText(/차트 분석 실패/)).toBeInTheDocument();
        expect(screen.queryByText(/technical/)).not.toBeInTheDocument();
    });

    /**
     * 축 실패 접미사와 축 이름은 카탈로그를 거쳐야 한다.
     *
     * ko 정규식만 단언하면 **하드코딩 한국어 리터럴도 똑같이 만족**한다.
     * 비-기본 로케일로 렌더해야 반증이 된다. 축 이름은 내부 id(`technical`)가
     * 아니라 탭바와 같은 로케일 라벨이어야 한다.
     */
    it.each([
        ['en', 'Chart'],
        ['ja', 'チャート'],
        ['zh', '图表'],
    ] as const)(
        '%s: 축 실패 접미사에 번역된 축 이름이 들어가고 한글이 없다',
        (locale, axisLabel) => {
            mockUseOverallAnalysis.mockReturnValue({
                state: {
                    status: 'error',
                    error: 'boom',
                    axis: 'technical',
                    reason: FAILED,
                },
                trigger: vi.fn(),
                reanalyze: vi.fn(),
            });
            const { container } = renderWithIntl(
                <OverallContent
                    instrumentKind="stock"
                    symbol="AAPL"
                    companyName="Apple Inc."
                    hasEnrichedNews={true}
                    hasOptions={true}
                    marketProfile="us-equity"
                />,
                { locale }
            );

            const alert = container.querySelector('[role="alert"]');

            expect(alert?.textContent ?? '').toContain(axisLabel);
            expect(alert?.textContent ?? '').not.toContain('technical');
            expect(alert?.textContent ?? '').not.toMatch(/[가-힣]/);
        }
    );

    it.each([
        ['technical', '차트'],
        ['fundamental', '펀더멘털'],
        ['news', '뉴스'],
        ['options', '옵션'],
    ] as const)('axis=%s 는 "%s 분석 실패"로 보인다', (axis, label) => {
        mockUseOverallAnalysis.mockReturnValue({
            state: {
                status: 'error',
                error: '분석 오류',
                axis,
                reason: FAILED,
            },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(
            screen.getByText(`분석 오류 (${label} 분석 실패)`)
        ).toBeInTheDocument();
    });

    it('renders retry button in error state that calls trigger', () => {
        const trigger = vi.fn();
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'error', error: '오류', reason: FAILED },
            trigger,
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        fireEvent.click(screen.getByText('다시 시도'));
        expect(trigger).toHaveBeenCalled();
    });
});

describe('OverallContent done branch', () => {
    beforeEach(() => {
        mockUseOverallAnalysis.mockReset();
    });

    it('TechnicalSummary와 FundamentalSummary 사이에 OptionsSummary를 렌더한다', () => {
        mockDoneState(makeDoneResult());
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        // 헤딩 텍스트 순서를 DOM 순서로 비교
        const headings = screen
            .getAllByRole('heading')
            .map(h => h.textContent ?? '');
        const techIdx = headings.findIndex(t => t.includes('기술'));
        const optsIdx = headings.findIndex(t => t.includes('옵션 시장'));
        const fundIdx = headings.findIndex(t => t.includes('펀더멘털'));
        expect(techIdx).toBeGreaterThanOrEqual(0);
        expect(optsIdx).toBeGreaterThan(techIdx);
        expect(fundIdx).toBeGreaterThan(optsIdx);
    });

    // 옵션이 있는 종목에서 AI가 옵션 bullet만 비운 경우 — 예전 빈 상태는 "옵션이
    // 상장되어 있지 않다"고 사실과 반대로 단정했다(2026-09-17 운영 `/AAPL/overall`).
    it('options bullets가 비면 옵션 섹션을 렌더하지 않는다', () => {
        mockDoneState(makeDoneResult({ optionsBulletsKo: [] }));
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(
            screen.queryByRole('heading', { name: /옵션 시장/ })
        ).not.toBeInTheDocument();
        expect(
            screen.queryByText(/옵션이 상장되어 있지 않거나/)
        ).not.toBeInTheDocument();
    });

    it('IntegratedConclusion("통합 결론") 헤딩을 렌더한다 (3축 종합 결론 X)', () => {
        mockDoneState(makeDoneResult());
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(
            screen.getByRole('heading', { name: /통합 결론/ })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('heading', { name: /3축 종합 결론/ })
        ).not.toBeInTheDocument();
    });

    it('ReanalyzeButton(재분석)이 done 상태에서 노출된다', () => {
        mockDoneState(makeDoneResult());
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(
            screen.getByRole('button', { name: /다시 분석하기/ })
        ).toBeInTheDocument();
    });

    it('options bullets가 있고 OI가 stale이면 ReanalyzeButton을 ui-warning으로 강조한다', () => {
        mockDoneState(
            makeDoneResult({
                optionsBulletsKo: ['감마 상승'],
                optionsOiStale: true,
            })
        );
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        const btn = screen.getByRole('button', { name: /다시 분석하기/ });
        expect(btn.className).toMatch(/ui-warning/);
    });

    it('options bullets가 비어 있으면 stale이어도 ReanalyzeButton을 강조하지 않는다', () => {
        mockDoneState(
            makeDoneResult({
                optionsBulletsKo: [],
                optionsOiStale: true,
            })
        );
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        const btn = screen.getByRole('button', { name: /다시 분석하기/ });
        expect(btn.className).not.toMatch(/ui-warning/);
    });

    it('ReanalyzeButton 클릭 시 reanalyze를 호출하고 trigger는 호출하지 않는다', () => {
        const trigger = vi.fn();
        const reanalyze = vi.fn();
        mockDoneState(makeDoneResult(), { trigger, reanalyze });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        fireEvent.click(screen.getByRole('button', { name: /다시 분석하기/ }));
        expect(reanalyze).toHaveBeenCalledTimes(1);
        expect(trigger).not.toHaveBeenCalled();
    });

    it('재분석이 진행 중이면 결과를 그대로 두고 버튼이 진행 중임을 알린다', () => {
        const reanalyze = vi.fn();
        mockDoneState(makeDoneResult(), { reanalyze, reanalyzing: true });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );

        const btn = screen.getByRole('button', {
            name: koMessage('widgets.overall.ReanalyzeButton.pending'),
        });
        expect(btn).toHaveAttribute('aria-disabled', 'true');
        expect(
            within(screen.getByRole('region', { name: '통합 결론' })).getByText(
                '통합 결론 텍스트'
            )
        ).toBeInTheDocument();
        fireEvent.click(btn);
        expect(reanalyze).not.toHaveBeenCalled();
    });

    describe('👍/👎 평가 버튼', () => {
        const renderOverall = () =>
            render(
                <OverallContent
                    instrumentKind="stock"
                    symbol="AAPL"
                    companyName="Apple Inc."
                    hasEnrichedNews={true}
                    hasOptions={true}
                    marketProfile="us-equity"
                />
            );
        const feedbackUp = () =>
            screen.queryByRole('button', {
                name: koMessage('features.ai-feedback.AiFeedbackButtons.up'),
            });

        it('끝난 결과 아래에 붙는다', () => {
            mockDoneState(makeDoneResult());
            renderOverall();

            expect(feedbackUp()).toBeInTheDocument();
        });

        it('재분석 중에는 곧 바뀔 옛 결과라 붙이지 않는다', () => {
            mockDoneState(makeDoneResult(), { reanalyzing: true });
            renderOverall();

            expect(feedbackUp()).not.toBeInTheDocument();
        });

        it('분석 전(idle)에는 붙지 않는다', () => {
            mockUseOverallAnalysis.mockReturnValue({
                state: { status: 'idle' },
                trigger: vi.fn(),
                reanalyze: vi.fn(),
            });
            renderOverall();

            expect(feedbackUp()).not.toBeInTheDocument();
        });
    });

    it('쿨다운 안내를 결과 아래에 status로 노출한다', () => {
        mockDoneState(makeDoneResult(), {
            notice: { kind: 'cooldown', message: '2분 뒤에 다시 시도하세요.' },
        });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );

        expect(screen.getByRole('status')).toHaveTextContent(
            '2분 뒤에 다시 시도하세요.'
        );
        expect(
            within(screen.getByRole('region', { name: '통합 결론' })).getByText(
                '통합 결론 텍스트'
            )
        ).toBeInTheDocument();
    });

    it('재분석 실패 안내는 alert로 노출하고 결과를 지킨다', () => {
        mockDoneState(makeDoneResult(), {
            notice: { kind: 'failed', message: '분석에 실패했어요.' },
        });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );

        expect(screen.getByRole('alert')).toHaveTextContent(
            '분석에 실패했어요.'
        );
        expect(
            within(screen.getByRole('region', { name: '통합 결론' })).getByText(
                '통합 결론 텍스트'
            )
        ).toBeInTheDocument();
    });

    it('안내가 없으면 status·alert 영역을 렌더하지 않는다', () => {
        mockDoneState(makeDoneResult());
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );

        expect(screen.queryByRole('status')).not.toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('옵션 탭이 없는 종목(hasOptions=false)은 stale 옵션 데이터가 있어도 재분석 버튼을 강조하지 않는다', () => {
        mockDoneState(
            makeDoneResult({
                optionsBulletsKo: ['감마 상승'],
                optionsOiStale: true,
            })
        );
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={false}
                marketProfile="us-equity"
            />
        );

        expect(
            screen.queryByRole('heading', { name: /옵션 시장/ })
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: /다시 분석하기/ }).className
        ).not.toMatch(/ui-warning/);
    });

    it('financialsBulletsKo가 있으면 재무 분석 섹션을 렌더한다', () => {
        mockDoneState(
            makeDoneResult({
                financialsBulletsKo: ['매출 성장 10%', '부채비율 개선'],
            })
        );
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(
            screen.getByRole('heading', { name: /재무 분석/ })
        ).toBeInTheDocument();
        expect(screen.getByText('매출 성장 10%')).toBeInTheDocument();
        expect(screen.getByText('부채비율 개선')).toBeInTheDocument();
    });

    it('financialsBulletsKo가 비어 있으면 재무 분석 섹션을 렌더하지 않는다', () => {
        mockDoneState(makeDoneResult({ financialsBulletsKo: [] }));
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(
            screen.queryByRole('heading', { name: /재무 분석/ })
        ).not.toBeInTheDocument();
    });
});

describe('OverallContent 펀드', () => {
    it('쉬운 글의 기업 주제를 탭 줄처럼 "펀드"라고 부른다', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: {
                status: 'done',
                plain: '종가는 342.01달러입니다.\n\n총자산이익률은 33.01%입니다.',
                result: makeDoneResult({
                    technicalBulletsKo: ['종가 342.01달러예요.'],
                    fundamentalBulletsKo: [],
                    financialsBulletsKo: ['총자산이익률 33.01%예요.'],
                }),
                reanalyzing: false,
                notice: null,
            },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="etf"
                symbol="SPY"
                companyName="SPDR S&P 500 ETF Trust"
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(
            screen.getByRole('heading', {
                name: koMessage('shared.symbolTab.fundGroup'),
            })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('heading', {
                name: koMessage('shared.symbolTab.company'),
            })
        ).not.toBeInTheDocument();
    });
});

/**
 * OverallContent SSR seed 테스트. 위 describe들과 달리 useOverallAnalysis를
 * mock하지 않고 (mockImplementation으로 실제 훅을 복원해) initialAnalysis prop이
 * seed(done 상태)로 흐르는 전체 경로를 검증한다. Server Action은 모듈 상단에서
 * mock해 네트워크/server-only 의존을 차단한다.
 */
const SEED_RESULT: OverallAnalysisResponse = {
    headlineKo: 'AAPL 시드 헤드라인',
    technicalBulletsKo: ['기술적 신호'],
    fundamentalBulletsKo: ['펀더멘털 신호'],
    newsBulletsKo: ['뉴스 신호'],
    optionsBulletsKo: ['옵션 신호'],
    financialsBulletsKo: [],
    integratedConclusionKo: '통합 결론',
    scenarios: [],
    riskFactorsKo: [],
};

describe('OverallContent SSR seed', () => {
    beforeEach(async () => {
        mockSubmit.mockReset();
        // 실제 훅을 복원해 initialAnalysis → query.initialData → done 경로를 그대로 탄다.
        const actual = await vi.importActual<
            typeof import('@/widgets/overall/hooks/useOverallAnalysis')
        >('@/widgets/overall/hooks/useOverallAnalysis');
        mockUseOverallAnalysis.mockImplementation(actual.useOverallAnalysis);
    });

    afterEach(() => {
        // 다른 describe는 mockReturnValue로 state를 강제 주입하므로 실제 구현 복원이
        // 누수되지 않도록 reset한다.
        mockUseOverallAnalysis.mockReset();
    });

    it('initialAnalysis가 주어지면 done 서사(headline)를 저장된 쉬운 글과 함께 즉시 렌더하고 생성을 트리거하지 않는다', () => {
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                initialAnalysis={{
                    data: SEED_RESULT,
                    plain: '저장된 쉬운 글이에요.',
                }}
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />,
            { wrapper: createQueryClientWrapper().wrapper }
        );

        expect(screen.getByText('AAPL 시드 헤드라인')).toBeInTheDocument();
        expect(screen.getByText('저장된 쉬운 글이에요.')).toBeInTheDocument();
        expect(mockSubmit).not.toHaveBeenCalled();
    });

    it('initialAnalysis가 없으면 받기 버튼 대신 저장된 분석부터 찾는다(checking)', () => {
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />,
            {
                wrapper: createQueryClientWrapper().wrapper,
            }
        );

        expect(
            screen.getByText(koMessage('widgets.overall.loading.checking'))
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('button', {
                name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
            })
        ).not.toBeInTheDocument();
    });
});

/**
 * /news와 동일한 순차 게이트(useNewsAnalysisTrigger + useWaitForNewsCards) 검증.
 *
 * 의도: 사용자가 /overall 첫 방문 시 새 뉴스가 fetch+개별 분석 진행 중에 종합 분석을
 * trigger하면 새 뉴스가 누락된 부분 결과로 종합 분석이 진행된다. /news는 이 race를
 * 막기 위해 enabled gate로 개별 완료를 기다리는데, /overall도 동일 패턴이 적용됐는지
 * 보장한다.
 *
 * - 마운트 시 useNewsAnalysisTrigger가 호출돼 백그라운드 fetch 시작
 * - useWaitForNewsCards(initially=false) 폴링 동안 CTA 버튼 disabled
 * - hasEnrichedNews=true(SSR이 1개라도 enriched로 본 경우) → 즉시 활성
 * - polling 중 pollError 발생 → error boundary로 전파(throw)
 */
describe('OverallContent — /news와 동일 순차 게이트 (useNewsAnalysisTrigger + useWaitForNewsCards)', () => {
    beforeEach(async () => {
        mockUseOverallAnalysis.mockReset();
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'idle' },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        (
            useNewsAnalysisTrigger as MockedFunction<
                typeof useNewsAnalysisTrigger
            >
        ).mockClear();
        // 기본 동작: prop으로 들어온 initialReady를 그대로 isReady로 반환
        (
            useWaitForNewsCards as MockedFunction<typeof useWaitForNewsCards>
        ).mockImplementation((_symbol: string, initiallyReady: boolean) => ({
            isReady: initiallyReady,
            hasEnded: false,
            pollError: null,
        }));
    });

    it('마운트 시 useNewsAnalysisTrigger가 symbol과 함께 호출된다 (/news와 동일 fire-and-forget trigger)', async () => {
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={false}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(useNewsAnalysisTrigger).toHaveBeenCalledWith('AAPL', true);
    });

    it('AI 자동 실행 게이트가 닫혀 있으면 카드 보강 트리거에 false를 넘긴다', () => {
        mockUseAiAutoRunAllowed.mockReturnValueOnce({
            allowed: false,
            grant: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="PCLOF"
                companyName="Pacific"
                hasEnrichedNews={false}
                hasOptions={false}
                marketProfile="us-equity"
            />
        );
        expect(useNewsAnalysisTrigger).toHaveBeenCalledWith('PCLOF', false);
    });

    it('hasEnrichedNews=false(개별 분석 미완료)면 CTA 버튼이 disabled', () => {
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={false}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        const btn = screen.getByRole('button', {
            name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
        });
        expect(btn).toBeDisabled();
        // 왜 잠겼는지를 알린다 (회귀 가드)
        expect(
            screen.getByText(
                koMessage('widgets.overall.OverallTriggerCta.5f4a34')
            )
        ).toBeInTheDocument();
    });

    it('hasEnrichedNews=true(이미 enriched card 있음)면 CTA 버튼이 즉시 활성 (회귀 가드: 게이트가 정상 통과)', () => {
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        const btn = screen.getByRole('button', {
            name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
        });
        expect(btn).not.toBeDisabled();
    });

    function renderWaiting(hasEnded: boolean): {
        trigger: ReturnType<typeof vi.fn>;
    } {
        const trigger = vi.fn();
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'idle' },
            trigger,
            reanalyze: vi.fn(),
        });
        (
            useWaitForNewsCards as MockedFunction<typeof useWaitForNewsCards>
        ).mockReturnValue({ isReady: false, hasEnded, pollError: null });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={false}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        return { trigger };
    }

    it('준비된 카드 없이 기다림이 끝나면 시작 버튼을 켠다', () => {
        renderWaiting(true);
        expect(
            screen.getByRole('button', {
                name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
            })
        ).toBeEnabled();
    });

    it('앞 화면에서 분석을 청하고 왔으면 기다리는 동안 만드는 중 카드를 보인다', () => {
        requestOverallAnalysis('AAPL');
        const { trigger } = renderWaiting(false);
        expect(
            screen.getByText(/종합 분석을 만들고 있어요/)
        ).toBeInTheDocument();
        expect(trigger).not.toHaveBeenCalled();
        act(() => clearOverallAnalysisRequest());
    });

    it('청하고 왔고 카드 없이 기다림이 끝나면 그대로 시작한다', () => {
        requestOverallAnalysis('AAPL');
        expect(renderWaiting(true).trigger).toHaveBeenCalledTimes(1);
    });

    it('disabled 상태에서 버튼 클릭해도 useOverallAnalysis.trigger가 호출되지 않는다 (race 차단)', () => {
        const trigger = vi.fn();
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'idle' },
            trigger,
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={false}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        const btn = screen.getByRole('button', {
            name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
        });
        fireEvent.click(btn);
        // HTML disabled — 브라우저가 click event를 dispatch 안 함
        expect(trigger).not.toHaveBeenCalled();
    });

    it('useWaitForNewsCards가 pollError를 반환하면 inline alert fallback + 다시 시도 버튼을 렌더한다', async () => {
        (
            useWaitForNewsCards as MockedFunction<typeof useWaitForNewsCards>
        ).mockReturnValue({
            isReady: false,
            hasEnded: false,
            pollError: new Error('polling exhausted'),
        });
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={false}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        // role="alert" + 안내 문구로 사용자에게 회복 메시지 노출.
        // ErrorBoundary로 감싸지 않으므로 자체 fallback을 렌더해 페이지 crash를 막는다.
        const alert = screen.getByRole('alert');
        expect(alert).toBeInTheDocument();
        expect(
            screen.getByText(/뉴스 카드 분석 준비 중 오류가 발생했어요/)
        ).toBeInTheDocument();
        // 사용자 복구 동선: "다시 시도" 버튼이 노출돼야 한다 (회귀 가드)
        expect(
            screen.getByRole('button', { name: /다시 시도/ })
        ).toBeInTheDocument();
    });

    it('"다시 시도" 버튼 클릭 시 페이지를 새로고침한다', async () => {
        (
            useWaitForNewsCards as MockedFunction<typeof useWaitForNewsCards>
        ).mockReturnValue({
            isReady: false,
            hasEnded: false,
            pollError: new Error('polling exhausted'),
        });
        const reload = vi.fn();
        const originalLocation = window.location;
        Object.defineProperty(window, 'location', {
            configurable: true,
            value: { ...originalLocation, reload },
        });
        try {
            render(
                <OverallContent
                    instrumentKind="stock"
                    symbol="AAPL"
                    companyName="Apple Inc."
                    hasEnrichedNews={false}
                    hasOptions={true}
                    marketProfile="us-equity"
                />
            );
            fireEvent.click(screen.getByRole('button', { name: /다시 시도/ }));
            expect(reload).toHaveBeenCalledTimes(1);
        } finally {
            Object.defineProperty(window, 'location', {
                configurable: true,
                value: originalLocation,
            });
        }
    });
});

/**
 * 뉴스 카드 준비 실패(pollError)는 시작 CTA만 막는다 — 이미 보이는 분석이나 진행 중인
 * 요청까지 가리면 사용자가 읽던 결과가 사라진다.
 */
describe('OverallContent — pollError는 idle CTA만 막는다', () => {
    beforeEach(() => {
        mockUseOverallAnalysis.mockReset();
        (
            useWaitForNewsCards as MockedFunction<typeof useWaitForNewsCards>
        ).mockImplementation(() => ({
            isReady: false,
            hasEnded: false,
            pollError: new Error('polling exhausted'),
        }));
    });

    afterEach(() => {
        (
            useWaitForNewsCards as MockedFunction<typeof useWaitForNewsCards>
        ).mockImplementation((_symbol: string, initiallyReady: boolean) => ({
            isReady: initiallyReady,
            hasEnded: false,
            pollError: null,
        }));
    });

    function renderContent() {
        return render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={false}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
    }

    it('idle이면 준비 실패 카드를 보여 준다', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'idle' },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        renderContent();

        expect(screen.getByRole('alert')).toHaveTextContent(
            '뉴스 카드 분석 준비 중 오류가 발생했어요'
        );
        expect(
            screen.queryByRole('button', {
                name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
            })
        ).not.toBeInTheDocument();
    });

    it('이미 보이는 분석(done)은 그대로 보여 준다', () => {
        mockDoneState(makeDoneResult({ headlineKo: '시드 헤드라인' }));
        renderContent();

        expect(screen.getByText('시드 헤드라인')).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.overall.OverallContent.1c85d8')
            )
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole('button', {
                name: koMessage('widgets.overall.ReanalyzeButton.1d02c7'),
            })
        ).toBeInTheDocument();
    });

    it('요청이 진행 중(submitting)이면 로딩을 보여 준다', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'submitting' },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        renderContent();

        expect(
            screen.getByText('종합 분석을 만들고 있어요. 1분쯤 걸려요.')
        ).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.overall.OverallContent.1c85d8')
            )
        ).not.toBeInTheDocument();
    });

    it('분석 오류(error)는 분석 오류 카드를 보여 준다', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'error', error: '분석 오류', reason: FAILED },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        renderContent();

        expect(screen.getByText('분석 오류')).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.overall.OverallContent.1c85d8')
            )
        ).not.toBeInTheDocument();
    });
});

/**
 * 옵션 탭이 없는 종목의 CTA 부제는 옵션을 약속하지 않는다.
 */
describe('OverallContent — idle CTA 부제', () => {
    beforeEach(() => {
        mockUseOverallAnalysis.mockReset();
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'idle' },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
    });

    // 시작 카드는 다른 탭과 같은 모양이라 자산군별 부제 대신 같은 설명 줄을 쓴다.
    it('뉴스 분석이 끝났으면 다른 탭과 같은 설명 줄을 보인다', () => {
        render(
            <OverallContent
                instrumentKind="stock"
                symbol="AAPL"
                companyName="Apple Inc."
                hasEnrichedNews={true}
                hasOptions={true}
                marketProfile="us-equity"
            />
        );

        expect(
            screen.getByText(
                koMessage('shared.ui.AiAnalysisAwaitingSection.3e7fd8')
            )
        ).toBeInTheDocument();
    });
});

/**
 * F1: crypto assetClass — OverallContent hides options/fundamental/financials sections.
 * `assetClass` is not forwarded to `useOverallAnalysis` (axis gating for crypto happens
 * server-side in `runOverallAnalysis`).
 */
describe('OverallContent — crypto assetClass (F1 / UI Group 3)', () => {
    beforeEach(async () => {
        mockUseOverallAnalysis.mockReset();
        // Reset useWaitForNewsCards to the default (non-error) state so the
        // previous describe's pollError mock doesn't bleed into these tests.
        (
            useWaitForNewsCards as MockedFunction<typeof useWaitForNewsCards>
        ).mockImplementation((_symbol: string, initiallyReady: boolean) => ({
            isReady: initiallyReady,
            hasEnded: false,
            pollError: null,
        }));
    });

    it('useOverallAnalysis를 assetClass 없이 호출한다', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: { status: 'idle' },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="crypto"
                symbol="BTCUSD"
                companyName="Bitcoin USD"
                hasEnrichedNews={false}
                assetClass="crypto"
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(mockUseOverallAnalysis).toHaveBeenCalledWith(
            'BTCUSD',
            'Bitcoin USD',
            DEFAULT_TIMEFRAME,
            'gemini-3.5-flash-lite',
            undefined, // initialAnalysis
            false,
            true,
            true, // 엿보기 허용(useAiAutoRunAllowed)
            'member' // 보는 사람 tier(엿보기 캐시 키)
        );
    });

    it('done 상태에서 OptionsSummary를 렌더하지 않는다', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: {
                status: 'done',
                plain: null,
                reanalyzing: false,
                notice: null,
                result: makeDoneResult({ optionsBulletsKo: ['옵션 신호'] }),
            },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="crypto"
                symbol="BTCUSD"
                companyName="Bitcoin USD"
                hasEnrichedNews={true}
                assetClass="crypto"
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(screen.queryByRole('heading', { name: /옵션 시장/ })).toBeNull();
    });

    it('done 상태에서 FundamentalSummary를 렌더하지 않는다', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: {
                status: 'done',
                plain: null,
                reanalyzing: false,
                notice: null,
                result: makeDoneResult({
                    fundamentalBulletsKo: ['펀더멘털 신호'],
                }),
            },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="crypto"
                symbol="BTCUSD"
                companyName="Bitcoin USD"
                hasEnrichedNews={true}
                assetClass="crypto"
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(
            screen.queryByRole('heading', { name: /펀더멘털 분석 요약/ })
        ).toBeNull();
    });

    it('done 상태에서 FinancialsSummary를 렌더하지 않는다', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: {
                status: 'done',
                plain: null,
                reanalyzing: false,
                notice: null,
                result: makeDoneResult({ financialsBulletsKo: ['재무 신호'] }),
            },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="crypto"
                symbol="BTCUSD"
                companyName="Bitcoin USD"
                hasEnrichedNews={true}
                assetClass="crypto"
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(
            screen.queryByRole('heading', { name: /^재무 분석$/ })
        ).toBeNull();
    });

    it('done 상태에서 TechnicalSummary와 NewsSummary는 렌더한다', () => {
        mockUseOverallAnalysis.mockReturnValue({
            state: {
                status: 'done',
                plain: null,
                reanalyzing: false,
                notice: null,
                result: makeDoneResult({
                    technicalBulletsKo: ['기술적 신호'],
                    newsBulletsKo: ['뉴스 신호'],
                }),
            },
            trigger: vi.fn(),
            reanalyze: vi.fn(),
        });
        render(
            <OverallContent
                instrumentKind="crypto"
                symbol="BTCUSD"
                companyName="Bitcoin USD"
                hasEnrichedNews={true}
                assetClass="crypto"
                hasOptions={true}
                marketProfile="us-equity"
            />
        );
        expect(
            screen.getByRole('heading', { name: /기술적 분석 요약/ })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('heading', { name: /뉴스 분석 요약/ })
        ).toBeInTheDocument();
    });
});
