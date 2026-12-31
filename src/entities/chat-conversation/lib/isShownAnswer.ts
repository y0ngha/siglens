interface AnswerRow {
    readonly role: string;
    readonly toolCalls?: readonly unknown[] | null;
    /** 상태가 없는 기록(core `AgentMessage`)은 이미 실패·대체된 답을 뺀 것이다. */
    readonly status?: string;
}

/**
 * 사용자가 후속 질문 칩을 본 답변인지. 도구 호출이 없는 최종 답변이고, 오류로 끝나지 않았고, 다시 생성으로 대체되지
 * 않은 행이다. 도구를 부르는 단계의 글과 실패한 답의 칩은 스트리밍 화면에 나온 적이 없다.
 *
 * 스트리밍(`freshFollowUps`)과 저장된 대화(`dropRepeatedChips`)가 같은 칩을 보이도록 둘 다 이 판정을 쓴다.
 */
export function isShownAnswer(row: AnswerRow): boolean {
    return (
        row.role === 'assistant' &&
        (row.toolCalls ?? []).length === 0 &&
        row.status !== 'error' &&
        row.status !== 'superseded'
    );
}
