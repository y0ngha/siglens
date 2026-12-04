/**
 * @file 이 탭이 "같은 브라우저에서 알림을 신청한 비회원"임을 알게 됐는지 기억하는 메모리 값.
 */

type Listener = () => void;

const store: { known: boolean; readonly listeners: Set<Listener> } = {
    known: false,
    listeners: new Set(),
};

/**
 * 알림 쿠키는 HttpOnly라 화면이 그 유무를 읽을 수 없다. 그래서 비회원의 종목 알림 상태는 사용자가 패널을 열어
 * 서버가 "이 브라우저의 주소"를 알아본 뒤에만 다른 종목에서도 미리 읽는다. 값은 메모리에만 둔다 — 브라우저
 * 저장소에 새 항목을 만들지 않으려는 것이고, 새로 고치면 다시 패널을 열 때까지 읽지 않는다.
 */
export function setGuestAlertKnown(known: boolean): void {
    if (store.known === known) return;
    store.known = known;
    store.listeners.forEach(listener => listener());
}

/** `useSyncExternalStore`의 구독 함수. */
export function subscribeGuestAlertKnown(listener: Listener): () => void {
    store.listeners.add(listener);
    return () => {
        store.listeners.delete(listener);
    };
}

/** 지금 값. 서버 렌더와 하이드레이션은 늘 `false`로 본다(`getServerGuestAlertKnown`). */
export function getGuestAlertKnown(): boolean {
    return store.known;
}

/** 서버 스냅샷 — 서버는 이 브라우저를 모른다. */
export function getServerGuestAlertKnown(): boolean {
    return false;
}
