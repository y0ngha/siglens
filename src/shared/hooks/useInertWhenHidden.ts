'use client';

import { useEffect, useState } from 'react';

/**
 * 스크롤 크롬(사이트 헤더·대화 바)이 위로 미끄러져 나가는 시간. 호출부의 `duration-200`과 같은
 * 값이다 — 이보다 짧으면 아직 화면에 걸린 크롬이 `inert`가 된다.
 */
export const CHROME_SLIDE_MS = 200;

/**
 * 숨김 상태(`hidden`)를 받아 `inert`를 걸어도 되는지 돌려준다. 숨김이 시작되고 슬라이드가 끝난 뒤
 * (`CHROME_SLIDE_MS`)에만 `true`이고, 다시 보이면 그 렌더에서 바로 `false`다.
 *
 * 왜 바로 걸지 않는가: `inert`는 즉시 적용되지만 크롬은 200ms 동안 화면에서 빠져나간다. 그 사이
 * 손가락이 아직 보이는 햄버거를 누르면 탭이 조용히 사라진다(`inert` 요소에는 click이 가지 않는다).
 * 숨김이 탭의 touchstart와 click 사이에 뒤집혀도 같다. 화면에 일부라도 남아 있는 동안은 누를 수
 * 있어야 한다.
 */
export function useInertWhenHidden(hidden: boolean): boolean {
    const [settled, setSettled] = useState(false);
    // 다시 보이면 렌더 중에 바로 되돌린다 — 다음 숨김이 이전 숨김의 "슬라이드 끝남"을 물려받지 않게.
    if (!hidden && settled) setSettled(false);

    useEffect(() => {
        if (!hidden) return;
        const timer = window.setTimeout(
            () => setSettled(true),
            CHROME_SLIDE_MS
        );
        return () => window.clearTimeout(timer);
    }, [hidden]);

    return hidden && settled;
}
