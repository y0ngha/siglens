import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { AnalysisResponse, Tier } from '@y0ngha/siglens-core';
import type { ReactNode } from 'react';
import type { Mock } from 'vitest';
import { reportClientError } from '@/shared/lib/reportClientError';
import { runAnalysisStream } from '@/shared/lib/sse/runAnalysisStream';
import { defined } from '@/shared/test-utils/defined';
import { useAnalysis } from '@/views/symbol/hooks/useAnalysis';
import { FREE_LOCKED_INFO_DEPTH } from '@/views/symbol/utils/analysisStream';

vi.mock('@/shared/lib/sse/runAnalysisStream', () => ({
    runAnalysisStream: vi.fn(),
}));

vi.mock('@/shared/lib/reportClientError', () => ({
    reportClientError: vi.fn(),
}));

vi.mock('@/entities/analysis/actions/getReanalyzeCooldownMs', () => ({
    getReanalyzeCooldownMs: vi.fn().mockResolvedValue(0),
}));

const { mockUseSymbolHolding } = vi.hoisted(() => ({
    mockUseSymbolHolding: vi.fn(),
}));

vi.mock('@/features/portfolio-holding/hooks/useSymbolHolding', () => ({
    useSymbolHolding: mockUseSymbolHolding,
}));

const mockSubmit = runAnalysisStream as Mock;

/** 서버가 캐시에서 읽어 그린 seed. */
const SEED = {
    summary: '캐시에 있던 분석',
    analyzedAt: '2026-12-20T00:00:00.000Z',
} as unknown as AnalysisResponse;

/** 조용한 제출이 받아 온 다른 분석. */
const FRESH = {
    summary: '새로 받은 분석',
    analyzedAt: '2026-12-20T05:00:00.000Z',
} as unknown as AnalysisResponse;

const queryClients: QueryClient[] = [];

function makeWrapper() {
    const client = new QueryClient({
        defaultOptions: {
            mutations: { retry: false },
            queries: { retry: false },
        },
    });
    queryClients.push(client);
    return function Wrapper({ children }: { children: ReactNode }) {
        return (
            <QueryClientProvider client={client}>
                {children}
            </QueryClientProvider>
        );
    };
}

interface SeedOptions {
    hasCachedSeed?: boolean;
    initialAnalysisFailed?: boolean;
    isModelHydrated?: boolean;
    isTierHydrated?: boolean;
    autoRunAllowed?: boolean;
    tier?: Tier;
}

function seedOptions(overrides: SeedOptions = {}) {
    return {
        symbol: 'AAPL',
        companyName: 'Apple Inc.',
        timeframe: '1Day' as const,
        initialAnalysis: SEED,
        initialLockedInfoDepth: FREE_LOCKED_INFO_DEPTH,
        initialAnalysisFailed: overrides.initialAnalysisFailed ?? true,
        hasCachedSeed: overrides.hasCachedSeed ?? true,
        timeframeChangeCount: 0,
        isModelHydrated: overrides.isModelHydrated ?? true,
        isReasoningHydrated: true,
        isTierHydrated: overrides.isTierHydrated ?? true,
        tier: overrides.tier ?? 'member',
        autoRunAllowed: overrides.autoRunAllowed ?? true,
    };
}

function holdingState(isLoading: boolean) {
    return {
        holding: null,
        isHydrated: true,
        isLoading,
        isError: false,
        save: {} as never,
    };
}

const paramsOf = (call: unknown[]) =>
    (call[0] as { params: Record<string, unknown> }).params;

/** 응답을 직접 풀어 주는 제출. 풀기 전까지 제출은 진행 중이다. */
function deferSubmit() {
    let resolve: ((value: unknown) => void) | undefined;
    let reject: ((reason: unknown) => void) | undefined;
    mockSubmit.mockImplementationOnce(
        () =>
            new Promise((res, rej) => {
                resolve = res;
                reject = rej;
            })
    );
    return {
        resolve: (value: unknown) => resolve?.(value),
        reject: (reason: unknown) => reject?.(reason),
    };
}

/**
 * 서버가 캐시에서 읽은 분석을 seed로 그린 마운트(`hasCachedSeed`). seed를 결과로 바로 보이고, 마운트 재시도는
 * 조용한 제출(`background`)로 보낸다. seed가 없거나 게이트가 닫힌 마운트는 지금 동작 그대로다.
 */
describe('useAnalysis — 캐시 seed가 있는 마운트', () => {
    beforeEach(() => {
        mockSubmit.mockReset();
        vi.mocked(reportClientError).mockClear();
        mockUseSymbolHolding.mockReturnValue(holdingState(false));
    });

    afterEach(() => {
        queryClients.splice(0).forEach(client => client.clear());
    });

    describe('하이드레이션 대기 구간', () => {
        it('seed가 있으면 설정을 기다리는 동안 분석 중이 아니고 갱신 중이다', () => {
            const { result } = renderHook(
                () => useAnalysis(seedOptions({ isModelHydrated: false })),
                { wrapper: makeWrapper() }
            );

            expect(result.current.isAnalyzing).toBe(false);
            expect(result.current.isSeedRefreshing).toBe(true);
            expect(result.current.isSeedRequestInFlight).toBe(false);
            expect(mockSubmit).not.toHaveBeenCalled();
        });

        it('seed가 없으면 설정을 기다리는 동안 분석 중이고 갱신 중이 아니다', () => {
            const { result } = renderHook(
                () =>
                    useAnalysis(
                        seedOptions({
                            hasCachedSeed: false,
                            isModelHydrated: false,
                        })
                    ),
                { wrapper: makeWrapper() }
            );

            expect(result.current.isAnalyzing).toBe(true);
            expect(result.current.isSeedRefreshing).toBe(false);
        });

        it('seed가 없으면 tier 확정만 기다리는 동안에도 분석 중이다', () => {
            const { result } = renderHook(
                () =>
                    useAnalysis(
                        seedOptions({
                            hasCachedSeed: false,
                            isTierHydrated: false,
                        })
                    ),
                { wrapper: makeWrapper() }
            );

            expect(result.current.isAnalyzing).toBe(true);
            expect(mockSubmit).not.toHaveBeenCalled();
        });

        it('재시도가 없는 마운트(initialAnalysisFailed=false)는 seed가 있어도 갱신 중으로 세우지 않는다', () => {
            const { result } = renderHook(
                () =>
                    useAnalysis(seedOptions({ initialAnalysisFailed: false })),
                { wrapper: makeWrapper() }
            );

            expect(result.current.isSeedRefreshing).toBe(false);
        });
    });

    describe('조용한 제출이 진행 중일 때', () => {
        it('seed가 있으면 분석 중이 아니고 응답을 기다리는 중이다', async () => {
            deferSubmit();
            const { result } = renderHook(() => useAnalysis(seedOptions()), {
                wrapper: makeWrapper(),
            });

            await waitFor(() =>
                expect(result.current.isSeedRequestInFlight).toBe(true)
            );
            expect(result.current.isAnalyzing).toBe(false);
            expect(result.current.isSeedRefreshing).toBe(true);
            expect(result.current.analysis.summary).toBe('캐시에 있던 분석');
        });

        it('seed가 없으면 같은 마운트 재시도가 분석 중으로 보인다', async () => {
            deferSubmit();
            const { result } = renderHook(
                () => useAnalysis(seedOptions({ hasCachedSeed: false })),
                { wrapper: makeWrapper() }
            );

            await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));
            expect(result.current.isAnalyzing).toBe(true);
            expect(result.current.isSeedRequestInFlight).toBe(false);
        });

        it('조용한 제출 표시는 서버로 보내지 않는다', async () => {
            deferSubmit();
            renderHook(() => useAnalysis(seedOptions()), {
                wrapper: makeWrapper(),
            });

            await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));
            expect(mockSubmit.mock.calls.map(paramsOf)).toEqual([
                expect.not.objectContaining({ background: expect.anything() }),
            ]);
        });

        it('다시 보낸 조용한 제출은 보고 있던 결과와 쉽게보기, 배지, 미터를 비우지 않는다', async () => {
            mockSubmit.mockResolvedValueOnce({
                status: 'cached',
                result: FRESH,
                lockedInfoDepth: [],
                plain: '쉽게 쓴 글',
                personalized: true,
                meter: { state: 'revealed' },
            });
            const { result, rerender } = renderHook(
                ({ holdingLoading }: { holdingLoading: boolean }) => {
                    mockUseSymbolHolding.mockReturnValue(
                        holdingState(holdingLoading)
                    );
                    return useAnalysis(seedOptions());
                },
                {
                    wrapper: makeWrapper(),
                    initialProps: { holdingLoading: false },
                }
            );
            await waitFor(() =>
                expect(result.current.plain).toBe('쉽게 쓴 글')
            );

            // 보유 쿼리가 다시 풀리면 마운트 재시도 effect가 한 번 더 돈다(같은 조용한 제출).
            deferSubmit();
            rerender({ holdingLoading: true });
            rerender({ holdingLoading: false });
            await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(2));

            expect(result.current.isSeedRequestInFlight).toBe(true);
            expect(result.current.analysisResult?.summary).toBe(
                '새로 받은 분석'
            );
            expect(result.current.plain).toBe('쉽게 쓴 글');
            expect(result.current.isPersonalized).toBe(true);
            expect(result.current.meter).toBe('revealed');
        });
    });

    describe('조용한 제출이 끝났을 때', () => {
        it('결과가 오면 seed를 갈아 끼우고 갱신을 끝낸다', async () => {
            mockSubmit.mockResolvedValueOnce({
                status: 'cached',
                result: FRESH,
                lockedInfoDepth: [],
            });
            const { result } = renderHook(() => useAnalysis(seedOptions()), {
                wrapper: makeWrapper(),
            });

            await waitFor(() =>
                expect(result.current.isSeedRefreshing).toBe(false)
            );
            expect(result.current.analysis.summary).toBe('새로 받은 분석');
            expect(result.current.lockedInfoDepth).toEqual([]);
            expect(result.current.isSeedRequestInFlight).toBe(false);
        });

        it('실패해도 갱신을 끝내고 seed를 그대로 둔다', async () => {
            mockSubmit.mockRejectedValueOnce(new Error('연결이 끊겼어요'));
            const { result } = renderHook(() => useAnalysis(seedOptions()), {
                wrapper: makeWrapper(),
            });

            await waitFor(() =>
                expect(result.current.isSeedRefreshing).toBe(false)
            );
            expect(result.current.analysis.summary).toBe('캐시에 있던 분석');
            expect(result.current.lockedInfoDepth).toEqual(
                FREE_LOCKED_INFO_DEPTH
            );
            expect(result.current.isSeedRequestInFlight).toBe(false);
        });

        // seed는 여전히 맞는 분석이다 — 조용한 갱신의 실패를 오류 배너로 seed 위에 띄우지 않고 서버 로그로만 보낸다.
        it('실패하면 오류를 화면에 싣지 않고 클라이언트 오류 보고로 보낸다', async () => {
            const failure = new Error('연결이 끊겼어요');
            mockSubmit.mockRejectedValueOnce(failure);
            const { result } = renderHook(() => useAnalysis(seedOptions()), {
                wrapper: makeWrapper(),
            });

            await waitFor(() =>
                expect(result.current.isSeedRefreshing).toBe(false)
            );
            expect(result.current.analysisError).toBeNull();
            expect(reportClientError).toHaveBeenCalledWith(
                failure,
                'useAnalysis.backgroundRefresh'
            );
        });

        it('seed가 없는 마운트 재시도의 실패는 지금처럼 오류로 보이고 보고하지 않는다', async () => {
            mockSubmit.mockRejectedValueOnce(new Error('연결이 끊겼어요'));
            const { result } = renderHook(
                () => useAnalysis(seedOptions({ hasCachedSeed: false })),
                { wrapper: makeWrapper() }
            );

            await waitFor(() =>
                expect(result.current.analysisError).toBe('연결이 끊겼어요')
            );
            expect(reportClientError).not.toHaveBeenCalled();
        });

        // 다른 제출이 조용한 제출을 끊으면(재분석 버튼·타임프레임 변경) 그건 실패가 아니다.
        it('다른 제출에 끊긴 조용한 제출은 보고하지 않는다', async () => {
            mockSubmit.mockImplementationOnce(
                ({ signal }: { signal: AbortSignal }) =>
                    new Promise((_resolve, reject) => {
                        signal.addEventListener('abort', () =>
                            reject(new DOMException('aborted', 'AbortError'))
                        );
                    })
            );
            const { result } = renderHook(() => useAnalysis(seedOptions()), {
                wrapper: makeWrapper(),
            });
            await waitFor(() =>
                expect(result.current.isSeedRequestInFlight).toBe(true)
            );

            deferSubmit();
            act(() => {
                result.current.handleReanalyze();
            });

            await waitFor(() =>
                expect(result.current.isSeedRefreshing).toBe(false)
            );
            expect(reportClientError).not.toHaveBeenCalled();
        });

        it('비회원 결과가 잠금 정보 없이 오면 seed를 유지하고 무료 잠금을 건다', async () => {
            mockSubmit.mockResolvedValueOnce({
                status: 'cached',
                result: FRESH,
                lockedInfoDepth: [],
            });
            const { result } = renderHook(
                () => useAnalysis(seedOptions({ tier: 'free' })),
                { wrapper: makeWrapper() }
            );

            await waitFor(() =>
                expect(result.current.isSeedRefreshing).toBe(false)
            );
            expect(result.current.analysisResult).toBeNull();
            expect(result.current.analysis.summary).toBe('캐시에 있던 분석');
            expect(result.current.lockedInfoDepth).toEqual(
                FREE_LOCKED_INFO_DEPTH
            );
        });
    });

    describe('seedReplacedAt — 방금 새로 분석한 결과로 바꿨는가', () => {
        it('새로 만든 분석(done)의 시각이 seed와 다르면 그 시각을 싣는다', async () => {
            mockSubmit.mockResolvedValueOnce({
                status: 'done',
                result: FRESH,
                lockedInfoDepth: [],
            });
            const { result } = renderHook(() => useAnalysis(seedOptions()), {
                wrapper: makeWrapper(),
            });

            await waitFor(() =>
                expect(result.current.seedReplacedAt).toBe(
                    '2026-12-20T05:00:00.000Z'
                )
            );
        });

        it('캐시 히트(cached)면 시각이 달라도 싣지 않는다', async () => {
            mockSubmit.mockResolvedValueOnce({
                status: 'cached',
                result: FRESH,
                lockedInfoDepth: [],
            });
            const { result } = renderHook(() => useAnalysis(seedOptions()), {
                wrapper: makeWrapper(),
            });

            await waitFor(() =>
                expect(result.current.isSeedRefreshing).toBe(false)
            );
            expect(result.current.seedReplacedAt).toBeNull();
        });

        it('새로 만든 분석에 시각이 없으면(옛 항목) 싣지 않는다', async () => {
            mockSubmit.mockResolvedValueOnce({
                status: 'done',
                result: { ...FRESH, analyzedAt: undefined },
                lockedInfoDepth: [],
            });
            const { result } = renderHook(() => useAnalysis(seedOptions()), {
                wrapper: makeWrapper(),
            });

            await waitFor(() =>
                expect(result.current.isSeedRefreshing).toBe(false)
            );
            expect(result.current.seedReplacedAt).toBeNull();
        });

        it('새로 만든 분석이라도 seed와 시각이 같으면 싣지 않는다', async () => {
            mockSubmit.mockResolvedValueOnce({
                status: 'done',
                result: { ...FRESH, analyzedAt: SEED.analyzedAt },
                lockedInfoDepth: [],
            });
            const { result } = renderHook(() => useAnalysis(seedOptions()), {
                wrapper: makeWrapper(),
            });

            await waitFor(() =>
                expect(result.current.isSeedRefreshing).toBe(false)
            );
            expect(result.current.seedReplacedAt).toBeNull();
        });

        it('일반 제출(seed 없음)의 새 분석은 싣지 않는다', async () => {
            mockSubmit.mockResolvedValueOnce({
                status: 'done',
                result: FRESH,
                lockedInfoDepth: [],
            });
            const { result } = renderHook(
                () => useAnalysis(seedOptions({ hasCachedSeed: false })),
                { wrapper: makeWrapper() }
            );

            await waitFor(() =>
                expect(result.current.analysis.summary).toBe('새로 받은 분석')
            );
            expect(result.current.seedReplacedAt).toBeNull();
        });

        it('다음 일반 제출이 시작되면 비운다', async () => {
            mockSubmit.mockResolvedValueOnce({
                status: 'done',
                result: FRESH,
                lockedInfoDepth: [],
            });
            const { result } = renderHook(() => useAnalysis(seedOptions()), {
                wrapper: makeWrapper(),
            });
            await waitFor(() =>
                expect(result.current.seedReplacedAt).not.toBeNull()
            );

            deferSubmit();
            act(() => {
                result.current.handleReanalyze();
            });

            await waitFor(() => expect(result.current.isAnalyzing).toBe(true));
            expect(result.current.seedReplacedAt).toBeNull();
        });
    });

    describe('먼저 온 지난 분석(past)', () => {
        const PAST_PAYLOAD = {
            result: { summary: '지난 분석', analyzedAt: SEED.analyzedAt },
            lockedInfoDepth: [],
            meter: { state: 'revealed' },
        };

        function sendPast(payload: unknown): void {
            const options = defined(mockSubmit.mock.lastCall)[0] as {
                onPast?: (past: unknown) => void;
            };
            act(() => options.onPast?.(payload));
        }

        it.each([true, false])(
            '새 분석을 기다리는 동안 지난 분석을 열린 깊이로 보인다(seed %s)',
            async hasCachedSeed => {
                const submit = deferSubmit();
                const { result } = renderHook(
                    () =>
                        useAnalysis(
                            seedOptions({ hasCachedSeed, tier: 'free' })
                        ),
                    { wrapper: makeWrapper() }
                );
                await waitFor(() =>
                    expect(mockSubmit).toHaveBeenCalledTimes(1)
                );

                sendPast(PAST_PAYLOAD);

                expect(result.current).toMatchObject({
                    lockedInfoDepth: [],
                    meter: 'revealed',
                    isAnalyzing: false,
                    isInstantResponse: true,
                    isSeedRefreshing: false,
                    isSeedRequestInFlight: true,
                });
                expect(result.current.analysis.summary).toBe('지난 분석');

                act(() =>
                    submit.resolve({
                        status: 'done',
                        result: FRESH,
                        lockedInfoDepth: [],
                        meter: { state: 'revealed' },
                    })
                );
                await waitFor(() =>
                    expect(result.current.seedReplacedAt).toBe(FRESH.analyzedAt)
                );
                expect(result.current.analysis.summary).toBe('새로 받은 분석');
                expect(result.current.isSeedRequestInFlight).toBe(false);
            }
        );

        it('지난 분석이 먼저 온 뒤 실패하면 그 분석을 두고 오류를 알린다', async () => {
            const submit = deferSubmit();
            const { result } = renderHook(
                () => useAnalysis(seedOptions({ tier: 'free' })),
                { wrapper: makeWrapper() }
            );
            await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));
            sendPast(PAST_PAYLOAD);

            act(() => submit.reject(new Error('만들지 못했어요')));

            await waitFor(() =>
                expect(result.current.analysisError).toBe('만들지 못했어요')
            );
            expect(result.current.analysis.summary).toBe('지난 분석');
        });

        it('지난 분석 seed 위의 갱신이 실패하면 seed를 두고 오류를 알린다', async () => {
            mockSubmit.mockRejectedValueOnce(new Error('만들지 못했어요'));
            const { result } = renderHook(
                () => useAnalysis({ ...seedOptions(), isPastSeed: true }),
                { wrapper: makeWrapper() }
            );
            await waitFor(() =>
                expect(result.current.analysisError).toBe('만들지 못했어요')
            );
            expect(result.current.analysis.summary).toBe('캐시에 있던 분석');
        });

        it('결과가 없는 본문은 버리고 계속 기다린다', async () => {
            deferSubmit();
            const { result } = renderHook(
                () => useAnalysis(seedOptions({ tier: 'free' })),
                { wrapper: makeWrapper() }
            );
            await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));

            sendPast({ result: null });

            expect(result.current.analysis.summary).toBe('캐시에 있던 분석');
            expect(result.current.isSeedRefreshing).toBe(true);
        });
    });

    describe('지금 동작을 유지하는 경로', () => {
        it('게이트가 닫혀 있으면 seed가 있어도 캐시 전용 조회를 보내고 조용한 제출로 세지 않는다', async () => {
            deferSubmit();
            const { result } = renderHook(
                () =>
                    useAnalysis(
                        seedOptions({ autoRunAllowed: false, tier: 'free' })
                    ),
                { wrapper: makeWrapper() }
            );

            await waitFor(() => expect(mockSubmit).toHaveBeenCalledTimes(1));
            expect(mockSubmit.mock.calls.map(paramsOf)).toEqual([
                expect.objectContaining({ cacheOnly: true }),
            ]);
            expect(result.current.isAnalyzing).toBe(false);
            expect(result.current.isSeedRequestInFlight).toBe(false);
        });

        it('닫힌 게이트가 미스 뒤에 열려도 seed를 둔 채 조용히 받는다', async () => {
            mockSubmit.mockResolvedValueOnce({ status: 'miss_no_trigger' });
            const { result, rerender } = renderHook(
                ({ allowed }: { allowed: boolean }) =>
                    useAnalysis(
                        seedOptions({ autoRunAllowed: allowed, tier: 'free' })
                    ),
                { wrapper: makeWrapper(), initialProps: { allowed: false } }
            );
            await waitFor(() =>
                expect(result.current.isAwaitingInteraction).toBe(true)
            );
            // 입력을 기다리는 동안 잠긴 줄은 아직 정해지지 않았다.
            expect(result.current.isSeedRefreshing).toBe(true);

            deferSubmit();
            rerender({ allowed: true });

            await waitFor(() =>
                expect(result.current.isSeedRequestInFlight).toBe(true)
            );
            expect(result.current.isAnalyzing).toBe(false);
            expect(result.current.analysis.summary).toBe('캐시에 있던 분석');
        });

        it('tier가 바뀌면 일반 제출로 다시 분석해 분석 중이 된다', async () => {
            mockSubmit.mockResolvedValueOnce({
                status: 'cached',
                result: FRESH,
                lockedInfoDepth: [],
            });
            const { result, rerender } = renderHook(
                ({ tier }: { tier: Tier }) =>
                    useAnalysis(seedOptions({ tier })),
                { wrapper: makeWrapper(), initialProps: { tier: 'member' } }
            );
            await waitFor(() =>
                expect(result.current.isSeedRefreshing).toBe(false)
            );

            deferSubmit();
            rerender({ tier: 'free' });

            await waitFor(() => expect(result.current.isAnalyzing).toBe(true));
            expect(result.current.isSeedRequestInFlight).toBe(false);
            expect(result.current.analysisResult).toBeNull();
        });
    });
});
