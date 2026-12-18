const { m, RepoCtor, PortfolioCtor } = vi.hoisted(() => {
    const m = {
        user: vi.fn(),
        stopRequested: vi.fn(async () => false),
        isBot: vi.fn(() => false),
        tier: vi.fn(async () => 'member'),
        lock: vi.fn(),
        runTurn: vi.fn(),
        globalLimits: undefined as
            | { webSearchPerDay: number; webSearchPerMonth: number }
            | undefined,
        canAccept: vi.fn(() => true),
        guestId: vi.fn(async (): Promise<string | null> => 'g-uuid-1'),
        guestIpConsume: vi.fn(async () => true),
        // When true, the mocked `getAgentProvider` flips the `AgentProviderState`
        // it receives, simulating a turn that fell back to Gemini mid-flight.
        forceFallback: false,
        toolExecutorError: undefined as Error | undefined,
        repo: {
            create: vi.fn(),
            findForUser: vi.fn(),
            listMessages: vi.fn(),
            appendMessages: vi.fn(),
            appendUserMessage: vi.fn(),
            listImagesOfMessage: vi.fn(),
            countForUser: vi.fn(),
            supersedeAfterLastUser: vi.fn(),
            deleteFromSeq: vi.fn(),
        },
        portfolio: { findByUser: vi.fn(async () => [{ symbol: 'AAPL' }]) },
    };
    const RepoCtor = vi.fn(function (this: unknown) {
        return m.repo;
    });
    const PortfolioCtor = vi.fn(function (this: unknown) {
        return m.portfolio;
    });
    return { m, RepoCtor, PortfolioCtor };
});

vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: m.user,
}));
vi.mock('@/shared/api/isBot', () => ({ isBot: m.isBot }));
vi.mock('@/shared/api/getClientIp', () => ({
    getClientIp: async () => '203.0.113.7',
}));
vi.mock('@/shared/api/guestId', () => ({
    readGuestId: m.guestId,
}));
vi.mock('@/app/api/ai/chat/resolveAgentTier', () => ({
    resolveAgentTier: m.tier,
}));
vi.mock('@/app/api/ai/chat/turnLock', () => ({ acquireTurnLock: m.lock }));
vi.mock('@/app/api/ai/chat/turnStop', () => ({
    isTurnStopRequested: m.stopRequested,
}));
vi.mock('@/app/api/ai/chat/counters', () => ({
    agentGlobalLimitsFromEnv: () => m.globalLimits,
    createAgentCounters: () => ({}),
    createGuestIpBackstopCounter: () => ({
        consume: m.guestIpConsume,
        refund: vi.fn(),
        remaining: vi.fn(),
    }),
    GUEST_IP_TURNS_PER_DAY: 100,
}));
vi.mock('@/features/agent-tools/server/createToolExecutor', () => ({
    createToolExecutor: () => {
        if (m.toolExecutorError) throw m.toolExecutorError;
        return vi.fn();
    },
    availableToolNames: () => new Set(['get_quote']),
}));
vi.mock('@/entities/llm-provider/api/agent/getAgentProvider', () => ({
    getAgentProvider: (state?: { fallbackUsed: boolean }) => {
        if (state && m.forceFallback) state.fallbackUsed = true;
        return vi.fn();
    },
}));
vi.mock('@/entities/llm-provider/api/agent/router', () => ({
    AGENT_MODEL: 'deepseek-v4.1-flash',
    AGENT_FALLBACK_MODEL: 'gpt-6-luna',
}));
vi.mock('@/entities/chat-conversation/api', () => ({
    DrizzleChatConversationRepository: RepoCtor,
}));
vi.mock('@/entities/portfolio/api', () => ({
    DrizzlePortfolioRepository: PortfolioCtor,
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
}));
vi.mock('@/shared/lib/sse/activeStreams', async importOriginal => ({
    ...(await importOriginal<object>()),
    canAcceptAnalysisStream: m.canAccept,
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<object>()),
    runAgentTurn: m.runTurn,
}));

import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    __resetTurnSlotsForTests,
    AGENT_TURN_QUEUE_MAX,
    AGENT_TURN_QUEUE_WAIT_MS,
    getActiveAgentTurns,
    getQueuedAgentTurns,
} from '@/app/api/ai/chat/stream/_lib/turnSlots';
import { POST } from '@/app/api/ai/chat/stream/route';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import {
    expectLogWithoutPlantedSecrets,
    plantedDbError,
} from '@/shared/test-utils/plantedDbError';

const AI_ORIGIN = new URL(AI_SITE_URL).origin;

const post = (body: unknown, headers: Record<string, string> = {}) =>
    new Request('http://localhost/api/ai/chat/stream', {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            Origin: AI_ORIGIN,
            ...headers,
        },
        body: JSON.stringify(body),
    });
const postRaw = (raw: string) =>
    new Request('http://localhost/api/ai/chat/stream', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Origin: AI_ORIGIN },
        body: raw,
    });
const frames = async (res: Response): Promise<string[]> =>
    (await res.text()).split('\n\n').filter(Boolean);

const OK_TURN = {
    ok: true,
    assistant: { role: 'assistant', content: 'hi' },
    intermediate: [],
    usage: {
        promptTokens: 1,
        cachedTokens: 0,
        cacheWriteTokens: 0,
        outputTokens: 1,
        steps: 1,
        ms: 5,
    },
    stopReason: 'end',
    remaining: { turns: 59, fresh: 6, search: 5 },
    promptVersion: 'v',
    toolsUsed: [],
};

const ROW = (
    seq: number,
    role: 'user' | 'assistant' | 'tool',
    content: string,
    status: 'complete' | 'aborted' | 'error' | 'superseded' = 'complete'
) => ({
    id: `m${seq}`,
    seq,
    role,
    content,
    toolCalls: null,
    toolCallId: null,
    toolName: null,
    status,
});

describe('POST /api/ai/chat/stream', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.unstubAllEnvs();
        __resetTurnSlotsForTests();
        m.user.mockResolvedValue({ id: 'u1' });
        m.stopRequested.mockImplementation(async () => false);
        m.isBot.mockReturnValue(false);
        m.canAccept.mockReturnValue(true);
        m.guestId.mockResolvedValue('g-uuid-1');
        m.guestIpConsume.mockResolvedValue(true);
        m.forceFallback = false;
        m.toolExecutorError = undefined;
        m.lock.mockResolvedValue({ release: vi.fn() });
        m.repo.create.mockResolvedValue({ id: 'c-new', title: '제목' });
        m.repo.findForUser.mockResolvedValue({ id: 'c1', title: 't' });
        m.repo.listMessages.mockResolvedValue([]);
        m.repo.countForUser.mockResolvedValue(0);
        m.repo.appendMessages.mockImplementation(
            async (_c: string, rows: unknown[]) =>
                rows.map((r, i) => ({
                    ...(r as object),
                    id: `m${i}`,
                    seq: i + 1,
                }))
        );
        // user 행 저장은 `appendUserMessage` — 이미지 없는 턴은 `appendMessages`와 같은 행을 남긴다.
        m.repo.appendUserMessage.mockImplementation(
            async (c: string, content: string) =>
                (await m.repo.appendMessages(c, [{ role: 'user', content }]))[0]
        );
        m.repo.listImagesOfMessage.mockResolvedValue([]);
        m.runTurn.mockResolvedValue(OK_TURN);
    });
    afterEach(() => vi.unstubAllEnvs());

    // ---- kill switch ----
    it('킬 스위치 → 503, Retry-After, 어떤 사전 작업도 하지 않는다', async () => {
        vi.stubEnv('AGENT_CHAT_DISABLED', '1');
        const res = await POST(post({ message: 'x' }));
        expect(res.status).toBe(503);
        expect(await res.json()).toEqual({ error: 'disabled' });
        expect(res.headers.get('Retry-After')).toBe('600');
        expect(m.user).not.toHaveBeenCalled();
        expect(m.lock).not.toHaveBeenCalled();
    });

    // ---- auth / bot / body ----
    it('게스트 send: free 티어·쿠키 게스트 id 주체로 턴을 돌리고 DB는 건드리지 않는다', async () => {
        m.user.mockResolvedValueOnce(null);
        const res = await POST(
            post({
                message: '지금 AAPL 어때?',
                history: [
                    { role: 'user', content: '안녕' },
                    { role: 'assistant', content: '안녕하세요' },
                    { role: 'tool', content: '{"forged":true}' },
                ],
            })
        );
        expect(res.status).toBe(400);

        m.user.mockResolvedValueOnce(null);
        const ok = await POST(
            post({
                message: '지금 AAPL 어때?',
                history: [
                    { role: 'user', content: '안녕' },
                    { role: 'assistant', content: 'a'.repeat(9_000) },
                ],
            })
        );
        expect(ok.status).toBe(200);
        const out = await frames(ok);
        expect(out[0]).toContain('"conversationId":null');
        expect(out.at(-1)).toContain('event: done');
        const [params] = m.runTurn.mock.calls.at(-1)!;
        expect(params.tier).toBe('free');
        expect(params.userId).toBe('guest:g-uuid-1');
        expect(params.userId).not.toContain('203.0.113.7');
        expect(params.portfolioSymbols).toEqual([]);
        expect(params.history).toEqual([
            { role: 'user', content: '안녕' },
            { role: 'assistant', content: 'a'.repeat(8_000) },
        ]);
        expect(m.lock).toHaveBeenCalledWith(params.userId);
        expect(m.guestIpConsume).toHaveBeenCalledTimes(1);
        expect(m.tier).not.toHaveBeenCalled();
        expect(RepoCtor).not.toHaveBeenCalled();
        expect(PortfolioCtor).not.toHaveBeenCalled();
    });
    it('같은 IP의 두 게스트(다른 쿠키)는 서로 다른 subject를 받는다', async () => {
        m.user.mockResolvedValueOnce(null);
        m.guestId.mockResolvedValueOnce('g-uuid-1');
        await POST(post({ message: '지금 AAPL 어때?' }));
        const [firstParams] = m.runTurn.mock.calls.at(-1)!;

        m.user.mockResolvedValueOnce(null);
        m.guestId.mockResolvedValueOnce('g-uuid-2');
        await POST(post({ message: '지금 AAPL 어때?' }));
        const [secondParams] = m.runTurn.mock.calls.at(-1)!;

        expect(firstParams.userId).toBe('guest:g-uuid-1');
        expect(secondParams.userId).toBe('guest:g-uuid-2');
        expect(firstParams.userId).not.toBe(secondParams.userId);
    });

    // ---- guest IP backstop ----
    describe('게스트 IP 백스탑', () => {
        it('소진 시 429 turn_limit — runAgentTurn도 lock도 호출하지 않는다', async () => {
            m.user.mockResolvedValueOnce(null);
            m.guestIpConsume.mockResolvedValueOnce(false);

            const res = await POST(post({ message: '지금 AAPL 어때?' }));

            expect(res.status).toBe(429);
            expect(await res.json()).toEqual({ error: 'turn_limit' });
            expect(m.lock).not.toHaveBeenCalled();
            expect(m.runTurn).not.toHaveBeenCalled();
        });

        it('스토어 장애(fail-closed) 시 503 server_busy', async () => {
            const { CounterStoreUnavailableError } = await vi.importActual<
                typeof import('@y0ngha/siglens-core')
            >('@y0ngha/siglens-core');
            m.user.mockResolvedValueOnce(null);
            m.guestIpConsume.mockRejectedValueOnce(
                new CounterStoreUnavailableError('agent:q:guest-ip')
            );

            const res = await POST(post({ message: '지금 AAPL 어때?' }));

            expect(res.status).toBe(503);
            expect(await res.json()).toEqual({ error: 'server_busy' });
            expect(m.lock).not.toHaveBeenCalled();
            expect(m.runTurn).not.toHaveBeenCalled();
        });

        it('회원 요청에는 적용되지 않는다', async () => {
            await POST(post({ message: 'x' }));
            expect(m.guestIpConsume).not.toHaveBeenCalled();
        });
    });

    it.each([
        [{ conversationId: 'c1', message: 'x' }],
        [{ message: '', action: 'regenerate' }],
        [{ message: 'x', action: 'edit', editSeq: 1 }],
    ])(
        '게스트가 저장된 대화를 가리키거나 고치면(%j) 401 — 세션 만료 핸드오프 경로',
        async body => {
            m.user.mockResolvedValueOnce(null);
            const res = await POST(post(body));
            expect(res.status).toBe(401);
            expect(await res.json()).toEqual({ error: 'unauthenticated' });
            expect(m.lock).not.toHaveBeenCalled();
            expect(RepoCtor).not.toHaveBeenCalled();
        }
    );
    it('봇은 403', async () => {
        m.isBot.mockReturnValueOnce(true);
        expect((await POST(post({ message: 'x' }))).status).toBe(403);
    });

    // ---- Origin ----
    it('Origin 헤더 없음 → 403 bot, lock도 runTurn도 돌지 않는다', async () => {
        const noOrigin = new Request('http://localhost/api/ai/chat/stream', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ message: 'x' }),
        });
        const res = await POST(noOrigin);
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ error: 'bot' });
        expect(m.lock).not.toHaveBeenCalled();
        expect(m.runTurn).not.toHaveBeenCalled();
    });
    it('다른 Origin(교차 사이트) → 403 bot', async () => {
        const res = await POST(
            post({ message: 'x' }, { Origin: 'https://evil.example' })
        );
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ error: 'bot' });
        expect(m.lock).not.toHaveBeenCalled();
        expect(m.runTurn).not.toHaveBeenCalled();
    });

    // ---- guest cookie gate ----
    it('게스트인데 페이지 뷰가 발급한 쿠키가 없으면(readGuestId null) 401, lock도 runTurn도 돌지 않는다', async () => {
        m.user.mockResolvedValueOnce(null);
        m.guestId.mockResolvedValueOnce(null);
        const res = await POST(post({ message: 'x' }));
        expect(res.status).toBe(401);
        expect(await res.json()).toEqual({ error: 'unauthenticated' });
        expect(m.lock).not.toHaveBeenCalled();
        expect(m.runTurn).not.toHaveBeenCalled();
    });
    it('회원은 게스트 쿠키가 없어도 통과한다', async () => {
        m.guestId.mockResolvedValueOnce(null);
        const res = await POST(post({ message: 'x' }));
        expect(res.status).toBe(200);
        expect(m.guestId).not.toHaveBeenCalled();
    });

    it('4,001자 메시지는 400 invalid_body, lock 획득 전', async () => {
        const res = await POST(post({ message: 'x'.repeat(4001) }));
        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({ error: 'invalid_body' });
        expect(m.lock).not.toHaveBeenCalled();
    });
    it('malformed JSON은 400 invalid_body, lock 획득 전', async () => {
        const res = await POST(postRaw('not json'));
        expect(res.status).toBe(400);
        expect(m.lock).not.toHaveBeenCalled();
    });
    it('알 수 없는 action 값은 400 invalid_body', async () => {
        const res = await POST(
            post({ message: 'x', action: 'delete-everything' })
        );
        expect(res.status).toBe(400);
        expect(m.lock).not.toHaveBeenCalled();
    });
    it('editSeq가 정수가 아니거나 0 이하이면 400, lock 획득 전', async () => {
        expect(
            (
                await POST(
                    post({
                        conversationId: 'c1',
                        message: 'x',
                        action: 'edit',
                        editSeq: 0,
                    })
                )
            ).status
        ).toBe(400);
        expect(
            (
                await POST(
                    post({
                        conversationId: 'c1',
                        message: 'x',
                        action: 'edit',
                        editSeq: -1,
                    })
                )
            ).status
        ).toBe(400);
        expect(
            (
                await POST(
                    post({
                        conversationId: 'c1',
                        message: 'x',
                        action: 'edit',
                        editSeq: 1.5,
                    })
                )
            ).status
        ).toBe(400);
        expect(m.lock).not.toHaveBeenCalled();
    });

    // ---- ownership / lock / concurrency ----
    it('남의 대화(또는 존재하지 않는 대화)는 404, lock은 해제된다', async () => {
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        m.repo.findForUser.mockResolvedValueOnce(null);
        const res = await POST(post({ conversationId: 'c1', message: 'x' }));
        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ error: 'not_found' });
        expect(release).toHaveBeenCalledTimes(1);
    });
    it('락 획득 실패(다른 턴 보유 또는 Redis 장애) → 409, 추가 로그를 남기지 않는다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        m.lock.mockResolvedValueOnce(null);
        const res = await POST(post({ message: 'x' }));
        expect(res.status).toBe(409);
        // acquireTurnLock is mocked here — its own outage log is not re-emitted by the route.
        expect(warn).not.toHaveBeenCalled();
        warn.mockRestore();
    });
    describe('용량 게이트와 대기열', () => {
        // 대기 시간만 가짜 시계로 돌린다 — nextTick·setImmediate까지 얼리면 요청 처리 await이 멈춘다.
        beforeEach(() =>
            vi.useFakeTimers({
                toFake: [
                    'setTimeout',
                    'clearTimeout',
                    'setInterval',
                    'clearInterval',
                    'Date',
                ],
            })
        );
        afterEach(() => vi.useRealTimers());

        it('분석 스트림 슬롯이 계속 막혀 있으면 15초를 기다린 뒤 503, lock 획득 전, 알람 마커에 대기 정보가 실린다', async () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
            m.canAccept.mockReturnValue(false);
            const pending = POST(post({ message: 'x' }));
            await vi.advanceTimersByTimeAsync(AGENT_TURN_QUEUE_WAIT_MS);
            const res = await pending;
            expect(res.status).toBe(503);
            expect(res.headers.get('Retry-After')).toBe('30');
            expect(await res.json()).toEqual({ error: 'server_busy' });
            expect(m.lock).not.toHaveBeenCalled();
            expect(warn).toHaveBeenCalledWith('[agent] busy', {
                reason: 'queue_timeout',
                blockedBy: 'analysis_stream_slots',
                activeAgentTurns: 0,
                cap: 4,
                queued: 0,
                waitedMs: AGENT_TURN_QUEUE_WAIT_MS,
            });
            warn.mockRestore();
        });

        it('분석 스트림 슬롯이 잠깐 막혔다 풀리면 503 없이 턴이 돈다', async () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
            m.canAccept.mockReturnValueOnce(false).mockReturnValue(true);
            const pending = POST(post({ message: 'x' }));
            await vi.advanceTimersByTimeAsync(1_000);
            const res = await pending;
            expect(res.status).toBe(200);
            await res.text();
            expect(
                warn.mock.calls.some(([marker]) => marker === '[agent] busy')
            ).toBe(false);
            expect(getActiveAgentTurns()).toBe(0);
            warn.mockRestore();
        });

        it('줄이 가득 차면 기다리지 않고 queue_full로 바로 503', async () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
            m.canAccept.mockReturnValue(false);
            const queued = Array.from({ length: AGENT_TURN_QUEUE_MAX }, () =>
                POST(post({ message: 'x' }))
            );
            await vi.advanceTimersByTimeAsync(0);
            expect(getQueuedAgentTurns()).toBe(AGENT_TURN_QUEUE_MAX);

            const res = await POST(post({ message: 'x' }));
            expect(res.status).toBe(503);
            expect(warn).toHaveBeenCalledWith(
                '[agent] busy',
                expect.objectContaining({
                    reason: 'queue_full',
                    queued: AGENT_TURN_QUEUE_MAX,
                    waitedMs: 0,
                })
            );
            await vi.advanceTimersByTimeAsync(AGENT_TURN_QUEUE_WAIT_MS);
            await Promise.all(queued);
            warn.mockRestore();
        });

        it('줄에서 기다리다 끊긴 요청은 499로 끝나고 lock·슬롯을 쓰지 않으며 알람 마커도 없다', async () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
            m.canAccept.mockReturnValue(false);
            const gone = new AbortController();
            const pending = POST(
                new Request('http://localhost/api/ai/chat/stream', {
                    method: 'POST',
                    headers: {
                        'content-type': 'application/json',
                        Origin: AI_ORIGIN,
                    },
                    body: JSON.stringify({ message: 'x' }),
                    signal: gone.signal,
                })
            );
            await vi.advanceTimersByTimeAsync(0);
            expect(getQueuedAgentTurns()).toBe(1);
            gone.abort();
            const res = await pending;
            expect(res.status).toBe(499);
            expect(m.lock).not.toHaveBeenCalled();
            expect(getQueuedAgentTurns()).toBe(0);
            expect(getActiveAgentTurns()).toBe(0);
            expect(warn).not.toHaveBeenCalled();
            warn.mockRestore();
        });
    });
    it('사용자별 턴 락 충돌(409)은 용량 문제가 아니라 알람 마커를 남기지 않는다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        m.lock.mockResolvedValueOnce(null);
        const res = await POST(post({ message: 'x' }));
        expect(res.status).toBe(409);
        expect(
            warn.mock.calls.some(([marker]) => marker === '[agent] busy')
        ).toBe(false);
        warn.mockRestore();
    });
    it('슬롯은 동시성 게이트 통과 직후 확보된다 — 앞선 요청이 pre-turn DB 대기 중이어도 정원을 채운다', async () => {
        // The slot reservation must happen before the (mocked, pending) `findForUser` call,
        // not after every pre-turn DB round-trip — otherwise many requests racing in that
        // window would all read the same pre-increment count and all proceed.
        // MAX_CONCURRENT_AGENT_TURNS is currently 4 (route.ts, not exported).
        const releaseStuck: Array<() => void> = [];
        m.repo.findForUser.mockImplementation(
            () =>
                new Promise(resolve => {
                    releaseStuck.push(() => resolve({ id: 'c1', title: 't' }));
                })
        );
        const stuck = Array.from({ length: 4 }, () =>
            POST(post({ conversationId: 'c1', message: 'x' }))
        );
        // Wait until each POST reaches its stuck `findForUser` await (lock already taken).
        await vi.waitFor(() => expect(m.lock.mock.calls.length).toBe(4));
        // The 4 stuck requests already passed the gate (and acquired the lock, since lock
        // acquisition happens before the stuck `findForUser` call) — a 5th waits in the
        // queue without ever calling `acquireTurnLock` until a slot frees up.
        const lockCallsBeforeFifth = m.lock.mock.calls.length;
        expect(lockCallsBeforeFifth).toBe(4);
        const fifth = POST(post({ conversationId: 'c1', message: 'x' }));
        await vi.waitFor(() => expect(getQueuedAgentTurns()).toBe(1));
        expect(m.lock.mock.calls.length).toBe(lockCallsBeforeFifth);
        m.repo.findForUser.mockResolvedValue({ id: 'c1', title: 't' });
        releaseStuck.forEach(r => r());
        await Promise.all(stuck);
        // 앞 턴이 끝나 슬롯이 나면 줄 서 있던 5번째가 들어와 503 없이 돈다.
        expect((await fifth).status).toBe(200);
        // Let each request's `work` settle so its slot is released before the next test.
        await vi.waitFor(() => expect(getActiveAgentTurns()).toBe(0));
    });

    it('락 획득 실패로 409를 반환해도 슬롯은 반납된다', async () => {
        // Without the decrement on the lock-null branch the slots would leak and the
        // instance would answer 503 for the rest of its life after 4 busy turns.
        m.lock.mockResolvedValue(null);
        for (let i = 0; i < 4; i++) {
            const busy = await POST(
                post({ conversationId: 'c1', message: 'x' })
            );
            expect(busy.status).toBe(409);
        }
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        const after = await POST(post({ conversationId: 'c1', message: 'x' }));
        expect(after.status).not.toBe(503);
        await vi.waitFor(() => expect(getActiveAgentTurns()).toBe(0));
    });
    it('대화 개수 상한 초과 → 409, lock 해제', async () => {
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        m.repo.countForUser.mockResolvedValueOnce(999);
        const res = await POST(post({ conversationId: null, message: 'x' }));
        expect(res.status).toBe(409);
        expect(await res.json()).toEqual({ error: 'conversation_limit' });
        expect(release).toHaveBeenCalledTimes(1);
    });
    it('대화 메시지 상한 초과 → 409 conversation_full, lock 해제', async () => {
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        m.repo.listMessages.mockResolvedValue(
            Array.from({ length: 200 }, (_, i) => ROW(i + 1, 'user', 'x'))
        );
        const res = await POST(post({ conversationId: 'c1', message: 'x' }));
        expect(res.status).toBe(409);
        expect(await res.json()).toEqual({ error: 'conversation_full' });
        expect(release).toHaveBeenCalledTimes(1);
    });

    // ---- happy paths ----
    it('새 대화: 생성 → user 저장 → 턴(고정 모델·보유 심볼) → assistant 저장 → meta/done, 락 해제', async () => {
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        const res = await POST(
            post(
                {
                    conversationId: null,
                    message: 'AAPL?',
                    model: 'claude-opus-5-5',
                },
                { 'x-siglens-locale': 'en' }
            )
        );
        expect(res.headers.get('content-type')).toContain('text/event-stream');
        expect(res.headers.get('cache-control')).toContain('no-store');
        expect(res.headers.get('cache-control')).toContain('no-transform');
        expect(res.headers.get('x-accel-buffering')).toBe('no');
        const f = await frames(res);
        expect(f[0]).toContain('"conversationId":"c-new"');
        // The client needs the stored user row's `seq` on the `meta` frame to make the
        // optimistic bubble it renders before this response arrives immediately
        // editable — otherwise Edit only shows up after a reload.
        expect(f[0]).toContain('"userMessageSeq":1');
        expect(f.at(-1)).toContain('event: done');
        expect(m.repo.create).toHaveBeenCalledWith({
            userId: 'u1',
            firstMessage: 'AAPL?',
            hasImages: false,
            locale: 'en',
            modelId: 'deepseek-v4.1-flash',
        });
        const userAppendCall = m.repo.appendMessages.mock.calls.find(
            c => Array.isArray(c[1]) && c[1][0]?.role === 'user'
        );
        const assistantAppendCall = m.repo.appendMessages.mock.calls.find(
            c =>
                Array.isArray(c[1]) &&
                c[1].some((r: { role: string }) => r.role === 'assistant')
        );
        expect(userAppendCall?.[1][0]).toMatchObject({
            role: 'user',
            content: 'AAPL?',
        });
        expect(assistantAppendCall).toBeDefined();
        expect(m.runTurn.mock.lastCall![0]).toMatchObject({
            userId: 'u1',
            tier: 'member',
            model: 'deepseek-v4.1-flash',
            locale: 'en',
            userMessage: 'AAPL?',
            portfolioSymbols: ['AAPL'],
        });
        // Long multi-symbol answers need more than core's 4,096 default.
        expect(m.runTurn.mock.lastCall![1]).toMatchObject({
            maxOutputTokens: 8_192,
        });
        expect(release).toHaveBeenCalledTimes(1);
    });

    it('환경변수로 정한 공용 웹 검색 예산을 core에 넘기고, 없으면 undefined(core 기본값)', async () => {
        await POST(post({ message: 'x' }));
        expect(m.runTurn.mock.lastCall![1].globalLimits).toBeUndefined();
        m.globalLimits = { webSearchPerDay: 500, webSearchPerMonth: 5000 };
        try {
            await POST(post({ message: 'y' }));
            expect(m.runTurn.mock.lastCall![1].globalLimits).toEqual({
                webSearchPerDay: 500,
                webSearchPerMonth: 5000,
            });
        } finally {
            m.globalLimits = undefined;
        }
    });

    it('브라우저 시간대 헤더를 core에 그대로 넘긴다(검증은 core 몫), 없으면 undefined', async () => {
        await POST(
            post(
                { message: 'x' },
                { 'x-siglens-timezone': 'America/Los_Angeles' }
            )
        );
        expect(m.runTurn.mock.lastCall![0].timeZone).toBe(
            'America/Los_Angeles'
        );
        await POST(post({ message: 'y' }));
        expect(m.runTurn.mock.lastCall![0].timeZone).toBeUndefined();
    });

    it('send는 기존 이력 전체를 넘긴다(직전 assistant를 자르지 않는다)', async () => {
        m.repo.listMessages.mockResolvedValue([
            ROW(1, 'user', 'q1'),
            ROW(2, 'assistant', 'a1'),
        ]);
        await POST(post({ conversationId: 'c1', message: 'q2' }));
        expect(m.runTurn.mock.lastCall![0].history).toEqual([
            { role: 'user', content: 'q1' },
            { role: 'assistant', content: 'a1' },
        ]);
    });

    it('regenerate는 마지막 user 이후를 superseded, 그 user를 userMessage로, 이력에서는 제외', async () => {
        m.repo.supersedeAfterLastUser.mockResolvedValue(3);
        m.repo.listMessages.mockResolvedValue([
            ROW(1, 'user', 'q1'),
            ROW(2, 'assistant', 'a1'),
            ROW(3, 'user', '다시'),
            ROW(4, 'assistant', 'old', 'superseded'),
        ]);
        const res = await POST(
            post({ conversationId: 'c1', action: 'regenerate' })
        );
        const params = m.runTurn.mock.lastCall![0];
        expect(params.userMessage).toBe('다시');
        expect(params.history).toEqual([
            { role: 'user', content: 'q1' },
            { role: 'assistant', content: 'a1' },
        ]);
        // regenerate must not re-append the user row (it's already stored) — only the
        // final assistant reply is appended.
        const userAppendCall = m.repo.appendMessages.mock.calls.find(
            c => Array.isArray(c[1]) && c[1][0]?.role === 'user'
        );
        expect(userAppendCall).toBeUndefined();
        // No new user row was appended this turn, so there is no seq for the client
        // to attach to an (already-existing) bubble.
        const f = await frames(res);
        expect(f[0]).toContain('"userMessageSeq":null');
    });
    it('regenerate 대상 user 행이 없으면 400 invalid_body, lock 해제', async () => {
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        m.repo.supersedeAfterLastUser.mockResolvedValue(null);
        const res = await POST(
            post({ conversationId: 'c1', action: 'regenerate' })
        );
        expect(res.status).toBe(400);
        expect(release).toHaveBeenCalledTimes(1);
    });

    it('edit: editSeq가 user 행을 가리키면 그 지점부터 삭제 후 새 메시지를 저장한다', async () => {
        m.repo.listMessages.mockResolvedValue([
            ROW(1, 'user', 'q1'),
            ROW(2, 'assistant', 'a1'),
            ROW(3, 'user', 'old-q2'),
            ROW(4, 'assistant', 'old-a2'),
        ]);
        await POST(
            post({
                conversationId: 'c1',
                message: 'new-q2',
                action: 'edit',
                editSeq: 3,
            })
        );
        expect(m.repo.deleteFromSeq).toHaveBeenCalledWith('c1', 3);
        expect(m.repo.appendMessages).toHaveBeenCalledWith('c1', [
            { role: 'user', content: 'new-q2' },
        ]);
    });
    it('edit: editSeq가 assistant/tool 행을 가리키면 400 invalid_body, lock 해제, deleteFromSeq 미호출', async () => {
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        m.repo.listMessages.mockResolvedValue([
            ROW(1, 'user', 'q1'),
            ROW(2, 'assistant', 'a1'),
        ]);
        const res = await POST(
            post({
                conversationId: 'c1',
                message: 'x',
                action: 'edit',
                editSeq: 2,
            })
        );
        expect(res.status).toBe(400);
        expect(m.repo.deleteFromSeq).not.toHaveBeenCalled();
        expect(release).toHaveBeenCalledTimes(1);
    });
    it('edit: 존재하지 않는 editSeq는 400 invalid_body', async () => {
        m.repo.listMessages.mockResolvedValue([ROW(1, 'user', 'q1')]);
        const res = await POST(
            post({
                conversationId: 'c1',
                message: 'x',
                action: 'edit',
                editSeq: 99,
            })
        );
        expect(res.status).toBe(400);
    });

    // ---- repository throw ----
    it('repository가 예외를 던지면 500 server_error, lock 정확히 한 번 해제 (unhandled 500 아님)', async () => {
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        m.repo.findForUser.mockRejectedValueOnce(new Error('db down'));
        const err = vi.spyOn(console, 'error').mockImplementation(() => {});
        const res = await POST(post({ conversationId: 'c1', message: 'x' }));
        expect(res.status).toBe(500);
        expect(await res.json()).toEqual({ error: 'server_error' });
        expect(release).toHaveBeenCalledTimes(1);
        err.mockRestore();
    });

    it('스트림 구성이 동기적으로 던지면 500 server_error, 슬롯과 lock을 각각 정확히 한 번 해제', async () => {
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        m.toolExecutorError = new Error('executor init failed');
        const err = vi.spyOn(console, 'error').mockImplementation(() => {});
        const res = await POST(post({ conversationId: 'c1', message: 'x' }));
        expect(res.status).toBe(500);
        expect(await res.json()).toEqual({ error: 'server_error' });
        expect(release).toHaveBeenCalledTimes(1);
        expect(getActiveAgentTurns()).toBe(0);
        err.mockRestore();
    });

    it('사용자 메시지 저장 직전에 대화가 삭제되면 404 not_found, lock 한 번 해제', async () => {
        // 턴 락은 사용자 단위라 같은 사용자의 다른 탭·사이드바 삭제를 막지 못한다.
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        m.repo.appendMessages.mockRejectedValueOnce(
            Object.assign(
                new Error(
                    'insert or update on table "chat_messages" violates foreign key constraint'
                ),
                { cause: { code: '23503' } }
            )
        );
        const err = vi.spyOn(console, 'error').mockImplementation(() => {});
        const res = await POST(post({ conversationId: 'c1', message: 'x' }));
        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ error: 'not_found' });
        expect(release).toHaveBeenCalledTimes(1);
        err.mockRestore();
    });

    it('턴 도중 대화가 삭제되면 저장 FK 위반을 not_found 프레임으로 알리고 원본 오류는 노출하지 않는다', async () => {
        // cascade는 삭제 시점에 있던 행만 지우므로 늦게 도착한 저장이 FK에 걸린다.
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        m.repo.appendMessages
            .mockImplementationOnce(async (_c: string, rows: unknown[]) =>
                rows.map((r, i) => ({
                    ...(r as object),
                    id: `m${i}`,
                    seq: i + 1,
                }))
            )
            .mockRejectedValueOnce(
                Object.assign(
                    new Error(
                        'insert or update on table "chat_messages" violates foreign key constraint'
                    ),
                    { cause: { code: '23503' } }
                )
            );
        const err = vi.spyOn(console, 'error').mockImplementation(() => {});
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const res = await POST(post({ conversationId: 'c1', message: 'x' }));
        const f = await frames(res);
        expect(f.some(x => x.includes('"code":"not_found"'))).toBe(true);
        expect(f.join('\n')).not.toContain('foreign key constraint');
        expect(release).toHaveBeenCalledTimes(1);
        err.mockRestore();
        warn.mockRestore();
    });

    it('부분 저장 중 대화가 삭제되면 원래 턴 오류 대신 not_found 프레임', async () => {
        // 세 번째 저장 지점(부분 저장): 마감·중단으로 부분 텍스트만 남은 턴이
        // 저장되는 순간 대화가 사라진 경우.
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        m.runTurn.mockResolvedValue({
            ok: false,
            error: 'deadline',
            partialText: '부분 답변',
        });
        m.repo.appendMessages
            .mockImplementationOnce(async (_c: string, rows: unknown[]) =>
                rows.map((r, i) => ({
                    ...(r as object),
                    id: `m${i}`,
                    seq: i + 1,
                }))
            )
            .mockRejectedValueOnce(
                Object.assign(
                    new Error(
                        'insert or update on table "chat_messages" violates foreign key constraint'
                    ),
                    { cause: { code: '23503' } }
                )
            );
        const err = vi.spyOn(console, 'error').mockImplementation(() => {});
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const res = await POST(post({ conversationId: 'c1', message: 'x' }));
        const f = await frames(res);
        expect(f.some(x => x.includes('"code":"not_found"'))).toBe(true);
        expect(f.join('\n')).not.toContain('"code":"deadline"');
        expect(f.join('\n')).not.toContain('foreign key constraint');
        expect(release).toHaveBeenCalledTimes(1);
        err.mockRestore();
        warn.mockRestore();
    });

    // ---- AgentErrorCode mapping ----
    const CODES: Array<{ code: string; persistedStatus: 'aborted' | 'error' }> =
        [
            { code: 'turn_limit', persistedStatus: 'error' },
            { code: 'premium_turn_limit', persistedStatus: 'error' },
            { code: 'rate_limited', persistedStatus: 'error' },
            { code: 'server_busy', persistedStatus: 'error' },
            { code: 'server_error', persistedStatus: 'error' },
            { code: 'deadline', persistedStatus: 'aborted' },
            { code: 'aborted', persistedStatus: 'aborted' },
        ];
    for (const { code, persistedStatus } of CODES) {
        it(`턴 오류 ${code} → error 프레임, lock 정확히 한 번 해제, partialText는 status=${persistedStatus}로 저장`, async () => {
            const release = vi.fn();
            m.lock.mockResolvedValue({ release });
            m.runTurn.mockResolvedValue({
                ok: false,
                error: code,
                partialText: '중간까지',
            });
            const res = await POST(
                post({ conversationId: 'c1', message: 'x' })
            );
            const f = await frames(res);
            expect(f.at(-1)).toBe(
                `event: error\ndata: {"code":"${code}","message":"${code}"}`
            );
            expect(release).toHaveBeenCalledTimes(1);
            const call = m.repo.appendMessages.mock.calls.find(
                c => Array.isArray(c[1]) && c[1][0]?.content === '중간까지'
            );
            expect(call?.[1][0]).toMatchObject({
                role: 'assistant',
                content: '중간까지',
                status: persistedStatus,
            });
        });
    }
    it('턴 오류에 partialText가 없으면 assistant 행을 저장하지 않는다', async () => {
        m.runTurn.mockResolvedValue({ ok: false, error: 'turn_limit' });
        await POST(post({ conversationId: 'c1', message: 'x' }));
        const assistantAppendCall = m.repo.appendMessages.mock.calls.find(
            c =>
                Array.isArray(c[1]) &&
                c[1].some((r: { role: string }) => r.role === 'assistant')
        );
        expect(assistantAppendCall).toBeUndefined();
    });

    it('runAgentTurn이 예상 못한 예외를 던지면 server_error, lock 정확히 한 번 해제, 원본 예외 메시지는 프레임에 없다', async () => {
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        m.runTurn.mockRejectedValue(
            new Error(
                "SELECT * FROM chat_messages WHERE user_id = 'u1' -- boom"
            )
        );
        const err = vi.spyOn(console, 'error').mockImplementation(() => {});
        const res = await POST(post({ conversationId: 'c1', message: 'x' }));
        const f = await frames(res);
        const errorFrame = f.at(-1)!;
        expect(errorFrame).toBe(
            'event: error\ndata: {"code":"server_error","message":"server_error"}'
        );
        expect(errorFrame).not.toContain('SELECT');
        expect(errorFrame).not.toContain('boom');
        expect(release).toHaveBeenCalledTimes(1);
        err.mockRestore();
    });

    // ---- client disconnect ----
    it('연결 종료 뒤 그 사용자의 중지 표시가 보이면 turn signal이 abort되고, partial이 aborted로 저장되고, lock이 정확히 한 번 해제된다', async () => {
        m.stopRequested.mockImplementation(async () => true);
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        m.runTurn.mockImplementation(
            (params: { signal: AbortSignal }) =>
                new Promise(resolve => {
                    params.signal.addEventListener('abort', () =>
                        resolve({
                            ok: false,
                            error: 'aborted',
                            partialText: '중간 답변',
                        })
                    );
                })
        );
        const res = await POST(post({ conversationId: 'c1', message: 'x' }));
        const reader = res.body!.getReader();
        await reader.read(); // meta frame
        await reader.cancel();
        // Wait for `work`'s finally (releaseAll) and the assistant-row append
        // after the signal's `abort` listener fire.
        await vi.waitFor(() => expect(release).toHaveBeenCalledTimes(1));
        const call = m.repo.appendMessages.mock.calls.find(
            c => Array.isArray(c[1]) && c[1][0]?.content === '중간 답변'
        );
        expect(call?.[1][0]).toMatchObject({ status: 'aborted' });
        expect(m.stopRequested).toHaveBeenCalledWith('u1', expect.any(Number));
    });

    // ---- fixed model ----
    it('클라이언트가 model을 보내도 무시하고 AGENT_MODEL을 사용·저장한다', async () => {
        await POST(
            post({
                conversationId: null,
                message: 'x',
                model: 'claude-opus-5-5',
            })
        );
        expect(m.repo.create).toHaveBeenCalledWith(
            expect.objectContaining({ modelId: 'deepseek-v4.1-flash' })
        );
        expect(m.runTurn.mock.lastCall![0].model).toBe('deepseek-v4.1-flash');
    });

    it('턴이 폴백되면 성공 assistant 행과 [Agent] 로그가 AGENT_FALLBACK_MODEL을 쓴다', async () => {
        const info = vi.spyOn(console, 'info').mockImplementation(() => {});
        m.forceFallback = true;
        await frames(await POST(post({ conversationId: 'c1', message: 'x' })));
        const assistantCall = m.repo.appendMessages.mock.calls.find(
            c =>
                Array.isArray(c[1]) &&
                (c[1] as { role: string }[]).at(-1)?.role === 'assistant'
        );
        expect(assistantCall?.[1].at(-1)).toMatchObject({
            modelId: 'gpt-6-luna',
        });
        const line = info.mock.calls.find(
            c => c[0] === '[Agent]'
        )![1] as string;
        expect(JSON.parse(line)).toMatchObject({
            model: 'gpt-6-luna',
            fallbackUsed: true,
        });
        info.mockRestore();
    });

    it('턴이 폴백된 채로 중단되면 partial assistant 행도 AGENT_FALLBACK_MODEL로 저장된다', async () => {
        m.forceFallback = true;
        m.runTurn.mockResolvedValue({
            ok: false,
            error: 'aborted',
            partialText: '중간 답변',
        });
        await frames(await POST(post({ conversationId: 'c1', message: 'x' })));
        const call = m.repo.appendMessages.mock.calls.find(
            c => Array.isArray(c[1]) && c[1][0]?.content === '중간 답변'
        );
        expect(call?.[1][0]).toMatchObject({ modelId: 'gpt-6-luna' });
    });

    it('폴백 없이 성공하면 여전히 AGENT_MODEL을 쓴다', async () => {
        const info = vi.spyOn(console, 'info').mockImplementation(() => {});
        await frames(await POST(post({ conversationId: 'c1', message: 'x' })));
        const line = info.mock.calls.find(
            c => c[0] === '[Agent]'
        )![1] as string;
        expect(JSON.parse(line)).toMatchObject({
            model: 'deepseek-v4.1-flash',
            fallbackUsed: false,
        });
        info.mockRestore();
    });

    it('[Agent] 로그에 tool_end 타이밍이 실린다', async () => {
        const info = vi.spyOn(console, 'info').mockImplementation(() => {});
        m.runTurn.mockImplementation(
            async (_p: unknown, deps: { onEvent: (e: unknown) => void }) => {
                deps.onEvent({
                    type: 'tool_end',
                    id: 't',
                    name: 'get_quote',
                    status: 'ok',
                    ms: 12,
                    summary: '',
                });
                return { ...OK_TURN, toolsUsed: ['get_quote'] };
            }
        );
        await frames(await POST(post({ conversationId: 'c1', message: 'x' })));
        const line = info.mock.calls.find(
            c => c[0] === '[Agent]'
        )![1] as string;
        expect(JSON.parse(line).toolCalls).toEqual([
            { name: 'get_quote', ms: 12, status: 'ok' },
        ]);
        info.mockRestore();
    });

    it('tool_end summary가 민감정보를 담고 있어도 SSE 출력에는 안전한 요약만 실린다(운반만, 가공은 tools 계층 책임)', async () => {
        m.runTurn.mockImplementation(
            async (_p: unknown, deps: { onEvent: (e: unknown) => void }) => {
                // tools/createToolExecutor already guarantees `summary` never
                // carries raw error text/SQL — this asserts the route does not add its
                // own leak by re-logging or re-shaping the event with extra fields.
                deps.onEvent({
                    type: 'tool_end',
                    id: 't',
                    name: 'get_quote',
                    status: 'error',
                    ms: 3,
                    summary: 'tool_failed',
                });
                return OK_TURN;
            }
        );
        const f = await frames(
            await POST(post({ conversationId: 'c1', message: 'x' }))
        );
        const toolEndFrame = f.find(x => x.startsWith('event: tool_end'));
        expect(toolEndFrame).not.toContain('u1');
        expect(toolEndFrame).not.toContain('SELECT');
        expect(toolEndFrame).toContain('tool_failed');
    });

    /**
     * 후속 질문 마커 줄은 서버에서 뗀다 — 클라이언트가 core를 싣지 않게 하려는 것
     * (`followUps.ts`). 스트리밍 중에는 마커일 수 있는 끝줄을 보내지 않고, `done`이 최종
     * 본문과 칩 항목을 싣는다. 저장은 원문 그대로(모델이 다시 읽는 기록).
     */
    describe('후속 질문 마커 줄', () => {
        const ANSWER =
            '삼성전자는 약세입니다.\n\n[[followups]] 실적은? | 뉴스는?';
        const textOf = (f: string[]): string =>
            f
                .filter(x => x.startsWith('event: text'))
                .map(x => JSON.parse(x.split('data: ')[1]!).delta as string)
                .join('');
        const doneOf = (f: string[]): Record<string, unknown> =>
            JSON.parse(f.at(-1)!.split('data: ')[1]!);

        beforeEach(() => {
            m.runTurn.mockImplementation(
                async (
                    _p: unknown,
                    deps: { onEvent: (e: unknown) => void }
                ) => {
                    // 마커 줄이 여러 조각으로 쪼개져 오는 실제 스트림 모양.
                    for (const delta of [
                        '삼성전자는 ',
                        '약세입니다.\n\n',
                        '[',
                        '[follo',
                        'wups]] 실적은? |',
                        ' 뉴스는?',
                    ])
                        deps.onEvent({ type: 'text', delta });
                    return {
                        ...OK_TURN,
                        assistant: { role: 'assistant', content: ANSWER },
                    };
                }
            );
        });

        it('text 프레임에는 마커 줄이 한 글자도 실리지 않는다', async () => {
            const f = await frames(
                await POST(post({ conversationId: 'c1', message: 'x' }))
            );
            const streamed = textOf(f);
            expect(streamed).not.toContain('[');
            expect(streamed.trimEnd()).toBe('삼성전자는 약세입니다.');
        });

        it('done이 최종 본문과 칩 항목을 싣는다', async () => {
            const f = await frames(
                await POST(post({ conversationId: 'c1', message: 'x' }))
            );
            expect(doneOf(f)).toMatchObject({
                body: '삼성전자는 약세입니다.',
                followUps: ['실적은?', '뉴스는?'],
            });
        });

        it('DB에는 원문(마커 줄 포함)을 저장한다', async () => {
            await frames(
                await POST(post({ conversationId: 'c1', message: 'x' }))
            );
            const saved = m.repo.appendMessages.mock.calls
                .flatMap(([, rows]) => rows as { content: string }[])
                .map(r => r.content);
            expect(saved).toContain(ANSWER);
        });

        it('도구 호출이 시작되면 보류 상태도 비운다 — 다음 답변은 처음부터 다시 판정한다', async () => {
            m.runTurn.mockImplementation(
                async (
                    _p: unknown,
                    deps: { onEvent: (e: unknown) => void }
                ) => {
                    deps.onEvent({ type: 'text', delta: '확인해 볼게요\n[' });
                    deps.onEvent({
                        type: 'tool_start',
                        id: 't',
                        name: 'get_quote',
                        args: {},
                    });
                    deps.onEvent({ type: 'text', delta: '답변' });
                    return OK_TURN;
                }
            );
            const f = await frames(
                await POST(post({ conversationId: 'c1', message: 'x' }))
            );
            const texts = f
                .filter(x => x.startsWith('event: text'))
                .map(x => JSON.parse(x.split('data: ')[1]!).delta);
            expect(texts).toEqual(['확인해 볼게요', '답변']);
        });

        it('게스트 기록의 답변에 followUps가 오면 마커 줄을 되붙여 모델에 넘긴다', async () => {
            // 앞선 테스트가 소비하지 않고 남긴 `…Once` 큐를 비운다(clearAllMocks는 못 비운다).
            m.guestId.mockReset();
            m.guestId.mockResolvedValue('g-uuid-1');
            m.user.mockReset();
            m.user.mockResolvedValueOnce(null);
            m.runTurn.mockResolvedValue(OK_TURN);
            const res = await POST(
                post({
                    message: '다음 질문',
                    history: [
                        { role: 'user', content: '질문' },
                        {
                            role: 'assistant',
                            content: '답변',
                            followUps: ['실적은?', 'A | B\n줄'],
                        },
                    ],
                })
            );
            await frames(res);
            expect(m.runTurn.mock.lastCall![0].history).toEqual([
                { role: 'user', content: '질문' },
                {
                    role: 'assistant',
                    content: '답변\n\n[[followups]] 실적은? | A B 줄',
                },
            ]);
        });

        it('게스트 답변이 길이 상한에 걸려도 본문을 먼저 잘라 마커 줄은 온전히 남는다', async () => {
            m.guestId.mockReset();
            m.guestId.mockResolvedValue('g-uuid-1');
            m.user.mockReset();
            m.user.mockResolvedValueOnce(null);
            m.runTurn.mockResolvedValue(OK_TURN);
            const res = await POST(
                post({
                    message: '다음',
                    history: [
                        {
                            role: 'assistant',
                            content: 'a'.repeat(9_000),
                            followUps: ['실적은?'],
                        },
                    ],
                })
            );
            await frames(res);
            const [answer] = m.runTurn.mock.lastCall![0].history;
            expect(answer.content.length).toBe(8_000);
            expect(answer.content.endsWith('\n\n[[followups]] 실적은?')).toBe(
                true
            );
        });

        it('게스트 기록의 followUps가 문자열 배열이 아니면 400', async () => {
            m.user.mockReset();
            m.user.mockResolvedValueOnce(null);
            const res = await POST(
                post({
                    message: 'x',
                    history: [
                        { role: 'assistant', content: 'a', followUps: [1] },
                    ],
                })
            );
            expect(res.status).toBe(400);
        });
    });

    describe('그라운딩 로그', () => {
        it('답변에 어떤 tool 결과에도 없는 숫자가 있으면 경고만 남기고 답변은 그대로 저장된다', async () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
            m.runTurn.mockResolvedValue({
                ...OK_TURN,
                assistant: {
                    role: 'assistant',
                    content: 'AAPL은 현재 $9,999.99입니다.',
                },
                intermediate: [
                    {
                        role: 'tool',
                        content: '{"symbol":"AAPL","price":230.5}',
                        toolCallId: 't1',
                        toolName: 'get_quote',
                    },
                ],
            });
            const res = await POST(
                post({ conversationId: 'c1', message: 'x' })
            );
            await frames(res);
            const call = warn.mock.calls.find(c =>
                (c[0] as string).includes('"[agent] ungrounded numbers"')
            );
            expect(call).toBeDefined();
            const payload = JSON.parse(call![0] as string) as {
                tag: string;
                count: number;
                sample: string[];
                promptVersion: string;
            };
            expect(payload.tag).toBe('[agent] ungrounded numbers');
            expect(payload.count).toBeGreaterThan(0);
            expect(payload.sample.length).toBeGreaterThan(0);
            expect(payload.promptVersion).toBe(OK_TURN.promptVersion);
            // The answer itself is never altered by the grounding check.
            const saved = m.repo.appendMessages.mock.calls.at(-1)![1] as Array<{
                content: string;
            }>;
            expect(saved.at(-1)!.content).toBe('AAPL은 현재 $9,999.99입니다.');
            warn.mockRestore();
        });

        it('답변 속 숫자가 전부 tool 결과에 있으면 경고를 남기지 않는다', async () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
            m.runTurn.mockResolvedValue({
                ...OK_TURN,
                assistant: {
                    role: 'assistant',
                    content: 'AAPL은 현재 230.5입니다.',
                },
                intermediate: [
                    {
                        role: 'tool',
                        content: '{"symbol":"AAPL","price":230.5}',
                        toolCallId: 't1',
                        toolName: 'get_quote',
                    },
                ],
            });
            await frames(
                await POST(post({ conversationId: 'c1', message: 'x' }))
            );
            expect(
                warn.mock.calls.some(c =>
                    (c[0] as string).includes('"[agent] ungrounded numbers"')
                )
            ).toBe(false);
            warn.mockRestore();
        });
    });

    // ---- 이미지 ----
    describe('이미지', () => {
        const pngBase64 = async (): Promise<string> =>
            (
                await sharp({
                    create: {
                        width: 32,
                        height: 24,
                        channels: 3,
                        background: { r: 10, g: 20, b: 200 },
                    },
                })
                    .png()
                    .toBuffer()
            ).toString('base64');

        it('content-length가 16MB를 넘으면 본문을 읽기 전에 413이고 락도 잡지 않는다', async () => {
            const res = await POST(
                post(
                    { message: 'x' },
                    { 'content-length': String(16 * 1024 * 1024 + 1) }
                )
            );
            expect(res.status).toBe(413);
            expect(await res.json()).toEqual({ error: 'too_large' });
            expect(m.lock).not.toHaveBeenCalled();
            expect(m.runTurn).not.toHaveBeenCalled();
        });

        it('content-length 없이 chunked로 16MB를 넘겨도 413이고 락을 잡지 않는다', async () => {
            const chunk = new Uint8Array(1024 * 1024).fill(120);
            const body = new ReadableStream<Uint8Array>({
                start(controller) {
                    Array.from({ length: 17 }, () => controller.enqueue(chunk));
                    controller.close();
                },
            });
            const res = await POST(
                new Request('http://localhost/api/ai/chat/stream', {
                    method: 'POST',
                    headers: {
                        'content-type': 'application/json',
                        Origin: AI_ORIGIN,
                    },
                    body,
                    duplex: 'half',
                } as RequestInit)
            );
            expect(res.status).toBe(413);
            expect(await res.json()).toEqual({ error: 'too_large' });
            expect(m.lock).not.toHaveBeenCalled();
        });

        it('regenerate에 이미지가 실려 오면 400 invalid_body이고 락을 잡지 않는다', async () => {
            const res = await POST(
                post({
                    action: 'regenerate',
                    images: [
                        { mediaType: 'image/png', data: await pngBase64() },
                    ],
                })
            );
            expect(res.status).toBe(400);
            expect(await res.json()).toEqual({ error: 'invalid_body' });
            expect(m.lock).not.toHaveBeenCalled();
            expect(m.runTurn).not.toHaveBeenCalled();
        });

        it('읽을 수 없는 이미지는 400 invalid_image이고 슬롯·락을 반납하며 턴은 돌지 않는다', async () => {
            const release = vi.fn();
            m.lock.mockResolvedValue({ release });
            const res = await POST(
                post({
                    message: 'x',
                    images: [
                        {
                            mediaType: 'image/png',
                            data: Buffer.from('not an image').toString(
                                'base64'
                            ),
                        },
                    ],
                })
            );
            expect(res.status).toBe(400);
            expect(await res.json()).toEqual({ error: 'invalid_image' });
            expect(release).toHaveBeenCalledTimes(1);
            expect(getActiveAgentTurns()).toBe(0);
            expect(m.runTurn).not.toHaveBeenCalled();
            expect(m.repo.appendUserMessage).not.toHaveBeenCalled();
        });

        it('게스트 send: 정규화한 WebP를 userImages로 보내고 아무것도 저장하지 않는다', async () => {
            m.user.mockResolvedValueOnce(null);
            const res = await POST(
                post({
                    message: '',
                    images: [
                        { mediaType: 'image/png', data: await pngBase64() },
                    ],
                })
            );
            expect(res.status).toBe(200);
            await res.text();
            const params = m.runTurn.mock.calls.find(
                ([p]) => p.userMessage === '' && p.userImages.length > 0
            )?.[0];
            expect(params).toBeDefined();
            const sent = params?.userImages[0];
            expect(params?.userImages).toHaveLength(1);
            expect(sent?.mediaType).toBe('image/webp');
            const meta = await sharp(
                Buffer.from(sent?.data ?? '', 'base64')
            ).metadata();
            expect([meta.format, meta.width, meta.height]).toEqual([
                'webp',
                32,
                24,
            ]);
            expect(RepoCtor).not.toHaveBeenCalled();
        });

        it('회원 send: user 행과 함께 이미지를 저장하고 같은 이미지를 모델에 보낸다', async () => {
            const res = await POST(
                post({
                    conversationId: 'c1',
                    message: '이거 어때?',
                    images: [
                        { mediaType: 'image/png', data: await pngBase64() },
                    ],
                })
            );
            expect(res.status).toBe(200);
            await res.text();
            const appended = m.repo.appendUserMessage.mock.calls.find(
                ([, content]) => content === '이거 어때?'
            );
            expect(appended).toBeDefined();
            const [conversationId, content, stored] = appended ?? [];
            expect([conversationId, content]).toEqual(['c1', '이거 어때?']);
            expect(stored).toHaveLength(1);
            const params = m.runTurn.mock.calls.find(
                ([p]) => p.userMessage === '이거 어때?'
            )?.[0];
            expect(params?.userImages[0]?.data).toBe(
                stored?.[0]?.bytes.toString('base64')
            );
        });

        it('회원 이미지 저장이 실패하면 500이고 모델은 돌지 않으며 락을 반납한다', async () => {
            const release = vi.fn();
            m.lock.mockResolvedValue({ release });
            m.repo.appendUserMessage.mockRejectedValue(new Error('db down'));
            const error = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});
            const res = await POST(
                post({
                    conversationId: 'c1',
                    message: 'x',
                    images: [
                        { mediaType: 'image/png', data: await pngBase64() },
                    ],
                })
            );
            error.mockRestore();
            expect(res.status).toBe(500);
            expect(m.runTurn).not.toHaveBeenCalled();
            expect(release).toHaveBeenCalledTimes(1);
        });
    });

    it('repository가 DB 에러를 던져도 알람 접두사는 그대로고 파라미터는 로그에 없다', async () => {
        const release = vi.fn();
        m.lock.mockResolvedValue({ release });
        m.repo.findForUser.mockRejectedValueOnce(plantedDbError());
        const err = vi.spyOn(console, 'error').mockImplementation(() => {});
        try {
            const res = await POST(
                post({ conversationId: 'c1', message: 'x' })
            );
            expect(res.status).toBe(500);
            expect(err).toHaveBeenCalledWith(
                '[agent-stream] failed:',
                'Error code=57014'
            );
            expectLogWithoutPlantedSecrets(err);
        } finally {
            err.mockRestore();
        }
    });
});
