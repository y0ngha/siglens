'use client';

import { useState } from 'react';

/**
 * 로딩 중(`showsNow === null`)에는 마지막으로 그린 결과의 판단을 그대로 돌려준다 — 같은 카드가 다시
 * `pending`이 될 때 블록이 사라졌다 다시 생기지 않게 한다. 이전 값은 렌더 중 비교로 맞춘다(`REACT.md#EF-1`).
 *
 * `initial`은 첫 결과가 오기 전의 값이다. `null`을 주면 아직 결과를 본 적이 없다는 뜻으로 `null`을 돌려주고,
 * 호출부가 그동안의 값을 따로 정한다(`useConclusionLockedNotice`). 첫 상태는 지금 판단으로 잡아 마운트 직후
 * 렌더 중 상태 갱신(추가 렌더)이 일어나지 않게 한다.
 */
export function useLastShown(
    showsNow: boolean | null,
    initial: boolean
): boolean;
export function useLastShown(
    showsNow: boolean | null,
    initial: null
): boolean | null;
export function useLastShown(
    showsNow: boolean | null,
    initial: boolean | null
): boolean | null {
    const [lastShows, setLastShows] = useState<boolean | null>(
        showsNow ?? initial
    );
    if (showsNow !== null && showsNow !== lastShows) setLastShows(showsNow);
    return showsNow ?? lastShows;
}
