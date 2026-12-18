import type { ChatMessageView } from '@/entities/chat-conversation/model';
import { AGENT_RESUME_WAIT_MS } from '@/shared/config/guestChatResume';
import type { AgentUiMessage } from '../model/types';
import type { GuestChatEntry, GuestPendingQuestion } from './guestChatStore';
import { localMessageId } from './optimisticMessages';

/**
 * 끊긴 답 이어 받기의 판정들. 서버는 턴이 끝날 때 질문·답을 한꺼번에 저장하므로(회원은 질문만 먼저), 저장본의 질문 수가
 * 화면의 질문 수에 닿고 마지막 행이 답이면 그 턴이 끝난 것이다.
 */

/** 저장본을 기다리는 빈 답 말풍선. */
export function resumingBubble(): AgentUiMessage {
    return {
        id: localMessageId('pending'),
        role: 'assistant',
        content: '',
        tools: [],
        status: 'resuming',
    };
}

/**
 * 저장본에 기다리던 턴의 답이 들어왔는가 — 마지막 행이 답이고 `baseline`(서버 시계 ms) 뒤에 저장됐으면 끝났다.
 * 질문 수로 세지 않는다: 비회원 재생성은 화면의 질문 수를 그대로 두지만 저장본에는 질문·답이 한 쌍 더 쌓이고,
 * 그전에는 앞 답이 마지막 행이라 수로 세면 기다리기도 전에 끝난 것으로 본다. 답은 턴이 끝날 때 저장되므로
 * 기준 시각 뒤의 답은 이 턴의 것뿐이다.
 */
export function isResumeSettled(
    saved: readonly ChatMessageView[],
    baseline: number
): boolean {
    const last = saved.at(-1);
    return last?.role === 'assistant' && Date.parse(last.createdAt) > baseline;
}

/** 저장본에서 가장 늦은 저장 시각(ms). 비어 있으면 0. */
export function latestSavedAt(saved: readonly ChatMessageView[]): number {
    return saved.reduce(
        (max, v) => Math.max(max, Date.parse(v.createdAt) || 0),
        0
    );
}

/**
 * 회원이 대화를 다시 열었을 때 마지막 행이 아직 답이 없는 질문이고, 그 턴이 아직 돌 수 있는 시간 안이면 그 질문의 시각(ms).
 * 아니면 `null`.
 */
export function memberResumeSince(
    initial: readonly ChatMessageView[],
    now: number
): number | null {
    const last = initial.at(-1);
    if (last?.role !== 'user') return null;
    const at = Date.parse(last.createdAt);
    return Number.isFinite(at) && now - at < AGENT_RESUME_WAIT_MS ? at : null;
}

/** 비회원이 돌아왔을 때 화면에 다시 그릴 것. */
export interface GuestRestorePlan {
    readonly views: readonly ChatMessageView[];
    /** 답을 기다리는 질문이 있으면 그 질문(말풍선으로 덧붙이고 `resuming`으로 시작한다). */
    readonly waiting: GuestPendingQuestion | null;
    /** 저장소의 `pending`을 지워야 하는가(이미 답이 저장됐거나 기다릴 시간이 지났다). */
    readonly clearPending: boolean;
}

/** 서버 시계와 브라우저 시계의 어긋남을 감안한 여유. */
const BROWSER_SERVER_CLOCK_SKEW_MS = 60_000;

/**
 * 저장된 대화(`views`)와 브라우저 항목으로 복원 방법을 정한다. 질문은 턴이 끝날 때 저장되므로, 같은 글의 질문이 보낸
 * 시각 뒤에 저장돼 있으면 답도 함께 저장된 것이다. 보여 줄 것이 없으면 `null`.
 */
export function guestRestorePlan(
    views: readonly ChatMessageView[],
    entry: GuestChatEntry,
    now: number
): GuestRestorePlan | null {
    const pending = entry.pending;
    const answered =
        pending !== undefined &&
        views.some(
            v =>
                v.role === 'user' &&
                v.content === pending.question &&
                Date.parse(v.createdAt) >=
                    pending.since - BROWSER_SERVER_CLOCK_SKEW_MS
        );
    const waiting =
        pending !== undefined &&
        !answered &&
        now - pending.since < AGENT_RESUME_WAIT_MS
            ? pending
            : null;
    if (views.length === 0 && waiting === null) return null;
    return {
        views,
        waiting,
        clearPending: pending !== undefined && waiting === null,
    };
}
