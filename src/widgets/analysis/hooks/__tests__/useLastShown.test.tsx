import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useLastShown } from '../useLastShown';

describe('useLastShown', () => {
    it('첫 결과 전에는 initial을, 결과가 오면 그 값을 돌려준다', () => {
        const { result, rerender } = renderHook(
            ({ showsNow }: { showsNow: boolean | null }) =>
                useLastShown(showsNow, false),
            { initialProps: { showsNow: null } as { showsNow: boolean | null } }
        );
        expect(result.current).toBe(false);
        rerender({ showsNow: true });
        expect(result.current).toBe(true);
    });

    it('pending → ready → pending이면 마지막 결과를 유지한다', () => {
        const { result, rerender } = renderHook(
            ({ showsNow }: { showsNow: boolean | null }) =>
                useLastShown(showsNow, false),
            { initialProps: { showsNow: null } as { showsNow: boolean | null } }
        );
        rerender({ showsNow: true });
        rerender({ showsNow: null });
        expect(result.current).toBe(true);
        rerender({ showsNow: false });
        rerender({ showsNow: null });
        expect(result.current).toBe(false);
    });

    it('initial이 null이면 결과를 본 적이 없는 동안 null이다', () => {
        const { result, rerender } = renderHook(
            ({ showsNow }: { showsNow: boolean | null }) =>
                useLastShown(showsNow, null),
            { initialProps: { showsNow: null } as { showsNow: boolean | null } }
        );
        expect(result.current).toBeNull();
        rerender({ showsNow: false });
        rerender({ showsNow: null });
        expect(result.current).toBe(false);
    });

    it('첫 렌더에 결과가 있으면 추가 렌더 없이 그 값이다', () => {
        let renders = 0;
        const { result } = renderHook(() => {
            renders += 1;
            return useLastShown(true, false);
        });
        expect(result.current).toBe(true);
        expect(renders).toBe(1);
    });
});
