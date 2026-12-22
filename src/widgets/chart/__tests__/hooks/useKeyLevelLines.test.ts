// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { IntlTestProvider } from '@/shared/test-utils/intlRenderWrapper';
import { koMessage } from '@/shared/test-utils/koMessage';
import { useKeyLevelLines } from '../../hooks/useKeyLevelLines';

vi.mock('lightweight-charts', () => ({ LineStyle: { Solid: 0 } }));

type Params = Parameters<typeof useKeyLevelLines>[0];

function setup(keyLevels: Params['keyLevels']) {
    const createPriceLine = vi.fn((options: { price: number }) => options);
    const removePriceLine = vi.fn();
    const applyOptions = vi.fn();
    const seriesRef = {
        current: { createPriceLine, removePriceLine, applyOptions },
    } as unknown as Params['seriesRef'];
    const view = renderHook(
        (props: Params['keyLevels']) =>
            useKeyLevelLines({ seriesRef, keyLevels: props }),
        { wrapper: IntlTestProvider, initialProps: keyLevels }
    );
    return {
        createPriceLine,
        removePriceLine,
        applyOptions,
        seriesRef,
        ...view,
    };
}

describe('useKeyLevelLines', () => {
    it('저항선, 지지선, 흐름이 깨지는 가격을 이름과 함께 긋는다', () => {
        const { createPriceLine } = setup({
            resistance: 120,
            support: 100,
            invalidation: 95,
        });
        expect(createPriceLine.mock.calls.map(([line]) => line)).toEqual(
            (
                [
                    ['resistance', 120],
                    ['support', 100],
                    ['invalidation', 95],
                ] as const
            ).map(([key, price]) =>
                expect.objectContaining({
                    price,
                    title: koMessage(`widgets.chart.keyLevelLines.${key}`),
                })
            )
        );
    });

    it('없는 값은 긋지 않는다', () => {
        const { createPriceLine } = setup({
            resistance: null,
            support: 100,
            invalidation: null,
        });
        expect(createPriceLine).toHaveBeenCalledTimes(1);
    });

    it('그은 선의 이름만 돌려준다(오른쪽 여백을 재는 데 쓴다)', () => {
        const { result } = setup({
            resistance: 120,
            support: null,
            invalidation: 95,
        });
        expect(result.current).toEqual([
            koMessage('widgets.chart.keyLevelLines.resistance'),
            koMessage('widgets.chart.keyLevelLines.invalidation'),
        ]);
    });

    it('값이 바뀌면 앞서 그은 선을 지운다', () => {
        const { removePriceLine, rerender } = setup({
            resistance: 120,
            support: null,
            invalidation: null,
        });
        rerender({ resistance: null, support: null, invalidation: null });
        expect(removePriceLine).toHaveBeenCalledTimes(1);
    });

    it('가격 눈금을 가까운 선까지 넓힌다', () => {
        const { applyOptions } = setup({
            resistance: 120,
            support: null,
            invalidation: null,
        });
        const options = applyOptions.mock.lastCall?.[0] as {
            autoscaleInfoProvider: (original: () => unknown) => unknown;
        };
        expect(
            options.autoscaleInfoProvider(() => ({
                priceRange: { minValue: 90, maxValue: 115 },
            }))
        ).toEqual({ priceRange: { minValue: 90, maxValue: 120 } });
    });

    it('차트가 먼저 사라졌으면 지운 시리즈를 건드리지 않는다', () => {
        const { removePriceLine, seriesRef, unmount } = setup({
            resistance: 120,
            support: null,
            invalidation: null,
        });
        seriesRef.current = null;
        unmount();
        expect(removePriceLine).not.toHaveBeenCalled();
    });
});
