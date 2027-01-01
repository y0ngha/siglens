/**
 * useOverallAnalysis 훅을 mock하지 않고 실제로 구동한다 — OverallContent.test.tsx가
 * state를 강제 주입해 개별 분기를 보는 것과 달리, 이 파일은 CTA 클릭 → submit →
 * polling → done(또는 error → 재시도) 전이가 사용자 상호작용으로 실제 일어나는지
 * 본다. 그래서 Server Action과 sleep만 mock한다: 네트워크 호출을 결정적으로
 * 만들고, polling 대기(AUGMENT_AND_OVERALL_POLL_INTERVAL_MS)를 즉시 resolve해
 * 테스트가 done까지 빠르게 진행되게 하기 위함이다.
 *
 * vi.mock은 hoist되지만 가독성을 위해 import 위에 둔다.
 */
vi.mock('@/shared/lib/sse/runAnalysisStream', () => ({
    runAnalysisStream: vi.fn(),
}));
// 마운트 엿보기(GET 라우트). 기본은 미스 — 실제 네트워크로 새지 않게 막는다.
vi.mock('@/widgets/overall/utils/fetchOverallPeek', () => ({
    fetchOverallPeek: vi.fn(() => Promise.resolve(null)),
}));
vi.mock('@/entities/news-article/actions/submitNewsAnalysisAction', () => ({
    submitNewsAnalysisAction: vi.fn(),
}));
vi.mock('@/entities/options-chain/actions/optionsActions', () => ({
    submitOptionsAnalysisAction: vi.fn(),
}));
// polling 루프의 sleep을 즉시 resolve해 테스트가 done까지 빠르게 진행되게 한다.
vi.mock('@/shared/lib/sleep', () => ({
    sleep: vi.fn().mockResolvedValue(undefined),
}));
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
// /news와 동일 게이트 적용 후 mock 필요. flow 테스트는 hasEnrichedNews=true 전제로
// 게이트를 즉시 통과시키고 본래 검증(submit→polling→done 서사)을 그대로 유지한다.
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
        useWaitForNewsCards: vi.fn(() => ({
            isReady: true,
            hasEnded: false,
            pollError: null,
        })),
    })
);
vi.mock('next/navigation', () => ({
    useRouter: () => ({ replace: vi.fn() }),
    usePathname: () => '/AAPL/overall',
}));
// react-markdown은 ESM-only라 테스트 환경에서 직접 로드하면 실패한다. 본 테스트는
// 서사 텍스트 노출 여부만 보므로 MarkdownText를 단순 wrapper로 대체한다.
vi.mock('@/shared/ui/MarkdownText', () => ({
    MarkdownText: ({ children }: { children: ReactNode }) => (
        <div>{children}</div>
    ),
}));

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { OverallAnalysisResponse } from '@y0ngha/siglens-core';
import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { MockedFunction } from 'vitest';
import { createQueryClientWrapper } from '@/__tests__/utils/createQueryClientWrapper';
import { runAnalysisStream } from '@/shared/lib/sse/runAnalysisStream';
import { koMessage } from '@/shared/test-utils/koMessage';
import { OverallContent } from '@/widgets/overall/OverallContent';
import { fetchOverallPeek } from '@/widgets/overall/utils/fetchOverallPeek';

/**
 * `OverallContent`는 `tf`를 `useUrlSearchParam`(window.location)으로 읽는다 —
 * 테스트별 쿼리는 실제 주소로 세팅한다.
 */
function setSearch(search: string): void {
    window.history.replaceState(
        null,
        '',
        search === '' ? '/AAPL/overall' : `/AAPL/overall?${search}`
    );
}

const mockStream = runAnalysisStream as MockedFunction<
    typeof runAnalysisStream
>;
/**
 * 생성 요청(`cacheOnly` 없음)만 받는 목. 위젯은 마운트하면 저장된 분석을 캐시로 먼저 찾으므로
 * 그 요청(`cacheOnly: true`)은 `mockCacheCheck`가 따로 받는다(기본은 미스).
 */
const mockSubmit = vi.fn();
const mockCacheCheck = vi.fn();
const mockPeek = fetchOverallPeek as MockedFunction<typeof fetchOverallPeek>;

const DONE_RESULT: OverallAnalysisResponse = {
    headlineKo: 'AAPL 종합 분석 헤드라인',
    technicalBulletsKo: ['기술적 신호'],
    fundamentalBulletsKo: ['펀더멘털 신호'],
    newsBulletsKo: ['뉴스 신호'],
    optionsBulletsKo: ['옵션 신호'],
    financialsBulletsKo: [],
    integratedConclusionKo: '통합 결론',
    scenarios: [],
    riskFactorsKo: [],
};

function renderOverall() {
    // 매 호출이 격리된 새 QueryClient를 만들어 테스트 간 캐시 공유가 없다. 그래서
    // hook 테스트(useOverallAnalysis.test.tsx)처럼 client를 추적해 afterEach에서
    // clear할 필요가 없다 — 컴포넌트는 RTL cleanup이 unmount하고 client는 GC된다.
    return render(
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
}

describe('OverallContent 사용자 분석 플로우 (userEvent)', () => {
    beforeEach(() => {
        mockSubmit.mockReset();
        mockCacheCheck.mockReset();
        mockCacheCheck.mockResolvedValue({ status: 'miss_no_trigger' });
        mockPeek.mockReset();
        mockPeek.mockResolvedValue(null);
        mockStream.mockReset();
        mockStream.mockImplementation(options =>
            options.params.cacheOnly === true
                ? mockCacheCheck(options)
                : mockSubmit(options)
        );
        setSearch('');
    });

    it('저장된 분석이 있으면 받기 버튼 없이 요약 카드와 결과를 바로 보여 준다', async () => {
        mockPeek.mockResolvedValue({
            data: {
                ...DONE_RESULT,
                headlineKo: '약세가 이어지고 있어요. 다만 반등 신호도 보여요.',
                analyzedAt: '2026-12-04T00:02:00.000Z',
            },
            plain: null,
        });

        renderOverall();

        const glance = await screen.findByRole('region', {
            name: koMessage('widgets.overall.summaryCard.title'),
        });
        expect(glance).toHaveTextContent('약세가 이어지고 있어요.');
        expect(glance).toHaveTextContent('2026-12-04 09:02');
        // 원본 보기의 헤드라인 카드는 요약 카드가 대신한다(같은 문장을 두 번 그리지 않는다).
        expect(
            screen.queryByRole('region', {
                name: koMessage('widgets.overall.OverallSummary.99a89d'),
            })
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('button', {
                name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
            })
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole('button', {
                name: koMessage('widgets.overall.ReanalyzeButton.1d02c7'),
            })
        ).toBeInTheDocument();
        // 마운트 확인은 엿보기 액션만 쓴다 — 무거운 SSE 경로는 타지 않는다.
        expect(mockStream).not.toHaveBeenCalled();
    });

    afterEach(() => {
        setSearch('');
    });

    // tf 분기의 단위 검증(참/거짓 양쪽)은 OverallContent.test.tsx에 있고, 여기서는
    // 실제 useOverallAnalysis를 통해 유효 tf가 submit까지 전파되는지(참 분기)를 확인한다.
    it('유효한 tf 쿼리가 있으면 그 timeframe으로 submit한다 (§18 참 분기)', async () => {
        const user = userEvent.setup();
        setSearch('tf=1Hour');
        mockSubmit.mockResolvedValue({
            status: 'done',
            result: DONE_RESULT,
        });

        renderOverall();
        await user.click(
            await screen.findByRole('button', {
                name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
            })
        );
        await screen.findByText('AAPL 종합 분석 헤드라인');

        expect(mockSubmit).toHaveBeenCalledWith(
            expect.objectContaining({
                type: 'overall',
                params: expect.objectContaining({
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Hour',
                }),
            })
        );
    });

    it('CTA 클릭 → submit → done 서사를 렌더한다', async () => {
        const user = userEvent.setup();
        mockSubmit.mockResolvedValue({
            status: 'done',
            result: DONE_RESULT,
        });

        renderOverall();

        const cta = await screen.findByRole('button', {
            name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
        });
        await user.click(cta);

        expect(
            await screen.findByText('AAPL 종합 분석 헤드라인')
        ).toBeInTheDocument();

        // `force`는 전송하지 않는다 — 서버가 재분석 쿨다운에서 파생한다.
        // 클라이언트가 캐시 우회를 지시할 수 있으면 인증 없는 공개 라우트에서
        // 누구나 서버 키로 LLM을 무제한 태울 수 있다.
        expect(mockSubmit).toHaveBeenCalledTimes(1);
        expect(mockSubmit).toHaveBeenCalledWith(
            expect.objectContaining({
                type: 'overall',
                params: {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    timeframe: '1Day',
                    modelId: 'gemini-3.5-flash-lite',
                    reasoning: false,
                },
            })
        );
    });

    it('CTA 클릭 → submit 에러 → "다시 시도" 클릭 → 재시도해 done이 된다', async () => {
        const user = userEvent.setup();
        mockSubmit
            .mockResolvedValueOnce({
                status: 'error',
                axis: 'technical',
                // core가 실제로 주는 값은 영어 예외 문자열이다.
                error: 'Profile not found for symbol: AAPL',
            })
            .mockResolvedValueOnce({
                status: 'cached',
                result: DONE_RESULT,
            });

        renderOverall();

        await user.click(
            await screen.findByRole('button', {
                name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
            })
        );

        expect(await screen.findByText(/차트 분석 실패/)).toBeInTheDocument();
        const retry = screen.getByRole('button', {
            name: koMessage('widgets.overall.OverallContent.0c767c'),
        });
        await user.click(retry);

        expect(
            await screen.findByText('AAPL 종합 분석 헤드라인')
        ).toBeInTheDocument();
        expect(mockSubmit).toHaveBeenCalledTimes(2);
        // 결과 없는 오류 뒤 재시도는 일반 요청이다 — 캐시를 우회하는 재분석 의도를
        // 보내면 쿨다운 오류에서 같은 오류가 반복된다.
        expect(mockSubmit).not.toHaveBeenCalledWith(
            expect.objectContaining({
                params: expect.objectContaining({ reanalyze: true }),
            })
        );
    });

    it('done 뒤 "재분석" 클릭은 reanalyze 의도로 보내고 쿨다운이면 결과와 안내를 함께 보인다', async () => {
        const user = userEvent.setup();
        mockSubmit
            .mockResolvedValueOnce({ status: 'cached', result: DONE_RESULT })
            .mockResolvedValueOnce({
                status: 'reanalyze_cooldown',
                remainingMs: 120_000,
            });

        renderOverall();
        await user.click(
            await screen.findByRole('button', {
                name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
            })
        );
        await screen.findByText('AAPL 종합 분석 헤드라인');

        await user.click(
            screen.getByRole('button', {
                name: koMessage('widgets.overall.ReanalyzeButton.1d02c7'),
            })
        );

        expect(await screen.findByRole('status')).toHaveTextContent('120');
        expect(screen.getByText('AAPL 종합 분석 헤드라인')).toBeInTheDocument();
        expect(mockSubmit).toHaveBeenCalledWith(
            expect.objectContaining({
                params: expect.objectContaining({ reanalyze: true }),
            })
        );
    });
});
