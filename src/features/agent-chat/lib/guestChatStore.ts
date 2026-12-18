import {
    GUEST_CHAT_RESUME_WINDOW_MS,
    isGuestChatResumeEffective,
} from '@/shared/config/guestChatResume';

/**
 * 비회원이 같은 브라우저에서 마지막 대화를 다시 볼 때 쓰는 브라우저 저장 항목(localStorage). 방침 v18이 적은 그대로
 * 대화 키, 마지막으로 쓴 시각, 답을 기다리는 질문(있으면)만 둔다. 키는 서버가 만든 무작위 값이고 쿠키·IP와 연결하지
 * 않는다. v18 시행 전에는 쓰지도 읽지도 않는다.
 */
export const GUEST_CHAT_STORE_KEY = 'siglens_ai_guest_chat';

/** 답을 기다리는 질문 — 끊긴 턴은 끝나야 서버에 질문이 저장되므로 그동안 화면에 다시 그릴 글을 여기 둔다. */
export interface GuestPendingQuestion {
    readonly question: string;
    /** 보낸 시각(ms). */
    readonly since: number;
}

export interface GuestChatEntry {
    readonly key: string;
    /** 마지막으로 쓴 시각(ms). */
    readonly updatedAt: number;
    readonly pending?: GuestPendingQuestion;
}

function isEntry(value: unknown): value is GuestChatEntry {
    if (typeof value !== 'object' || value === null) return false;
    const v = value as Record<string, unknown>;
    const pending = v.pending as Record<string, unknown> | undefined;
    return (
        typeof v.key === 'string' &&
        typeof v.updatedAt === 'number' &&
        (pending === undefined ||
            (typeof pending === 'object' &&
                pending !== null &&
                typeof pending.question === 'string' &&
                typeof pending.since === 'number'))
    );
}

function storage(): Storage | null {
    try {
        return typeof window === 'undefined' ? null : window.localStorage;
    } catch {
        // 사파리 개인 모드 등 저장소 접근 자체가 막힌 경우.
        return null;
    }
}

/** 지금 다시 열 수 있는 항목. 없거나 깨졌거나 24시간이 지났으면 `null`(지난 항목은 지운다). */
export function readGuestChat(now: number): GuestChatEntry | null {
    if (!isGuestChatResumeEffective(now)) return null;
    const store = storage();
    if (store === null) return null;
    try {
        const raw = store.getItem(GUEST_CHAT_STORE_KEY);
        if (raw === null) return null;
        const parsed: unknown = JSON.parse(raw);
        if (
            !isEntry(parsed) ||
            now - parsed.updatedAt > GUEST_CHAT_RESUME_WINDOW_MS
        ) {
            store.removeItem(GUEST_CHAT_STORE_KEY);
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

/** 항목을 쓴다. v18 시행 전이면 아무것도 하지 않는다. 저장소 오류는 삼킨다(다시 보기만 못 할 뿐이다). */
export function writeGuestChat(entry: GuestChatEntry): void {
    if (!isGuestChatResumeEffective(entry.updatedAt)) return;
    try {
        storage()?.setItem(GUEST_CHAT_STORE_KEY, JSON.stringify(entry));
    } catch {
        // 용량 초과·접근 거부 — 무시한다.
    }
}

/** "새 대화" — 이 브라우저의 대화 키를 지운다(서버 기록은 보관 기간 뒤 지워진다). */
export function clearGuestChat(): void {
    try {
        storage()?.removeItem(GUEST_CHAT_STORE_KEY);
    } catch {
        // 무시한다.
    }
}
