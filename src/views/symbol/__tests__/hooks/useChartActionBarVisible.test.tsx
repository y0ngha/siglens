import { act, renderHook } from '@testing-library/react';
import { defined } from '@/shared/test-utils/defined';
import { useChartActionBarVisible } from '@/views/symbol/hooks/useChartActionBarVisible';

let notify: ((isIntersecting: boolean) => void) | undefined;
let options: IntersectionObserverInit | undefined;
const disconnect = vi.fn();

describe('useChartActionBarVisible', () => {
    beforeEach(() => {
        notify = undefined;
        options = undefined;
        disconnect.mockClear();
        vi.stubGlobal(
            'IntersectionObserver',
            class {
                constructor(
                    callback: IntersectionObserverCallback,
                    init?: IntersectionObserverInit
                ) {
                    options = init;
                    notify = isIntersecting =>
                        callback([{ isIntersecting } as never], this as never);
                }
                observe(): void {}
                disconnect = disconnect;
            }
        );
        const target = document.createElement('div');
        target.id = 'target';
        document.body.append(target);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        document.body.replaceChildren();
    });

    it('is hidden before the observer reports', () => {
        const { result } = renderHook(() => useChartActionBarVisible('target'));

        expect(result.current).toBe(false);
    });

    it('shows while the target is below the screen and hides once it is reached', () => {
        const { result } = renderHook(() => useChartActionBarVisible('target'));
        const emit = defined(notify);

        act(() => emit(false));
        expect(result.current).toBe(true);

        act(() => emit(true));
        expect(result.current).toBe(false);
    });

    it('extends the root upwards so a passed target still counts', () => {
        renderHook(() => useChartActionBarVisible('target'));

        expect(options?.rootMargin).toBe('1000000px 0px 0px 0px');
    });

    it('disconnects on unmount', () => {
        const { unmount } = renderHook(() =>
            useChartActionBarVisible('target')
        );

        unmount();

        expect(disconnect).toHaveBeenCalledOnce();
    });
});
