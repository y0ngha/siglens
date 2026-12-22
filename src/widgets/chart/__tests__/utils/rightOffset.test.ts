import type { IChartApi } from 'lightweight-charts';
import { applyRightOffsetPixels } from '@/widgets/chart/utils/rightOffset';

function setup(scrollPosition: number) {
    const calls: string[] = [];
    const chart = {
        applyOptions: vi.fn(() => calls.push('options')),
        timeScale: () => ({
            scrollPosition: () => scrollPosition,
            scrollToPosition: (position: number) =>
                calls.push(`scroll ${position}`),
        }),
    };
    return { calls, chart: chart as unknown as IChartApi, raw: chart };
}

describe('applyRightOffsetPixels', () => {
    it('시간축 오른쪽 여백을 적용한다', () => {
        const { calls, chart, raw } = setup(0);
        applyRightOffsetPixels(chart, 110);
        expect(raw.applyOptions).toHaveBeenCalledWith({
            timeScale: { rightOffsetPixels: 110 },
        });
        expect(calls).toEqual(['options']);
    });

    it('지난 봉을 보는 중이면 적용한 뒤 보던 자리로 되돌린다', () => {
        const { calls, chart } = setup(-42);
        applyRightOffsetPixels(chart, 110);
        expect(calls).toEqual(['options', 'scroll -42']);
    });
});
