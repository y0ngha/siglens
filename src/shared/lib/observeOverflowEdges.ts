import { getOverflowEdges } from '@/shared/lib/overflowEdges';

/**
 * 가로 스크롤 줄의 숨은 가장자리를 `data-overflow-start`/`data-overflow-end` 속성으로 알린다(`.scroll-fade-x`가 흐리게 한다).
 * 스크롤·크기 변화마다 속성만 바꾸고 리렌더하지 않는다. 글꼴이 늦게 와 항목 폭이 바뀌어도 줄 자체 크기는 그대로라 항목도
 * 함께 관찰한다. 항목이 늘거나 줄거나 라벨이 바뀌면(`MutationObserver`) 다시 재고 자식 관찰 대상을 새로 건다.
 * 돌려주는 함수가 정리다.
 */
export function observeOverflowEdges(scroller: HTMLElement): () => void {
    const sync = () => {
        const { start, end } = getOverflowEdges(
            scroller.scrollLeft,
            scroller.scrollWidth,
            scroller.clientWidth
        );
        scroller.toggleAttribute('data-overflow-start', start);
        scroller.toggleAttribute('data-overflow-end', end);
    };
    const observer = new ResizeObserver(sync);
    const observeSizes = () => {
        observer.disconnect();
        observer.observe(scroller);
        for (const child of scroller.children) observer.observe(child);
    };
    const mutations = new MutationObserver(() => {
        observeSizes();
        sync();
    });
    mutations.observe(scroller, {
        childList: true,
        characterData: true,
        subtree: true,
    });
    observeSizes();
    scroller.addEventListener('scroll', sync, { passive: true });
    sync();
    return () => {
        observer.disconnect();
        mutations.disconnect();
        scroller.removeEventListener('scroll', sync);
    };
}
