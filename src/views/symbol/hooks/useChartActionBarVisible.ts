'use client';

import { useEffect, useState } from 'react';

/** 루트를 위로 사실상 끝없이 늘린다 — 대상이 화면에 들어온 뒤와 위로 지나간 뒤가 모두 "교차"가 된다. */
const PASSED_ROOT_MARGIN = '1000000px 0px 0px 0px';

/**
 * 화면 아래 액션 바를 보일지. 대상(`targetId`)이 아직 화면 아래에 있을 때만 참이다. 대상이 화면에 닿았거나
 * 지나갔으면 거짓이다. 관찰 결과가 오기 전(서버 렌더 포함)과 `IntersectionObserver`가 없는 환경에서도 거짓이다.
 */
export function useChartActionBarVisible(targetId: string): boolean {
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        const target = document.getElementById(targetId);
        if (target === null || typeof IntersectionObserver === 'undefined') {
            return;
        }
        const observer = new IntersectionObserver(
            entries => {
                const entry = entries.at(-1);
                if (entry !== undefined) setVisible(!entry.isIntersecting);
            },
            { rootMargin: PASSED_ROOT_MARGIN }
        );
        observer.observe(target);
        return () => observer.disconnect();
    }, [targetId]);

    return visible;
}
