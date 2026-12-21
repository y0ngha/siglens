export interface OverflowEdges {
    /** 왼쪽에 가려진 내용이 있다(이미 오른쪽으로 밀렸다). */
    readonly start: boolean;
    /** 오른쪽에 가려진 내용이 더 있다. */
    readonly end: boolean;
}

/** 서브픽셀 반올림 오차로 끝에 닿았는데도 흐림이 남지 않게 하는 허용치(px). */
const EDGE_TOLERANCE_PX = 1;

/** 가로 스크롤 줄의 어느 쪽에 가려진 내용이 있는지. 다 들어가면 양쪽 모두 false다. */
export function getOverflowEdges(
    scrollLeft: number,
    scrollWidth: number,
    clientWidth: number
): OverflowEdges {
    return {
        start: scrollLeft > EDGE_TOLERANCE_PX,
        end: scrollLeft + clientWidth < scrollWidth - EDGE_TOLERANCE_PX,
    };
}
