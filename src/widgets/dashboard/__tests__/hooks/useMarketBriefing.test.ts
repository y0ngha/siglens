import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import type { MarketBriefingResponse } from '@y0ngha/siglens-core';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { runAnalysisStream } from '@/shared/lib/sse/runAnalysisStream';
import type { MarketBriefingActionResult } from '@/shared/lib/types';
import { IntlTestProvider } from '@/shared/test-utils/intlRenderWrapper';
import { useMarketBriefing } from '@/widgets/dashboard/hooks/useMarketBriefing';

vi.mock('@/shared/lib/sse/runAnalysisStream', () => ({
    runAnalysisStream: vi.fn(),
}));

const mockAction = runAnalysisStream as ReturnType<typeof vi.fn>;

function makeWrapper() {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return {
        client,
        wrapper: ({ children }: { children: ReactNode }) =>
            createElement(
                QueryClientProvider,
                { client },
                // node 프로젝트는 vitest.setup.dom의 전역 intl 래핑이 걸리지 않는다.
                createElement(IntlTestProvider, null, children)
            ),
    };
}

const CACHED_BRIEFING_RESULT: MarketBriefingActionResult = {
    briefing: {
        status: 'cached',
        briefing: {
            summary: 'AI market overview',
            sectors: [],
            volatility: null,
        } as unknown as MarketBriefingResponse,
        generatedAt: '2025-01-01T10:00:00Z',
    },
};

const DONE_BRIEFING_RESULT: MarketBriefingActionResult = {
    briefing: {
        status: 'done',
        briefing: {
            summary: 'AI market overview done',
            sectors: [],
            volatility: null,
        } as unknown as MarketBriefingResponse,
        generatedAt: '2025-01-01T11:00:00Z',
    },
};

const PEEK_SEED: MarketBriefingResponse = {
    summary: 'Seeded market overview',
    sectors: [],
    volatility: null,
} as unknown as MarketBriefingResponse;

describe('useMarketBriefing', () => {
    afterEach(() => {
        mockAction.mockReset();
    });

    it('(Happy) peekSeed 있음 → 초기 input cached로 즉시 노출', () => {
        mockAction.mockImplementation(() => new Promise(() => {}));
        const { client, wrapper } = makeWrapper();
        const { result } = renderHook(
            () => useMarketBriefing('us', PEEK_SEED),
            {
                wrapper,
            }
        );
        // data=undefined(미hydrated) + peekSeed 있음 → cached 형태로 노출
        expect(result.current.input).toMatchObject({
            status: 'cached',
            briefing: PEEK_SEED,
        });
        client.clear();
    });

    it('(Happy) peekSeed null + 미hydrated → undefined', () => {
        mockAction.mockImplementation(() => new Promise(() => {}));
        const { client, wrapper } = makeWrapper();
        const { result } = renderHook(() => useMarketBriefing('us', null), {
            wrapper,
        });
        expect(result.current.input).toBeUndefined();
        client.clear();
    });

    it('(Happy) peekSeed 없음 + 미hydrated → undefined', () => {
        mockAction.mockImplementation(() => new Promise(() => {}));
        const { client, wrapper } = makeWrapper();
        const { result } = renderHook(() => useMarketBriefing('us'), {
            wrapper,
        });
        expect(result.current.input).toBeUndefined();
        client.clear();
    });

    it('(Happy) action done (cached) → input = cached briefing', async () => {
        mockAction.mockResolvedValue(CACHED_BRIEFING_RESULT);
        const { client, wrapper } = makeWrapper();
        const { result } = renderHook(() => useMarketBriefing('us'), {
            wrapper,
        });

        await waitFor(() => {
            expect(result.current.input).toMatchObject({
                status: 'cached',
                briefing: expect.anything(),
                generatedAt: '2025-01-01T10:00:00Z',
            });
        });
        // type 문자열이 잘못되면 SSE 라우트가 400을 반환한다 — 프로덕션 버그를 테스트에서 잡는다.
        expect(mockAction).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'briefing' })
        );
        client.clear();
    });

    it('(Happy) action done (done) → input = done briefing', async () => {
        mockAction.mockResolvedValue(DONE_BRIEFING_RESULT);
        const { client, wrapper } = makeWrapper();
        const { result } = renderHook(() => useMarketBriefing('us'), {
            wrapper,
        });

        await waitFor(() => {
            expect(result.current.input).toMatchObject({
                status: 'done',
                generatedAt: '2025-01-01T11:00:00Z',
            });
        });
        client.clear();
    });

    it("(Worst) action {ok:false} → input 'error'", async () => {
        const errorResult: MarketBriefingActionResult = {
            ok: false,
            error: 'server_error',
        };
        mockAction.mockResolvedValue(errorResult);
        const { client, wrapper } = makeWrapper();
        const { result } = renderHook(() => useMarketBriefing('us'), {
            wrapper,
        });

        await waitFor(() => {
            expect(result.current.input).toBe('error');
        });
        client.clear();
    });

    it('(Worst) 스트림이 throw해도 peekSeed가 있으면 seed를 계속 보여 준다', async () => {
        // seed는 서버 peek로 읽은 실제 캐시 본문이다 — 에러 카드보다 낫다.
        const PEEK = { headlineKo: '시드 브리핑' } as never;
        mockAction.mockRejectedValue(new Error('분석 시간이 초과되었습니다.'));
        const { client, wrapper } = makeWrapper();
        const { result } = renderHook(() => useMarketBriefing('us', PEEK), {
            wrapper,
        });

        await waitFor(() => {
            expect(mockAction).toHaveBeenCalled();
        });
        expect(result.current.input).toMatchObject({ status: 'cached' });
        client.clear();
    });

    it("(Worst) 스트림이 throw하고 seed도 없으면 input 'error' — 스켈레톤이 영원히 남지 않는다", async () => {
        // SSE가 error 이벤트로 끝나면 runAnalysisStream이 throw한다. 이때 data가
        // 없어 seedInput(undefined)으로 떨어지면 실패가 조용히 사라진다.
        mockAction.mockRejectedValue(new Error('분석 시간이 초과되었습니다.'));
        const { client, wrapper } = makeWrapper();
        const { result } = renderHook(() => useMarketBriefing('us'), {
            wrapper,
        });

        await waitFor(() => {
            expect(result.current.input).toBe('error');
        });
        client.clear();
    });

    /**
     * 롤링 배포 중 구 컨테이너가 scope 없는 응답을 주면 한국 페이지에서는 버려진다.
     * seed도 없으면 `undefined`로 두지 말고 오류로 알려야 한다 — 이 쿼리는 다시 오지
     * 않아 로딩 카드가 영영 돈다.
     */
    describe('scope가 어긋난 응답', () => {
        it("seed가 없으면 input 'error'", async () => {
            mockAction.mockResolvedValue(CACHED_BRIEFING_RESULT);
            const { client, wrapper } = makeWrapper();
            const { result } = renderHook(() => useMarketBriefing('kr'), {
                wrapper,
            });

            await waitFor(() => {
                expect(mockAction).toHaveBeenCalled();
            });
            await waitFor(() => {
                expect(result.current.input).toBe('error');
            });
            client.clear();
        });

        it('seed가 있으면 seed를 계속 보여 준다', async () => {
            mockAction.mockResolvedValue(CACHED_BRIEFING_RESULT);
            const { client, wrapper } = makeWrapper();
            const { result } = renderHook(
                () => useMarketBriefing('kr', PEEK_SEED),
                { wrapper }
            );

            await waitFor(() => {
                expect(mockAction).toHaveBeenCalled();
            });
            expect(result.current.input).toMatchObject({
                status: 'cached',
                briefing: PEEK_SEED,
            });
            client.clear();
        });

        it('scope가 일치하는 응답은 그대로 쓴다', async () => {
            mockAction.mockResolvedValue({
                ...CACHED_BRIEFING_RESULT,
                scope: 'kr',
            });
            const { client, wrapper } = makeWrapper();
            const { result } = renderHook(() => useMarketBriefing('kr'), {
                wrapper,
            });

            await waitFor(() => {
                expect(result.current.input).toMatchObject({
                    status: 'cached',
                    generatedAt: '2025-01-01T10:00:00Z',
                });
            });
            client.clear();
        });
    });

    describe('enabled 옵션', () => {
        it('enabled:false면 하이드레이션 뒤에도 SSE 요청을 보내지 않고 seed는 그대로 쓴다', async () => {
            mockAction.mockResolvedValue(CACHED_BRIEFING_RESULT);
            const { client, wrapper } = makeWrapper();
            const { result } = renderHook(
                () =>
                    useMarketBriefing('us', PEEK_SEED, {
                        enabled: false,
                    }),
                { wrapper }
            );

            // 하이드레이션 효과와 대기 중인 쿼리 마이크로태스크를 모두 비운다.
            await act(async () => {});

            expect({
                calls: mockAction.mock.calls.length,
                input: result.current.input,
            }).toEqual({
                calls: 0,
                input: expect.objectContaining({ status: 'cached' }),
            });
            client.clear();
        });

        it('enabled를 생략하면 요청을 보낸다', async () => {
            mockAction.mockResolvedValue(CACHED_BRIEFING_RESULT);
            const { client, wrapper } = makeWrapper();
            renderHook(() => useMarketBriefing('us'), { wrapper });

            await waitFor(() => expect(mockAction).toHaveBeenCalledTimes(1));
            client.clear();
        });
    });
});
