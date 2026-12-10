import type { Locale } from '@/shared/i18n/locales';
import type { GuestChatStatus, NewGuestChatTurn } from '../model';
import { clipToolCall, clipToolSummary } from './boundedToolRecord';

/** 질문·답변 본문 상한. 답변은 출력 토큰 상한(8,192)이 먼저 닿지만, 저장 쪽에도 상한을 둔다. */
export const GUEST_CHAT_CONTENT_MAX_CHARS = 20_000;

/** 코어 `AgentMessage`에서 저장에 쓰는 부분만. */
interface IntermediateMessage {
    readonly role: string;
    /** 도구 결과 원문이 여기 온다 — 읽지 않고 버린다(저장하는 것은 `tool_end` 요약뿐이다). */
    readonly content: string;
    readonly toolCalls?: ReadonlyArray<{
        readonly name: string;
        readonly args: Readonly<Record<string, unknown>>;
    }>;
    readonly toolCallId?: string;
    readonly toolName?: string;
}

/** 턴 중 `tool_end` 이벤트로 받은 도구 결과 요약. */
export interface ToolEndRecord {
    readonly id: string;
    readonly status: 'ok' | 'error';
    readonly ms: number;
    readonly summary: string;
}

interface TurnContext {
    readonly question: string;
    readonly locale: Locale;
    readonly model: string;
}

export type GuestTurnOutcome =
    | {
          readonly kind: 'answered';
          readonly answer: string;
          /** 질문과 답 사이에 오간 assistant(도구 호출)·tool 메시지. */
          readonly intermediate: readonly IntermediateMessage[];
          readonly toolEnds: readonly ToolEndRecord[];
          readonly usage: Readonly<Record<string, unknown>>;
      }
    | {
          readonly kind: 'failed';
          /** 실패 전에 흘러간 글. 없으면 빈 문자열. */
          readonly partialText: string;
          readonly status: Exclude<GuestChatStatus, 'complete'>;
          /** core 오류 코드(예: `turn_limit`). 사용량 칸에 남겨 쿼터에 막힌 횟수를 센다. */
          readonly errorCode: string;
      };

const clipContent = (text: string): string =>
    text.slice(0, GUEST_CHAT_CONTENT_MAX_CHARS);

/**
 * 한 턴이 남기는 행들 — 질문, (성공이면) 도구 호출과 결과 요약, 답. 이미지와 도구 결과 원문은 싣지 않는다.
 * tool 행의 `content`는 항상 빈 문자열이고, 결과는 `tool_end`가 준 요약(`toolResultSummary`)으로만 남는다.
 */
export function buildGuestChatTurns(
    ctx: TurnContext,
    outcome: GuestTurnOutcome
): NewGuestChatTurn[] {
    const base = { locale: ctx.locale, model: null, usage: null } as const;
    const question: NewGuestChatTurn = {
        ...base,
        role: 'user',
        content: clipContent(ctx.question),
        toolCalls: null,
        toolResultSummary: null,
        status: 'complete',
    };
    if (outcome.kind === 'failed')
        return [
            question,
            {
                ...base,
                role: 'assistant',
                content: clipContent(outcome.partialText),
                toolCalls: null,
                toolResultSummary: null,
                model: ctx.model,
                usage: { error: outcome.errorCode },
                status: outcome.status,
            },
        ];
    const endById = new Map(outcome.toolEnds.map(end => [end.id, end]));
    const middle = outcome.intermediate.flatMap((m): NewGuestChatTurn[] => {
        if (m.role === 'assistant')
            return [
                {
                    ...base,
                    role: 'assistant',
                    content: '',
                    toolCalls: (m.toolCalls ?? []).map(clipToolCall),
                    toolResultSummary: null,
                    model: ctx.model,
                    status: 'complete',
                },
            ];
        if (m.role === 'tool')
            return [
                {
                    ...base,
                    role: 'tool',
                    content: '',
                    toolCalls: null,
                    toolResultSummary: clipToolSummary(
                        m.toolName ?? '',
                        m.toolCallId === undefined
                            ? undefined
                            : endById.get(m.toolCallId)
                    ),
                    status: 'complete',
                },
            ];
        return [];
    });
    return [
        question,
        ...middle,
        {
            ...base,
            role: 'assistant',
            content: clipContent(outcome.answer),
            toolCalls: null,
            toolResultSummary: null,
            model: ctx.model,
            usage: outcome.usage,
            status: 'complete',
        },
    ];
}
