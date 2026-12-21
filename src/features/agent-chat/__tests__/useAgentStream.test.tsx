import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMessageView } from '@/entities/chat-conversation/model';
import { useAgentStream } from '@/features/agent-chat/hooks/useAgentStream';
import { GUEST_CHAT_STORE_KEY } from '@/features/agent-chat/lib/guestChatStore';
import {
    AGENT_RESUME_WAIT_MS,
    GUEST_CHAT_RESUME_EFFECTIVE_AT,
} from '@/shared/config/guestChatResume';
import { defined } from '@/shared/test-utils/defined';

const trackAdsConversion = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/googleAds', () => ({ trackAdsConversion }));
const { getConversationAction, getGuestConversationAction } = vi.hoisted(
    () => ({
        getConversationAction: vi.fn(
            async (_id: string): Promise<unknown> => null
        ),
        getGuestConversationAction: vi.fn(
            async (_key: string): Promise<unknown> => null
        ),
    })
);
vi.mock('@/entities/chat-conversation/actions/getConversationAction', () => ({
    getConversationAction,
}));
vi.mock('@/entities/guest-chat-log/actions/getGuestConversationAction', () => ({
    getGuestConversationAction,
}));

function view(
    seq: number,
    role: ChatMessageView['role'],
    content: string
): ChatMessageView {
    return {
        id: `m${seq}`,
        seq,
        role,
        content,
        toolCalls: null,
        toolName: null,
        status: 'complete',
        createdAt: new Date(2026, 0, 1).toISOString(),
    };
}

function sse(frames: string[]): Response {
    const body = new ReadableStream<Uint8Array>({
        start(c) {
            for (const f of frames)
                c.enqueue(new TextEncoder().encode(`${f}\n\n`));
            c.close();
        },
    });
    return new Response(body, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
    });
}

/** A stream that emits some frames, then the underlying reader rejects — simulates a dropped connection (no `error` SSE frame, no abort). */
function droppedSse(frames: string[]): Response {
    const body = new ReadableStream<Uint8Array>({
        start(c) {
            for (const f of frames)
                c.enqueue(new TextEncoder().encode(`${f}\n\n`));
        },
        pull() {
            throw new TypeError('network drop');
        },
    });
    return new Response(body, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
    });
}

afterEach(() => vi.restoreAllMocks());

describe('useAgentStream', () => {
    it('send records one chatQuestion conversion; regenerate records none', async () => {
        trackAdsConversion.mockClear();
        vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
            sse([
                'event: meta\ndata: {"conversationId":"c1","userMessageId":"m1"}',
                'event: text\ndata: {"delta":"ok"}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: null, initialMessages: [] })
        );
        act(() => {
            void result.current.send('AAPL?');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        act(() => {
            void result.current.regenerate();
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(trackAdsConversion).toHaveBeenCalledTimes(1);
        expect(trackAdsConversion).toHaveBeenCalledWith('chatQuestion');
    });

    it('send: optimistic user -> tool chips -> accumulated text -> done', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: meta\ndata: {"conversationId":"c1","userMessageId":"m1","model":"deepseek-v4.1-flash"}',
                'event: tool_start\ndata: {"id":"t1","name":"get_quote","args":{"symbols":["AAPL"]}}',
                'event: tool_end\ndata: {"id":"t1","name":"get_quote","status":"ok","ms":12,"summary":"{}"}',
                'event: text\ndata: {"delta":"231"}',
                'event: text\ndata: {"delta":".42"}',
                'event: done\ndata: {"assistantMessageId":"m2","remaining":{"turns":59,"fresh":6,"search":5},"stopReason":"end"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: null, initialMessages: [] })
        );
        act(() => {
            void result.current.send('AAPL?');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.conversationId).toBe('c1');
        expect(result.current.messages.map(m => [m.role, m.content])).toEqual([
            ['user', 'AAPL?'],
            ['assistant', '231.42'],
        ]);
        expect(result.current.messages[1]!.tools).toEqual([
            {
                id: 't1',
                name: 'get_quote',
                args: { symbols: ['AAPL'] },
                status: 'ok',
                ms: 12,
                summary: '{}',
            },
        ]);
        expect(result.current.remaining).toEqual({
            turns: 59,
            fresh: 6,
            search: 5,
        });
        const [, init] = (
            fetch as unknown as ReturnType<typeof vi.fn>
        ).mock.calls.find(
            call => (call[0] as string) === '/api/ai/chat/stream'
        )!;
        expect(JSON.parse((init as RequestInit).body as string)).toMatchObject({
            action: 'send',
            message: 'AAPL?',
        });
    });

    it('narration streamed before a tool call is dropped; only text after the tools becomes the answer', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: meta\ndata: {"conversationId":"c1","userMessageId":"m1","model":"deepseek-v4.1-flash"}',
                'event: text\ndata: {"delta":"I\'ll fetch the quote first."}',
                'event: tool_start\ndata: {"id":"t1","name":"get_quote","args":{"symbols":["AAPL"]}}',
                'event: tool_end\ndata: {"id":"t1","name":"get_quote","status":"ok","ms":12,"summary":"{}"}',
                'event: text\ndata: {"delta":"231.42"}',
                'event: done\ndata: {"assistantMessageId":"m2","stopReason":"end"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: null, initialMessages: [] })
        );
        act(() => {
            void result.current.send('AAPL?');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        const assistant = result.current.messages[1]!;
        expect(assistant.content).toBe('231.42');
        expect(assistant.tools.map(t => t.name)).toEqual(['get_quote']);
        // Short narration is dropped, never kept as a draft.
        expect(assistant.draft).toBeUndefined();
    });

    it('an answer the model abandons for more tools stays visible as a draft until the new text arrives, then disappears', async () => {
        const encoder = new TextEncoder();
        let push!: (frame: string) => void;
        let close!: () => void;
        const body = new ReadableStream<Uint8Array>({
            start(c) {
                push = f => c.enqueue(encoder.encode(`${f}\n\n`));
                close = () => c.close();
            },
        });
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            new Response(body, {
                status: 200,
                headers: { 'content-type': 'text/event-stream' },
            })
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: null, initialMessages: [] })
        );
        act(() => {
            void result.current.send('삼성전자 최근 분석 요약해줘');
        });
        const draft =
            '삼성전자 최근 분석을 요약하면 장기 추세는 우호적이지만 중기 조정 국면입니다. 삼성전자 최근 분석을 요약하면 장기 추세는 우호적이지만 중기 조정 국면입니다. 삼성전자 최근 분석을 요약하면 장기 추세는 우호적이지만 중기 조정 국면입니다. ';
        push(`event: text\ndata: ${JSON.stringify({ delta: draft })}`);
        push(
            'event: tool_start\ndata: {"id":"t1","name":"get_quote","args":{"symbols":["005930.KS"]}}'
        );
        await waitFor(() =>
            expect(result.current.messages[1]!.draft).toBe(draft)
        );
        expect(result.current.messages[1]!.content).toBe('');
        push('event: text\ndata: {"delta":"새 답변"}');
        push(
            'event: done\ndata: {"assistantMessageId":"m2","stopReason":"end"}'
        );
        close();
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.messages[1]!.content).toBe('새 답변');
        expect(result.current.messages[1]!.draft).toBeUndefined();
    });

    it('SSE error frame -> status error + code, without touching top-level status text', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: meta\ndata: {}',
                'event: error\ndata: {"code":"turn_limit","message":"turn_limit"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.error).toBe('turn_limit'));
        expect(result.current.status).toBe('error');
    });

    it('HTTP 401 -> error unauthenticated, both optimistic bubbles are dropped (nothing was persisted)', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            Response.json({ error: 'unauthenticated' }, { status: 401 })
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() =>
            expect(result.current.error).toBe('unauthenticated')
        );
        expect(result.current.messages).toEqual([]);
    });

    it('HTTP 503 server_busy surfaces the same way as other HTTP-stage codes', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            Response.json({ error: 'server_busy' }, { status: 503 })
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.error).toBe('server_busy'));
    });

    it('network drop mid-stream with nothing to resume from (no conversation yet) keeps the partial text and marks the bubble aborted, no error banner', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            droppedSse([
                'event: meta\ndata: {}',
                'event: text\ndata: {"delta":"partial"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: null, initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.error).toBeNull();
        const assistant = result.current.messages.at(-1)!;
        expect(assistant.content).toBe('partial');
        expect(assistant.status).toBe('aborted');
    });

    it('narration, then a tool call, then the connection drops: the bubble keeps the tool chips, an empty body and the aborted status (no narration resurrected)', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            droppedSse([
                'event: meta\ndata: {}',
                'event: text\ndata: {"delta":"I\'ll fetch the quote first."}',
                'event: tool_start\ndata: {"id":"t1","name":"get_quote","args":{"symbols":["AAPL"]}}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: null, initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        const assistant = result.current.messages.at(-1)!;
        expect(assistant.content).toBe('');
        expect(assistant.tools.map(t => [t.name, t.status])).toEqual([
            ['get_quote', 'running'],
        ]);
        expect(assistant.status).toBe('aborted');
        expect(result.current.error).toBeNull();
    });

    it('stop aborts the fetch and marks the streaming bubble aborted', async () => {
        const abort = vi.spyOn(AbortController.prototype, 'abort');
        vi.spyOn(globalThis, 'fetch').mockImplementation(
            () => new Promise(() => {})
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        act(() => result.current.stop());
        expect(abort).toHaveBeenCalled();
    });

    it('attaches the server-confirmed seq to the optimistic user bubble so Edit is available immediately after send', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: meta\ndata: {"conversationId":"c1","userMessageSeq":7}',
                'event: text\ndata: {"delta":"hi"}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('q');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.messages[0]!.seq).toBe(7);
    });

    it('caps the receive buffer so a delimiter-less stream cannot grow without bound', async () => {
        const body = new ReadableStream<Uint8Array>({
            start(c) {
                c.enqueue(new TextEncoder().encode('x'.repeat(1_050_000)));
                c.close();
            },
        });
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            new Response(body, {
                status: 200,
                headers: { 'content-type': 'text/event-stream' },
            })
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('error'));
        expect(result.current.error).toBe('server_error');
    });

    it('retry after a new-conversation HTTP failure resends the same text as action:send with conversationId:null, and the bubble reappears exactly once', async () => {
        const fetchMock = vi.spyOn(globalThis, 'fetch');
        fetchMock.mockResolvedValueOnce(
            Response.json({ error: 'server_busy' }, { status: 503 })
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: null, initialMessages: [] })
        );
        act(() => {
            void result.current.send('AAPL?');
        });
        await waitFor(() => expect(result.current.error).toBe('server_busy'));
        // Nothing was persisted server-side — neither bubble should linger.
        expect(result.current.messages).toEqual([]);

        fetchMock.mockResolvedValueOnce(
            sse([
                'event: meta\ndata: {"conversationId":"c1","userMessageSeq":1}',
                'event: text\ndata: {"delta":"hi"}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        act(() => {
            void result.current.retry();
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.messages.map(m => [m.role, m.content])).toEqual([
            ['user', 'AAPL?'],
            ['assistant', 'hi'],
        ]);
        expect(
            result.current.messages.filter(m => m.role === 'user')
        ).toHaveLength(1);
        const secondCallBody = JSON.parse(
            (fetchMock.mock.lastCall![1] as RequestInit).body as string
        );
        expect(secondCallBody).toMatchObject({
            conversationId: null,
            action: 'send',
            message: 'AAPL?',
        });
    });

    it('retry after an existing-conversation HTTP failure resends via action:send, never regenerate', async () => {
        trackAdsConversion.mockClear();
        const fetchMock = vi.spyOn(globalThis, 'fetch');
        fetchMock.mockResolvedValueOnce(
            Response.json({ error: 'conversation_full' }, { status: 409 })
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('new question');
        });
        await waitFor(() =>
            expect(result.current.error).toBe('conversation_full')
        );

        fetchMock.mockResolvedValueOnce(
            sse([
                'event: meta\ndata: {}',
                'event: done\ndata: {"assistantMessageId":"m1"}',
            ])
        );
        act(() => {
            void result.current.retry();
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        const secondCallBody = JSON.parse(
            (fetchMock.mock.lastCall![1] as RequestInit).body as string
        );
        expect(secondCallBody.action).toBe('send');
        expect(secondCallBody.message).toBe('new question'); // The replay re-asks the same question — one ad conversion, not two.
        expect(trackAdsConversion).toHaveBeenCalledTimes(1);
    });

    it('retry after a turn-stage error (deadline) calls regenerate, not send', async () => {
        const fetchMock = vi.spyOn(globalThis, 'fetch');
        fetchMock.mockResolvedValueOnce(
            sse([
                'event: meta\ndata: {}',
                'event: error\ndata: {"code":"deadline"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('q');
        });
        await waitFor(() => expect(result.current.error).toBe('deadline'));

        fetchMock.mockResolvedValueOnce(
            sse([
                'event: meta\ndata: {}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        act(() => {
            void result.current.retry();
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        const secondCallBody = JSON.parse(
            (fetchMock.mock.lastCall![1] as RequestInit).body as string
        );
        expect(secondCallBody.action).toBe('regenerate');
    });

    it('edit on an existing conversation: an HTTP failure restores all original messages, no duplicate, no truncation', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            Response.json({ error: 'server_busy' }, { status: 409 })
        );
        const initialMessages = [
            view(1, 'user', 'q1'),
            view(2, 'assistant', 'a1'),
            view(3, 'user', 'q2'),
            view(4, 'assistant', 'a2'),
        ];
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages })
        );
        act(() => {
            void result.current.edit(1, 'edited q1');
        });
        await waitFor(() => expect(result.current.error).toBe('server_busy'));
        // Nothing was persisted server-side (409 before any DB write) — the
        // original 4 messages must still be exactly what's on screen.
        expect(
            result.current.messages.map(m => [m.seq, m.role, m.content])
        ).toEqual([
            [1, 'user', 'q1'],
            [2, 'assistant', 'a1'],
            [3, 'user', 'q2'],
            [4, 'assistant', 'a2'],
        ]);
    });

    it('retry after a failed edit replays the same edit (action:edit), not send or regenerate', async () => {
        const fetchMock = vi.spyOn(globalThis, 'fetch');
        fetchMock.mockResolvedValueOnce(
            Response.json({ error: 'server_busy' }, { status: 409 })
        );
        const initialMessages = [
            view(1, 'user', 'q1'),
            view(2, 'assistant', 'a1'),
        ];
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages })
        );
        act(() => {
            void result.current.edit(1, 'edited q1');
        });
        await waitFor(() => expect(result.current.error).toBe('server_busy'));

        fetchMock.mockResolvedValueOnce(
            sse([
                'event: meta\ndata: {}',
                'event: done\ndata: {"assistantMessageId":"m3"}',
            ])
        );
        act(() => {
            void result.current.retry();
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        const secondCallBody = JSON.parse(
            (fetchMock.mock.lastCall![1] as RequestInit).body as string
        );
        expect(secondCallBody).toMatchObject({
            action: 'edit',
            editSeq: 1,
            message: 'edited q1',
        });
    });

    it('regenerate: an HTTP failure restores the previous assistant answer', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            Response.json({ error: 'server_busy' }, { status: 409 })
        );
        const initialMessages = [
            view(1, 'user', 'q1'),
            view(2, 'assistant', 'a1'),
        ];
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages })
        );
        act(() => {
            void result.current.regenerate();
        });
        await waitFor(() => expect(result.current.error).toBe('server_busy'));
        expect(result.current.messages.map(m => [m.role, m.content])).toEqual([
            ['user', 'q1'],
            ['assistant', 'a1'],
        ]);
    });

    it('retry after a failed non-guest regenerate replays action:regenerate (not send, not edit)', async () => {
        const fetchMock = vi.spyOn(globalThis, 'fetch');
        fetchMock.mockResolvedValueOnce(
            Response.json({ error: 'server_busy' }, { status: 409 })
        );
        const initialMessages = [
            view(1, 'user', 'q1'),
            view(2, 'assistant', 'a1'),
        ];
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages })
        );
        act(() => {
            void result.current.regenerate();
        });
        await waitFor(() => expect(result.current.error).toBe('server_busy'));

        fetchMock.mockResolvedValueOnce(
            sse([
                'event: meta\ndata: {}',
                'event: done\ndata: {"assistantMessageId":"m3"}',
            ])
        );
        act(() => {
            void result.current.retry();
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        const secondCallBody = JSON.parse(
            (fetchMock.mock.lastCall![1] as RequestInit).body as string
        );
        expect(secondCallBody.action).toBe('regenerate');
    });

    it('non-guest regenerate on a transcript that does not end on an assistant answer leaves the transcript untouched (no slice)', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: meta\ndata: {}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const initialMessages = [view(1, 'user', 'q1')];
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages })
        );
        act(() => {
            void result.current.regenerate();
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        // Nothing was sliced off — the original user message is still there,
        // followed by the freshly regenerated answer.
        expect(result.current.messages[0]).toMatchObject({
            role: 'user',
            content: 'q1',
        });
    });

    it('guest regenerate with no prior question in the transcript is a no-op (never calls fetch)', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                guest: true,
            })
        );
        await act(async () => {
            await result.current.regenerate();
        });
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(result.current.messages).toEqual([]);
    });

    it('editing with a seq that matches no on-screen message appends the new question instead of truncating anything', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: meta\ndata: {}',
                'event: done\ndata: {"assistantMessageId":"m3"}',
            ])
        );
        const initialMessages = [
            view(1, 'user', 'q1'),
            view(2, 'assistant', 'a1'),
        ];
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages })
        );
        act(() => {
            void result.current.edit(999, 'unmatched edit');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.messages.map(m => [m.role, m.content])).toEqual([
            ['user', 'q1'],
            ['assistant', 'a1'],
            ['user', 'unmatched edit'],
            ['assistant', ''],
        ]);
    });

    it('send-path round-1 behavior still holds: both optimistic bubbles are dropped on an HTTP failure', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            Response.json({ error: 'server_busy' }, { status: 503 })
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.error).toBe('server_busy'));
        expect(result.current.messages).toEqual([]);
    });

    it('releases the stream (aborts the controller and cancels the reader) when the buffer cap trips', async () => {
        const abort = vi.spyOn(AbortController.prototype, 'abort');
        const cancelSpy = vi.fn();
        const body = new ReadableStream<Uint8Array>({
            start(c) {
                c.enqueue(new TextEncoder().encode('x'.repeat(1_050_000)));
                // Deliberately never closes — an ever-growing, delimiter-less
                // stream is exactly the runaway case the cap exists for.
            },
            cancel(reason) {
                cancelSpy(reason);
            },
        });
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            new Response(body, {
                status: 200,
                headers: { 'content-type': 'text/event-stream' },
            })
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('error'));
        expect(abort).toHaveBeenCalled();
        expect(cancelSpy).toHaveBeenCalled();
    });

    it('guest: every send carries the answered transcript as history; regenerate re-sends the last question as send', async () => {
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockImplementation(async () =>
                sse([
                    'event: meta\ndata: {"conversationId":null,"userMessageId":null,"userMessageSeq":null}',
                    'event: text\ndata: {"delta":"답"}',
                    'event: done\ndata: {"assistantMessageId":"","stopReason":"end"}',
                ])
            );
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                guest: true,
            })
        );
        act(() => {
            void result.current.send('첫 질문');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        act(() => {
            void result.current.send('둘째 질문');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        const bodyOf = (i: number) =>
            JSON.parse(String(fetchSpy.mock.calls[i]![1]!.body));
        expect(bodyOf(0)).toEqual({
            conversationId: null,
            action: 'send',
            message: '첫 질문',
            history: [],
        });
        expect(bodyOf(1).history).toEqual([
            { role: 'user', content: '첫 질문' },
            { role: 'assistant', content: '답' },
        ]);
        // No stored conversation was ever created for a guest.
        expect(result.current.conversationId).toBeNull();

        act(() => {
            void result.current.regenerate();
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(bodyOf(2)).toEqual({
            conversationId: null,
            action: 'send',
            message: '둘째 질문',
            history: [
                { role: 'user', content: '첫 질문' },
                { role: 'assistant', content: '답' },
            ],
        });
        expect(result.current.messages.map(m => m.content)).toEqual([
            '첫 질문',
            '답',
            '둘째 질문',
            '답',
        ]);
    });

    describe('guest: 서버가 준 대화 키', () => {
        // 방침 v18 시행 뒤에는 받은 키를 브라우저에 남기고 마운트 때 다시 읽는다. 앞 테스트가 남긴 키가 다음 테스트의
        // 첫 본문에 실리지 않게 매번 비운다.
        beforeEach(() => localStorage.clear());
        afterEach(() => localStorage.clear());

        const KEY = 'AAAAAAAAAAAAAAAAAAAAAA';
        const frames = (withKey: boolean) => [
            `event: meta\ndata: {"conversationId":null,"userMessageId":null,"userMessageSeq":null${
                withKey ? `,"guestConversationKey":"${KEY}"` : ''
            }}`,
            'event: text\ndata: {"delta":"답"}',
            'event: done\ndata: {"assistantMessageId":"","stopReason":"end"}',
        ];

        const sendTwice = async (
            options: { guest: boolean },
            withKey: boolean
        ) => {
            const bodies: Array<Record<string, unknown>> = [];
            vi.spyOn(globalThis, 'fetch').mockImplementation(
                async (_url, init) => {
                    bodies.push(JSON.parse(String(init?.body)));
                    return sse(frames(withKey));
                }
            );
            const { result } = renderHook(() =>
                useAgentStream({
                    conversationId: null,
                    initialMessages: [],
                    ...options,
                })
            );
            act(() => {
                void result.current.send('첫 질문');
            });
            await waitFor(() => expect(result.current.status).toBe('idle'));
            act(() => {
                void result.current.send('둘째 질문');
            });
            await waitFor(() => expect(result.current.status).toBe('idle'));
            return (i: number) => defined(bodies[i]);
        };

        it('첫 턴의 meta가 준 키를 이후 턴 본문에 되돌려 보낸다(첫 턴에는 없다)', async () => {
            const bodyOf = await sendTwice({ guest: true }, true);
            expect(bodyOf(0)).not.toHaveProperty('guestConversationKey');
            expect(bodyOf(1).guestConversationKey).toBe(KEY);
        });

        it('저장이 꺼져 키가 오지 않으면 본문에 키를 싣지 않는다', async () => {
            const bodyOf = await sendTwice({ guest: true }, false);
            expect(bodyOf(1)).not.toHaveProperty('guestConversationKey');
        });

        it.each([
            [true, true],
            [false, false],
        ])(
            'meta 프레임에 키가 오면(%s) guestConversationStored가 %s가 된다',
            async (withKey, expected) => {
                vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
                    sse(frames(withKey))
                );
                const { result } = renderHook(() =>
                    useAgentStream({
                        conversationId: null,
                        initialMessages: [],
                        guest: true,
                    })
                );
                expect(result.current.guestConversationStored).toBe(false);
                act(() => {
                    void result.current.send('첫 질문');
                });
                await waitFor(() => expect(result.current.status).toBe('idle'));
                expect(result.current.guestConversationStored).toBe(expected);
            }
        );

        it('회원에게는 키를 싣지 않는다', async () => {
            const bodyOf = await sendTwice({ guest: false }, true);
            expect(bodyOf(1)).not.toHaveProperty('guestConversationKey');
        });
    });

    it('guest: retry after a failed regenerate replays the regenerate, not a second copy of the question', async () => {
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockResolvedValueOnce(
                sse([
                    'event: text\ndata: {"delta":"답"}',
                    'event: done\ndata: {"assistantMessageId":"","stopReason":"end"}',
                ])
            )
            .mockResolvedValueOnce(
                Response.json({ error: 'server_busy' }, { status: 503 })
            )
            .mockResolvedValueOnce(
                sse([
                    'event: text\ndata: {"delta":"새 답"}',
                    'event: done\ndata: {"assistantMessageId":"","stopReason":"end"}',
                ])
            );
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                guest: true,
            })
        );
        act(() => {
            void result.current.send('질문');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        act(() => {
            void result.current.regenerate();
        });
        await waitFor(() => expect(result.current.status).toBe('error'));
        act(() => {
            void result.current.retry();
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(fetchSpy).toHaveBeenCalledTimes(3);
        expect(result.current.messages.map(m => m.content)).toEqual([
            '질문',
            '새 답',
        ]);
    });

    it('guest answers keep distinct ids when the server sends an empty assistantMessageId', async () => {
        vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
            sse([
                'event: text\ndata: {"delta":"답"}',
                'event: done\ndata: {"assistantMessageId":"","stopReason":"end"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                guest: true,
            })
        );
        act(() => {
            void result.current.send('첫 질문');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        act(() => {
            void result.current.send('둘째 질문');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        const ids = result.current.messages.map(m => m.id);
        expect(ids.every(id => id !== '')).toBe(true);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('every request carries the browser time zone', async () => {
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockImplementation(async () =>
                sse([
                    'event: text\ndata: {"delta":"답"}',
                    'event: done\ndata: {"assistantMessageId":"","stopReason":"end"}',
                ])
            );
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                guest: true,
            })
        );
        act(() => {
            void result.current.send('첫 질문');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        const headers = fetchSpy.mock.calls[0]![1]!.headers as Record<
            string,
            string
        >;
        expect(headers['x-siglens-timezone']).toBe(
            Intl.DateTimeFormat().resolvedOptions().timeZone
        );
    });

    it('unmounting mid-stream aborts the in-flight fetch', () => {
        const abort = vi.spyOn(AbortController.prototype, 'abort');
        vi.spyOn(globalThis, 'fetch').mockImplementation(
            () => new Promise(() => {})
        );
        const { result, unmount } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        unmount();
        expect(abort).toHaveBeenCalled();
    });

    it('an HTTP-stage error response whose body is not valid JSON falls back to "http_<status>" instead of throwing out of the stream', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            new Response('not json at all', { status: 502 })
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.error).toBe('server_error'));
    });

    it('an HTTP-stage error body with no "error" field falls back to "http_<status>", which shows as the generic server_error code', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            Response.json({}, { status: 500 })
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        // "http_500" isn't a recognized AgentClientErrorCode, so the shell
        // falls back to the generic code rather than showing nothing.
        await waitFor(() => expect(result.current.error).toBe('server_error'));
    });

    it('an HTTP-stage error body whose "error" is not a string falls back to "http_<status>"', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            Response.json({ error: { code: 1 } }, { status: 500 })
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.error).toBe('server_error'));
    });

    it('a done frame whose "remaining" is malformed leaves remaining unset', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: done\ndata: {"assistantMessageId":"m2","remaining":{"turns":"many"}}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.remaining).toBeNull();
    });

    it('a malformed (non-JSON) SSE frame is skipped instead of crashing the stream', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: text\ndata: not valid json{{{',
                'event: text\ndata: {"delta":"ok"}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.error).toBeNull();
        expect(result.current.messages.at(-1)!.content).toBe('ok');
    });

    it('a meta frame for a new conversation with no title reports an empty title, not a crash', async () => {
        const onConversationCreated = vi.fn();
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: meta\ndata: {"conversationId":"c2"}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                onConversationCreated,
            })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(onConversationCreated).toHaveBeenCalledWith('c2', '');
    });

    it('a repeated userMessageSeq on a later meta frame does not overwrite the seq already attached', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: meta\ndata: {"conversationId":"c1","userMessageSeq":5}',
                'event: meta\ndata: {"conversationId":"c1","userMessageSeq":6}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: null, initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.messages[0]!.seq).toBe(5);
    });

    it('a text frame with no delta keeps the running content unchanged', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: text\ndata: {"delta":"ab"}',
                'event: text\ndata: {}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.messages.at(-1)!.content).toBe('ab');
    });

    it('tool_start with no args defaults to an empty args object; with a numeric estimatedSeconds it is kept', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: tool_start\ndata: {"id":"t1","name":"get_quote"}',
                'event: tool_start\ndata: {"id":"t2","name":"slow_tool","estimatedSeconds":30}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        const tools = result.current.messages.at(-1)!.tools;
        expect(tools[0]).toMatchObject({
            args: {},
            estimatedSeconds: undefined,
        });
        expect(tools[1]).toMatchObject({ estimatedSeconds: 30 });
    });

    it('tool_end for an id nobody started leaves the existing chips unchanged', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: tool_start\ndata: {"id":"t1","name":"get_quote"}',
                'event: tool_end\ndata: {"id":"unknown","status":"ok","ms":1,"summary":"s"}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.messages.at(-1)!.tools).toEqual([
            { id: 't1', name: 'get_quote', args: {}, status: 'running' },
        ]);
    });

    it('tool_end with a non-"ok" status and no summary marks the chip errored with an empty summary', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: tool_start\ndata: {"id":"t1","name":"get_quote"}',
                'event: tool_end\ndata: {"id":"t1","status":"failed","ms":3}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.messages.at(-1)!.tools[0]).toMatchObject({
            status: 'error',
            summary: '',
        });
    });

    it('an unrecognized SSE event name is ignored', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: ping\ndata: {}',
                'event: text\ndata: {"delta":"ok"}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.error).toBeNull();
        expect(result.current.messages.at(-1)!.content).toBe('ok');
    });

    it('a turn-stage error frame with no code falls back to server_error', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse(['event: meta\ndata: {}', 'event: error\ndata: {}'])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.error).toBe('server_error'));
    });

    it('a turn-stage error frame with an unrecognized code degrades to server_error rather than showing nothing', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: meta\ndata: {}',
                'event: error\ndata: {"code":"totally_bogus"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.error).toBe('server_error'));
    });

    it('a stale call whose fetch settles after a newer overlapping call already finished leaves the newer result alone', async () => {
        let rejectFirst!: (e: unknown) => void;
        const fetchMock = vi.spyOn(globalThis, 'fetch');
        fetchMock.mockImplementationOnce(
            () =>
                new Promise((_resolve, reject) => {
                    rejectFirst = reject;
                })
        );
        fetchMock.mockResolvedValueOnce(
            sse([
                'event: text\ndata: {"delta":"second"}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            // Never resolves on its own — replaced by the second call below.
            void result.current.send('first');
        });
        act(() => {
            void result.current.send('second');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.messages.at(-1)!.content).toBe('second');
        // The first call's fetch finally settles (network drop) well after
        // the second, newer call already completed — it must not clobber
        // the newer turn's state.
        await act(async () => {
            rejectFirst(new TypeError('late network drop'));
            await Promise.resolve();
        });
        expect(result.current.status).toBe('idle');
        expect(result.current.messages.at(-1)!.content).toBe('second');
    });

    it('a call replaced by a newer one marks its own bubble aborted instead of leaving it streaming', async () => {
        const fetchMock = vi.spyOn(globalThis, 'fetch');
        fetchMock.mockImplementationOnce(
            (_url, init) =>
                new Promise((_resolve, reject) => {
                    init?.signal?.addEventListener('abort', () =>
                        reject(new DOMException('aborted', 'AbortError'))
                    );
                })
        );
        fetchMock.mockResolvedValueOnce(
            sse([
                'event: text\ndata: {"delta":"second"}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('first');
        });
        act(() => {
            void result.current.send('second');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));

        expect(
            result.current.messages
                .filter(m => m.role === 'assistant')
                .map(m => m.status)
        ).toEqual(['aborted', 'complete']);
    });

    it('two questions sent in the same millisecond get distinct bubble ids', () => {
        vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
        vi.spyOn(globalThis, 'fetch').mockImplementation(
            () => new Promise(() => {})
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('first');
        });
        act(() => {
            void result.current.send('second');
        });

        const ids = result.current.messages.map(m => m.id);
        expect(new Set(ids).size).toBe(ids.length);
    });

    /**
     * 후속 질문 마커 줄은 서버가 뗀다 — `done`이 최종 본문(`body`)과 칩 항목
     * (`followUps`)을 싣고, 클라이언트는 core 없이 그대로 쓴다.
     */
    it('done의 body·followUps로 최종 본문과 칩 항목을 맞춘다', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: meta\ndata: {"conversationId":"c1"}',
                'event: text\ndata: {"delta":"본문입니다.\\n\\n"}',
                'event: done\ndata: {"assistantMessageId":"m2","body":"본문입니다.","followUps":["실적은?",3,"뉴스는?"]}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: null, initialMessages: [] })
        );
        act(() => {
            void result.current.send('q');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        const answer = result.current.messages.at(-1)!;
        expect(answer.content).toBe('본문입니다.');
        // 문자열이 아닌 항목은 버린다.
        expect(answer.followUps).toEqual(['실적은?', '뉴스는?']);
    });

    it('done에 body가 없으면(구버전 서버) 스트리밍된 본문을 그대로 두고 칩은 없다', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                'event: text\ndata: {"delta":"그대로"}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('q');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.messages.at(-1)!.content).toBe('그대로');
        expect(result.current.messages.at(-1)!.followUps).toEqual([]);
    });

    /**
     * `text` 조각마다 `setMessages`를 부르지 않는다 — 프레임당 한 번 모아 반영한다
     * (마크다운 재파싱이 조각 수만큼 돌며 입력과 경쟁하던 문제).
     */
    it('따로 도착한 text 조각들도 다음 프레임에 한 번만 반영한다', async () => {
        let push!: (text: string) => void;
        vi.spyOn(globalThis, 'fetch').mockImplementation(
            async () =>
                new Response(
                    new ReadableStream<Uint8Array>({
                        start(c) {
                            push = text =>
                                c.enqueue(new TextEncoder().encode(text));
                        },
                    }),
                    { status: 200 }
                )
        );
        // 프레임을 테스트가 직접 넘긴다.
        const frames: FrameRequestCallback[] = [];
        const raf = vi
            .spyOn(globalThis, 'requestAnimationFrame')
            .mockImplementation(callback => {
                frames.push(callback);
                return frames.length;
            });
        let renders = 0;
        const { result } = renderHook(() => {
            renders += 1;
            return useAgentStream({
                conversationId: 'c1',
                initialMessages: [],
            });
        });
        act(() => {
            void result.current.send('q');
        });
        await waitFor(() => expect(push).toBeDefined());
        const deltas = Array.from({ length: 20 }, (_, i) => `${i},`);
        const before = renders;
        for (const delta of deltas) {
            // 조각마다 별도의 act — 예전 구현이면 조각마다 렌더가 돌았다.
            await act(async () => {
                push(`event: text\ndata: ${JSON.stringify({ delta })}\n\n`);
            });
        }
        await vi.waitFor(() => expect(raf).toHaveBeenCalledTimes(1));
        // 프레임이 오기 전에는 화면에 반영하지 않는다 — 프레임 예약은 한 번뿐.
        expect(result.current.messages.at(-1)!.content).toBe('');
        expect(raf).toHaveBeenCalledTimes(1);
        expect(renders - before).toBeLessThan(3);
        await act(async () => {
            frames.shift()!(0);
        });
        expect(result.current.messages.at(-1)!.content).toBe(deltas.join(''));
        act(() => result.current.stop());
    });

    it('도구 시작 직전에는 모아 둔 조각을 먼저 반영한다 — 초안(draft) 판정이 전체 글을 본다', async () => {
        const long = '가'.repeat(150);
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                `event: text\ndata: ${JSON.stringify({ delta: long.slice(0, 100) })}`,
                `event: text\ndata: ${JSON.stringify({ delta: long.slice(100) })}`,
                'event: tool_start\ndata: {"id":"t1","name":"get_quote","args":{}}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: null, initialMessages: [] })
        );
        act(() => {
            void result.current.send('q');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        const answer = result.current.messages.at(-1)!;
        expect(answer.draft).toBe(long);
        expect(answer.content).toBe('');
    });

    it('중단(stop)해도 아직 반영되지 않은 조각까지 남긴다', async () => {
        let push!: (text: string) => void;
        vi.spyOn(globalThis, 'fetch').mockImplementation(
            async (_url, init) =>
                new Response(
                    new ReadableStream<Uint8Array>({
                        start(c) {
                            push = text =>
                                c.enqueue(new TextEncoder().encode(text));
                            (init as RequestInit).signal?.addEventListener(
                                'abort',
                                () =>
                                    c.error(new DOMException('', 'AbortError'))
                            );
                        },
                    }),
                    { status: 200 }
                )
        );
        const raf = vi
            .spyOn(globalThis, 'requestAnimationFrame')
            // 프레임이 오지 않는 상태(백그라운드 탭)를 흉내 낸다.
            .mockImplementation(() => 0);
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('q');
        });
        await waitFor(() => expect(push).toBeDefined());
        await act(async () => {
            push('event: text\ndata: {"delta":"부분 답변"}\n\n');
        });
        await vi.waitFor(() => expect(raf).toHaveBeenCalled());
        act(() => result.current.stop());
        await waitFor(() =>
            expect(result.current.messages.at(-1)!.status).toBe('aborted')
        );
        expect(result.current.messages.at(-1)!.content).toBe('부분 답변');
    });
});

describe('useAgentStream 답변 이어 받기', () => {
    afterEach(() => {
        getConversationAction.mockReset().mockResolvedValue(null);
        getGuestConversationAction.mockReset().mockResolvedValue(null);
    });

    it('회원의 연결이 끊기면 resuming으로 기다렸다가 저장된 답으로 바꾼다', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            droppedSse([
                `event: meta\ndata: {"conversationId":"c1","startedAt":${Date.now()}}`,
                'event: text\ndata: {"delta":"부분"}',
            ])
        );
        let saved = false;
        getConversationAction.mockImplementation(async () =>
            saved
                ? {
                      id: 'c1',
                      title: 't',
                      messages: [
                          view(1, 'user', 'x'),
                          {
                              ...view(2, 'assistant', '전체 답'),
                              createdAt: new Date(Date.now() + 1).toISOString(),
                          },
                      ],
                  }
                : { id: 'c1', title: 't', messages: [view(1, 'user', 'x')] }
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('resuming'));
        expect(result.current.messages.at(-1)).toMatchObject({
            content: '부분',
            status: 'resuming',
        });
        expect(result.current.error).toBeNull();
        // 아직 답이 저장되지 않았으면 계속 기다린다.
        await waitFor(() =>
            expect(getConversationAction).toHaveBeenCalledWith('c1')
        );
        expect(result.current.status).toBe('resuming');

        saved = true;
        act(() => document.dispatchEvent(new Event('visibilitychange')));
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(
            result.current.messages.map(m => [m.role, m.content, m.status])
        ).toEqual([
            ['user', 'x', 'complete'],
            ['assistant', '전체 답', 'complete'],
        ]);
    });

    it('meta 전에 끊기면 턴이 시작됐는지 몰라 기다리지 않고 aborted로 둔다', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            droppedSse(['event: text\ndata: {"delta":"부분"}'])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.messages.at(-1)?.status).toBe('aborted');
        expect(getConversationAction).not.toHaveBeenCalled();
    });

    it('대화 id가 아직 없는 회원 턴(meta에 id 없음)은 끊기면 기다리지 않는다', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            droppedSse([
                `event: meta\ndata: {"startedAt":${Date.now()}}`,
                'event: text\ndata: {"delta":"부분"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: null, initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.messages.at(-1)?.status).toBe('aborted');
    });

    it('done 없이 닫힌 스트림(배포 종료 등)도 이어 받기로 기다린다', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                `event: meta\ndata: {"conversationId":"c1","startedAt":${Date.now()}}`,
                'event: text\ndata: {"delta":"부분"}',
            ])
        );
        getConversationAction.mockResolvedValue({
            id: 'c1',
            title: 't',
            messages: [view(1, 'user', 'x')],
        });
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('resuming'));
        expect(result.current.messages.at(-1)?.status).toBe('resuming');
    });

    it('기다릴 시간이 지나면 받은 데까지 aborted로 두고 멈춘다', async () => {
        vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
        try {
            vi.spyOn(globalThis, 'fetch').mockResolvedValue(
                droppedSse([
                    `event: meta\ndata: {"conversationId":"c1","startedAt":${Date.now()}}`,
                    'event: text\ndata: {"delta":"부분"}',
                ])
            );
            getConversationAction.mockResolvedValue({
                id: 'c1',
                title: 't',
                messages: [view(1, 'user', 'x')],
            });
            const { result } = renderHook(() =>
                useAgentStream({ conversationId: 'c1', initialMessages: [] })
            );
            act(() => {
                void result.current.send('x');
            });
            await waitFor(() => expect(result.current.status).toBe('resuming'));
            vi.setSystemTime(Date.now() + AGENT_RESUME_WAIT_MS + 1);
            act(() => document.dispatchEvent(new Event('visibilitychange')));
            await waitFor(() => expect(result.current.status).toBe('idle'));
            expect(result.current.messages.at(-1)).toMatchObject({
                content: '부분',
                status: 'aborted',
            });
        } finally {
            vi.useRealTimers();
        }
    });

    it('쉬는 중(idle)에 누른 중지는 서버에 아무것도 보내지 않는다', () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => result.current.stop());
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('기다리는 중에 중지하면 서버에 중지를 남기고 받은 데까지 aborted로 둔다', async () => {
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockImplementation(async input =>
                String(input).endsWith('/stop')
                    ? new Response(null, { status: 204 })
                    : droppedSse([
                          `event: meta\ndata: {"conversationId":"c1","startedAt":${Date.now()}}`,
                          'event: text\ndata: {"delta":"부분"}',
                      ])
            );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('resuming'));
        act(() => result.current.stop());
        expect(result.current.status).toBe('idle');
        expect(result.current.messages.at(-1)).toMatchObject({
            content: '부분',
            status: 'aborted',
        });
        expect(
            fetchSpy.mock.calls.find(([url]) =>
                String(url).endsWith('/stop')
            )?.[1]
        ).toMatchObject({ method: 'POST', keepalive: true });
        // 그 턴의 meta.startedAt을 실어 그 턴만 멈추게 한다.
        const stopInit = fetchSpy.mock.calls.find(([url]) =>
            String(url).endsWith('/stop')
        )?.[1];
        expect(JSON.parse(String(stopInit?.body))).toEqual({
            startedAt: expect.any(Number),
        });
    });

    it('쓰는 중에 중지하면 서버에 중지를 남긴다', async () => {
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockImplementation(async input =>
                String(input).endsWith('/stop')
                    ? new Response(null, { status: 204 })
                    : new Promise<Response>(() => {})
            );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('x');
        });
        await waitFor(() => expect(result.current.status).toBe('streaming'));
        act(() => result.current.stop());
        const stopInit = fetchSpy.mock.calls.find(([url]) =>
            String(url).endsWith('/stop')
        )?.[1];
        // meta 전이라 멈출 턴을 모른다 — 본문 없이 보내 서버가 요청 시각 기준으로 남긴다.
        expect(stopInit).toMatchObject({ method: 'POST', keepalive: true });
        expect(stopInit?.body).toBeUndefined();
    });

    it('답이 없는 최근 질문으로 끝난 대화를 열면 기다림 상태로 시작한다', async () => {
        const question = {
            ...view(1, 'user', 'x'),
            createdAt: new Date().toISOString(),
        };
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: 'c1',
                initialMessages: [question],
            })
        );
        await waitFor(() => expect(result.current.status).toBe('resuming'));
        expect(result.current.messages.map(m => [m.role, m.status])).toEqual([
            ['user', 'complete'],
            ['assistant', 'resuming'],
        ]);
    });

    it('오래된 질문으로 끝난 대화는 기다리지 않는다', async () => {
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: 'c1',
                initialMessages: [view(1, 'user', 'x')],
            })
        );
        // 마운트 effect는 renderHook의 act 안에서 이미 돌았다.
        expect(result.current.status).toBe('idle');
        expect(result.current.messages).toHaveLength(1);
        expect(getConversationAction).not.toHaveBeenCalled();
    });
});

describe('useAgentStream onTurnComplete', () => {
    it('fires once per turn that ended with an answer, and again for the next turn', async () => {
        const onTurnComplete = vi.fn();
        vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
            sse([
                'event: meta\ndata: {"conversationId":"c1","userMessageId":"m1"}',
                'event: text\ndata: {"delta":"ok"}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                onTurnComplete,
            })
        );
        act(() => {
            void result.current.send('AAPL?');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));

        expect(onTurnComplete).toHaveBeenCalledTimes(1);

        act(() => {
            void result.current.send('TSLA?');
        });
        await waitFor(() => expect(onTurnComplete).toHaveBeenCalledTimes(2));
    });

    it('does not fire when the turn ends with an error frame', async () => {
        const onTurnComplete = vi.fn();
        vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
            sse(['event: error\ndata: {"code":"server_error"}'])
        );
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: 'c1',
                initialMessages: [],
                onTurnComplete,
            })
        );
        act(() => {
            void result.current.send('q');
        });
        await waitFor(() => expect(result.current.status).toBe('error'));

        expect(onTurnComplete).not.toHaveBeenCalled();
    });

    it('does not fire when the request fails before the turn starts', async () => {
        const onTurnComplete = vi.fn();
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            new Response(JSON.stringify({ error: 'server_busy' }), {
                status: 503,
            })
        );
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: 'c1',
                initialMessages: [],
                onTurnComplete,
            })
        );
        act(() => {
            void result.current.send('q');
        });
        await waitFor(() => expect(result.current.status).toBe('error'));

        expect(onTurnComplete).not.toHaveBeenCalled();
    });

    it('does not fire when the stream is cut off after text but before the done frame', async () => {
        const onTurnComplete = vi.fn();
        vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
            sse(['event: text\ndata: {"delta":"부분"}'])
        );
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                onTurnComplete,
            })
        );
        act(() => {
            void result.current.send('q');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));

        expect(onTurnComplete).not.toHaveBeenCalled();
    });

    it('calls the latest callback, not the one from the render that started the turn', async () => {
        const first = vi.fn();
        const second = vi.fn();
        vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
            sse([
                'event: text\ndata: {"delta":"ok"}',
                'event: done\ndata: {"assistantMessageId":"m2"}',
            ])
        );
        const { result, rerender } = renderHook(
            ({ cb }: { cb: () => void }) =>
                useAgentStream({
                    conversationId: 'c1',
                    initialMessages: [],
                    onTurnComplete: cb,
                }),
            { initialProps: { cb: first } }
        );
        rerender({ cb: second });
        act(() => {
            void result.current.send('q');
        });
        await waitFor(() => expect(second).toHaveBeenCalledTimes(1));

        expect(first).not.toHaveBeenCalled();
    });
});

describe('useAgentStream 비회원 이어 받기(방침 v18 시행 뒤)', () => {
    const KEY = 'aFgkjQtGu3POUTZx8_nD_Q';
    const START = Date.parse(GUEST_CHAT_RESUME_EFFECTIVE_AT);
    const stored = (): Record<string, unknown> | null => {
        const raw = localStorage.getItem(GUEST_CHAT_STORE_KEY);
        return raw === null
            ? null
            : (JSON.parse(raw) as Record<string, unknown>);
    };

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'], now: START + 60_000 });
        localStorage.clear();
    });
    afterEach(() => {
        vi.useRealTimers();
        localStorage.clear();
        getGuestConversationAction.mockReset().mockResolvedValue(null);
    });

    it('보낸 질문을 대기로 적고, 답이 끝나면 대기를 지운 채 키만 남긴다', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                `event: meta\ndata: {"guestConversationKey":"${KEY}","startedAt":${Date.now()}}`,
                'event: text\ndata: {"delta":"답"}',
                'event: done\ndata: {}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                guest: true,
            })
        );
        act(() => {
            void result.current.send('질문');
        });
        await waitFor(() => expect(stored()?.key).toBe(KEY));
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(stored()).toEqual({ key: KEY, updatedAt: expect.any(Number) });
    });

    it('끊기면 대기 질문을 남긴 채 기다리고, 저장된 답으로 바꾼 뒤 대기를 지운다', async () => {
        const startedAt = Date.now();
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            droppedSse([
                `event: meta\ndata: {"guestConversationKey":"${KEY}","startedAt":${startedAt}}`,
                'event: text\ndata: {"delta":"부분"}',
            ])
        );
        let saved = false;
        getGuestConversationAction.mockImplementation(async () =>
            saved
                ? [
                      {
                          ...view(0, 'user', '질문'),
                          createdAt: new Date(startedAt + 5_000).toISOString(),
                      },
                      {
                          ...view(1, 'assistant', '전체 답'),
                          createdAt: new Date(startedAt + 5_000).toISOString(),
                      },
                  ]
                : []
        );
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                guest: true,
            })
        );
        act(() => {
            void result.current.send('질문');
        });
        await waitFor(() => expect(result.current.status).toBe('resuming'));
        await waitFor(() =>
            expect(getGuestConversationAction).toHaveBeenCalledWith(KEY)
        );
        expect(stored()?.pending).toEqual({
            question: '질문',
            since: expect.any(Number),
        });
        saved = true;
        act(() => document.dispatchEvent(new Event('visibilitychange')));
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.messages.map(m => m.content)).toEqual([
            '질문',
            '전체 답',
        ]);
        expect(stored()).not.toHaveProperty('pending');
    });

    it('돌아오면 마지막 대화를 다시 그리고, 기다리던 질문은 기다림 상태로 이어 간다', async () => {
        const savedAt = Date.now() - 30_000;
        localStorage.setItem(
            GUEST_CHAT_STORE_KEY,
            JSON.stringify({
                key: KEY,
                updatedAt: Date.now() - 10_000,
                pending: { question: '새 질문', since: Date.now() - 10_000 },
            })
        );
        getGuestConversationAction.mockResolvedValue([
            {
                ...view(0, 'user', '앞 질문'),
                createdAt: new Date(savedAt).toISOString(),
            },
            {
                ...view(1, 'assistant', '앞 답'),
                createdAt: new Date(savedAt).toISOString(),
            },
        ]);
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                guest: true,
            })
        );
        await waitFor(() => expect(result.current.status).toBe('resuming'));
        expect(
            result.current.messages.map(m => [m.role, m.content, m.status])
        ).toEqual([
            ['user', '앞 질문', 'complete'],
            ['assistant', '앞 답', 'complete'],
            ['user', '새 질문', expect.any(String)],
            ['assistant', '', 'resuming'],
        ]);
        expect(result.current.guestConversationStored).toBe(true);
    });

    describe('메인 사이트에서 방금 누른 질문으로 온 비회원(freshGuestConversation)', () => {
        const OLD_KEY = 'oldOldOldOldOldOldOldQ';
        const storeOldConversation = (): void => {
            localStorage.setItem(
                GUEST_CHAT_STORE_KEY,
                JSON.stringify({
                    key: OLD_KEY,
                    updatedAt: Date.now() - 10_000,
                    pending: {
                        question: '어제 질문',
                        since: Date.now() - 10_000,
                    },
                })
            );
            getGuestConversationAction.mockResolvedValue([
                {
                    ...view(0, 'user', '앞 질문'),
                    createdAt: new Date(Date.now() - 30_000).toISOString(),
                },
                {
                    ...view(1, 'assistant', '앞 답'),
                    createdAt: new Date(Date.now() - 30_000).toISOString(),
                },
            ]);
        };

        it('지난 대화를 되살리지 않고 첫 질문에 지난 키를 싣지 않으며, 새 대화의 키를 적는다', async () => {
            storeOldConversation();
            const bodies: Array<Record<string, unknown>> = [];
            vi.spyOn(globalThis, 'fetch').mockImplementation(
                async (_url, init) => {
                    bodies.push(JSON.parse(String(init?.body)));
                    return sse([
                        `event: meta\ndata: {"guestConversationKey":"${KEY}","startedAt":${Date.now()}}`,
                        'event: text\ndata: {"delta":"답"}',
                        'event: done\ndata: {}',
                    ]);
                }
            );
            const { result } = renderHook(() =>
                useAgentStream({
                    conversationId: null,
                    initialMessages: [],
                    guest: true,
                    freshGuestConversation: true,
                })
            );
            // 지난 키는 마운트 때 지워진다 — 보내기 전에 이미 없다.
            expect(stored()).toBeNull();
            act(() => {
                void result.current.send('방금 누른 질문');
            });
            await waitFor(() => expect(result.current.status).toBe('idle'));

            expect(getGuestConversationAction).not.toHaveBeenCalled();
            expect(bodies).toHaveLength(1);
            expect(defined(bodies[0])).not.toHaveProperty(
                'guestConversationKey'
            );
            expect(result.current.messages.map(m => m.content)).toEqual([
                '방금 누른 질문',
                '답',
            ]);
            expect(stored()).toEqual({
                key: KEY,
                updatedAt: expect.any(Number),
            });
        });

        it('그런 방문이 아니면(false) 지난 대화를 그대로 되살린다', async () => {
            storeOldConversation();
            const { result } = renderHook(() =>
                useAgentStream({
                    conversationId: null,
                    initialMessages: [],
                    guest: true,
                    freshGuestConversation: false,
                })
            );
            await waitFor(() => expect(result.current.status).toBe('resuming'));
            expect(getGuestConversationAction).toHaveBeenCalledWith(OLD_KEY);
            expect(result.current.messages.map(m => m.content)).toEqual([
                '앞 질문',
                '앞 답',
                '어제 질문',
                '',
            ]);
        });
    });

    it('돌아왔을 때 대기 질문의 답이 이미 저장됐으면 대화만 그리고 대기를 지운다', async () => {
        localStorage.setItem(
            GUEST_CHAT_STORE_KEY,
            JSON.stringify({
                key: KEY,
                updatedAt: Date.now() - 10_000,
                pending: { question: 'q', since: Date.now() - 20_000 },
            })
        );
        getGuestConversationAction.mockResolvedValue([
            {
                ...view(0, 'user', 'q'),
                createdAt: new Date(Date.now() - 5_000).toISOString(),
            },
            {
                ...view(1, 'assistant', 'a'),
                createdAt: new Date(Date.now() - 5_000).toISOString(),
            },
        ]);
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                guest: true,
            })
        );
        await waitFor(() => expect(result.current.messages).toHaveLength(2));
        expect(result.current.status).toBe('idle');
        expect(stored()).not.toHaveProperty('pending');
    });

    it('회원은 비회원 저장소를 쓰지도 읽지도 않는다', async () => {
        localStorage.setItem(
            GUEST_CHAT_STORE_KEY,
            JSON.stringify({ key: KEY, updatedAt: Date.now() })
        );
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            sse([
                `event: meta\ndata: {"conversationId":"c1","startedAt":${Date.now()}}`,
                'event: text\ndata: {"delta":"답"}',
                'event: done\ndata: {}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({ conversationId: 'c1', initialMessages: [] })
        );
        act(() => {
            void result.current.send('질문');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(getGuestConversationAction).not.toHaveBeenCalled();
        expect(stored()).toEqual({ key: KEY, updatedAt: expect.any(Number) });
        expect(result.current.messages.map(m => m.content)).toEqual([
            '질문',
            '답',
        ]);
    });

    it('대화 키를 받기 전에 끊긴 비회원 턴은 기다리지 않는다', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            droppedSse([
                `event: meta\ndata: {"startedAt":${Date.now()}}`,
                'event: text\ndata: {"delta":"부분"}',
            ])
        );
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                guest: true,
            })
        );
        act(() => {
            void result.current.send('질문');
        });
        await waitFor(() => expect(result.current.status).toBe('idle'));
        expect(result.current.messages.at(-1)?.status).toBe('aborted');
    });

    it('기다리다 화면을 떠나면(언마운트) 더 읽지 않는다', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            droppedSse([
                `event: meta\ndata: {"guestConversationKey":"${KEY}","startedAt":${Date.now()}}`,
                'event: text\ndata: {"delta":"부분"}',
            ])
        );
        getGuestConversationAction.mockResolvedValue([]);
        const { result, unmount } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                guest: true,
            })
        );
        act(() => {
            void result.current.send('질문');
        });
        await waitFor(() =>
            expect(getGuestConversationAction).toHaveBeenCalledWith(KEY)
        );
        unmount();
        const calls = getGuestConversationAction.mock.calls.length;
        document.dispatchEvent(new Event('visibilitychange'));
        expect(getGuestConversationAction.mock.calls.length).toBe(calls);
    });

    it('저장본이 없거나(null) 복원 전에 새 질문을 보냈으면 복원하지 않는다', async () => {
        localStorage.setItem(
            GUEST_CHAT_STORE_KEY,
            JSON.stringify({ key: KEY, updatedAt: Date.now() })
        );
        getGuestConversationAction.mockResolvedValueOnce(null);
        const first = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                guest: true,
            })
        );
        await waitFor(() =>
            expect(getGuestConversationAction).toHaveBeenCalledTimes(1)
        );
        expect(first.result.current.messages).toEqual([]);
        first.unmount();

        let resolveViews!: (v: ReturnType<typeof view>[]) => void;
        getGuestConversationAction.mockImplementationOnce(
            () => new Promise(resolve => (resolveViews = resolve))
        );
        vi.spyOn(globalThis, 'fetch').mockImplementation(
            () => new Promise<Response>(() => {})
        );
        const second = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                guest: true,
            })
        );
        act(() => {
            void second.result.current.send('새 질문');
        });
        await act(async () => {
            resolveViews([
                view(0, 'user', '옛 질문'),
                view(1, 'assistant', '옛 답'),
            ]);
        });
        expect(second.result.current.messages[0]?.content).toBe('새 질문');
    });

    it('읽기가 실패하면 아무것도 그리지 않는다', async () => {
        localStorage.setItem(
            GUEST_CHAT_STORE_KEY,
            JSON.stringify({ key: KEY, updatedAt: Date.now() })
        );
        getGuestConversationAction.mockRejectedValue(new Error('network'));
        const { result } = renderHook(() =>
            useAgentStream({
                conversationId: null,
                initialMessages: [],
                guest: true,
            })
        );
        await waitFor(() =>
            expect(getGuestConversationAction).toHaveBeenCalledWith(KEY)
        );
        expect(result.current.messages).toEqual([]);
        expect(result.current.status).toBe('idle');
    });
});
