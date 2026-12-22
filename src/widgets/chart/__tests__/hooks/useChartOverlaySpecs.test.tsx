import { renderHook } from '@testing-library/react';
import type { Bar, ChartOverlay } from '@y0ngha/siglens-core';
import { useChartOverlaySpecs } from '../../hooks/useChartOverlaySpecs';

const BARS = [1, 2, 3, 4, 5].map((time): Bar => ({
    time,
    open: 100,
    high: 101,
    low: 99,
    close: 100,
    volume: 1,
}));

const seg = (from: number, to: number): ChartOverlay['segments'][number] => ({
    from: { time: from, price: 100 },
    to: { time: to, price: 101 },
    role: 'pattern',
    style: 'solid',
    pane: 'price',
});

const overlay = (sourceRef: string): ChartOverlay => ({
    id: `pattern:${sourceRef}`,
    kind: 'pattern',
    skill: 'double_top',
    sourceRef,
    variant: 'primary',
    segments: [seg(1, 3)],
    levels: [
        { price: 130, fromTime: 1, label: 'target' },
        { price: 90, fromTime: 1, label: 'invalidation' },
    ],
    labels: [],
});

function renderSpecs(
    referenceOnlyKeys: ReadonlySet<string>,
    hiddenOverlayKeys: ReadonlySet<string> = new Set(),
    chartOverlays: ChartOverlay[] = [overlay('a'), overlay('b')]
) {
    const { result } = renderHook(() =>
        useChartOverlaySpecs({
            chartOverlays,
            overlayColors: {},
            overlayItems: [
                { key: 'a', kind: 'pattern', label: '이중천장' },
                { key: 'b', kind: 'pattern', label: '이중바닥' },
            ],
            hiddenOverlayKeys,
            highlightedOverlayKey: null,
            bars: BARS,
            rsiPaneIndex: null,
            extendLevelsRight: false,
            referenceOnlyKeys,
        })
    );
    return result.current;
}

const specsFor = (referenceOnlyKeys: ReadonlySet<string>) =>
    renderSpecs(referenceOnlyKeys).specs;

const levelOf = (
    specs: ReturnType<typeof specsFor>,
    title: string
): ReturnType<typeof specsFor>[number] | undefined =>
    specs.find(spec => spec.title === title);

describe('useChartOverlaySpecs reference-only targets', () => {
    it('draws only the target of a reference-only card faded and as a reference target', () => {
        const specs = specsFor(new Set(['a']));
        expect(levelOf(specs, '이중천장 참고 목표')?.opacity).toBe(0.5);
        expect(levelOf(specs, '이중천장 목표')).toBeUndefined();
        // The other card still draws a normal target, and invalidation lines are untouched.
        expect(levelOf(specs, '이중바닥 목표')?.opacity).toBe(1);
        expect(levelOf(specs, '이중천장 무효화')?.opacity).toBe(1);
    });

    it('draws every target as a plain target when no card is reference-only', () => {
        const specs = specsFor(new Set());
        expect(levelOf(specs, '이중천장 목표')?.opacity).toBe(1);
        expect(levelOf(specs, '이중바닥 목표')?.opacity).toBe(1);
        expect(specs.some(spec => spec.title.includes('참고 목표'))).toBe(
            false
        );
    });
});

describe('useChartOverlaySpecs regular-session path', () => {
    it('expands a sloped segment over the analysed bars so it follows core between its ends', () => {
        const segment = specsFor(new Set()).find(spec => spec.title === '');
        expect(segment?.path).toEqual([
            { time: 1, value: 100 },
            { time: 2, value: 100.5 },
            { time: 3, value: 101 },
        ]);
    });
});

describe('useChartOverlaySpecs drawnStarts', () => {
    const late: ChartOverlay = {
        ...overlay('b'),
        segments: [seg(3, 5)],
        levels: [],
    };
    const startsOf = (hidden: string[], drawings?: ChartOverlay[]) => [
        ...renderSpecs(new Set(), new Set(hidden), drawings).drawnStarts,
    ];

    it('has the start of every drawing that is on', () => {
        const drawings = [overlay('a'), late];
        expect(startsOf([], drawings)).toEqual([
            ['a', 1],
            ['b', 3],
        ]);
        expect(startsOf(['a'], drawings)).toEqual([['b', 3]]);
    });

    it('takes the earliest start of drawings that share one item', () => {
        const shared = { ...late, id: 'alternate', sourceRef: 'a' };
        expect(startsOf([], [shared, overlay('a')])).toEqual([['a', 1]]);
    });

    it('is empty while every drawing is off', () => {
        expect(startsOf(['a', 'b'])).toEqual([]);
    });
});
