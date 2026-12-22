import type { IChartApi, Logical } from 'lightweight-charts';

/**
 * 시간축을 어떻게 보고 있는가: 봉 간격(px)과, 시간축 맨 끝 자리에서 화면 오른쪽 끝까지의 자리 수. 마지막 봉이 보이는 동안에는 봉이
 * 새로 오거나 폭이 바뀌어도 그대로라, 사용자가 밀거나 확대했는지를 이 둘로 가린다.
 */
export interface ViewPosition {
    spacing: number;
    offset: number;
}

/** 이만큼(px) 밀리기 전에는 손끝이 흔들린 것으로 본다. */
const PAN_TOLERANCE_PX = 4;
/** 가격축 폭이 바뀌며 두 차트가 범위를 맞추면 간격이 1~2% 달라진다. 휠 한 칸은 10%다. */
const ZOOM_TOLERANCE = 0.05;

/** 지금 보기를 읽는다. 차트가 아직 그려지지 않았으면 `null`이다. */
export function readViewPosition(chart: IChartApi): ViewPosition | null {
    const timeScale = chart.timeScale();
    // 시간축을 감춘 차트는 `width()`가 0이라 이웃한 두 자리의 거리로 간격을 잰다.
    const first = timeScale.logicalToCoordinate(0 as Logical);
    const second = timeScale.logicalToCoordinate(1 as Logical);
    if (first === null || second === null) return null;
    return { spacing: second - first, offset: timeScale.scrollPosition() };
}

/** 앞의 보기에서 지금 보기로 밀거나 확대했는가. 화면을 누르거나 그 위로 페이지를 넘기기만 했으면 거짓이다. */
export function hasViewMoved(before: ViewPosition, now: ViewPosition): boolean {
    return (
        Math.abs(now.spacing / before.spacing - 1) > ZOOM_TOLERANCE ||
        Math.abs(now.offset - before.offset) * now.spacing > PAN_TOLERANCE_PX
    );
}
