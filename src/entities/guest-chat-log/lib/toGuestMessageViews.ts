import { splitAgentFollowUps } from '@y0ngha/siglens-core';
import { dropRepeatedChips } from '@/entities/chat-conversation/lib/dropRepeatedChips';
import type { ChatMessageView } from '@/entities/chat-conversation/model';
import type { GuestChatTurnRecord } from '../model';

/**
 * 저장된 비회원 질문·답을 화면이 회원 대화와 같은 모양(`ChatMessageView`)으로 받게 바꾼다. 답의 후속 질문 마커 줄은
 * 회원 경로(`toMessageView`)처럼 여기서 떼어 칩 항목으로 옮긴다. 저장된 도구 호출에는 id가 없어 행 id로 만든다.
 */
export function toGuestMessageViews(
    rows: readonly GuestChatTurnRecord[]
): ChatMessageView[] {
    const views = rows.map((row): ChatMessageView => {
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
    return dropRepeatedChips(views, replacedAnswerIds(rows));
}

/**
 * 다시 생성으로 대체된 답변의 id. 비회원의 다시 생성은 같은 질문을 새 질문으로 한 번 더 저장하고 옛 답에 표시를
 * 남기지 않으므로, 답 바로 뒤에 같은 질문이 다시 오면 그 답을 대체된 것으로 본다. 사용자가 같은 질문을 직접 다시
 * 보낸 경우와는 구별되지 않는다(그때는 이미 낸 칩이 다시 보일 수 있다).
 */
function replacedAnswerIds(
    rows: readonly GuestChatTurnRecord[]
): ReadonlySet<string> {
    return new Set(
        rows
            .filter((row, index) => {
                const next = rows[index + 1];
                if (row.role !== 'assistant' || next?.role !== 'user')
                    return false;
                const question = rows
                    .slice(0, index)
                    .findLast(previous => previous.role === 'user');
                return question?.content === next.content;
            })
            .map(row => row.id)
    );
}
