'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { observeOverflowEdges } from '@/shared/lib/observeOverflowEdges';

interface KeepCurrentTabInViewProps {
    /** 가로로 밀리는 탭 줄(`overflow-x-auto`). 지금 화면 탭은 `aria-current="page"`다(`TabLinks`). */
    readonly children: ReactNode;
    /**
     * 래퍼 상자의 클래스. 기본은 `contents`(상자 없음)다. 부모가 `space-y-*`처럼 자식 여백으로 간격을 주면 `contents`
     * 상자는 여백을 받지 못하므로 `block`을 넘긴다.
     */
    readonly className?: string;
}

/**
 * 가로 스크롤 탭 줄에서 지금 화면 탭(`aria-current="page"`)이 보이게 처음 한 번 줄을 민다.
 *
 * 탭 줄 자체는 서버 컴포넌트라 크롤러가 모든 앵커를 본다. 좁은 화면에서 줄이 넘쳐 지금 탭이 화면 밖에 있으면 어느 화면에
 * 있는지 보이지 않으므로(`aria-current`는 보조 기술에만 들린다), 마운트 때 그 탭의 줄(부모 요소)만 민다.
 * `scrollIntoView`를 쓰지 않는다: 조상 스크롤까지 함께 움직여 페이지가 세로로 튄다. 이미 다 보이면 건드리지 않는다.
 *
 * 줄 양끝에 가려진 내용이 있으면 줄에 `data-overflow-start`/`data-overflow-end`를 건다(`.scroll-fade-x`가 그쪽 가장자리를
 * 흐리게 한다). 관찰은 `observeOverflowEdges`가 한다. 측정 전(서버 렌더)에는 속성이 없어 흐림도 없다.
 *
 * 래퍼는 기본이 `display: contents`라 레이아웃에 상자를 만들지 않는다(탭 줄이 바깥 flex의 자식으로 그대로 놓인다).
 * 화면마다 자기 줄을 그리므로 페이지를 옮기면 새로 마운트된다.
 */
export function KeepCurrentTabInView({
    children,
    className = 'contents',
}: KeepCurrentTabInViewProps) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const scroller = ref.current?.firstElementChild;
        if (!(scroller instanceof HTMLElement)) return;
        return observeOverflowEdges(scroller);
    }, []);

    useEffect(() => {
        const current = ref.current?.querySelector<HTMLElement>(
            '[aria-current="page"]'
        );
        const rail = current?.parentElement;
        if (!current || !rail) return;
        const railBox = rail.getBoundingClientRect();
        const box = current.getBoundingClientRect();
        if (box.left >= railBox.left && box.right <= railBox.right) return;
        // 가운데로 끌어와 다음 탭이 조금 보이게 한다(더 밀 수 있다는 단서). 브라우저가 끝값을 자른다.
        rail.scrollLeft +=
            box.left + box.width / 2 - (railBox.left + railBox.width / 2);
    }, []);

    return (
        <div ref={ref} className={className}>
            {children}
        </div>
    );
}
