const { findPastAnalysis } = vi.hoisted(() => ({ findPastAnalysis: vi.fn() }));
vi.mock('@/entities/analysis/server/findPastAnalysis', () => ({
    findPastAnalysis,
}));

import {
    PAST_ANALYSIS_DELAY_MS,
    pastAnalysisWhileWaiting,
} from '../pastAnalysisWhileWaiting';

const never = new Promise<never>(() => {});
const onReady = vi.fn();
const input = {
    symbol: 'AAPL',
    locale: 'ko',
    tier: 'free',
    meter: { meter: { state: 'revealed' } },
    onReady,
} as const;

describe('pastAnalysisWhileWaiting', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.clearAllMocks();
        findPastAnalysis.mockResolvedValue({
            result: { summary: '지난' },
            lockedInfoDepth: [],
        });
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it.each([
        ['끝나면', () => Promise.resolve('cached')],
        ['거절되면', () => Promise.reject(new Error('x'))],
    ])('본 작업이 곧 %s 이력을 읽지 않는다', async (_, makeWork) => {
        const past = pastAnalysisWhileWaiting({ ...input, work: makeWork() });
        await vi.advanceTimersByTimeAsync(PAST_ANALYSIS_DELAY_MS);
        expect(await past).toBeNull();
        expect(findPastAnalysis).not.toHaveBeenCalled();
    });

    it('오래 걸리면 지난 분석을 미터 판정과 함께 돌려주고 알린다', async () => {
        const past = pastAnalysisWhileWaiting({ ...input, work: never });
        await vi.advanceTimersByTimeAsync(PAST_ANALYSIS_DELAY_MS);
        expect(await past).toEqual({
            result: { summary: '지난' },
            lockedInfoDepth: [],
            meter: { state: 'revealed' },
        });
        expect(onReady).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['없으면', () => findPastAnalysis.mockResolvedValue(null)],
        [
            '읽지 못하면',
            () => findPastAnalysis.mockRejectedValue(new Error('db')),
        ],
    ])('지난 분석을 %s null이고 알리지 않는다', async (_, arrange) => {
        arrange();
        const past = pastAnalysisWhileWaiting({ ...input, work: never });
        await vi.advanceTimersByTimeAsync(PAST_ANALYSIS_DELAY_MS);
        expect(await past).toBeNull();
        expect(onReady).not.toHaveBeenCalled();
    });
});
