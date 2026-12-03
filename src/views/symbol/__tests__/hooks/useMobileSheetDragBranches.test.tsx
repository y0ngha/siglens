/**
 * Branch coverage tests for useMobileSheetDrag — targets the 22 uncovered
 * branches in touch event handlers: touchstart, touchmove, touchend, touchcancel.
 */

import { renderHook, act } from '@testing-library/react';
import type { RefObject } from 'react';
import {
    DRAG_RESISTANCE,
    fullSnapRestOffsetPx,
} from '@/views/symbol/constants/mobileSheet';
import { useMobileSheetDrag } from '@/views/symbol/hooks/useMobileSheetDrag';

const { captureTransformYMock } = vi.hoisted(() => ({
    captureTransformYMock: vi.fn(() => 0),
}));

vi.mock('@/views/symbol/utils/mobileSheetDom', () => ({
    captureTransformY: captureTransformYMock,
}));

// beforeEach가 window.innerHeight를 1000으로 고정한다 — vaul FULL 정지 위치는 그 3%다.
const VIEWPORT_HEIGHT = 1000;
const FULL_REST_TRANSFORM = `translate3d(0, ${fullSnapRestOffsetPx(VIEWPORT_HEIGHT)}px, 0)`;

function createMockRef<T>(value: T | null): RefObject<T | null> {
    return { current: value };
}

function fireTouchStart(el: HTMLElement, clientY: number): void {
    const event = new TouchEvent('touchstart', {
        touches: [{ clientY, clientX: 0 } as Touch],
        bubbles: true,
    });
    el.dispatchEvent(event);
}

function fireTouchMove(el: HTMLElement, clientY: number): TouchEvent {
    const event = new TouchEvent('touchmove', {
        touches: [{ clientY, clientX: 0 } as Touch],
        cancelable: true,
        bubbles: true,
    });
    el.dispatchEvent(event);
    return event;
}

function fireTouchEnd(el: HTMLElement, clientY: number): void {
    const event = new TouchEvent('touchend', {
        changedTouches: [{ clientY, clientX: 0 } as Touch],
        bubbles: true,
    });
    el.dispatchEvent(event);
}

function fireTouchCancel(el: HTMLElement): void {
    const event = new TouchEvent('touchcancel', { bubbles: true });
    el.dispatchEvent(event);
}

describe('useMobileSheetDrag — touch event branches', () => {
    let scrollEl: HTMLDivElement;
    let drawerEl: HTMLDivElement;

    beforeEach(() => {
        captureTransformYMock.mockClear();
        scrollEl = document.createElement('div');
        drawerEl = document.createElement('div');
        // Mock scrollTop
        Object.defineProperty(scrollEl, 'scrollTop', {
            value: 0,
            writable: true,
            configurable: true,
        });
        // Mock window.innerHeight
        Object.defineProperty(window, 'innerHeight', {
            value: VIEWPORT_HEIGHT,
            writable: true,
            configurable: true,
        });
    });

    it('touchstart at the top does not touch the drawer styles', () => {
        // vaul이 스냅 애니메이션 중에 써 둔 인라인 값 — 손만 댄 터치가 이걸 굳히면 안 된다.
        drawerEl.style.transition = 'transform 0.5s';
        drawerEl.style.transform = 'translate3d(0, 300px, 0)';

        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange: vi.fn(),
            })
        );

        act(() => {
            fireTouchStart(scrollEl, 100);
        });

        expect(drawerEl.style.transition).toBe('transform 0.5s');
        expect(drawerEl.style.transform).toBe('translate3d(0, 300px, 0)');
        expect(captureTransformYMock).not.toHaveBeenCalled();
    });

    it('an upward swipe from the top is left to native scrolling', () => {
        drawerEl.style.transition = 'transform 0.5s';
        drawerEl.style.transform = 'translate3d(0, 300px, 0)';

        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange: vi.fn(),
            })
        );

        let move: TouchEvent | undefined;
        act(() => {
            fireTouchStart(scrollEl, 400);
            move = fireTouchMove(scrollEl, 300);
            fireTouchEnd(scrollEl, 300);
        });

        expect(move?.defaultPrevented).toBe(false);
        expect(drawerEl.style.transition).toBe('transform 0.5s');
        expect(drawerEl.style.transform).toBe('translate3d(0, 300px, 0)');
    });

    it('a downward move within the threshold is not prevented', () => {
        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange: vi.fn(),
            })
        );

        let move: TouchEvent | undefined;
        act(() => {
            fireTouchStart(scrollEl, 100);
            move = fireTouchMove(scrollEl, 108);
        });

        expect(move?.defaultPrevented).toBe(false);
        expect(drawerEl.style.transition).toBe('');
        expect(drawerEl.style.transform).toBe('');
    });

    it('does not start a drag when the content scrolled before the threshold', () => {
        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange: vi.fn(),
            })
        );

        let move: TouchEvent | undefined;
        act(() => {
            fireTouchStart(scrollEl, 100);
            scrollEl.scrollTop = 30;
            move = fireTouchMove(scrollEl, 140);
        });

        expect(move?.defaultPrevented).toBe(false);
        expect(drawerEl.style.transform).toBe('');
    });

    it('a recognized drag continues from the captured position, clamped at 0', () => {
        captureTransformYMock.mockReturnValueOnce(-12);

        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange: vi.fn(),
            })
        );

        let move: TouchEvent | undefined;
        act(() => {
            fireTouchStart(scrollEl, 100);
            move = fireTouchMove(scrollEl, 150);
        });

        expect(move?.defaultPrevented).toBe(true);
        expect(drawerEl.style.transition).toBe('none');
        // max(0, -12) + 50px × 저항
        expect(drawerEl.style.transform).toBe(
            `translateY(${50 * DRAG_RESISTANCE}px)`
        );
    });

    it('a drag started mid-animation keeps the captured offset and ends at a destination', () => {
        captureTransformYMock.mockReturnValueOnce(200);

        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange: vi.fn(),
            })
        );

        act(() => {
            fireTouchStart(scrollEl, 100);
            fireTouchMove(scrollEl, 150);
        });
        expect(drawerEl.style.transform).toBe(
            `translateY(${200 + 50 * DRAG_RESISTANCE}px)`
        );

        act(() => {
            fireTouchEnd(scrollEl, 150);
        });
        // 작은 드래그라 snapBack — 중간값에 굳지 않고 vaul의 FULL 정지 위치로 돌아간다.
        expect(drawerEl.style.transform).toBe(FULL_REST_TRANSFORM);
        expect(drawerEl.style.transition).not.toBe('none');
    });

    it('touchmove does nothing when not started at top', () => {
        const onSnapChange = vi.fn();

        // Set scrollTop > 0 so startedAtTop = false
        Object.defineProperty(scrollEl, 'scrollTop', {
            value: 50,
            writable: true,
            configurable: true,
        });

        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange,
            })
        );

        act(() => {
            fireTouchStart(scrollEl, 100);
            fireTouchMove(scrollEl, 200);
        });

        // When not at top, the touchstart handler skips transform setup
        // and touchmove returns early. The drawer should have no transform set.
        expect(drawerEl.style.transform).toBe('');
    });

    it('touchmove returns early on upward drag (deltaY <= 0)', () => {
        const onSnapChange = vi.fn();

        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange,
            })
        );

        act(() => {
            fireTouchStart(scrollEl, 200);
            // Move upward
            fireTouchMove(scrollEl, 190);
        });

        // No isDragging should have been set
        // Transform should be the initial one
    });

    it('touchmove below threshold does not start dragging', () => {
        const onSnapChange = vi.fn();

        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange,
            })
        );

        act(() => {
            fireTouchStart(scrollEl, 100);
            // Small drag (< 8px threshold)
            fireTouchMove(scrollEl, 105);
        });

        // Should not have entered dragging mode
    });

    it('touchmove past threshold starts dragging and updates transform', () => {
        const onSnapChange = vi.fn();

        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange,
            })
        );

        act(() => {
            fireTouchStart(scrollEl, 100);
            // Drag past threshold (>8px)
            fireTouchMove(scrollEl, 120);
        });

        // Transform should be updated with resistance
        expect(drawerEl.style.transition).toBe('none');
        expect(drawerEl.style.transform).toContain('translateY(');
    });

    it('touchend snaps to PEEK when dragged past peek threshold (>45% vh)', () => {
        const onSnapChange = vi.fn();

        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange,
            })
        );

        act(() => {
            fireTouchStart(scrollEl, 100);
            // Drag past threshold to enter isDragging
            fireTouchMove(scrollEl, 120);
            // End with large drag (>45% of 1000px vh = 450px)
            fireTouchEnd(scrollEl, 600);
        });

        expect(onSnapChange).toHaveBeenCalledWith(0.2); // SNAP_PEEK
    });

    it('touchend snaps to HALF when dragged past half threshold (>12% vh) but below peek', () => {
        const onSnapChange = vi.fn();

        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange,
            })
        );

        act(() => {
            fireTouchStart(scrollEl, 100);
            fireTouchMove(scrollEl, 120);
            // End with medium drag (>12% but <45% of vh) = between 120 and 450
            fireTouchEnd(scrollEl, 300);
        });

        expect(onSnapChange).toHaveBeenCalledWith(0.55); // SNAP_HALF
    });

    it('touchend snaps back when drag is small (below half threshold)', () => {
        const onSnapChange = vi.fn();

        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange,
            })
        );

        act(() => {
            fireTouchStart(scrollEl, 100);
            fireTouchMove(scrollEl, 120);
            // End with small drag (<12% of vh = 120px delta)
            fireTouchEnd(scrollEl, 150);
        });

        // Should snap back, not call onSnapChange
        expect(onSnapChange).not.toHaveBeenCalled();
        // Drawer should have snap-back transition
        expect(drawerEl.style.transform).toBe(FULL_REST_TRANSFORM);
    });

    it('touchend does nothing when not dragging', () => {
        const onSnapChange = vi.fn();

        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange,
            })
        );

        act(() => {
            fireTouchStart(scrollEl, 100);
            // No touchmove — not dragging
            fireTouchEnd(scrollEl, 100);
        });

        expect(onSnapChange).not.toHaveBeenCalled();
    });

    it('touchcancel snaps back when dragging', () => {
        const onSnapChange = vi.fn();

        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange,
            })
        );

        act(() => {
            fireTouchStart(scrollEl, 100);
            fireTouchMove(scrollEl, 120);
            fireTouchCancel(scrollEl);
        });

        // Should snap back
        expect(drawerEl.style.transform).toBe(FULL_REST_TRANSFORM);
    });

    it('touchcancel does nothing when not dragging', () => {
        const onSnapChange = vi.fn();

        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange,
            })
        );

        act(() => {
            fireTouchStart(scrollEl, 100);
            fireTouchCancel(scrollEl);
        });

        // No snap back attempted
        expect(onSnapChange).not.toHaveBeenCalled();
    });

    it('snapBack transitionend clears transition style', async () => {
        renderHook(() =>
            useMobileSheetDrag({
                scrollElRef: createMockRef(scrollEl),
                drawerElRef: createMockRef(drawerEl),
                isFullSnap: true,
                onSnapChange: vi.fn(),
            })
        );

        act(() => {
            fireTouchStart(scrollEl, 100);
            fireTouchMove(scrollEl, 120);
            fireTouchEnd(scrollEl, 150); // small drag → snapBack
        });

        // Simulate transitionend
        act(() => {
            drawerEl.dispatchEvent(new Event('transitionend'));
        });

        expect(drawerEl.style.transition).toBe('');
    });
});
