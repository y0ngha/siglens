'use client';

import { useState } from 'react';

/**
 * 로딩 중(`showsNow === null`)에는 마지막으로 그린 결과의 판단을 그대로 돌려준다 — 같은 카드가 다시
 * `pending`이 될 때 블록이 사라졌다 다시 생기지 않게 한다. 이전 값은 렌더 중 비교로 맞춘다(`REACT.md#EF-1`).
 * `initial`은 첫 결과가 오기 전의 값이다.
 */
export function useLastShown(
    showsNow: boolean | null,
    initial: boolean
): boolean {
    const [lastShows, setLastShows] = useState(initial);
    if (showsNow !== null && showsNow !== lastShows) setLastShows(showsNow);
    return showsNow ?? lastShows;
}
