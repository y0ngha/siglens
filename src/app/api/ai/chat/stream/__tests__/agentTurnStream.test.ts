const {
    runTurn,
    appendMessages,
    setTurnAt,
    executorOptions,
    recordGuestChatTurn,
    guestLogActive,
} = vi.hoisted(() => ({
    recordGuestChatTurn: vi.fn(),
    guestLogActive: vi.fn(() => false),
    runTurn: vi.fn(),
    appendMessages: vi.fn(),
    setTurnAt: vi.fn(),
    executorOptions: {
        runtime: undefined as unknown,
        onChart: undefined as
            | ((
                  call: { name: string; args: Record<string, unknown> },
                  p: Promise<unknown>
              ) => void)
            | undefined,
    },
}));

vi.mock('@/app/api/ai/chat/stream/_lib/recordGuestChatTurn', () => ({
    recordGuestChatTurn,
}));
vi.mock('@/shared/api/guestChatLogEnabled', () => ({
    isGuestChatLogActive: guestLogActive,
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<object>()),
    runAgentTurn: runTurn,
}));
vi.mock('@/entities/llm-provider/api/agent/getAgentProvider', () => ({
    getAgentProvider: () => vi.fn(),
}));
vi.mock('@/app/api/ai/chat/counters', () => ({
    agentGlobalLimitsFromEnv: () => undefined,
    createAgentCounters: () => ({}),
}));
vi.mock('@/features/agent-tools/server/createToolExecutor', () => ({
    createToolExecutor: (
        runtime: unknown,
        options?: { onChart?: typeof executorOptions.onChart }
    ) => {
        executorOptions.runtime = runtime;
        executorOptions.onChart = options?.onChart;
        return vi.fn();
    },
    availableToolNames: () => new Set(['get_quote']),
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AgentTurnError } from '@/app/api/ai/chat/agentEventStream';
import {
    agentTurnStream,
    appendOrNotFound,
    STOP_POLL_INTERVAL_MS,
    type AgentTurnStreamParams,
} from '@/app/api/ai/chat/stream/_lib/agentTurnStream';
import type { ReadyTurn } from '@/app/api/ai/chat/stream/_lib/prepareTurn';
import type { TurnSlot } from '@/app/api/ai/chat/stream/_lib/turnSlots';
import { AGENT_MODEL } from '@/entities/llm-provider/api/agent/router';
import {
    AGENT_TOOLSET_VERSION,
    SIGLENS_AGENT_TOOL_SET,
} from '@/features/agent-tools/spec/agentToolSet';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';

const OK_TURN = {
    ok: true,
    assistant: { role: 'assistant', content: 'hi' },
    intermediate: [],
    usage: { steps: 1, ms: 5 },
    stopReason: 'end',
    remaining: { turns: 59, fresh: 6, search: 5 },
    promptVersion: 'v',
    toolsUsed: [],
};

const FK_ERROR = Object.assign(new Error('fk'), { cause: { code: '23503' } });

const CHART_BLOCK = {
    version: 1,
    symbol: 'QQQ',
    timeframe: '1Day',
    marketProfile: 'us-equity',
    bars: [{ time: 0, open: 1, high: 1, low: 1, close: 1, volume: 1 }],
    overlays: [],
    overlayColors: {},
    overlayLabels: {},
    analyzedAt: null,
};

const memberTurn = (): ReadyTurn => ({
    repo: { appendMessages, setTurnAt } as unknown as NonNullable<
        ReadyTurn['repo']
    >,
    conversationId: 'c1',
    userMessage: 'q',
    userImages: [],
    userMessageId: 'u1',
    userMessageSeq: 1,
    turnAtRowId: 'u1',
    history: [],
    earlierAnalyses: [],
    portfolioSymbols: [],
});

/** park 호출과 그 해제를 기록하는 슬롯 — 호출 순서는 이벤트 로그로 단언한다. */
const recordingSlot = (): {
    slot: TurnSlot;
    log: string[];
} => {
    const log: string[] = [];
    return {
        log,
        slot: {
            release: () => log.push('release'),
            park: () => {
                log.push('park');
                return () => log.push('unpark');
            },
        },
    };
};

const start = (
    overrides: Partial<AgentTurnStreamParams> = {}
): {
    stream: ReadableStream<Uint8Array>;
    release: ReturnType<typeof vi.fn>;
} => {
    const release = vi.fn(async () => {});
    const stream = agentTurnStream({
        turn: memberTurn(),
        subject: 'u1',
        guest: false,
        tier: 'member',
        locale: 'ko',
        timeZone: undefined,
        release,
        slot: recordingSlot().slot,
        queuedMs: 0,
        stopRequested: async () => false,
        startedAt: Date.now(),
        ...overrides,
    });
    return { stream, release };
};

const readAll = async (stream: ReadableStream<Uint8Array>): Promise<string> =>
    new Response(stream).text();

afterEach(() => vi.restoreAllMocks());

describe('appendOrNotFound', () => {
    const repo = { appendMessages } as unknown as NonNullable<
        ReadyTurn['repo']
    >;

    beforeEach(() => vi.clearAllMocks());

    it('저장 결과를 그대로 돌려준다', async () => {
        appendMessages.mockResolvedValue([{ id: 'm1' }]);
        expect(await appendOrNotFound(repo, 'c1', [])).toEqual([{ id: 'm1' }]);
    });

    it('FK 위반은 AgentTurnError(not_found)로 바꾼다', async () => {
        appendMessages.mockRejectedValue(FK_ERROR);
        await expect(appendOrNotFound(repo, 'c1', [])).rejects.toEqual(
            new AgentTurnError('not_found')
        );
    });

    it('그 밖의 오류는 그대로 던진다', async () => {
        const boom = new Error('db down');
        appendMessages.mockRejectedValue(boom);
        await expect(appendOrNotFound(repo, 'c1', [])).rejects.toBe(boom);
    });
});

describe('agentTurnStream', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        appendMessages.mockImplementation(async (_c: string, rows: unknown[]) =>
            rows.map((r, i) => ({ ...(r as object), id: `a${i}`, seq: i + 2 }))
        );
        runTurn.mockResolvedValue(OK_TURN);
    });

    it('사용자의 시간대를 core와 도구 실행기에 같은 값으로 넘긴다', async () => {
        const { stream } = start({ timeZone: 'Europe/London' });
        await readAll(stream);
        expect(executorOptions.runtime).toMatchObject({
            userTimeZone: 'Europe/London',
        });
        expect(runTurn).toHaveBeenCalledWith(
            expect.objectContaining({ timeZone: 'Europe/London' }),
            expect.anything()
        );
    });

    it('성공: done 프레임을 보내고 release를 정확히 한 번 부른다', async () => {
        const { stream, release } = start();
        const text = await readAll(stream);
        expect(text).toContain('event: done');
        expect(text).toContain('"assistantMessageId":"a0"');
        expect(release).toHaveBeenCalledTimes(1);
    });

    it('이전 답변이 낸 후속 질문 칩은 done에서 빼고, 저장하는 원문은 그대로 둔다', async () => {
        const content = '본문\n\n[[followups]] 실적은? | 뉴스는? | 옵션은?';
        runTurn.mockResolvedValue({
            ...OK_TURN,
            assistant: { role: 'assistant', content },
        });
        const text = await readAll(
            start({
                turn: {
                    ...memberTurn(),
                    history: [
                        {
                            role: 'user',
                            content: '질문\n[[followups]] 뉴스는?',
                        },
                        {
                            role: 'assistant',
                            content: '앞 답\n[[followups]] 실적은?',
                        },
                    ],
                },
            }).stream
        );
        expect(text).toContain('"followUps":["뉴스는?","옵션은?"]');
        expect(appendMessages).toHaveBeenCalledWith(
            'c1',
            expect.arrayContaining([expect.objectContaining({ content })])
        );
    });

    it('이전 턴에서 도구를 부르는 단계가 쓴 칩은 비교하지 않는다(저장된 대화와 같은 판정)', async () => {
        runTurn.mockResolvedValue({
            ...OK_TURN,
            assistant: {
                role: 'assistant',
                content: '본문\n[[followups]] 실적은? | 뉴스는?',
            },
        });
        const text = await readAll(
            start({
                turn: {
                    ...memberTurn(),
                    history: [
                        {
                            role: 'assistant',
                            content: '조회\n[[followups]] 실적은?',
                            toolCalls: [
                                { id: 't', name: 'get_quote', args: {} },
                            ],
                        },
                    ],
                },
            }).stream
        );
        expect(text).toContain('"followUps":["실적은?","뉴스는?"]');
    });

    it('KRX 세션 스펙을 runAgentTurn에 넘긴다', async () => {
        await readAll(start().stream);
        expect(runTurn).toHaveBeenCalledWith(
            expect.objectContaining({ krSession: KR_EQUITY_SESSION }),
            expect.anything()
        );
    });

    describe('턴 시각 저장', () => {
        const AT = '2026-11-20T14:09:00.000Z';
        const savedFor = (id: string) =>
            setTurnAt.mock.calls.filter(call => call[1] === id);

        beforeEach(() => {
            setTurnAt.mockResolvedValue(undefined);
        });

        it('성공: 대화 id·user 행 id와 돌려받은 시각으로 한 번 저장한다', async () => {
            runTurn.mockResolvedValue({ ...OK_TURN, turnAt: AT });
            await readAll(start().stream);
            expect(savedFor('u1')).toEqual([['c1', 'u1', AT]]);
        });

        it('중단(aborted) 결과에도 저장한다', async () => {
            runTurn.mockResolvedValue({
                ok: false,
                error: 'aborted',
                turnAt: AT,
            });
            const { stream } = start();
            const text = await readAll(stream);
            expect(savedFor('u1')).toEqual([['c1', 'u1', AT]]);
            expect(text).toContain('"code":"aborted"');
        });

        it('regenerate: 다시 쓰는 마지막 user 행 id에 덮어쓴다', async () => {
            runTurn.mockResolvedValue({ ...OK_TURN, turnAt: AT });
            await readAll(
                start({
                    turn: {
                        ...memberTurn(),
                        userMessageId: null,
                        userMessageSeq: null,
                        turnAtRowId: 'last-user-row',
                    },
                }).stream
            );
            expect(savedFor('last-user-row')).toEqual([
                ['c1', 'last-user-row', AT],
            ]);
            expect(savedFor('u1')).toEqual([]);
        });

        it('게스트(저장 행 없음)는 저장하지 않는다', async () => {
            runTurn.mockResolvedValue({ ...OK_TURN, turnAt: AT });
            await readAll(
                start({
                    turn: {
                        ...memberTurn(),
                        repo: null,
                        conversationId: null,
                        turnAtRowId: null,
                    },
                    guest: true,
                }).stream
            );
            expect(setTurnAt).not.toHaveBeenCalled();
        });

        it('게이트 거절처럼 시각이 없는 결과는 저장하지 않는다', async () => {
            runTurn.mockResolvedValue({ ok: false, error: 'turn_limit' });
            await readAll(start().stream);
            expect(setTurnAt).not.toHaveBeenCalled();
        });

        it('저장이 거절돼도 턴은 성공하고 경고만 남긴다', async () => {
            runTurn.mockResolvedValue({ ...OK_TURN, turnAt: AT });
            setTurnAt.mockRejectedValue(new Error('db down'));
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
            const { stream, release } = start();
            const text = await readAll(stream);
            expect(text).toContain('event: done');
            expect(text).not.toContain('event: error');
            expect(warn).toHaveBeenCalledWith(
                '[agent] turn time save failed:',
                expect.any(Error)
            );
            expect(release).toHaveBeenCalledTimes(1);
        });
    });

    it('전역 web_search 예산은 게이트가 아니라 실행기가 차감하도록 core에 알린다', async () => {
        await readAll(start().stream);
        expect(runTurn).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ webSearchMetering: 'executor' })
        );
    });

    it('이 대화의 이전 분석을 도구 실행기 런타임에 넘긴다(sinceEarlier의 기준)', async () => {
        const earlierAnalyses = [
            {
                symbol: 'AAPL',
                generatedAt: '2026-11-18T14:00:00.000Z',
                analysis: { trend: 'bullish' },
                seq: 4,
            },
        ];
        await readAll(
            start({ turn: { ...memberTurn(), earlierAnalyses } }).stream
        );
        expect(executorOptions.runtime).toMatchObject({ earlierAnalyses });
    });

    it('이번 턴 이미지는 base64로 runAgentTurn의 userImages에 실리고, 없으면 키가 없다', async () => {
        const bytes = Buffer.from([1, 2, 3, 4, 5]);
        const { stream } = start({
            turn: {
                ...memberTurn(),
                userImages: [
                    { mediaType: 'image/webp', bytes, width: 1, height: 1 },
                ],
            },
        });
        await readAll(stream);
        expect(runTurn.mock.calls.at(-1)?.[0]).toMatchObject({
            userImages: [
                { mediaType: 'image/webp', data: bytes.toString('base64') },
            ],
        });

        await readAll(start().stream);
        expect(runTurn.mock.calls.at(-1)?.[0]).not.toHaveProperty('userImages');
    });

    it('도구가 낸 차트 블록을 chart 프레임으로 보내고 그 도구 행에 저장한다', async () => {
        const block = {
            version: 1,
            symbol: 'QQQ',
            timeframe: '1Day',
            marketProfile: 'us-equity',
            bars: [{ time: 0, open: 1, high: 1, low: 1, close: 1, volume: 1 }],
            overlays: [],
            overlayColors: {},
            overlayLabels: {},
            analyzedAt: null,
        };
        const args = { symbol: 'QQQ', timeframe: '1Day' };
        runTurn.mockImplementation(
            async (
                _params: unknown,
                deps: { onEvent: (e: Record<string, unknown>) => void }
            ) => {
                deps.onEvent({
                    type: 'tool_start',
                    id: 'call-1',
                    name: 'get_bars_indicators',
                    args,
                });
                executorOptions.onChart?.(
                    { name: 'get_bars_indicators', args },
                    Promise.resolve(block)
                );
                deps.onEvent({
                    type: 'tool_end',
                    id: 'call-1',
                    name: 'get_bars_indicators',
                    status: 'ok',
                    ms: 1,
                    summary: '',
                });
                return {
                    ...OK_TURN,
                    intermediate: [
                        {
                            role: 'assistant',
                            content: '',
                            toolCalls: [
                                {
                                    id: 'call-1',
                                    name: 'get_bars_indicators',
                                    args,
                                },
                            ],
                        },
                        {
                            role: 'tool',
                            content: '{}',
                            toolCallId: 'call-1',
                            toolName: 'get_bars_indicators',
                        },
                    ],
                };
            }
        );
        const { stream } = start();
        const text = await readAll(stream);
        expect(text).toContain('event: chart');
        expect(text).toContain('"id":"call-1"');
        expect(text.indexOf('event: chart')).toBeLessThan(
            text.indexOf('event: done')
        );
        expect(appendMessages).toHaveBeenCalledWith('c1', [
            expect.not.objectContaining({ chart: expect.anything() }),
            expect.objectContaining({ role: 'tool', chart: block }),
            expect.objectContaining({ role: 'assistant', content: 'hi' }),
        ]);
    });

    it('가격대 알림 제안 카드도 같은 chart 프레임으로 가고 그 도구 행에 저장된다(차트로 읽히지 않는다)', async () => {
        const block = {
            version: 1,
            kind: 'price_alert_proposal',
            token: 'body.signature',
            name: '애플',
            proposal: {
                proposalId: '5b1f7c1e-3d41-4a6a-9a5c-0a3b6f7d9e10',
                subject: 'subject-hash',
                symbol: 'AAPL',
                market: 'us',
                condition: { kind: 'close_below', level: 180 },
                basis: 'price_level',
                analysisAt: null,
                referenceClose: 190,
                quoteAt: null,
                startsAfterSession: '2026-11-24',
                expiresOn: '2026-12-24',
                exp: 1_795_000_000,
            },
        };
        const args = { symbol: 'AAPL', basis: 'price_below', price: 180 };
        runTurn.mockImplementation(
            async (
                _params: unknown,
                deps: { onEvent: (e: Record<string, unknown>) => void }
            ) => {
                deps.onEvent({
                    type: 'tool_start',
                    id: 'call-p',
                    name: 'propose_price_alert',
                    args,
                });
                executorOptions.onChart?.(
                    { name: 'propose_price_alert', args },
                    Promise.resolve(block)
                );
                deps.onEvent({
                    type: 'tool_end',
                    id: 'call-p',
                    name: 'propose_price_alert',
                    status: 'ok',
                    ms: 1,
                    summary: '',
                });
                return {
                    ...OK_TURN,
                    intermediate: [
                        {
                            role: 'assistant',
                            content: '',
                            toolCalls: [
                                {
                                    id: 'call-p',
                                    name: 'propose_price_alert',
                                    args,
                                },
                            ],
                        },
                        {
                            role: 'tool',
                            content: '{}',
                            toolCallId: 'call-p',
                            toolName: 'propose_price_alert',
                        },
                    ],
                };
            }
        );

        const text = await readAll(start().stream);

        expect(text).toContain('event: chart');
        expect(text).toContain('"kind":"price_alert_proposal"');
        expect(text.indexOf('event: chart')).toBeLessThan(
            text.indexOf('event: done')
        );
        expect(appendMessages).toHaveBeenCalledWith('c1', [
            expect.not.objectContaining({ chart: expect.anything() }),
            expect.objectContaining({ role: 'tool', chart: block }),
            expect.objectContaining({ role: 'assistant', content: 'hi' }),
        ]);
    });

    it('에이전트 턴은 siglens가 소유한 도구 모음으로 돈다', async () => {
        runTurn.mockResolvedValue(OK_TURN);

        await readAll(start().stream);

        expect(runTurn).toHaveBeenCalledWith(
            expect.objectContaining({
                toolSet: SIGLENS_AGENT_TOOL_SET,
                availableTools: new Set(['get_quote']),
            }),
            expect.anything()
        );
    });

    it('실패한 도구(tool_end error)의 블록은 프레임으로도 저장으로도 내지 않는다', async () => {
        const args = { symbol: 'QQQ', timeframe: '1Day' };
        runTurn.mockImplementation(
            async (
                _params: unknown,
                deps: { onEvent: (e: Record<string, unknown>) => void }
            ) => {
                deps.onEvent({
                    type: 'tool_start',
                    id: 'call-1',
                    name: 'get_bars_indicators',
                    args,
                });
                executorOptions.onChart?.(
                    { name: 'get_bars_indicators', args },
                    Promise.resolve(CHART_BLOCK)
                );
                deps.onEvent({
                    type: 'tool_end',
                    id: 'call-1',
                    name: 'get_bars_indicators',
                    status: 'error',
                    ms: 1,
                    summary: '',
                });
                return {
                    ...OK_TURN,
                    intermediate: [
                        {
                            role: 'tool',
                            content: '{"error":"tool_failed"}',
                            toolCallId: 'call-1',
                            toolName: 'get_bars_indicators',
                        },
                    ],
                };
            }
        );
        const { stream } = start();
        const text = await readAll(stream);
        expect(text).not.toContain('event: chart');
        expect(appendMessages).toHaveBeenCalledWith('c1', [
            expect.not.objectContaining({ chart: expect.anything() }),
            expect.objectContaining({ role: 'assistant' }),
        ]);
    });

    it('턴이 실패하면 기다리던 블록도 프레임으로 내지 않는다', async () => {
        const args = { symbol: 'QQQ', timeframe: '1Day' };
        const late = Promise.withResolvers<unknown>();
        runTurn.mockImplementation(
            async (
                _params: unknown,
                deps: { onEvent: (e: Record<string, unknown>) => void }
            ) => {
                deps.onEvent({
                    type: 'tool_start',
                    id: 'call-1',
                    name: 'get_bars_indicators',
                    args,
                });
                executorOptions.onChart?.(
                    { name: 'get_bars_indicators', args },
                    late.promise
                );
                deps.onEvent({
                    type: 'tool_end',
                    id: 'call-1',
                    name: 'get_bars_indicators',
                    status: 'ok',
                    ms: 1,
                    summary: '',
                });
                return { ok: false, error: 'deadline' };
            }
        );
        const { stream } = start();
        const text = await readAll(stream);
        late.resolve(CHART_BLOCK);
        await late.promise;
        expect(text).toContain('event: error');
        expect(text).not.toContain('event: chart');
    });

    it('부분 답변: 실패 코드에 맞는 상태로 저장하고 에러 프레임을 보낸다', async () => {
        runTurn.mockResolvedValue({
            ok: false,
            error: 'deadline',
            partialText: '  절반  ',
        });
        const { stream, release } = start();
        const text = await readAll(stream);
        expect(appendMessages).toHaveBeenCalledWith('c1', [
            {
                role: 'assistant',
                content: '절반',
                modelId: AGENT_MODEL,
                status: 'aborted',
            },
        ]);
        expect(text).toContain('"code":"deadline"');
        expect(release).toHaveBeenCalledTimes(1);
    });

    it('부분 답변 저장 중 FK 위반이면 not_found 프레임으로 알린다', async () => {
        runTurn.mockResolvedValue({
            ok: false,
            error: 'aborted',
            partialText: 'x',
        });
        appendMessages.mockRejectedValue(FK_ERROR);
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const { stream } = start();
        const text = await readAll(stream);
        expect(text).toContain('"code":"not_found"');
        expect(text).not.toContain('fk');
    });

    it('게스트는 부분 답변이 있어도 저장하지 않는다', async () => {
        runTurn.mockResolvedValue({
            ok: false,
            error: 'aborted',
            partialText: 'x',
        });
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const { stream } = start({
            turn: { ...memberTurn(), repo: null, conversationId: null },
            guest: true,
        });
        await readAll(stream);
        expect(appendMessages).not.toHaveBeenCalled();
    });

    it('턴이 던지면 server_error 프레임을 보내고 release를 한 번 부른다', async () => {
        runTurn.mockRejectedValue(new Error('provider exploded'));
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const { stream, release } = start();
        const text = await readAll(stream);
        expect(text).toContain('"code":"server_error"');
        expect(text).not.toContain('provider exploded');
        expect(release).toHaveBeenCalledTimes(1);
    });

    /** signal이 중단되면 `aborted`로, 아니면 `finish()`를 부를 때 성공 결과로 끝나는 턴. */
    const pendingTurn = (): {
        seen: () => AbortSignal | undefined;
        finish: () => void;
    } => {
        let seenSignal: AbortSignal | undefined;
        let finish = (): void => {};
        runTurn.mockImplementation(
            (input: { signal: AbortSignal }) =>
                new Promise(resolve => {
                    seenSignal = input.signal;
                    finish = () => resolve(OK_TURN);
                    input.signal.addEventListener('abort', () =>
                        resolve({ ok: false, error: 'aborted' })
                    );
                })
        );
        return { seen: () => seenSignal, finish: () => finish() };
    };

    it('클라이언트가 끊어도 중지가 없으면 턴을 끝까지 돌려 답을 저장하고 release를 한 번 부른다', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        try {
            const turn = pendingTurn();
            const stopRequested = vi.fn(async () => false);
            const { stream, release } = start({ stopRequested });
            const reader = stream.getReader();
            await reader.read();
            await reader.cancel();
            await vi.advanceTimersByTimeAsync(STOP_POLL_INTERVAL_MS * 2);
            expect(turn.seen()?.aborted).toBe(false);
            expect(stopRequested).toHaveBeenCalled();
            turn.finish();
            await vi.waitFor(() => expect(release).toHaveBeenCalledTimes(1));
            expect(appendMessages).toHaveBeenCalledWith(
                'c1',
                expect.arrayContaining([
                    expect.objectContaining({
                        role: 'assistant',
                        content: 'hi',
                    }),
                ])
            );
            // 끝난 턴은 더 묻지 않는다.
            const calls = stopRequested.mock.calls.length;
            await vi.advanceTimersByTimeAsync(STOP_POLL_INTERVAL_MS * 3);
            expect(stopRequested).toHaveBeenCalledTimes(calls);
        } finally {
            vi.useRealTimers();
        }
    });

    it('연결이 살아 있는 동안은 중지 표시를 묻지 않는다', async () => {
        const stopRequested = vi.fn(async () => true);
        const { stream } = start({ stopRequested });
        await readAll(stream);
        expect(stopRequested).not.toHaveBeenCalled();
    });

    it('끊긴 뒤 중지 표시가 보이면 턴 signal을 중단하고 release를 한 번 부른다', async () => {
        const turn = pendingTurn();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const { stream, release } = start({ stopRequested: async () => true });
        const reader = stream.getReader();
        await reader.read();
        await reader.cancel();
        await vi.waitFor(() => expect(release).toHaveBeenCalledTimes(1));
        expect(turn.seen()?.aborted).toBe(true);
    });

    describe('새 분석 대기 중 슬롯 주차', () => {
        const toolEvents = (
            deps: { onEvent: (e: Record<string, unknown>) => void },
            events: Array<Record<string, unknown>>
        ): void => events.forEach(deps.onEvent);

        it('run_fresh_analysis의 tool_start에서 주차하고 같은 호출의 tool_end에서 푼다', async () => {
            const { slot, log } = recordingSlot();
            runTurn.mockImplementation(
                async (
                    _i: unknown,
                    deps: { onEvent: (e: Record<string, unknown>) => void }
                ) => {
                    toolEvents(deps, [
                        {
                            type: 'tool_start',
                            id: 'f1',
                            name: 'run_fresh_analysis',
                            args: {},
                        },
                    ]);
                    log.push('waiting');
                    toolEvents(deps, [
                        {
                            type: 'tool_end',
                            id: 'f1',
                            name: 'run_fresh_analysis',
                            status: 'ok',
                            ms: 5,
                        },
                    ]);
                    return OK_TURN;
                }
            );
            await readAll(start({ slot }).stream);
            expect(log).toEqual(['park', 'waiting', 'unpark']);
        });

        it('다른 도구는 주차하지 않는다', async () => {
            const { slot, log } = recordingSlot();
            runTurn.mockImplementation(
                async (
                    _i: unknown,
                    deps: { onEvent: (e: Record<string, unknown>) => void }
                ) => {
                    toolEvents(deps, [
                        {
                            type: 'tool_start',
                            id: 'q1',
                            name: 'get_quote',
                            args: {},
                        },
                        {
                            type: 'tool_end',
                            id: 'q1',
                            name: 'get_quote',
                            status: 'ok',
                            ms: 5,
                        },
                    ]);
                    return OK_TURN;
                }
            );
            await readAll(start({ slot }).stream);
            expect(log).toEqual([]);
        });

        it('동시에 도는 분석은 호출마다 따로 주차하고, 한 호출의 tool_end는 그 호출만 푼다', async () => {
            const parks: string[] = [];
            const slot: TurnSlot = {
                release: () => {},
                park: () => {
                    const n = parks.length + 1;
                    parks.push(`park${n}`);
                    return () => parks.push(`unpark${n}`);
                },
            };
            runTurn.mockImplementation(
                async (
                    _i: unknown,
                    deps: { onEvent: (e: Record<string, unknown>) => void }
                ) => {
                    toolEvents(deps, [
                        {
                            type: 'tool_start',
                            id: 'f1',
                            name: 'run_fresh_analysis',
                            args: {},
                        },
                        {
                            type: 'tool_start',
                            id: 'f2',
                            name: 'run_fresh_analysis',
                            args: {},
                        },
                        {
                            type: 'tool_end',
                            id: 'f2',
                            name: 'run_fresh_analysis',
                            status: 'ok',
                            ms: 5,
                        },
                    ]);
                    return OK_TURN;
                }
            );
            await readAll(start({ slot }).stream);
            // f2(두 번째 park)만 tool_end로 풀렸고, f1은 턴이 끝날 때 마저 풀린다.
            expect(parks).toEqual(['park1', 'park2', 'unpark2', 'unpark1']);
        });

        it('같은 id의 tool_start가 다시 오면 앞 주차를 먼저 풀어 새지 않는다', async () => {
            const log: string[] = [];
            const slot: TurnSlot = {
                release: () => {},
                park: () => {
                    const n = log.filter(l => l.startsWith('park')).length + 1;
                    log.push(`park${n}`);
                    return () => log.push(`unpark${n}`);
                },
            };
            runTurn.mockImplementation(
                async (
                    _i: unknown,
                    deps: { onEvent: (e: Record<string, unknown>) => void }
                ) => {
                    toolEvents(
                        deps,
                        ['first', 'again'].map(() => ({
                            type: 'tool_start',
                            id: 'dup',
                            name: 'run_fresh_analysis',
                            args: {},
                        }))
                    );
                    return OK_TURN;
                }
            );
            await readAll(start({ slot }).stream);
            // 첫 주차는 두 번째 tool_start에서, 두 번째 주차는 턴 종료 때 풀린다.
            expect(log).toEqual(['park1', 'unpark1', 'park2', 'unpark2']);
        });

        it('tool_end가 오지 않아도 release 전에 푼다 — 턴이 던져도 마찬가지', async () => {
            const { slot, log } = recordingSlot();
            const release = vi.fn(async () => {
                log.push('release');
            });
            runTurn.mockImplementation(
                async (
                    _i: unknown,
                    deps: { onEvent: (e: Record<string, unknown>) => void }
                ) => {
                    toolEvents(deps, [
                        {
                            type: 'tool_start',
                            id: 'f1',
                            name: 'run_fresh_analysis',
                            args: {},
                        },
                    ]);
                    throw new Error('boom');
                }
            );
            vi.spyOn(console, 'error').mockImplementation(() => {});
            await readAll(start({ slot, release }).stream);
            expect(log).toEqual(['park', 'unpark', 'release']);
        });
    });

    it('[Agent] 줄에 대기 시간(queuedMs)을 싣는다', async () => {
        const info = vi.spyOn(console, 'info').mockImplementation(() => {});
        await readAll(start({ queuedMs: 4_321 }).stream);
        const line = info.mock.calls.find(([tag]) => tag === '[Agent]');
        expect(JSON.parse(String(line?.[1]))).toMatchObject({
            queuedMs: 4_321,
        });
    });

    it('[Agent] 줄에 core 프레임 버전과 함께 도구 문구 버전(toolsetVersion)을 싣는다', async () => {
        const info = vi.spyOn(console, 'info').mockImplementation(() => {});
        await readAll(start().stream);
        const line = info.mock.calls.find(([tag]) => tag === '[Agent]');
        expect(JSON.parse(String(line?.[1]))).toMatchObject({
            promptVersion: OK_TURN.promptVersion,
            toolsetVersion: AGENT_TOOLSET_VERSION,
        });
    });

    it('[Agent] 줄의 도구 호출에 빈 결과 표시를 붙이고 그 수를 emptyTools·partialTools로 싣는다', async () => {
        const info = vi.spyOn(console, 'info').mockImplementation(() => {});
        runTurn.mockImplementation(
            async (
                _i: unknown,
                deps: { onEvent: (e: Record<string, unknown>) => void }
            ) => {
                [
                    { id: 't1', name: 'get_news', ms: 10 },
                    { id: 't2', name: 'get_quote', ms: 3 },
                ].forEach(e =>
                    deps.onEvent({
                        type: 'tool_end',
                        status: 'ok',
                        summary: '',
                        ...e,
                    })
                );
                return {
                    ...OK_TURN,
                    intermediate: [
                        {
                            role: 'tool',
                            toolCallId: 't1',
                            toolName: 'get_news',
                            content: JSON.stringify({
                                found: false,
                                reason: 'not_found',
                            }),
                        },
                        {
                            role: 'tool',
                            toolCallId: 't2',
                            toolName: 'get_quote',
                            content: JSON.stringify({ price: 1 }),
                        },
                    ],
                };
            }
        );
        await readAll(start().stream);
        const line = info.mock.calls.find(([tag]) => tag === '[Agent]');
        const parsed = JSON.parse(String(line?.[1]));
        expect(parsed.toolCalls).toEqual([
            {
                name: 'get_news',
                ms: 10,
                status: 'ok',
                outcome: 'empty',
                reason: 'not_found',
            },
            { name: 'get_quote', ms: 3, status: 'ok' },
        ]);
        expect(parsed.emptyTools).toBe(1);
        expect(parsed.partialTools).toBe(0);
    });

    it('앞 턴에서 받은 숫자를 다시 쓴 답은 근거 없음으로 찍지 않고 대화에서 온 숫자로 센다', async () => {
        const info = vi.spyOn(console, 'info').mockImplementation(() => {});
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        runTurn.mockResolvedValue({
            ...OK_TURN,
            assistant: {
                role: 'assistant',
                content: '앞서 말한 대로 53.08%이고, 새로 1,234.5도 있어요.',
            },
        });
        await readAll(
            start({
                turn: {
                    ...memberTurn(),
                    history: [
                        { role: 'user', content: '외국인 비중은?' },
                        {
                            role: 'assistant',
                            content: '외국인 비중은 53.08%예요.',
                        },
                    ],
                },
            }).stream
        );
        const ungrounded = warn.mock.calls
            .map(([m]) => String(m))
            .find(m => m.includes('[agent] ungrounded numbers'));
        expect(JSON.parse(String(ungrounded))).toMatchObject({
            count: 1,
            sample: ['1,234.5'],
            fromConversation: 1,
        });
        const line = info.mock.calls.find(([tag]) => tag === '[Agent]');
        expect(JSON.parse(String(line?.[1]))).toMatchObject({
            ungroundedNumbers: 1,
            numbersFromConversation: 1,
        });
    });
});

describe('agentTurnStream 비회원 대화 저장', () => {
    const KEY = 'AAAAAAAAAAAAAAAAAAAAAA';
    const guestTurnParams = (
        overrides: Partial<AgentTurnStreamParams> = {}
    ): Partial<AgentTurnStreamParams> => ({
        turn: {
            ...memberTurn(),
            repo: null,
            conversationId: null,
            userMessage: '삼성전자 어때?',
            turnAtRowId: null,
        },
        subject: 'guest:cookie-uuid-1234',
        guest: true,
        tier: 'free',
        ...overrides,
    });

    beforeEach(() => {
        vi.clearAllMocks();
        guestLogActive.mockReturnValue(true);
        runTurn.mockResolvedValue(OK_TURN);
    });

    it('meta에 서버의 턴 시작 시각을 싣는다 — 끊긴 클라이언트가 이 턴의 답을 가르는 기준', async () => {
        const before = Date.now();
        const text = await readAll(start(guestTurnParams()).stream);
        const startedAt = Number(/"startedAt":(\d+)/.exec(text)?.[1]);
        expect(startedAt).toBeGreaterThanOrEqual(before);
        expect(startedAt).toBeLessThanOrEqual(Date.now());
    });

    it('꺼져 있으면(시행일 전이거나 스위치 꺼짐) 키를 만들지도, 저장하지도 않는다', async () => {
        guestLogActive.mockReturnValue(false);
        const text = await readAll(start(guestTurnParams()).stream);
        expect(text).not.toContain('guestConversationKey');
        expect(recordGuestChatTurn).not.toHaveBeenCalled();
    });

    it('켜져 있어도 회원 턴은 이 표에 쓰지 않는다', async () => {
        await readAll(start().stream);
        expect(recordGuestChatTurn).not.toHaveBeenCalled();
    });

    it('켜져 있으면 meta 프레임에 키를 싣고, 같은 키로 한 번 저장한다', async () => {
        const text = await readAll(start(guestTurnParams()).stream);
        const key = /"guestConversationKey":"([^"]+)"/.exec(text)?.[1];
        expect(key).toMatch(/^[A-Za-z0-9_-]{22}$/);
        expect(recordGuestChatTurn).toHaveBeenCalledTimes(1);
        expect(recordGuestChatTurn).toHaveBeenCalledWith(
            expect.objectContaining({
                conversationKey: key,
                question: '삼성전자 어때?',
                locale: 'ko',
                model: AGENT_MODEL,
                outcome: expect.objectContaining({ kind: 'answered' }),
            })
        );
    });

    it('만든 키는 쿠키 주체나 IP에서 나오지 않는다(주체 문자열을 담지 않고 매번 다르다)', async () => {
        const first = await readAll(start(guestTurnParams()).stream);
        const second = await readAll(start(guestTurnParams()).stream);
        const keyOf = (text: string): string | undefined =>
            /"guestConversationKey":"([^"]+)"/.exec(text)?.[1];
        expect(keyOf(first)).not.toBe(keyOf(second));
        expect(first).not.toContain('cookie-uuid-1234');
        expect(first).not.toContain(
            Buffer.from('cookie-uuid-1234').toString('base64url')
        );
    });

    it('클라이언트가 되돌려 준 키가 있으면 그 키를 이어 쓴다', async () => {
        const text = await readAll(
            start(guestTurnParams({ guestConversationKey: KEY })).stream
        );
        expect(text).toContain(`"guestConversationKey":"${KEY}"`);
        expect(recordGuestChatTurn).toHaveBeenCalledWith(
            expect.objectContaining({ conversationKey: KEY })
        );
    });

    it('성공 턴은 질문 사이 오간 도구 메시지와 tool_end 요약, 사용량을 함께 넘긴다', async () => {
        runTurn.mockImplementation(
            async (
                _input: unknown,
                deps: { onEvent: (event: unknown) => void }
            ) => {
                deps.onEvent({
                    type: 'tool_end',
                    id: 't1',
                    name: 'get_quote',
                    status: 'ok',
                    ms: 12,
                    summary: 'AAPL 190.1',
                });
                return {
                    ...OK_TURN,
                    intermediate: [
                        {
                            role: 'assistant',
                            content: '',
                            toolCalls: [
                                {
                                    id: 't1',
                                    name: 'get_quote',
                                    args: { s: 'A' },
                                },
                            ],
                        },
                        {
                            role: 'tool',
                            content: '{"raw":"payload"}',
                            toolCallId: 't1',
                            toolName: 'get_quote',
                        },
                    ],
                    toolsUsed: ['get_quote'],
                };
            }
        );
        await readAll(start(guestTurnParams()).stream);
        expect(recordGuestChatTurn).toHaveBeenCalledWith(
            expect.objectContaining({
                outcome: expect.objectContaining({
                    kind: 'answered',
                    toolEnds: [
                        {
                            id: 't1',
                            status: 'ok',
                            ms: 12,
                            summary: 'AAPL 190.1',
                        },
                    ],
                    intermediate: [
                        expect.objectContaining({ role: 'assistant' }),
                        expect.objectContaining({
                            role: 'tool',
                            toolCallId: 't1',
                        }),
                    ],
                    usage: expect.objectContaining({
                        steps: 1,
                        toolsUsed: ['get_quote'],
                        promptVersion: 'v',
                        stopReason: 'end',
                    }),
                }),
            })
        );
    });

    it('실패 턴도 부분 글과 사유를 넘기고, 답변 상태는 persistedStatusFor와 같다', async () => {
        runTurn.mockResolvedValue({
            ok: false,
            error: 'deadline',
            partialText: '  절반  ',
        });
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        await readAll(start(guestTurnParams()).stream);
        expect(recordGuestChatTurn).toHaveBeenCalledWith(
            expect.objectContaining({
                outcome: {
                    kind: 'failed',
                    partialText: '절반',
                    status: 'aborted',
                    errorCode: 'deadline',
                },
            })
        );
    });

    it('쿼터에 막힌 턴(부분 글 없음)도 사유와 함께 남긴다', async () => {
        runTurn.mockResolvedValue({ ok: false, error: 'turn_limit' });
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        await readAll(start(guestTurnParams()).stream);
        expect(recordGuestChatTurn).toHaveBeenCalledWith(
            expect.objectContaining({
                outcome: expect.objectContaining({
                    kind: 'failed',
                    partialText: '',
                    status: 'error',
                    errorCode: 'turn_limit',
                }),
            })
        );
    });

    it('턴이 던지면 저장하지 않는다(결과가 없다)', async () => {
        runTurn.mockRejectedValue(new Error('provider exploded'));
        vi.spyOn(console, 'error').mockImplementation(() => {});
        await readAll(start(guestTurnParams()).stream);
        expect(recordGuestChatTurn).not.toHaveBeenCalled();
    });
});
