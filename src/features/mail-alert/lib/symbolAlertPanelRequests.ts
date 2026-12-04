/**
 * @file 종목 알림 패널을 다른 곳(☆ 담기 토스트의 "메일로 받기")에서 열어 달라는 요청 채널.
 *
 * 패널은 헤더 알림 버튼(`MailAlertButton`)이 연다 — 열린 상태와 트리거(`aria-expanded`)가 그 버튼에 있어 같은
 * 패널을 다시 만들지 않고 그 버튼에 "열어 달라"고만 알린다. 패널은 열릴 때 포커스가 있던 요소로 닫힌 뒤 돌아가므로,
 * 버튼은 요청을 받으면 먼저 자기에게 포커스를 옮긴 뒤 연다(요청한 토스트 버튼은 곧 사라진다). 구독자가 없으면
 * (알림 버튼이 없는 종목, 언마운트 뒤) 요청은 아무 일도 하지 않는다. 값은 메모리에만 둔다.
 */

type Listener = (symbol: string) => void;

const listeners = new Set<Listener>();

/** 이 종목의 알림 패널을 열어 달라고 알린다. 그 종목의 알림 버튼이 없으면 아무 일도 없다. */
export function requestSymbolAlertPanel(symbol: string): void {
    listeners.forEach(listener => listener(symbol));
}

/** 요청을 받는다. 반환값은 구독 해제 함수다. */
export function subscribeSymbolAlertPanelRequests(
    listener: Listener
): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
