import { useEffect, type RefObject } from 'react';
import { observeOverflowEdges } from '@/shared/lib/observeOverflowEdges';

/**
 * 가로 스크롤 줄(`ref`)에 넘침 가장자리 속성을 건다. 줄에 `scroll-fade-x` 클래스를 함께 단다.
 * 줄이 처음부터 없을 수 있으면(로딩 뒤에 나타남) `enabled`로 나타난 때를 알린다.
 */
export function useOverflowEdges(
    ref: RefObject<HTMLElement | null>,
    enabled = true
) {
    useEffect(() => {
        const scroller = ref.current;
        if (!enabled || scroller === null) return;
        return observeOverflowEdges(scroller);
    }, [ref, enabled]);
}
