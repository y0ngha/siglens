import type { FunnelPath } from '@/shared/lib/funnel/funnelEvents';

/**
 * 지금 화면에 맞는 "AI에게 묻기"의 대상.
 *
 * 종목 탭과 가이드 항목은 떠 있는 버튼(`AskAiFabLink`)이 보던 내용에 맞는 질문을 싣는다. 데스크톱에는 헤더의 "AI에게 묻기"가 늘
 * 보여 같은 이름의 버튼이 둘이 되므로, 떠 있는 버튼은 숨기고 그 대상을 여기 올려 헤더 버튼이 이어받는다. 헤더와 본문은 서로
 * 다른 트리라 prop이나 컨텍스트로 잇지 못한다.
 */
export interface AskAiTarget {
    /** 질문이 실린 `ai.siglens.io` 주소. */
    readonly href: string;
    /** 이 이동을 셀 퍼널 이름. 세지 않는 화면이면 없다. */
    readonly path?: FunnelPath;
}

let current: AskAiTarget | null = null;
const subscribers = new Set<() => void>();

/** 대상을 올린다. 돌려주는 함수는 자기 대상만 내린다 — 다음 화면이 먼저 올린 대상을 지우지 않는다. */
export function publishAskAiTarget(target: AskAiTarget): () => void {
    current = target;
    for (const notify of subscribers) notify();
    return () => {
        if (current !== target) return;
        current = null;
        for (const notify of subscribers) notify();
    };
}

export function getAskAiTarget(): AskAiTarget | null {
    return current;
}

/** `useSyncExternalStore`용 구독. */
export function subscribeAskAiTarget(onChange: () => void): () => void {
    subscribers.add(onChange);
    return () => {
        subscribers.delete(onChange);
    };
}
