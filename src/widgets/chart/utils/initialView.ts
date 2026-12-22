import type {
    IChartApi,
    ITimeScaleApi,
    Time,
    UTCTimestamp,
} from 'lightweight-charts';

/**
 * 차트를 열 때와 종목·봉 주기가 바뀔 때 보일 구간.
 *
 * - `all`: 받은 봉 전부. 답변 속 차트처럼 보낸 구간 자체가 내용일 때.
 * - `recent`: 봉이 읽히는 간격으로 최근 봉만. 일봉 500개를 한 화면에 채우면 모바일에서 봉 하나가 1px도 안 돼 선처럼 뭉개지고,
 *   저항선과 지지선이 겹쳐 보인다. 지난 봉은 옆으로 밀거나 줄여서 본다.
 */
export type InitialView = 'all' | 'recent';

/** 켜진 작도 항목마다 선이 시작하는 가장 이른 시각(epoch 초). */
export type DrawnStarts = ReadonlyMap<string, number>;

/** `recent`의 봉 간격(px). 일봉이면 모바일에 두세 달, 데스크탑에 반년쯤이 한 화면에 들어온다. */
export const READABLE_BAR_SPACING_PX = 5;
/** 켜진 작도의 시작점 왼쪽에 더 보일 봉 수. */
const DRAWING_MARGIN_BARS = 3;

/** 보일 구간을 정하는 데 쓰는 값. */
export interface ViewInput {
    /** 그려지는 봉 수(정규장과 시간외). */
    barCount: number;
    /** 차트 컨테이너 폭(px). 아직 크기가 없으면 0이다. */
    containerWidth: number;
    drawnStarts: DrawnStarts;
}

/**
 * 시간축 맨 끝 자리의 순번. 일목균형표 구름처럼 마지막 봉보다 앞선 날짜에 그리는 지표가 있으면 마지막 봉보다 뒤다 — 라이브러리는
 * 오른쪽 끝을 이 자리에 맞춘다.
 */
function lastSlot(timeScale: ITimeScaleApi<Time>): number | null {
    return timeScale.timeToIndex(Number.MAX_SAFE_INTEGER as UTCTimestamp, true);
}

/** 작도의 시작점부터 시간축 맨 끝까지의 자리 수. 켜진 작도가 없으면 0이다. */
function slotsFromDrawing(
    timeScale: ITimeScaleApi<Time>,
    last: number,
    drawnStarts: DrawnStarts
): number {
    if (drawnStarts.size === 0) return 0;
    const start = timeScale.timeToIndex(
        Math.min(...drawnStarts.values()) as UTCTimestamp,
        true
    );
    return start === null ? 0 : last - start + 1;
}

/** 가격축을 뺀 폭과 선 이름 자리(`rightOffsetPixels`)의 폭(px). */
function paneWidths(
    chart: IChartApi,
    containerWidth: number
): { pane: number; gutter: number } {
    return {
        pane: containerWidth - chart.priceScale('right').width(),
        gutter: chart.timeScale().options().rightOffsetPixels ?? 0,
    };
}

/** `recent`의 봉 간격. 전체를 채우는 편이 나으면(봉이 적거나 폭을 모른다) `null`이다. */
function recentBarSpacing(
    chart: IChartApi,
    { barCount, containerWidth, drawnStarts }: ViewInput
): number | null {
    const timeScale = chart.timeScale();
    const { pane, gutter } = paneWidths(chart, containerWidth);
    const width = pane - gutter;
    const last = lastSlot(timeScale);
    if (width <= 0 || last === null) return null;
    // 구름이 앞서 그려진 자리는 봉이 놓일 자리에 더한다. 빼면 모바일에서 봉이 열몇 개만 남는다.
    const futureSlots = last + 1 - barCount;
    const slots = Math.max(
        width / READABLE_BAR_SPACING_PX + futureSlots,
        slotsFromDrawing(timeScale, last, drawnStarts) + DRAWING_MARGIN_BARS
    );
    return slots >= last + 1 ? null : width / slots;
}

/**
 * 보이는 구간을 맞춘다. `resetTimeScale`은 간격 옵션과 오른쪽 여백(`rightOffsetPixels`)으로 되돌리므로 마지막 봉이 늘 여백 바로
 * 왼쪽에 선다.
 */
export function fitInitialView(
    chart: IChartApi,
    { view, ...input }: ViewInput & { view: InitialView }
): void {
    const timeScale = chart.timeScale();
    const spacing = view === 'recent' ? recentBarSpacing(chart, input) : null;
    if (spacing === null) {
        timeScale.fitContent();
        return;
    }
    timeScale.applyOptions({ barSpacing: spacing });
    timeScale.resetTimeScale();
}

/**
 * 주어진 작도가 시작점부터 마지막 봉까지 지금 보기에 들어오는가. 방금 넓힌 오른쪽 여백은 다음 프레임에야 그려지므로, 그만큼
 * 밀려난 뒤에도 들어오는지 함께 본다. 아직 그려진 것이 없으면 맞출 것도 없어 참이다.
 */
export function isDrawingInView(
    chart: IChartApi,
    { barCount, containerWidth, drawnStarts }: ViewInput
): boolean {
    const timeScale = chart.timeScale();
    const visible = timeScale.getVisibleLogicalRange();
    const last = lastSlot(timeScale);
    if (visible === null || last === null || drawnStarts.size === 0)
        return true;
    const drawnSlots = slotsFromDrawing(timeScale, last, drawnStarts);
    const { pane, gutter } = paneWidths(chart, containerWidth);
    const spacing = pane / (visible.to - visible.from);
    return (
        visible.from <= last + 1 - drawnSlots &&
        visible.to >= barCount - 1 &&
        drawnSlots * spacing + gutter <= pane
    );
}
