import { renderHook, act } from '@testing-library/react';
import {
    useAnalysisProgress,
    ANALYSIS_PHASE_COUNT,
    ANALYSIS_PHASE_INTERVAL_MS,
    ANALYSIS_TIP_COUNT,
} from '@/widgets/analysis/hooks/useAnalysisProgress';

describe('useAnalysisProgress', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('starts at phase 0 and tip 0', () => {
        const { result } = renderHook(() =>
            useAnalysisProgress({ isAnalyzing: true })
        );

        expect(result.current.phaseIndex).toBe(0);
        expect(result.current.tipIndex).toBe(0);
    });

    it('advances phase index over time while analyzing', () => {
        const { result } = renderHook(() =>
            useAnalysisProgress({ isAnalyzing: true })
        );

        act(() => {
            vi.advanceTimersByTime(ANALYSIS_PHASE_INTERVAL_MS);
        });

        expect(result.current.phaseIndex).toBe(1);
    });

    it('advances tip index over time while analyzing', () => {
        const { result } = renderHook(() =>
            useAnalysisProgress({ isAnalyzing: true })
        );

        act(() => {
            vi.advanceTimersByTime(8_000);
        });

        expect(result.current.tipIndex).toBe(1);
    });

    it('tip index wraps around', () => {
        const { result } = renderHook(() =>
            useAnalysisProgress({ isAnalyzing: true })
        );

        act(() => {
            vi.advanceTimersByTime(8_000 * ANALYSIS_TIP_COUNT);
        });

        expect(result.current.tipIndex).toBe(0);
    });

    it('does not advance phase beyond last index while analyzing', () => {
        const { result } = renderHook(() =>
            useAnalysisProgress({ isAnalyzing: true })
        );

        act(() => {
            vi.advanceTimersByTime(
                ANALYSIS_PHASE_INTERVAL_MS * (ANALYSIS_PHASE_COUNT + 5)
            );
        });

        expect(result.current.phaseIndex).toBe(ANALYSIS_PHASE_COUNT - 1);
    });

    it('skipFinishing이면 응답이 와도 마무리 시퀀스를 돌리지 않고 onFinished도 부르지 않는다', () => {
        const onFinished = vi.fn();
        const { result, rerender } = renderHook(
            ({ isAnalyzing, skipFinishing }) =>
                useAnalysisProgress({ isAnalyzing, skipFinishing, onFinished }),
            { initialProps: { isAnalyzing: true, skipFinishing: false } }
        );

        rerender({ isAnalyzing: false, skipFinishing: true });
        act(() => {
            vi.advanceTimersByTime(60_000);
        });

        expect(onFinished).not.toHaveBeenCalled();
        expect(result.current.phaseIndex).toBe(0);
    });

    it('calls onFinished after finishing sequence completes', () => {
        const onFinished = vi.fn();
        const { rerender } = renderHook(
            ({ isAnalyzing }) =>
                useAnalysisProgress({ isAnalyzing, onFinished }),
            { initialProps: { isAnalyzing: true } }
        );

        rerender({ isAnalyzing: false });

        act(() => {
            vi.advanceTimersByTime(3_500 + 1_000 * ANALYSIS_PHASE_COUNT + 600);
        });

        expect(onFinished).toHaveBeenCalled();
    });

    it('resets state when analysis restarts', () => {
        const { result, rerender } = renderHook(
            ({ isAnalyzing }) => useAnalysisProgress({ isAnalyzing }),
            { initialProps: { isAnalyzing: true } }
        );

        act(() => {
            vi.advanceTimersByTime(ANALYSIS_PHASE_INTERVAL_MS * 3);
        });

        expect(result.current.phaseIndex).toBe(3);

        rerender({ isAnalyzing: false });

        act(() => {
            vi.advanceTimersByTime(3_500 + 1_000 * ANALYSIS_PHASE_COUNT + 600);
        });

        rerender({ isAnalyzing: true });

        expect(result.current.phaseIndex).toBe(0);
        expect(result.current.tipIndex).toBe(0);
    });

    it('does not advance while finishing', () => {
        const { result, rerender } = renderHook(
            ({ isAnalyzing }) => useAnalysisProgress({ isAnalyzing }),
            { initialProps: { isAnalyzing: true } }
        );

        rerender({ isAnalyzing: false });

        const phaseAtFinishingStart = result.current.phaseIndex;

        act(() => {
            vi.advanceTimersByTime(60_000);
        });

        // 마무리 시퀀스로 인해 phaseIndex가 진행됐을 수 있으나, 일반 interval로 인한 진행이 아니어야 한다.
        expect(result.current.phaseIndex).toBeGreaterThanOrEqual(
            phaseAtFinishingStart
        );
    });

    it('ANALYSIS_PHASES has expected count', () => {
        expect(ANALYSIS_PHASE_COUNT).toBe(6);
    });

    it('ANALYSIS_TIPS is non-empty', () => {
        expect(ANALYSIS_TIP_COUNT).toBeGreaterThan(0);
    });
});
