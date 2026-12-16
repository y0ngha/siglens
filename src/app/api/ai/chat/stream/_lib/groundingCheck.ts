import { type AgentMessage, findUngroundedNumbers } from '@y0ngha/siglens-core';

export interface GroundingCheck {
    /** 이번 턴 도구 결과에도, 모델이 받은 대화(이전 턴·사용자 메시지)에도 없는 숫자. */
    ungrounded: string[];
    /**
     * 이번 턴 도구 결과엔 없지만 모델이 받은 대화에는 있던 숫자의 개수 — 이전 턴 도구 결과·이전 답변을 다시
     * 쓴 값이나 사용자가 직접 적은 값이다. 예전 검사는 이것까지 근거 없음으로 셌다.
     */
    fromConversation: number;
}

/**
 * 답변 속 숫자가 모델이 실제로 받은 내용에서 왔는지 본다(로그 전용).
 *
 * 예전 검사는 "이번 턴 도구 결과"만 근거로 봤다. 그런데 모델은 이전 턴의 도구 결과와 답변(비회원은 브라우저가
 * 보낸 대화), 이번 사용자 메시지도 함께 받는다. 후속 질문에서 앞 턴의 수치를 다시 말하면 근거가 있는데도
 * 근거 없음으로 찍혀, 2026-12 로그의 "근거 없는 숫자" 20/38턴이 실제보다 부풀었다.
 *
 * 그래서 먼저 이번 턴 도구 결과로 보고, 남은 숫자만 대화 전체를 더해 다시 본다 — 둘의 차이가 `fromConversation`.
 * 대화는 core가 실제로 보낸 창보다 넓게(전체) 잡는다: 창 밖의 오래된 숫자와 우연히 같으면 근거로 칠 수 있지만,
 * 로그용이라 그 정도 느슨함은 받아들인다. 비회원 대화는 브라우저가 보내므로 조작될 수 있다는 점도 같다.
 */
export function checkAnswerGrounding(
    answer: string,
    toolResults: readonly string[],
    history: readonly AgentMessage[],
    userMessage: string
): GroundingCheck {
    const fromTools = findUngroundedNumbers(answer, toolResults);
    if (fromTools.length === 0) return { ungrounded: [], fromConversation: 0 };
    const conversation = [
        ...history.map(m => m.content).filter(c => c !== ''),
        userMessage,
    ];
    const ungrounded = findUngroundedNumbers(answer, [
        ...toolResults,
        ...conversation,
    ]);
    return {
        ungrounded,
        fromConversation: fromTools.length - ungrounded.length,
    };
}
