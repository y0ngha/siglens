'use client';

/**
 * 공지를 띄우면 방해가 되는 상태(입력 중, 다른 대화상자가 열림)를 구독하는 훅.
 */
import { useSyncExternalStore } from 'react';

/** 공지 자신의 다이얼로그. 이미 떠 있는 공지가 "다른 대화상자"로 세어지지 않게 뺀다. */
const OWN_DIALOG_SELECTOR = '[data-testid="notice-modal-content"]';

/**
 * 열린 다른 대화상자. 모달 표식(`aria-modal`), 네이티브 `<dialog open>`, 펼친 vaul 시트와 모달 시트를 센다.
 * 차트 탭의 분석 시트는 접힌(peek) 채 늘 붙어 있어 vaul 시트 전체를 세면 그 탭에서 공지가 영영 안 뜬다 —
 * `globals.css`가 Ask-AI 버튼을 숨길 때 쓰는 두 표식(`data-sheet-expanded`·`data-modal-sheet`)만 센다.
 * 스크롤을 잠그는 표면(검색 오버레이·메뉴 드로어)은 `usePageScrollLocked`가 따로 본다.
 */
const OTHER_DIALOG_SELECTOR = [
    `[aria-modal="true"]:not(${OWN_DIALOG_SELECTOR})`,
    'dialog[open]',
    '[data-vaul-drawer][data-sheet-expanded]',
    '[data-vaul-drawer][data-modal-sheet]',
].join(', ');

/** 글자를 치는 중인 요소인가. 체크박스·버튼 같은 `<input>`은 입력 중으로 보지 않는다. */
function isTypingTarget(element: Element | null): boolean {
    if (element === null) return false;
    if (element instanceof HTMLTextAreaElement) return true;
    if (element instanceof HTMLSelectElement) return false;
    if (element instanceof HTMLInputElement) {
        return ![
            'button',
            'checkbox',
            'radio',
            'submit',
            'reset',
            'range',
            'color',
            'file',
            'image',
        ].includes(element.type);
    }
    // `isContentEditable`이 없는 환경(jsdom)도 있어 속성으로도 본다.
    return (
        element instanceof HTMLElement &&
        (element.isContentEditable ||
            element.closest(
                '[contenteditable]:not([contenteditable="false"])'
            ) !== null)
    );
}

function getSnapshot(): boolean {
    return (
        isTypingTarget(document.activeElement) ||
        document.querySelector(OTHER_DIALOG_SELECTOR) !== null
    );
}

function getServerSnapshot(): boolean {
    return false;
}

/**
 * 포커스 이동과 문서 변화(대화상자가 붙고 떨어짐)를 듣는다. `focusout` 직후에는 `activeElement`가 잠깐
 * `body`라, 한 입력에서 다음 입력으로 옮겨 가는 사이에 "한가함"으로 읽혀 공지가 끼어들 수 있다 — 그래서
 * `focusout`은 한 틱 뒤에 다시 읽는다.
 */
function subscribe(onChange: () => void): () => void {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onFocusOut = (): void => {
        clearTimeout(timer);
        timer = setTimeout(onChange, 0);
    };
    document.addEventListener('focusin', onChange);
    document.addEventListener('focusout', onFocusOut);
    const observer = new MutationObserver(onChange);
    observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
            'aria-modal',
            'open',
            'data-sheet-expanded',
            'data-modal-sheet',
        ],
    });
    return () => {
        clearTimeout(timer);
        document.removeEventListener('focusin', onChange);
        document.removeEventListener('focusout', onFocusOut);
        observer.disconnect();
    };
}

/** 구독하지 않을 때(이미 공지를 띄웠거나 띄울 공지가 없을 때)의 빈 구독. */
function subscribeNothing(): () => void {
    return () => {};
}

/**
 * 사용자가 지금 다른 일을 하고 있는가 — 글자 입력칸에 포커스가 있거나 다른 대화상자가 열려 있으면 `true`.
 *
 * 공지는 첫 입력 뒤에 뜨는데 그 첫 입력이 입력칸 탭이기 쉽다. 그대로 띄우면 치던 글자가 공지로 빼앗기고
 * 공지가 다른 대화상자 위에 겹친다. 공지는 이 값이 `false`가 될 때까지 기다린다.
 *
 * `enabled`가 `false`면 듣지 않고 `false`를 돌려준다 — 공지가 이미 떠 있거나 띄울 공지가 없으면 문서 전체를
 * 관찰할 이유가 없다.
 */
export function useUserBusyElsewhere(enabled: boolean): boolean {
    return useSyncExternalStore(
        enabled ? subscribe : subscribeNothing,
        enabled ? getSnapshot : getServerSnapshot,
        getServerSnapshot
    );
}
