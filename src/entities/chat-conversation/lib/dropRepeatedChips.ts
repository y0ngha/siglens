import { dropRepeatedFollowUps } from '@y0ngha/siglens-core';
import type { ChatMessageView } from '../model';
import { isShownAnswer } from './isShownAnswer';

const NONE_REPLACED: ReadonlySet<string> = new Set();

/**
 * 저장된 대화를 다시 열 때, 앞선 답변이 이미 낸 후속 질문 칩을 뒤 답변에서 뺀다. 스트리밍 경로와 같은 판정
 * (`isShownAnswer`)을 쓴다. 사용자가 칩을 본 적 없는 행은 비교에도 쓰지 않고 칩도 싣지 않는다. 남는 칩이 없으면
 * `followUps` 키도 없다. 입력은 대화 순서여야 하고, 바꾸지 않는다.
 *
 * 두 경로가 보는 범위는 비회원 대화에서 다를 수 있다. 스트리밍 경로는 클라이언트가 보낸 최근 기록만 보고
 * (`GUEST_HISTORY_MAX_MESSAGES`), 다시 열 때는 저장된 기록 전체를 본다. 그래서 그 범위 밖의 답변이 냈던 칩은
 * 진행 중에는 다시 보였다가 다시 열면 빠진다. 같은 질문을 손으로 다시 친 경우도 다시 생성과 구분하지 못한다
 * (`replacedIds`를 만드는 쪽 참조).
 *
 * @param replacedIds - 상태로는 드러나지 않지만 다시 생성으로 대체된 답변의 id(비회원 기록).
 */
export function dropRepeatedChips(
    messages: readonly ChatMessageView[],
    replacedIds: ReadonlySet<string> = NONE_REPLACED
): ChatMessageView[] {
    const chipsShownBy = (message: ChatMessageView): readonly string[] =>
        isShownAnswer(message) && !replacedIds.has(message.id)
            ? (message.followUps ?? [])
            : [];
    return messages.map((message, index) => {
        const { followUps, ...rest } = message;
        if (followUps === undefined) return message;
        const fresh = dropRepeatedFollowUps(
            chipsShownBy(message),
            messages.slice(0, index).flatMap(chipsShownBy)
        );
        return fresh.length > 0 ? { ...rest, followUps: fresh } : rest;
    });
}
