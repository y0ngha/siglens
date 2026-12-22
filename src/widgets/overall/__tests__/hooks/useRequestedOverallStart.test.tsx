import { renderHook } from '@testing-library/react';
import { useRequestedOverallStart } from '@/widgets/overall/hooks/useRequestedOverallStart';
import {
    clearOverallAnalysisRequest,
    hasOverallAnalysisRequest,
    requestOverallAnalysis,
} from '@/widgets/overall/utils/overallAnalysisRequest';

type Options = Parameters<typeof useRequestedOverallStart>[0];

function setup(initial: Partial<Options> = {}) {
    const trigger = vi.fn();
    const base: Options = {
        symbol: 'AAPL',
        status: 'idle',
        canStart: true,
        trigger,
        ...initial,
    };
    const hook = renderHook(
        (options: Options) => useRequestedOverallStart(options),
        { initialProps: base }
    );
    return { ...hook, trigger, base };
}

describe('useRequestedOverallStart', () => {
    beforeEach(() => {
        clearOverallAnalysisRequest();
    });

    it('앞 화면에서 청하지 않았으면 시작하지 않는다', () => {
        const { result, trigger } = setup();
        expect(result.current).toBe(false);
        expect(trigger).not.toHaveBeenCalled();
    });

    it('청하고 왔고 시작할 수 있으면 한 번 시작하고 요청을 지운다', () => {
        requestOverallAnalysis('AAPL');
        const { rerender, trigger, base } = setup();
        rerender(base);
        expect(trigger).toHaveBeenCalledTimes(1);
        expect(hasOverallAnalysisRequest('AAPL')).toBe(false);
    });

    it('아직 시작할 수 없으면 참을 돌려주며 기다렸다가, 준비되면 시작한다', () => {
        requestOverallAnalysis('AAPL');
        const { result, rerender, trigger, base } = setup({ canStart: false });
        expect(result.current).toBe(true);
        expect(trigger).not.toHaveBeenCalled();

        rerender({ ...base, canStart: true });
        expect(trigger).toHaveBeenCalledTimes(1);
    });

    it('저장된 분석을 찾는 동안에는 요청을 그대로 둔다', () => {
        requestOverallAnalysis('AAPL');
        const { trigger } = setup({ status: 'checking' });
        expect(trigger).not.toHaveBeenCalled();
        expect(hasOverallAnalysisRequest('AAPL')).toBe(true);
    });

    it('저장된 분석이 이미 있으면 시작하지 않고 요청을 지운다', () => {
        requestOverallAnalysis('AAPL');
        const { trigger } = setup({ status: 'done' });
        expect(trigger).not.toHaveBeenCalled();
        expect(hasOverallAnalysisRequest('AAPL')).toBe(false);
    });
});
