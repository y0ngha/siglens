import type { IChartApi } from 'lightweight-charts';
import {
    hasViewMoved,
    readViewPosition,
} from '@/widgets/chart/utils/viewMovement';

describe('readViewPosition', () => {
    const chartOf = (
        logicalToCoordinate: (logical: number) => number | null
    ): IChartApi =>
        ({
            timeScale: () => ({
                logicalToCoordinate,
                scrollPosition: () => 23,
            }),
        }) as unknown as IChartApi;

    it('이웃한 두 자리의 거리로 봉 간격을, 스크롤 위치로 오른쪽 여백을 읽는다', () => {
        expect(readViewPosition(chartOf(i => 100 + i * 5))).toEqual({
            spacing: 5,
            offset: 23,
        });
    });

    it('아직 그려지지 않은 차트는 null이다', () => {
        expect(readViewPosition(chartOf(() => null))).toBeNull();
    });
});

describe('hasViewMoved', () => {
    const HOME = { spacing: 5, offset: 23 };

    it.each([
        ['그대로', HOME],
        ['손끝이 흔들린 만큼', { spacing: 5, offset: 23.6 }],
        [
            '가격축 폭이 바뀌어 간격이 조금 달라진 것',
            { spacing: 5.1, offset: 23 },
        ],
    ])('%s: 움직이지 않았다', (_, now) => {
        expect(hasViewMoved(HOME, now)).toBe(false);
    });

    it.each([
        ['지난 봉 쪽으로 민 것', { spacing: 5, offset: -10 }],
        ['오른쪽 빈 곳으로 민 것', { spacing: 5, offset: 40 }],
        ['휠 한 칸 확대', { spacing: 5.5, offset: 23 }],
        ['휠 한 칸 축소', { spacing: 4.5, offset: 23 }],
    ])('%s: 움직였다', (_, now) => {
        expect(hasViewMoved(HOME, now)).toBe(true);
    });
});
