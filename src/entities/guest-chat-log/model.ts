import type { Locale } from '@/shared/i18n/locales';

/** `guest_chat_turns.role` */
export type GuestChatRole = 'user' | 'assistant' | 'tool';

/** `guest_chat_turns.status` */
export type GuestChatStatus = 'complete' | 'aborted' | 'error';

/** assistant 행의 도구 호출 하나 — 이름과 크기를 줄인 인자(`clipToolArgs`). */
export interface GuestChatToolCall {
    readonly name: string;
    readonly args: Readonly<Record<string, unknown>>;
}

/** tool 행의 결과 요약. 결과 원문은 저장하지 않는다. */
export interface GuestChatToolResultSummary {
    readonly name: string;
    /** `unknown`: 호출은 있었지만 끝났다는 알림(`tool_end`)을 받지 못했다. */
    readonly status: 'ok' | 'error' | 'unknown';
    readonly ms: number | null;
    readonly summary: string;
}

/** 저장할 행. `seq`는 저장소가 대화 안에서 이어 붙인다. */
export interface NewGuestChatTurn {
    readonly role: GuestChatRole;
    readonly content: string;
    readonly toolCalls: readonly GuestChatToolCall[] | null;
    readonly toolResultSummary: GuestChatToolResultSummary | null;
    readonly model: string | null;
    readonly usage: Readonly<Record<string, unknown>> | null;
    readonly status: GuestChatStatus;
    readonly locale: Locale;
}

/** 기간 안의 대화 규모. 지금 읽는 곳은 없고, 운영자가 대화 품질 점검을 다시 요청하면 그 집계가 쓴다. */
export interface GuestChatVolume {
    /** 사용자 질문(user 행) 수. */
    readonly questions: number;
    /** 서로 다른 대화 키 수. */
    readonly conversations: number;
    /** assistant 행의 상태별 수. */
    readonly answersByStatus: Readonly<Record<GuestChatStatus, number>>;
}

/** 도구별 호출·오류 수. */
export interface GuestChatToolStat {
    readonly name: string;
    readonly calls: number;
    readonly errors: number;
}

/** 다시 보여 줄 저장 행(질문과 답만). 같은 브라우저가 들고 있는 대화 키로만 읽는다. */
export interface GuestChatTurnRecord {
    readonly id: string;
    readonly seq: number;
    readonly role: 'user' | 'assistant';
    readonly content: string;
    readonly toolCalls: readonly GuestChatToolCall[] | null;
    readonly status: GuestChatStatus;
    readonly createdAt: Date;
}
