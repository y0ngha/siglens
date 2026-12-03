'use client';

import { useEffect, useSyncExternalStore } from 'react';

/** 첫 잠금 직전 `<html>`의 인라인 값. 마지막 소유자가 풀 때 그대로 되돌린다. */
interface RootStyleBeforeLock {
    readonly overflow: string;
    readonly scrollbarGutter: string;
}

/**
 * 잠금을 건 소유자 수와, 첫 잠금 직전의 `<html>` 인라인 값.
 *
 * 모듈 수준에서 센다. 소유자(검색 오버레이·모바일 메뉴 드로어)가 각자 이전 값을
 * 저장/복원하면, 둘이 겹쳐 열릴 때 두 번째가 저장한 값이 이미 `'hidden'`이라 닫는 순서에
 * 따라 스크롤이 잠긴 채로 남는다. 카운트로 세면 마지막 소유자가 풀 때만, 첫 잠금 전 값으로
 * 복원한다.
 */
let lockCount = 0;
let rootStyleBeforeLock: RootStyleBeforeLock | null = null;
const listeners = new Set<() => void>();

function notify(): void {
    for (const listener of listeners) listener();
}

/**
 * **`<body>`가 아니라 `<html>`을 잠근다.** 뷰포트 스크롤은 `<html>`의 overflow가
 * `visible`이 아니면 그 값을, `visible`일 때만 `<body>`의 값을 따른다. 메인 호스트는
 * `<html>`에 `overflow-x-hidden`이 있어(`app/[locale]/layout.tsx`) `body.style.overflow`가
 * 뷰포트에 닿지 않았다 — 전체화면 검색 오버레이 뒤에서 페이지가 목록과 함께 따로
 * 스크롤됐다. `<html>`을 잠그면 두 호스트(ai 호스트의 `<html>`은 `visible`) 모두에서
 * 뷰포트가 멈춘다. `<body>`는 건드리지 않는다 — `<html>`이 `visible`이 아니게 되면
 * `<body>`의 overflow는 뷰포트로 가지 않고 `<body>` 자신에 걸려, sticky 헤더의 기준
 * 스크롤 상자가 `<body>`로 바뀐다.
 *
 * 고전 스크롤바(데스크톱 Windows 등)가 자리를 차지하고 있었으면 그 자리를
 * `scrollbar-gutter: stable`로 남겨, 잠그는 순간 스크롤바가 사라지며 페이지가 옆으로
 * 밀리지 않게 한다. 오버레이 스크롤바(모바일·macOS)는 폭이 0이라 건드리지 않는다 —
 * 원래 없던 홈을 새로 만들면 그쪽이 밀림이 된다.
 */
function lock(): void {
    lockCount += 1;
    if (lockCount > 1) return;
    const root = document.documentElement;
    // 잠그기 **전에** 잰다 — overflow를 바꾸면 스크롤바가 사라져 차이가 0이 된다.
    const scrollbarWidth = window.innerWidth - root.clientWidth;
    rootStyleBeforeLock = {
        overflow: root.style.overflow,
        scrollbarGutter: root.style.getPropertyValue('scrollbar-gutter'),
    };
    root.style.overflow = 'hidden';
    if (scrollbarWidth > 0)
        root.style.setProperty('scrollbar-gutter', 'stable');
    notify();
}

function unlock(): void {
    lockCount -= 1;
    if (lockCount > 0 || rootStyleBeforeLock === null) return;
    const root = document.documentElement;
    root.style.overflow = rootStyleBeforeLock.overflow;
    // 빈 문자열이면 선언 자체가 지워진다 — 잠그기 전에 없던 값은 없는 채로 돌아간다.
    root.style.setProperty(
        'scrollbar-gutter',
        rootStyleBeforeLock.scrollbarGutter
    );
    rootStyleBeforeLock = null;
    notify();
}

/** `active`인 동안 배경(페이지) 스크롤을 막는다. 모달·드로어·오버레이용. */
export function useBodyScrollLock(active: boolean = true): void {
    useEffect(() => {
        if (!active) return;
        lock();
        return unlock;
    }, [active]);
}

function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

const getSnapshot = (): boolean => lockCount > 0;
const getServerSnapshot = (): boolean => false;

/**
 * 지금 페이지 스크롤을 잠근 표면(전체화면 검색 오버레이·모바일 메뉴 드로어)이 하나라도
 * 열려 있는가. 그 표면들은 화면을 덮고 포커스를 가두므로, 뒤늦게 뜨는 다른 모달(공지 팝업)이
 * 이 값으로 자기 차례를 미룬다.
 */
export function usePageScrollLocked(): boolean {
    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
