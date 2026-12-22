// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { useViewRefit } from '../../hooks/useViewRefit';

type Params = Parameters<typeof useViewRefit>[0];

const DAY = 86_400;
const NONE: Params['drawnStarts'] = new Map();
/** 이름과 시작 봉의 순번으로 켜진 작도를 만든다. */
const drawings = (bars: Record<string, number>): Params['drawnStarts'] =>
    new Map(Object.entries(bars).map(([key, bar]) => [key, bar * DAY]));

/** 봉 500개 가운데 마지막 66개가 5px 간격으로 보이는 차트. 맞춤 횟수를 센다. */
function setup(initial: Partial<Params> = {}) {
    const timeScale = {
        applyOptions: vi.fn(),
        resetTimeScale: vi.fn(),
        fitContent: vi.fn(),
        options: () => ({}),
        timeToIndex: (time: number) => Math.min(time / DAY, 499),
        getVisibleLogicalRange: () => ({ from: 433.5, to: 499.5 }),
    };
    const onViewAdjustmentReset = vi.fn();
    let params = {
        chartRef: {
            current: {
                timeScale: () => timeScale,
                priceScale: () => ({ width: () => 60 }),
            },
        },
        initialView: 'recent',
        barCount: 500,
        containerWidth: 390,
        drawnStarts: NONE,
        rightGutter: 0,
        hasFutureCloud: false,
        isViewAdjusted: () => false,
        onViewAdjustmentReset,
        ...initial,
    } as unknown as Params;
    const { rerender } = renderHook((props: Params) => useViewRefit(props), {
        initialProps: params,
    });
    const fits = (): number =>
        timeScale.resetTimeScale.mock.calls.length +
        timeScale.fitContent.mock.calls.length;
    /** 값을 바꾸고 그 때문에 새로 맞췄는지 돌려준다. */
    const change = (next: Partial<Params>): boolean => {
        const before = fits();
        params = { ...params, ...next };
        rerender(params);
        return fits() > before;
    };
    return { timeScale, onViewAdjustmentReset, change };
}

describe('useViewRefit', () => {
    it.each([
        ['선 이름 자리가 생기면', { rightGutter: 110 }],
        ['폭이 바뀌면', { containerWidth: 700 }],
        ['작도를 켜면', { drawnStarts: drawings({ a: 300 }) }],
        ['구름을 켜면', { hasFutureCloud: true }],
    ])(
        '사용자가 움직이기 전에는 %s 다시 맞추고 조정 기록을 지운다',
        (_, next) => {
            const { change, onViewAdjustmentReset } = setup();
            onViewAdjustmentReset.mockClear();
            expect(change(next)).toBe(true);
            expect(onViewAdjustmentReset).toHaveBeenCalledTimes(1);
        }
    );

    it('작도를 끄면 켜기 전 화면으로 돌아간다', () => {
        const { timeScale, change } = setup();
        const spacing = (): number =>
            timeScale.applyOptions.mock.lastCall?.[0].barSpacing;
        change({ drawnStarts: drawings({ a: 300 }) });
        const widened = spacing();
        change({ drawnStarts: NONE });
        expect(spacing()).toBeGreaterThan(widened);
    });

    it('폭을 재기 전에는 useCandlestickData가 맞춘 것을 덮지 않는다', () => {
        const { change } = setup({ containerWidth: 0 });
        expect(change({ rightGutter: 110 })).toBe(false);
        expect(change({ containerWidth: 390 })).toBe(true);
    });

    describe('사용자가 밀거나 확대한 뒤', () => {
        const moved = { isViewAdjusted: () => true };

        it('이름 자리, 구름, 폭이 바뀌어도 보던 자리를 지킨다', () => {
            const { change } = setup(moved);
            expect(change({ rightGutter: 110 })).toBe(false);
            expect(change({ hasFutureCloud: true })).toBe(false);
            expect(change({ containerWidth: 700 })).toBe(false);
        });

        it('새로 켠 작도가 다 보이지 않을 때만 맞춘다', () => {
            const { change } = setup(moved);
            expect(change({ drawnStarts: drawings({ a: 450 }) })).toBe(false);
            const both = drawings({ a: 450, b: 300 });
            expect(change({ drawnStarts: both })).toBe(true);
            expect(change({ drawnStarts: drawings({ a: 450 }) })).toBe(false);
            expect(change({ drawnStarts: NONE })).toBe(false);
        });

        it('먼저 시작한 작도가 켜져 있어도, 나중에 켠 작도가 안 보이면 맞춘다', () => {
            const { change } = setup({
                ...moved,
                drawnStarts: drawings({ a: 100 }),
            });
            const both = drawings({ a: 100, b: 300 });
            expect(change({ drawnStarts: both })).toBe(true);
        });
    });

    // 답변 속 차트는 조정 기록이 없다. 처음 잰 폭에는 맞춰 왼쪽 봉이 이름 자리에 밀려 잘리지 않게 하고, 그 뒤로는 확대해 둔 것을 지킨다.
    it('조정 기록이 없는 차트는 폭을 처음 쟀을 때와 켠 작도가 안 보일 때만 맞춘다', () => {
        const { timeScale, change } = setup({
            initialView: 'all',
            isViewAdjusted: undefined,
            containerWidth: 0,
        });
        change({ containerWidth: 390, rightGutter: 110 });
        expect(timeScale.fitContent).toHaveBeenCalledTimes(1);
        expect(change({ rightGutter: 80 })).toBe(false);
        expect(change({ drawnStarts: drawings({ a: 300 }) })).toBe(true);
    });

    it('차트가 없으면 아무것도 하지 않는다', () => {
        const { change } = setup({ chartRef: { current: null } });
        expect(change({ rightGutter: 110 })).toBe(false);
    });
});
