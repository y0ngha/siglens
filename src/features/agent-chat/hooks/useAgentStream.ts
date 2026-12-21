'use client';

import type { AgentRemaining } from '@y0ngha/siglens-core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getConversationAction } from '@/entities/chat-conversation/actions/getConversationAction';
import type { ChatMessageView } from '@/entities/chat-conversation/model';
import { getGuestConversationAction } from '@/entities/guest-chat-log/actions/getGuestConversationAction';
import {
    AGENT_RESUME_POLL_MS,
    AGENT_RESUME_WAIT_MS,
} from '@/shared/config/guestChatResume';
import { trackAdsConversion } from '@/shared/lib/googleAds';
import {
    guestRestorePlan,
    isResumeSettled,
    latestSavedAt,
    memberResumeSince,
    resumingBubble,
} from '../lib/agentResume';
import { patchLastMessage } from '../lib/agentStreamFrames';
import { dropSentPayloads } from '../lib/dropSentPayloads';
import type { AgentClientErrorCode } from '../lib/errorCodes';
import { fromViews } from '../lib/fromViews';
import {
    clearGuestChat,
    readGuestChat,
    writeGuestChat,
    type GuestPendingQuestion,
} from '../lib/guestChatStore';
import { guestHistory } from '../lib/guestHistory';
import { optimisticUserMessage } from '../lib/optimisticMessages';
import { imagePayloads } from '../lib/prepareChatImage';
import {
    runAgentTurn,
    type AgentFailureKind,
    type AgentTurnContext,
} from '../lib/runAgentTurn';
import type {
    AgentStreamStatus,
    AgentUiMessage,
    ChatImageAttachment,
} from '../model/types';

/** `useAgentStream`'s input from the chat shell. */
export interface UseAgentStreamOptions {
    conversationId: string | null;
    initialMessages: ChatMessageView[];
    onConversationCreated?: (id: string, title: string) => void;
    /**
     * Fires once for each assistant turn that finished with an answer (not on error, stop or a
     * replaced call). Callers use it as the "first good AI experience" moment.
     */
    onTurnComplete?: () => void;
    /**
     * No session: nothing is stored server-side, so every turn carries the
     * transcript this hook holds as `history`, and `regenerate` re-sends the
     * last question instead of asking the server to rewrite stored rows.
     */
    guest?: boolean;
    /**
     * 비회원이 메인 사이트에서 방금 누른 질문을 이 화면이 바로 보낼 참이다(`?ask=1`). 이 브라우저의 지난 대화를
     * 되살리지도 잇지도 않고 새 대화로 시작한다 — 되살리는 읽기보다 먼저 나가는 첫 질문이 저장소의 지난 대화 키를
     * 실어 보내면 화면에 없는 지난 대화에 이어 붙는다. 마운트 때 한 번만 읽는다.
     */
    freshGuestConversation?: boolean;
}

/** The transcript, turn state and actions the chat shell renders and wires to its controls. */
export interface UseAgentStreamResult {
    readonly messages: AgentUiMessage[];
    readonly conversationId: string | null;
    readonly status: AgentStreamStatus;
    readonly error: AgentClientErrorCode | null;
    /** Daily allowance left after the last turn; `null` until a `done` frame reports it. */
    readonly remaining: AgentRemaining | null;
    /** `images`: 이번 질문에 첨부한 이미지(글이 비어도 이미지가 있으면 보낼 수 있다). */
    readonly send: (
        text: string,
        images?: readonly ChatImageAttachment[]
    ) => Promise<void>;
    readonly regenerate: () => Promise<void>;
    readonly edit: (seq: number, text: string) => Promise<void>;
    readonly retry: () => Promise<void>;
    readonly stop: () => void;
    /** 이미지가 거절돼 되돌려 줄 글(없으면 `null`) — Composer의 `restoredDraft`로 넘긴다. */
    readonly restoredDraft: RestoredDraft | null;
    /**
     * 서버가 `meta` 프레임에 비회원 대화 키를 실어 보냈으면 참 — 이 대화가 실제로 저장되고 있다는 서버의 확인이다.
     * 저장 시작 시각이 지난 뒤에도 탭을 열어 둔 비회원의 안내를 렌더 시점 판정이 아니라 서버 사실로 바꾸는 데 쓴다.
     */
    readonly guestConversationStored: boolean;
}

/** 이미지가 거절된 질문의 글 — {@link useAgentStream}의 `restoredDraft`. */
export interface RestoredDraft {
    readonly id: number;
    readonly text: string;
}

/** 같은 이미지로는 다시 보내도 또 거절되는 오류 — 다시 시도 대신 글을 입력창에 되돌린다. */
const DRAFT_RESTORING_ERRORS: ReadonlySet<AgentClientErrorCode> = new Set([
    'invalid_image',
    'too_large',
]);

/** 앱 서버(턴 시작 시각)와 DB(저장 시각) 시계의 어긋남 여유(ms). */
const SERVER_DB_CLOCK_SKEW_MS = 1_000;

/**
 * 사용자가 누른 중지를 서버에 남긴다 — 연결이 끊겨도 턴은 서버에서 계속 돌기 때문이다. 그 턴의 `meta.startedAt`을
 * 알면 함께 보내 그 턴만 멈추게 한다(중지가 늦게 닿아도 바로 다음에 보낸 턴은 멈추지 않는다). 실패는 삼킨다.
 */
function requestServerStop(startedAt: number | null): void {
    void fetch('/api/ai/chat/stream/stop', {
        method: 'POST',
        keepalive: true,
        ...(startedAt !== null
            ? {
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ startedAt }),
              }
            : {}),
    }).catch(() => {});
}

/** 방금 첨부한 이미지(`blob:`)의 object URL만 놓는다 — 저장된 이미지는 서버 경로라 해당 없다. */
function revokeBlobUrl(src: string): void {
    if (src.startsWith('blob:')) URL.revokeObjectURL(src);
}

/**
 * SIGLENS AI chat state for one conversation: the transcript (seeded from the
 * stored rows), the streamed turn in flight, and send / regenerate / edit /
 * retry / stop. Each turn runs in `runAgentTurn`; this hook owns the state,
 * keeps one turn current at a time and decides how a retry replays.
 */
export function useAgentStream(
    options: UseAgentStreamOptions
): UseAgentStreamResult {
    const [messages, setMessages] = useState<AgentUiMessage[]>(() =>
        fromViews(options.initialMessages)
    );
    const [conversationId, setConversationId] = useState(
        options.conversationId
    );
    const [status, setStatus] = useState<AgentStreamStatus>('idle');
    const [error, setError] = useState<AgentClientErrorCode | null>(null);
    const [remaining, setRemaining] = useState<AgentRemaining | null>(null);

    // Mirrors `messages` synchronously (state updates are async) so
    // `send`/`edit`/`regenerate` can snapshot "what the transcript looked
    // like right before this optimistic mutation" and hand it to the turn for
    // an exact rollback on an HTTP-stage failure (nothing persisted server-side).
    const messagesRef = useRef(messages);
    const controllerRef = useRef<AbortController | null>(null);
    const onConversationCreatedRef = useRef(options.onConversationCreated);
    const onTurnCompleteRef = useRef(options.onTurnComplete);
    /** Body of the most recent turn, replayed by `retry()` for an HTTP-stage failure (retry must not turn into `regenerate` there). */
    const lastBodyRef = useRef<Record<string, unknown> | null>(null);
    /** Which failure kind `retry()` is reacting to — only a turn-stage failure may map to `regenerate()` (a partial assistant row was actually persisted for that turn). */
    const lastErrorKindRef = useRef<AgentFailureKind>(null);
    /** The last turn was a guest regenerate (sent as `send`) — `retry()` must replay it as one. */
    const guestRegenerateRef = useRef(false);
    /** 마지막 `submit`이 실은 이미지 — HTTP 단계 실패를 `retry()`가 같은 이미지로 다시 보내려고 든다. */
    const lastImagesRef = useRef<readonly ChatImageAttachment[]>([]);
    /** 마지막 턴이 남긴 오류 코드 — `submit`이 이미지 거절인지 보고 입력을 되돌려 줄지 정한다. */
    const lastErrorCodeRef = useRef<AgentClientErrorCode | null>(null);
    /**
     * 이미지가 거절돼(`invalid_image`·`too_large`) 사용자 말풍선이 사라진 질문의 글 — Composer가 받아 입력창에 되돌린다.
     * 이 오류는 같은 이미지로 다시 보내도 또 거절되므로 다시 시도 버튼이 없고, 글을 되돌려야 이미지만 바꿔 다시 보낼 수 있다.
     * `id`가 바뀔 때만 되돌린다(같은 글을 두 번 거절당해도 두 번 되돌린다).
     */
    const [restoredDraft, setRestoredDraft] = useState<RestoredDraft | null>(
        null
    );

    const guest = options.guest === true;
    /**
     * 서버가 비회원 대화를 저장할 때 첫 턴의 `meta` 프레임이 준 대화 키. 방침 v18 시행 뒤에는 브라우저 저장소
     * (`guestChatStore`)에도 남겨, 같은 브라우저로 돌아오면 그 대화와 진행 중이던 답을 다시 보여 준다.
     */
    const guestKeyRef = useRef<string | null>(null);
    const [guestConversationStored, setGuestConversationStored] =
        useState(false);
    /** 비회원이 보낸 뒤 답을 기다리는 질문 — 키를 알게 되는 순간(첫 턴은 `meta`) 브라우저 저장소에 함께 적는다. */
    const pendingRef = useRef<GuestPendingQuestion | null>(null);
    /** `status`의 동기 사본 — `stop()`처럼 렌더 밖에서 지금 상태를 봐야 하는 곳이 읽는다. */
    const statusRef = useRef<AgentStreamStatus>('idle');
    /** `conversationId`의 동기 사본 — 끊긴 턴을 이어 받을 때 `meta`가 막 정한 id까지 읽어야 한다. */
    const conversationIdRef = useRef(options.conversationId);
    /** 끊긴 답을 기다리기 시작한 시각(ms). 이 시각부터 `AGENT_RESUME_WAIT_MS`까지만 기다린다. */
    const resumeSinceRef = useRef(0);
    /**
     * 기다리는 턴의 답을 가르는 서버 시계 기준(ms) — 이 시각 뒤에 저장된 마지막 답이 그 턴의 답이다
     * (`isResumeSettled`). 보낸 턴은 `meta`의 시작 시각, 다시 연 대화는 저장본의 마지막 시각에서 정한다.
     */
    const resumeBaselineRef = useRef(0);
    /** 지금 턴의 `meta`가 준 서버 시작 시각. `meta` 전에 끊기면 `null`이라 이어 받지 않는다(턴이 시작됐는지 모른다). */
    const turnStartedAtRef = useRef<number | null>(null);
    /** 마운트 때 기다림 복원을 한 번만 한다 — strict mode의 effect 두 번 실행이 말풍선을 두 번 붙이지 않게. */
    const mountResumeDoneRef = useRef(false);
    /** 방금 끝난 호출이 이어 받기로 넘어갔는가 — 그러면 비회원 저장소의 `pending`을 아직 지우지 않는다. */
    const resumingRef = useRef(false);
    const initialMessagesRef = useRef(options.initialMessages);
    const freshGuestConversationRef = useRef(
        options.freshGuestConversation === true
    );

    const updateStatus = useCallback((next: AgentStreamStatus): void => {
        statusRef.current = next;
        setStatus(next);
    }, []);

    /** 비회원 저장소를 지금 상태로 맞춘다(키가 있을 때만). */
    const saveGuestEntry = useCallback((): void => {
        const key = guestKeyRef.current;
        if (!guest || key === null) return;
        const pending = pendingRef.current;
        writeGuestChat({
            key,
            updatedAt: Date.now(),
            ...(pending !== null ? { pending } : {}),
        });
    }, [guest]);

    /** 기다리던 답이 끝났다(받았거나 포기했다) — 비회원 저장소의 대기 질문을 지운다. */
    const settleGuestPending = useCallback((): void => {
        pendingRef.current = null;
        saveGuestEntry();
    }, [saveGuestEntry]);

    /** 저장된 대화를 읽는다. 읽을 곳이 없거나 실패하면 `null`. */
    const loadSaved = useCallback(async (): Promise<
        ChatMessageView[] | null
    > => {
        if (guest) {
            const key = guestKeyRef.current;
            return key === null ? null : getGuestConversationAction(key);
        }
        const id = conversationIdRef.current;
        if (id === null) return null;
        return (await getConversationAction(id))?.messages ?? null;
    }, [guest]);

    const run = useCallback(
        (
            body: Record<string, unknown>,
            addsUserBubble: boolean,
            restoreSnapshot: AgentUiMessage[]
        ): Promise<void> => {
            lastBodyRef.current = body;
            resumingRef.current = false;
            turnStartedAtRef.current = null;
            if (guest && typeof body.message === 'string') {
                pendingRef.current = {
                    question: body.message,
                    since: Date.now(),
                };
                saveGuestEntry();
            }
            controllerRef.current?.abort();
            const controller = new AbortController();
            controllerRef.current = controller;
            const ctx: AgentTurnContext = {
                conversationId,
                controller,
                isCurrent: () => controllerRef.current === controller,
                setMessages,
                setStatus: updateStatus,
                setError: code => {
                    lastErrorCodeRef.current = code;
                    setError(code);
                },
                setRemaining,
                onConversationAssigned: (id, title) => {
                    conversationIdRef.current = id;
                    setConversationId(id);
                    onConversationCreatedRef.current?.(id, title);
                },
                setFailureKind: kind => {
                    lastErrorKindRef.current = kind;
                },
                onGuestConversationKey: key => {
                    guestKeyRef.current = key;
                    setGuestConversationStored(true);
                    saveGuestEntry();
                },
                onTurnStarted: startedAt => {
                    turnStartedAtRef.current = startedAt;
                },
                resume: () => {
                    const startedAt = turnStartedAtRef.current;
                    const canResume =
                        startedAt !== null &&
                        (guest
                            ? guestKeyRef.current !== null
                            : conversationIdRef.current !== null);
                    if (canResume) {
                        resumingRef.current = true;
                        resumeSinceRef.current = Date.now();
                        // 앞 턴의 답은 이 턴 시작보다 한참 전에 저장됐다. 앱 서버와 DB 시계의 작은 어긋남만 감안한다.
                        resumeBaselineRef.current =
                            startedAt - SERVER_DB_CLOCK_SKEW_MS;
                    }
                    return canResume;
                },
                onTurnComplete: () => {
                    onTurnCompleteRef.current?.();
                    // 보낸 이미지의 base64가 세션 내내 상태에 남지 않게 한다(게스트는 마지막 질문만 재생성용으로 남긴다).
                    // `retry()`가 쓰는 `lastImagesRef`는 HTTP 단계 실패용이라 성공한 턴 뒤에는 필요 없어 함께 비운다.
                    setMessages(prev => dropSentPayloads(prev, guest));
                    lastImagesRef.current = [];
                },
            };
            const sentKey = guestKeyRef.current;
            return runAgentTurn(ctx, {
                body:
                    guest && sentKey !== null
                        ? { ...body, guestConversationKey: sentKey }
                        : body,
                addsUserBubble,
                restoreSnapshot,
            }).then(() => {
                // 이어 받기로 넘어간 턴은 저장본이 올 때 정리한다.
                if (ctx.isCurrent() && !resumingRef.current)
                    settleGuestPending();
            });
        },
        [
            conversationId,
            guest,
            saveGuestEntry,
            settleGuestPending,
            updateStatus,
        ]
    );

    /** Posts a user message. Untracked — `retry` replays through here so a retried question is not a second ad conversion. */
    const submit = useCallback(
        (
            message: string,
            images: readonly ChatImageAttachment[] = []
        ): Promise<void> => {
            const snapshot = messagesRef.current;
            guestRegenerateRef.current = false;
            // HTTP 단계 오류로 롤백된 첨부는 `lastImagesRef`에만 남아 있다 — 새 제출이 그 자리를 덮으면 아무도 가리키지 않는
            // blob URL이 새므로, 새 첨부·현재 말풍선이 쓰지 않는 것만 놓는다(`retry()`는 같은 첨부를 다시 넘긴다).
            const inUse = new Set([
                ...images.map(image => image.src),
                ...snapshot.flatMap(
                    m => m.images?.map(image => image.src) ?? []
                ),
            ]);
            lastImagesRef.current.forEach(image => {
                if (!inUse.has(image.src)) revokeBlobUrl(image.src);
            });
            lastImagesRef.current = images;
            setMessages(prev => [
                ...prev,
                optimisticUserMessage(message, images),
            ]);
            return run(
                {
                    action: 'send',
                    message,
                    ...(images.length > 0
                        ? { images: imagePayloads(images) }
                        : {}),
                    ...(guest ? { history: guestHistory(snapshot) } : {}),
                },
                true,
                snapshot
            ).then(() => {
                const code = lastErrorCodeRef.current;
                if (
                    lastErrorKindRef.current === 'http' &&
                    code !== null &&
                    DRAFT_RESTORING_ERRORS.has(code)
                ) {
                    // 이 오류는 다시 시도가 없고 말풍선이 롤백돼 화면이 이 URL을 다시 쓰지 않는다 — 여기서 놓는다.
                    // 다른 HTTP 오류는 `retry()`가 같은 첨부를 다시 보내 다시 그리므로 놓지 않는다.
                    images.forEach(image => revokeBlobUrl(image.src));
                    setRestoredDraft(prev => ({
                        id: (prev?.id ?? 0) + 1,
                        text: message,
                    }));
                }
            });
        },
        [run, guest]
    );

    /**
     * A new question from the composer — the only path that records the
     * `chatQuestion` ad conversion. `edit`, `regenerate` and `retry` re-ask an
     * existing question, so they go through `run`/`submit` without counting.
     */
    const send = useCallback(
        (
            message: string,
            images: readonly ChatImageAttachment[] = []
        ): Promise<void> => {
            trackAdsConversion('chatQuestion');
            return submit(message, images);
        },
        [submit]
    );

    const regenerate = useCallback((): Promise<void> => {
        const snapshot = messagesRef.current;
        setMessages(prev =>
            prev.at(-1)?.role === 'assistant' ? prev.slice(0, -1) : prev
        );
        guestRegenerateRef.current = guest;
        if (!guest) return run({ action: 'regenerate' }, false, snapshot);
        // Same question again, with the turns before it as history.
        const lastUser = snapshot.findLastIndex(m => m.role === 'user');
        const question = snapshot[lastUser];
        if (question === undefined) return Promise.resolve();
        return run(
            {
                action: 'send',
                message: question.content,
                // 게스트의 이미지는 서버에 없다 — 브라우저가 메모리에 든 payload를 다시 보낸다.
                ...(question.images && question.images.length > 0
                    ? { images: imagePayloads(question.images) }
                    : {}),
                history: guestHistory(snapshot.slice(0, lastUser)),
            },
            false,
            snapshot
        );
    }, [run, guest]);

    const edit = useCallback(
        (seq: number, message: string): Promise<void> => {
            const snapshot = messagesRef.current;
            setMessages(prev => {
                const index = prev.findIndex(m => m.seq === seq);
                // 서버는 편집한 행의 이미지를 그대로 이어 붙인다(`resolveEditImages`) — 화면도 같은 첨부를 보여 줘야
                // 저장·전송된 것과 어긋나지 않는다. 본문에는 싣지 않는다(서버가 보관분을 다시 읽는다).
                const images =
                    (index >= 0 ? prev[index]?.images : undefined) ?? [];
                return [
                    ...(index >= 0 ? prev.slice(0, index) : prev),
                    optimisticUserMessage(message, images),
                ];
            });
            return run(
                { action: 'edit', editSeq: seq, message },
                true,
                snapshot
            );
        },
        [run]
    );

    /** 기다리던 답을 정리한다 — 저장본이 있으면 그것으로 바꾸고, 없으면(중지·시간 초과) 받은 데까지 `aborted`로 둔다. */
    const finishResume = useCallback(
        (saved: ChatMessageView[] | null): void => {
            resumingRef.current = false;
            if (saved !== null) setMessages(fromViews(saved));
            else
                setMessages(prev =>
                    patchLastMessage(prev, m =>
                        m.status === 'resuming'
                            ? { ...m, status: 'aborted' }
                            : m
                    )
                );
            updateStatus('idle');
            settleGuestPending();
        },
        [settleGuestPending, updateStatus]
    );

    /**
     * 중지 — 서버에 중지를 먼저 남기고 스트림을 끊는다(연결 끊김만으로는 서버 턴이 멈추지 않는다). 끊긴 답을 기다리던
     * 중이면 기다림도 끝낸다.
     */
    const stop = useCallback((): void => {
        const current = statusRef.current;
        if (current === 'streaming' || current === 'resuming')
            requestServerStop(turnStartedAtRef.current);
        controllerRef.current?.abort();
        if (current === 'resuming') finishResume(null);
    }, [finishResume]);

    /**
     * Replays the failed call for the banner's "재시도" button. HTTP-stage
     * failures (nothing persisted) replay via `send`/`edit` so the user's
     * text isn't lost and no turn is burned on the wrong question; only a
     * turn-stage failure (a partial row was actually saved) maps to
     * `regenerate()`.
     */
    const retry = useCallback((): Promise<void> => {
        if (lastErrorKindRef.current === 'turn') return regenerate();
        const body = lastBodyRef.current;
        // A guest's regenerate goes out as `send` (see `regenerate`): replaying
        // that body through `send` would put the question on screen twice.
        if (!body || guestRegenerateRef.current) return regenerate();
        if (body.action === 'send')
            return submit(String(body.message ?? ''), lastImagesRef.current);
        if (body.action === 'edit')
            return edit(Number(body.editSeq), String(body.message ?? ''));
        return run({ action: 'regenerate' }, false, messagesRef.current);
    }, [regenerate, submit, edit, run]);

    // 끊긴 답을 기다리는 동안 저장본을 다시 읽는다 — 주기적으로, 그리고 화면이 다시 보이는 순간(앱 복귀) 바로.
    // 질문 뒤 턴이 끝날 수 있는 시간(`AGENT_RESUME_WAIT_MS`)이 지나면 받은 데까지만 남기고 멈춘다.
    useEffect(() => {
        if (status !== 'resuming') return;
        let cancelled = false;
        let inFlight = false;
        const check = async (): Promise<void> => {
            if (inFlight || document.visibilityState === 'hidden') return;
            if (Date.now() - resumeSinceRef.current > AGENT_RESUME_WAIT_MS) {
                finishResume(null);
                return;
            }
            inFlight = true;
            // 읽기 실패(전송 오류)는 다음 주기에 다시 본다.
            const saved = await loadSaved().catch(() => null);
            inFlight = false;
            if (
                !cancelled &&
                saved !== null &&
                isResumeSettled(saved, resumeBaselineRef.current)
            )
                finishResume(saved);
        };
        void check();
        const timer = setInterval(() => void check(), AGENT_RESUME_POLL_MS);
        const onVisible = (): void => {
            if (document.visibilityState === 'visible') void check();
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            cancelled = true;
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [status, loadSaved, finishResume]);

    // 회원이 답을 기다리던 대화를 다시 열었다(앱 복귀로 새로 고침, 다른 화면에서 돌아옴) — 마지막 행이 아직 답이 없는
    // 질문이고 그 턴이 아직 돌 수 있으면 기다림 상태로 시작한다. 시각을 보므로 렌더가 아니라 마운트 뒤에 정한다.
    useEffect(() => {
        if (mountResumeDoneRef.current) return;
        mountResumeDoneRef.current = true;
        if (guest || conversationIdRef.current === null) return;
        const since = memberResumeSince(initialMessagesRef.current, Date.now());
        if (since === null) return;
        resumeSinceRef.current = since;
        // 마지막 행이 그 질문이므로 그 뒤에 저장된 답이 기다리는 답이다.
        resumeBaselineRef.current = since;
        setMessages(prev => [...prev, resumingBubble()]);
        updateStatus('resuming');
    }, [guest, updateStatus]);

    // 비회원이 같은 브라우저로 돌아왔다 — 브라우저에 남긴 키로 마지막 대화를 불러오고, 답을 기다리던 질문이 있으면
    // 그 말풍선과 함께 기다림 상태로 시작한다. 그사이 새 질문을 보냈으면 덮지 않는다.
    // 방금 누른 질문으로 새 대화를 시작하는 방문이면 지난 키를 지우고 되살리지 않는다 — 키를 남겨 두면 그 질문이
    // 지난 대화에 이어 붙고, 새 대화의 키는 첫 턴의 `meta`가 다시 적는다.
    useEffect(() => {
        if (!guest) return;
        if (freshGuestConversationRef.current) {
            clearGuestChat();
            return;
        }
        const entry = readGuestChat(Date.now());
        if (entry === null) return;
        guestKeyRef.current = entry.key;
        let cancelled = false;
        void getGuestConversationAction(entry.key).then(
            views => {
                if (cancelled || views === null) return;
                if (
                    messagesRef.current.length > 0 ||
                    statusRef.current !== 'idle'
                )
                    return;
                const plan = guestRestorePlan(views, entry, Date.now());
                if (plan === null) return;
                setGuestConversationStored(true);
                const restored = fromViews([...plan.views]);
                if (plan.waiting !== null) {
                    pendingRef.current = plan.waiting;
                    resumingRef.current = true;
                    resumeSinceRef.current = plan.waiting.since;
                    // 기다리는 질문은 아직 저장되지 않았다(끝나야 질문·답이 함께 저장된다) — 지금 저장본 뒤의 답이 그 답이다.
                    resumeBaselineRef.current = latestSavedAt(plan.views);
                    setMessages([
                        ...restored,
                        optimisticUserMessage(plan.waiting.question, []),
                        resumingBubble(),
                    ]);
                    updateStatus('resuming');
                    return;
                }
                setMessages(restored);
                if (plan.clearPending) settleGuestPending();
            },
            // 액션은 자체 오류를 삼키지만 전송 실패는 여기로 온다. 복원만 못 할 뿐 새 대화는 그대로 쓸 수 있다.
            () => {}
        );
        return () => {
            cancelled = true;
        };
    }, [guest, settleGuestPending, updateStatus]);

    // Synced in an effect, not inside the updater: a state updater must stay pure
    // (React may re-run it). Handlers read this after commit, which is exactly the
    // "before this optimistic mutation" snapshot they need.
    useEffect(() => {
        messagesRef.current = messages;
    }, [messages]);
    // Not assigned during render — a render is allowed to be discarded/replayed
    // (React strict-mode double-invoke, concurrent features), so a callback
    // ref must only be captured once the render has actually committed.
    useEffect(() => {
        onConversationCreatedRef.current = options.onConversationCreated;
    }, [options.onConversationCreated]);
    useEffect(() => {
        onTurnCompleteRef.current = options.onTurnComplete;
    }, [options.onTurnComplete]);
    // Abort an in-flight turn if the component unmounts mid-stream (nav away,
    // conversation swap) — an orphaned reader loop would keep patching state
    // on an unmounted hook instance.
    useEffect(() => () => controllerRef.current?.abort(), []);
    // 방금 첨부한 이미지의 object URL은 대화 화면이 사라질 때 놓아 준다(저장된 이미지는 서버 경로라 해당 없음).
    useEffect(
        () => () => {
            messagesRef.current.forEach(m =>
                m.images?.forEach(image => revokeBlobUrl(image.src))
            );
            // 롤백돼 화면엔 없고 `retry()` 대기로만 남은 첨부도 함께 놓는다.
            lastImagesRef.current.forEach(image => revokeBlobUrl(image.src));
        },
        []
    );

    return {
        messages,
        conversationId,
        status,
        error,
        remaining,
        send,
        regenerate,
        edit,
        retry,
        stop,
        restoredDraft,
        guestConversationStored,
    };
}
