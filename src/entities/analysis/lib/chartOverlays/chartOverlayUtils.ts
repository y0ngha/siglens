/**
 * 작도(overlay)를 차트 선 스펙으로 변환하고 정렬·표시 여부를 판정하는 유틸.
 */

import type { ChartOverlay, OverlayLabel } from '@y0ngha/siglens-core';
import { isOverlayAlignedToBars } from '@/entities/analysis/lib/overlayAlignment';
import {
    ALTERNATE_OVERLAY_OPACITY,
    DIMMED_OVERLAY_OPACITY,
    HIGHLIGHT_LINE_WIDTH_MULT,
    REACHED_LEVEL_OPACITY,
    type OverlayColorTable,
} from '@/shared/lib/chartOverlayStyle';
import { LABEL_PRIORITY } from './levelLabelCulling';

/** core 패턴 오버레이의 돌파선 레벨 라벨(언어 중립 키) — 화면에서 번역 문구로 바꾼다. */
export const BREAKOUT_LEVEL_LABEL = 'breakout';

const PRICE_PANE_INDEX = 0;

interface OverlayLinePoint {
    time: number;
    value: number;
}

interface OverlayMarker {
    time: number;
    position: 'aboveBar' | 'belowBar';
    text: string;
    /** 라벨 전용 시리즈의 값 — `aboveBar`/`belowBar`가 이 값을 기준으로 배치된다. */
    price: number;
}

/** LineSeries 하나 = 선분 하나(양 끝 2점, 그릴 땐 `path`) 또는 수평 레벨 하나. */
export interface OverlayLineSpec {
    /** 이 선이 속한 on/off 항목(`overlayItemKey`). */
    itemKey: string;
    paneIndex: number;
    /** 시작점과 끝점. 시작점이 늘 먼저다. */
    points: [OverlayLinePoint, OverlayLinePoint];
    color: string;
    dashed: boolean;
    opacity: number;
    lineWidthMult: number;
    /** 레벨 라벨(가격축 옆 title). */
    title: string;
    /**
     * 라벨끼리 겹칠 때 누가 남는가 — 클수록 우선(`LABEL_PRIORITY`).
     */
    labelPriority: number;
    markers: OverlayMarker[];
    /** 마지막 봉 ~ 가격축 앞까지 덧그릴지(수평 레벨만). */
    extendRight: boolean;
    /**
     * 차트에 실제로 찍을 점 — 기울어진 선분을 `barTimeline`의 봉마다 펼친 것. 없으면 `points`.
     * `points`는 양 끝 그대로 두어 끝점을 읽는 소비자(라벨·연장·메일 이미지)는 바뀌지 않는다.
     */
    path?: OverlayLinePoint[];
}

export interface OverlayLineSpecOptions {
    /** 꺼진 on/off 항목 key(`overlayItemKey`). */
    hiddenKeys: ReadonlySet<string>;
    /**
     * AI 패널 카드 hover·focus로 강조할 항목 key. **켜진 항목일 때만** 강조가 걸린다 —
     * 꺼진 작도를 강조로 흐리게라도 켜지 않는다(예전엔 강조가 그 종류 전체를 켜서
     * 메뉴에서 끈 원형 바닥이 상승 쐐기 강조와 함께 흐리게 나타났다).
     */
    highlightedKey: string | null;
    barTimes: ReadonlySet<number>;
    /**
     * 분석이 본 봉(정규장)의 시각, 오름차순. 주면 기울어진 선분을 이 봉마다 점으로 펼친다(`path`).
     *
     * core는 선의 기울기를 **정규장 봉 인덱스**로 잰다. 차트 시간축에는 프리·애프터마켓 봉이 끼어
     * 있어서, 양 끝 두 점만 주면 lightweight-charts가 시간외 봉까지 포함한 축에서 직선을 긋는다.
     * 그러면 양 끝은 맞아도 가운데 정규장 봉에서의 값이 core가 계산한 선과 달라진다. 정규장 봉마다
     * 점을 찍으면 시간외 구간은 인접 정규장 두 점을 잇는 거의 평평한 선이 되고, 정규장 위의 값은
     * core와 같다. 시간외 봉이 없으면 펼친 점이 한 직선 위에 있어 보이는 모습은 같다.
     */
    barTimeline?: readonly number[];
    lastBarTime: number;
    /** RSI 패인이 꺼져 있으면 null. */
    rsiPaneIndex: number | null;
    colorFor: (overlay: ChartOverlay, role: string) => string;
    /** 수평 레벨을 가격축 앞까지 연장 — 사용자 설정(기본 켜짐). */
    extendLevelsRight: boolean;
    /**
     * core가 내보내는 레벨 라벨(`breakout`, `61.8%` …)을 화면 문구로 바꾼다. 없으면 그대로.
     * `reached`는 `isReachedLevel`이 참인 선 — 문구에 "도달"을 붙이는 데 쓴다.
     * `reference`는 `isReferenceLevel`이 참인 선 — "목표" 대신 "참고 목표"로 부르는 데 쓴다.
     */
    levelLabelFor?: (
        label: string,
        overlay: ChartOverlay,
        reached: boolean,
        reference: boolean
    ) => string;
    /**
     * 현재가가 이미 지나간 목표선인가(`isReachedTarget`). 참이면 선을
     * `REACHED_LEVEL_OPACITY`만큼 흐리게, 라벨 우선순위를 낮게 그린다. 없으면 모두 거짓.
     */
    isReachedLevel?: (
        level: ChartOverlay['levels'][number],
        overlay: ChartOverlay
    ) => boolean;
    /**
     * 위약 대비 우위가 확인되지 않은 패턴 목표선인가(`isReferenceTarget`). 참이면 지나간 목표와
     * 같은 불투명도·라벨 우선순위로 흐리게 그린다 — "닿을 가격"이 아니라 측정된 거리라는
     * 뜻이라 새 색을 들이지 않고 이미 대비를 잰 도달선 스타일을 재사용한다. 없으면 모두 거짓.
     */
    isReferenceLevel?: (
        level: ChartOverlay['levels'][number],
        overlay: ChartOverlay
    ) => boolean;
}

/**
 * 한 작도가 어느 on/off 항목에 속하는지.
 *
 * 추세선은 `sourceRef`가 전부 `'trendlines'`라 선마다 따로 켜고 끄려면 overlay id를
 * 쓴다. 나머지는 결과 카드(`patternSummaries[].id`·`strategyResults[].id`)가 단위다 —
 * 엘리어트 주/대안 파동처럼 한 카드가 작도 여러 개를 가져도 한 항목으로 움직인다.
 * 그리기·메뉴·AI 패널 버튼이 모두 이 key로 같은 상태를 읽는다.
 */
export function overlayItemKey(overlay: ChartOverlay): string {
    return overlay.kind === 'trendline' ? overlay.id : overlay.sourceRef;
}

/**
 * 실제로 선이 하나라도 그려지는지 — 앞으로 가는 선분이나 오른쪽 끝 이전에 시작하는
 * 레벨이 있어야 한다. `buildOverlayLineSpecs`와 같은 조건이라, 드롭다운 개수가
 * 차트에 아무것도 없는 오버레이를 세지 않는다.
 */
function hasDrawableLine(overlay: ChartOverlay, lastBarTime: number): boolean {
    return (
        overlay.segments.some(s => s.to.time > s.from.time) ||
        overlay.levels.some(l => l.fromTime < lastBarTime)
    );
}

/** 지금 로드된 봉 위에 실제로 선이 그려지는 오버레이인지 — 개수·강조 버튼의 공통 기준. */
export function isOverlayDrawn(
    overlay: ChartOverlay,
    barTimes: ReadonlySet<number>,
    lastBarTime: number
): boolean {
    return (
        isOverlayAlignedToBars(overlay, barTimes) &&
        hasDrawableLine(overlay, lastBarTime)
    );
}

/**
 * 켜진 채로 실제 그려지는 작도 중 수평 레벨을 가진 것이 있는지 — "레벨선 오른쪽 연장"
 * 설정 행을 띄울지의 기준. 레벨 작도를 전부 끈 상태에서 눌러도 아무것도 안 바뀌는
 * 스위치를 두지 않는다.
 */
export function hasDrawnLevels(
    overlays: readonly ChartOverlay[],
    {
        hiddenKeys,
        barTimes,
        lastBarTime,
    }: {
        hiddenKeys: ReadonlySet<string>;
        barTimes: ReadonlySet<number>;
        lastBarTime: number;
    }
): boolean {
    return overlays.some(
        o =>
            o.levels.length > 0 &&
            !hiddenKeys.has(overlayItemKey(o)) &&
            isOverlayDrawn(o, barTimes, lastBarTime)
    );
}

export type SegmentDirection = 'up' | 'down';

/**
 * 작도의 방향 — 첫 선분의 끝 가격이 시작보다 낮으면 하락. 추세선(기울기)·피보나치
 * 다리(다리: 시작→끝, ABC: A→B)가 같은 규칙을 쓴다. 같은 가격(core가 만들지 않는
 * 수평 선분)은 상승으로 둔다. 선분이 없으면 `null` — 기본값은 호출부가 정한다.
 */
export function firstSegmentDirection(
    segments: ChartOverlay['segments']
): SegmentDirection | null {
    const [s] = segments;
    if (s === undefined) return null;
    return s.to.price < s.from.price ? 'down' : 'up';
}

const toMarker = (l: OverlayLabel): OverlayMarker => ({
    time: l.at.time,
    position: l.position === 'above' ? 'aboveBar' : 'belowBar',
    text: l.text,
    price: l.at.price,
});

function levelLabelPriority(
    label: string,
    highlighted: boolean,
    reached: boolean
): number {
    if (highlighted) return LABEL_PRIORITY.highlighted;
    if (label === BREAKOUT_LEVEL_LABEL) return LABEL_PRIORITY.breakout;
    return reached ? LABEL_PRIORITY.reached : LABEL_PRIORITY.level;
}

/**
 * 기울어진 선분을 `timeline`(오름차순 봉 시각)의 봉마다 펼친다 — 봉 인덱스에 비례한 값.
 * 양 끝 시각이 `timeline`에 없거나, 수평이거나, 사이에 봉이 없으면 `null`(두 점으로 충분).
 */
function regularSessionPath(
    from: OverlayLinePoint,
    to: OverlayLinePoint,
    timeline: readonly number[],
    indexOfTime: ReadonlyMap<number, number>
): OverlayLinePoint[] | null {
    const i1 = indexOfTime.get(from.time);
    const i2 = indexOfTime.get(to.time);
    if (i1 === undefined || i2 === undefined || i2 - i1 < 2) return null;
    if (from.value === to.value) return null;
    const step = (to.value - from.value) / (i2 - i1);
    return timeline.slice(i1, i2 + 1).map((time, k) => ({
        time,
        value: k === i2 - i1 ? to.value : from.value + step * k,
    }));
}

export function buildOverlayLineSpecs(
    overlays: readonly ChartOverlay[],
    opts: OverlayLineSpecOptions
): OverlayLineSpec[] {
    const timeline = opts.barTimeline;
    const timelineIndex =
        timeline === undefined
            ? null
            : {
                  times: timeline,
                  indexOf: new Map(timeline.map((time, i) => [time, i])),
              };
    const activeHighlight =
        opts.highlightedKey !== null &&
        !opts.hiddenKeys.has(opts.highlightedKey)
            ? opts.highlightedKey
            : null;
    return overlays.flatMap(overlay => {
        const key = overlayItemKey(overlay);
        if (
            opts.hiddenKeys.has(key) ||
            !isOverlayAlignedToBars(overlay, opts.barTimes)
        )
            return [];
        const highlighted = activeHighlight !== null && key === activeHighlight;
        const dimmed = activeHighlight !== null && !highlighted;
        const opacityOf = (): number => {
            if (dimmed) return DIMMED_OVERLAY_OPACITY;
            return overlay.variant === 'alternate'
                ? ALTERNATE_OVERLAY_OPACITY
                : 1;
        };
        const opacity = opacityOf();
        const lineWidthMult = highlighted ? HIGHLIGHT_LINE_WIDTH_MULT : 1;

        const segmentSpecs = overlay.segments.flatMap(
            (s): OverlayLineSpec[] => {
                if (s.to.time <= s.from.time) return [];
                const paneIndex =
                    s.pane === 'rsi' ? opts.rsiPaneIndex : PRICE_PANE_INDEX;
                if (paneIndex === null) return [];
                const from = { time: s.from.time, value: s.from.price };
                const to = { time: s.to.time, value: s.to.price };
                const path =
                    timelineIndex === null
                        ? null
                        : regularSessionPath(
                              from,
                              to,
                              timelineIndex.times,
                              timelineIndex.indexOf
                          );
                return [
                    {
                        itemKey: key,
                        paneIndex,
                        points: [from, to],
                        ...(path === null ? {} : { path }),
                        color: opts.colorFor(overlay, s.role),
                        dashed: s.style === 'dashed',
                        opacity,
                        lineWidthMult,
                        title: '',
                        labelPriority: LABEL_PRIORITY.untitled,
                        markers: [],
                        extendRight: false,
                    },
                ];
            }
        );
        const levelSpecs = overlay.levels.flatMap((l): OverlayLineSpec[] => {
            if (l.fromTime >= opts.lastBarTime) return [];
            const reached = opts.isReachedLevel?.(l, overlay) ?? false;
            const reference = opts.isReferenceLevel?.(l, overlay) ?? false;
            const faded = reached || reference;
            return [
                {
                    itemKey: key,
                    paneIndex: PRICE_PANE_INDEX,
                    points: [
                        { time: l.fromTime, value: l.price },
                        { time: opts.lastBarTime, value: l.price },
                    ],
                    color: opts.colorFor(overlay, 'level'),
                    dashed: true,
                    opacity: faded ? opacity * REACHED_LEVEL_OPACITY : opacity,
                    lineWidthMult,
                    title: opts.levelLabelFor
                        ? opts.levelLabelFor(
                              l.label,
                              overlay,
                              reached,
                              reference
                          )
                        : l.label,
                    labelPriority: levelLabelPriority(
                        l.label,
                        highlighted,
                        faded
                    ),
                    markers: [],
                    extendRight: opts.extendLevelsRight,
                },
            ];
        });
        const specs = [...segmentSpecs, ...levelSpecs];
        // 라벨은 가격 좌표라 가격 패인 스펙에만 붙인다 — core의 segments 순서에
        // 기대지 않는다(다이버전스는 price·rsi 선분이 한 오버레이에 섞인다).
        // 시각 정렬은 여기서 하지 않는다 — `useChartOverlays`가 라벨 전용 시리즈에
        // 데이터를 얹기 전에(엄격 오름차순 요구) 단 한 번 정렬 + 중복 제거한다.
        const labelHost = specs.findIndex(
            s => s.paneIndex === PRICE_PANE_INDEX
        );
        if (labelHost === -1 || overlay.labels.length === 0) return specs;
        const markers = overlay.labels.map(toMarker);
        return specs.map((s, i) => (i === labelHost ? { ...s, markers } : s));
    });
}

/** kind별 기본 색 + role별(support/resistance) 세분화, 패턴은 스킬 색 우선. */
export function overlayColorFor(
    overlay: ChartOverlay,
    role: string,
    patternColors: Readonly<Record<string, string>>,
    fallback: OverlayColorTable
): string {
    if (overlay.kind === 'pattern') {
        return patternColors[overlay.sourceRef] ?? fallback.pattern();
    }
    if (overlay.kind === 'trendline') {
        return role === 'resistance'
            ? fallback.resistance()
            : fallback.support();
    }
    return fallback[overlay.kind]();
}
