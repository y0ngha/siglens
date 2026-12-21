'use client';

/**
 * 메인 사이트에서 방금 누른 질문(`?q=…&ask=1`)을 AI 첫 화면이 한 번 바로 보내는 두 훅 — 보낼지 정하는
 * `useArrivalQuestion`(스트림보다 먼저 부른다)과 정한 질문을 보내는 `useSendOnArrival`(스트림 뒤에 부른다).
 */
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { isSendableMessage } from '@/features/agent-chat/lib/messageLimits';
import { isReferredFrom, withoutArrivalAsk } from '../utils/sendOnArrival';

interface UseArrivalQuestionOptions {
    /** 서버가 다듬은 `?q=`(`draftFrom`: 앞뒤 공백 제거, 길이 상한). 없으면 보낼 것이 없다. */
    readonly question: string | undefined;
    /** 메인 사이트 주소(`SITE_URL`). 이 출처에서 온 방문만 보낸다. */
    readonly siteUrl: string;
    /** 이 화면이 빈 대화로 시작하는가(저장된 대화를 연 화면이 아니다). */
    readonly emptyConversation: boolean;
}

/** 이 문서가 새로 연 이동(`navigate`)인가. 새로고침(`reload`)과 뒤로·앞으로(`back_forward`)는 아니다. */
function isFreshNavigation(): boolean {
    const [entry] = performance.getEntriesByType('navigation');
    return entry !== undefined && 'type' in entry && entry.type === 'navigate';
}

/** 지금 이 문서에서 보낼 질문. 서버 렌더에는 referrer와 이동 종류가 없으므로 보내지 않는 쪽으로 정한다. */
function decideArrival({
    question,
    siteUrl,
    emptyConversation,
}: UseArrivalQuestionOptions): string | null {
    if (typeof window === 'undefined') return null;
    if (withoutArrivalAsk(window.location.href) === null) return null;
    return question !== undefined &&
        isSendableMessage(question) &&
        emptyConversation &&
        isReferredFrom(document.referrer, siteUrl) &&
        isFreshNavigation()
        ? question
        : null;
}

/**
 * 이 페이지에서 도착하자마자 보낼 질문(없으면 `null`). 보내는 조건은 모두 만족해야 한다: 주소에 `ask=1`과
 * 보낼 수 있는 질문이 있고, 메인 사이트(`siteUrl`의 출처)에서 왔고, 새로 연 이동이고, 빈 대화다. 하나라도
 * 빠지면 보내지 않는다 — 질문은 서버가 이미 입력창에 채워 두었다(`Composer`의 `initialValue`). 다른 사이트가
 * 붙인 링크, 공유받은 주소, 새로고침, 뒤로 가기가 누군가의 하루 질문 횟수를 쓰지 않게 하려는 것이다.
 *
 * 클라이언트의 첫 렌더에서 한 번 정한다(상태 초기값). 스트림(`useAgentStream`)의 마운트 effect보다 먼저 알아야
 * 하기 때문이다 — 보낼 참이면 비회원의 지난 대화를 되살리지 않고 새 대화로 시작한다(`freshGuestConversation`).
 * 반환값은 절대 화면을 그리는 데 쓰지 않는다: 서버 렌더는 `null`, 클라이언트는 실제 값이라 렌더에 쓰면 하이드레이션이
 * 어긋난다. effect와 effect가 읽는 옵션에만 넘긴다.
 *
 * 정한 뒤에는(보내든 아니든) 주소에서 `q`와 `ask`를 지운다. 그래서 한 페이지에서 한 번만 정한다 — 새 대화로
 * 세션을 다시 만들어 이 훅이 다시 마운트돼도 주소에 `ask`가 없어 `null`이다.
 */
export function useArrivalQuestion(
    options: UseArrivalQuestionOptions
): string | null {
    const [question] = useState(() => decideArrival(options));
    useEffect(() => {
        const cleaned = withoutArrivalAsk(window.location.href);
        if (cleaned !== null)
            window.history.replaceState(window.history.state, '', cleaned);
    }, []);
    return question;
}

/**
 * `useArrivalQuestion`이 정한 질문을 마운트 때 한 번 보낸다. Strict Mode가 effect를 두 번 돌려도 한 번이다
 * (같은 인스턴스의 ref가 남는다).
 */
export function useSendOnArrival(
    question: string | null,
    onSend: (question: string) => void
): void {
    const sentRef = useRef(false);
    const send = useEffectEvent((): void => {
        if (question === null || sentRef.current) return;
        sentRef.current = true;
        onSend(question);
    });
    useEffect(() => {
        send();
    }, []);
}
