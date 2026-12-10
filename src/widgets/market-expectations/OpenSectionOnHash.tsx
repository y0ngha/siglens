'use client';

import { useEffect } from 'react';

function hashId(): string {
    const raw = window.location.hash.slice(1);
    try {
        return decodeURIComponent(raw);
    } catch {
        return raw;
    }
}

/**
 * 주소의 `#해시`가 접힌 구역(`<details>`)이나 그 안의 요소를 가리키면 그 구역을 연다. 구역을 전부 접어 둔 화면에서도
 * `/market/expectations#market-expectations-rates` 같은 주소가 가리킨 곳을 보여 주려는 것이다. 열고 나면 레이아웃이
 * 바뀌므로 대상으로 다시 스크롤한다. JS가 없으면 접힌 채로 제목만 보이고, 본문은 HTML에 그대로 있다.
 */
function openSectionForHash(): void {
    const id = hashId();
    if (id === '') return;
    const target = document.getElementById(id);
    const section = target?.closest('details');
    if (target === null || section === null || section === undefined) return;
    if (section.open) return;
    section.open = true;
    target.scrollIntoView();
}

/**
 * `hashchange` 말고 `pageshow`도 듣는다: 뒤로 가기·앞으로 가기로 돌아올 때 브라우저가 페이지를 캐시(bfcache)에서 되살리면
 * 마운트 효과가 다시 돌지 않고 `<details>`는 접힌 채라, 해시가 가리킨 구역이 닫혀 있게 된다.
 */
function listenHashChange(listener: () => void): () => void {
    window.addEventListener('hashchange', listener);
    window.addEventListener('pageshow', listener);
    return () => {
        window.removeEventListener('hashchange', listener);
        window.removeEventListener('pageshow', listener);
    };
}

export function OpenSectionOnHash() {
    useEffect(() => {
        openSectionForHash();
        return listenHashChange(openSectionForHash);
    }, []);
    return null;
}
