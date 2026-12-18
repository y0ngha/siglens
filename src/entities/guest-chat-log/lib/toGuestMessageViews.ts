import { splitAgentFollowUps } from '@y0ngha/siglens-core';
import type { ChatMessageView } from '@/entities/chat-conversation/model';
import type { GuestChatTurnRecord } from '../model';

/**
 * 저장된 비회원 질문·답을 화면이 회원 대화와 같은 모양(`ChatMessageView`)으로 받게 바꾼다. 답의 후속 질문 마커 줄은
 * 회원 경로(`toMessageView`)처럼 여기서 떼어 칩 항목으로 옮긴다. 저장된 도구 호출에는 id가 없어 행 id로 만든다.
 */
export function toGuestMessageViews(
    rows: readonly GuestChatTurnRecord[]
): ChatMessageView[] {
    return rows.map(row => {
        const { body, followUps } =
            row.role === 'assistant'
                ? splitAgentFollowUps(row.content)
                : { body: row.content, followUps: [] };
        return {
            id: row.id,
            seq: row.seq,
            role: row.role,
            content: body,
            toolCalls:
                row.toolCalls === null || row.toolCalls.length === 0
                    ? null
                    : row.toolCalls.map((call, index) => ({
                          id: `${row.id}-${index}`,
                          name: call.name,
                          args: { ...call.args },
                      })),
            toolName: null,
            status: row.status,
            createdAt: row.createdAt.toISOString(),
            ...(followUps.length > 0 ? { followUps } : {}),
        };
    });
}
