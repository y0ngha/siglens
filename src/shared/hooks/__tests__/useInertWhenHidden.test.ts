// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    CHROME_SLIDE_MS,
    useInertWhenHidden,
} from '@/shared/hooks/useInertWhenHidden';

describe('useInertWhenHidden', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('is not inert while the chrome is shown', () => {
        const { result } = renderHook(() => useInertWhenHidden(false));
        act(() => {
            vi.advanceTimersByTime(CHROME_SLIDE_MS * 2);
        });
        expect(result.current).toBe(false);
    });

    /** `inert` swallows a tap on a header that is still sliding out (still on screen). */
    it('stays tappable until the slide-out has finished', () => {
        const { result, rerender } = renderHook(
            ({ hidden }) => useInertWhenHidden(hidden),
            { initialProps: { hidden: false } }
        );
        rerender({ hidden: true });
        expect(result.current).toBe(false);

        act(() => {
            vi.advanceTimersByTime(CHROME_SLIDE_MS - 1);
        });
        expect(result.current).toBe(false);

        act(() => {
            vi.advanceTimersByTime(1);
        });
        expect(result.current).toBe(true);
    });

    it('drops inert in the same render the chrome comes back', () => {
        const { result, rerender } = renderHook(
            ({ hidden }) => useInertWhenHidden(hidden),
            { initialProps: { hidden: true } }
        );
        act(() => {
            vi.advanceTimersByTime(CHROME_SLIDE_MS);
        });
        expect(result.current).toBe(true);

        rerender({ hidden: false });

        expect(result.current).toBe(false);
    });

    it('a hide that is undone mid-slide never turns inert', () => {
        const { result, rerender } = renderHook(
            ({ hidden }) => useInertWhenHidden(hidden),
            { initialProps: { hidden: true } }
        );
        act(() => {
            vi.advanceTimersByTime(CHROME_SLIDE_MS / 2);
        });
        rerender({ hidden: false });
        act(() => {
            vi.advanceTimersByTime(CHROME_SLIDE_MS);
        });
        expect(result.current).toBe(false);
    });

    it('a second hide waits for its own slide, not the earlier one', () => {
        const { result, rerender } = renderHook(
            ({ hidden }) => useInertWhenHidden(hidden),
            { initialProps: { hidden: true } }
        );
        act(() => {
            vi.advanceTimersByTime(CHROME_SLIDE_MS);
        });
        rerender({ hidden: false });
        rerender({ hidden: true });

        expect(result.current).toBe(false);
    });
});
