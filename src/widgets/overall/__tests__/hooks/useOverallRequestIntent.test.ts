// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { useOverallRequestIntent } from '@/widgets/overall/hooks/useOverallRequestIntent';

describe('useOverallRequestIntent', () => {
    it('아무 요청도 허락하기 전에는 캐시 전용 의도다', () => {
        const { result } = renderHook(() => useOverallRequestIntent());

        expect(result.current.isGenerationAuthorized).toBe(false);
        expect(result.current.hasAuthorizedGeneration()).toBe(false);
        expect(result.current.consumeIntent()).toBe('cache');
    });

    it('허락은 다음 렌더를 기다리지 않고 hasAuthorizedGeneration에 바로 보인다', () => {
        const { result } = renderHook(() => useOverallRequestIntent());
        const controls = result.current;

        act(() => {
            controls.authorizeGeneration();
            // 같은 틱의 연타 — 렌더 전 클로저에서도 이미 참이어야 생성 요청을 두 번 보내지 않는다.
            expect(controls.hasAuthorizedGeneration()).toBe(true);
        });
    });

    it('생성을 허락하면 이후 요청은 모두 generate다', () => {
        const { result } = renderHook(() => useOverallRequestIntent());

        act(() => {
            result.current.authorizeGeneration();
        });

        expect(result.current.isGenerationAuthorized).toBe(true);
        expect(result.current.consumeIntent()).toBe('generate');
        expect(result.current.consumeIntent()).toBe('generate');
    });

    it('재분석 표시는 한 번만 쓰이고 그 뒤에는 generate로 돌아온다', () => {
        const { result } = renderHook(() => useOverallRequestIntent());

        act(() => {
            result.current.markReanalyze();
        });

        expect(result.current.consumeIntent()).toBe('reanalyze');
        expect(result.current.consumeIntent()).toBe('generate');
    });

    it('재분석 표시는 생성도 함께 허락한다', () => {
        const { result } = renderHook(() => useOverallRequestIntent());

        act(() => {
            result.current.markReanalyze();
        });

        expect(result.current.isGenerationAuthorized).toBe(true);
    });

    it('거둔 재분석 표시는 다음 요청에 쓰이지 않는다', () => {
        const { result } = renderHook(() => useOverallRequestIntent());
        act(() => {
            result.current.markReanalyze();
        });

        result.current.clearReanalyze();

        expect(result.current.consumeIntent()).toBe('generate');
    });
});
