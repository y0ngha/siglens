import type { IChartApi } from 'lightweight-charts';
import {
    fitInitialView,
    isDrawingInView,
    READABLE_BAR_SPACING_PX,
} from '@/widgets/chart/utils/initialView';

const DAY = 86_400;
const SCALE_WIDTH = 60;
const BAR_COUNT = 500;
/** 가격축 60px을 빼면 봉이 놓일 폭은 330px, 읽히는 간격으로 66봉이다. */
const INPUT = {
    view: 'recent' as const,
    barCount: BAR_COUNT,
    containerWidth: 390,
    drawnStarts: new Map<string, number>(),
};
const PANE_WIDTH = INPUT.containerWidth - SCALE_WIDTH;

/** 작도 항목마다 시작하는 봉의 순번을 준다. */
const drawnAt = (...bars: number[]) =>
    new Map(bars.map((bar, i) => [`d${i}`, bar * DAY]));

/** 봉 시각이 하루 간격인 시간축. 순번이 곧 날짜다. `futureSlots`는 마지막 봉보다 앞서 그린 구름 자리다. */
function setup({
    barCount = BAR_COUNT,
    futureSlots = 0,
    rightOffsetPixels = 0,
    visible = null as { from: number; to: number } | null,
} = {}) {
    const last = barCount + futureSlots - 1;
    const timeScale = {
        fitContent: vi.fn(),
        applyOptions: vi.fn(),
        resetTimeScale: vi.fn(),
        options: () => ({ rightOffsetPixels }),
        timeToIndex: (time: number) =>
            last < 0 ? null : Math.min(time / DAY, last),
        getVisibleLogicalRange: () => visible,
    };
    const chart = {
        timeScale: () => timeScale,
        priceScale: () => ({ width: () => SCALE_WIDTH }),
    } as unknown as IChartApi;
    const fit = (input: Partial<Parameters<typeof fitInitialView>[1]> = {}) =>
        fitInitialView(chart, { ...INPUT, barCount, ...input });
    /** 마지막으로 정한 봉 간격. 전체를 채웠으면 `null`이다. */
    const spacing = (): number | null =>
        timeScale.applyOptions.mock.lastCall?.[0].barSpacing ?? null;
    return { chart, timeScale, fit, spacing };
}

describe('fitInitialView', () => {
    it('봉이 화면보다 많으면 읽히는 간격으로 최근 봉에 맞춘다', () => {
        const { timeScale, fit, spacing } = setup();
        fit();
        expect(spacing()).toBe(READABLE_BAR_SPACING_PX);
        expect(timeScale.resetTimeScale).toHaveBeenCalledTimes(1);
        expect(timeScale.fitContent).not.toHaveBeenCalled();
    });

    it.each([
        ['받은 봉 전부를 보이는 차트', {}, { view: 'all' as const }],
        ['봉이 적어 전체를 채워도 읽힌다', { barCount: 60 }, {}],
        ['컨테이너 크기를 아직 모른다', {}, { containerWidth: 0 }],
        ['봉이 없다', { barCount: 0 }, {}],
        [
            '작도가 맨 앞 봉에서 시작한다',
            {},
            { drawnStarts: new Map([['d0', 0]]) },
        ],
    ])('%s: 전체를 채운다', (_, options, input) => {
        const { timeScale, fit, spacing } = setup(options);
        fit(input);
        expect(timeScale.fitContent).toHaveBeenCalledTimes(1);
        expect(spacing()).toBeNull();
    });

    it('가격축과 선 이름 자리를 뺀 폭으로 봉이 다 들어가는지 본다', () => {
        // 65봉은 가격축만 빼면(330px) 다 읽히지만 선 이름 자리(100px)까지 빼면 읽히지 않는다.
        const plain = setup({ barCount: 65 });
        plain.fit();
        expect(plain.spacing()).toBeNull();
        const labelled = setup({ barCount: 65, rightOffsetPixels: 100 });
        labelled.fit();
        expect(labelled.spacing()).toBe(READABLE_BAR_SPACING_PX);
    });

    it('켜진 작도 가운데 가장 이른 시작점까지 들어오게 좁힌다', () => {
        const { fit, spacing } = setup();
        fit({ drawnStarts: drawnAt(480, 350) });
        const shown = PANE_WIDTH / (spacing() ?? 0);
        // 시작점부터 마지막 봉까지 150봉이 모두 보이되, 필요 이상으로 줄이지 않는다.
        expect(shown).toBeGreaterThanOrEqual(150);
        expect(shown).toBeLessThan(160);
    });

    it('작도가 최근 봉 안에 있으면 간격을 바꾸지 않는다', () => {
        const { fit, spacing } = setup();
        fit({ drawnStarts: drawnAt(490) });
        expect(spacing()).toBe(READABLE_BAR_SPACING_PX);
    });

    it('마지막 봉보다 앞서 그린 구름은 봉이 놓일 자리를 빼앗지 않는다', () => {
        const { fit, spacing } = setup({ futureSlots: 26 });
        fit();
        // 구름 26자리를 더한 만큼 좁혀, 보이는 봉은 구름이 없을 때와 같은 66개다.
        const shown = PANE_WIDTH / (spacing() ?? 0);
        expect(shown - 26).toBeCloseTo(PANE_WIDTH / READABLE_BAR_SPACING_PX);
        // 작도의 시작점도 구름까지 센 자리로 맞춘다.
        fit({ drawnStarts: drawnAt(350) });
        expect(PANE_WIDTH / (spacing() ?? 0)).toBeGreaterThanOrEqual(150 + 26);
    });
});

describe('isDrawingInView', () => {
    /** 마지막 66봉이 5px 간격으로 보이는 화면. */
    const RECENT = { from: 433.5, to: 499.5 };
    const inView = (
        bars: number[],
        options: Parameters<typeof setup>[0] = {}
    ) =>
        isDrawingInView(setup({ visible: RECENT, ...options }).chart, {
            ...INPUT,
            drawnStarts: drawnAt(...bars),
        });

    it('시작점부터 마지막 봉까지 들어오면 참, 하나라도 왼쪽 밖에서 시작하면 거짓이다', () => {
        expect(inView([440])).toBe(true);
        expect(inView([440, 400])).toBe(false);
    });

    it('방금 넓힌 오른쪽 여백만큼 밀려날 봉은 보이지 않는 것으로 친다', () => {
        expect(inView([440], { rightOffsetPixels: 100 })).toBe(false);
        expect(inView([470], { rightOffsetPixels: 100 })).toBe(true);
    });

    it('지난 봉을 보느라 마지막 봉이 화면 밖이면 거짓이다', () => {
        expect(inView([440], { visible: { from: 400, to: 466 } })).toBe(false);
    });

    it('오른쪽 빈 곳으로 밀어 시작점이 왼쪽 밖으로 나갔으면 거짓이다', () => {
        expect(inView([450], { visible: { from: 473, to: 539 } })).toBe(false);
    });

    it('켜진 작도가 없거나 아직 그려지지 않았으면 맞출 것이 없다', () => {
        expect(inView([])).toBe(true);
        expect(inView([400], { visible: null })).toBe(true);
    });
});
