// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useHideOnScrollDown } from '@/shared/hooks/useHideOnScrollDown';

function scrollTo(
    y: number,
    {
        byUser = true,
        via = 'touchmove',
    }: { byUser?: boolean; via?: 'touchmove' | 'keydown' } = {}
): void {
    if (byUser)
        act(() => {
            window.dispatchEvent(new Event(via));
        });
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
    act(() => {
        window.dispatchEvent(new Event('scroll'));
    });
}

/**
 * The document's scrollable height. jsdom has no layout (`scrollHeight` is 0), which the
 * hook reads as "too short to leave the top band" — tests that scroll stub a long page.
 */
function stubDocumentHeight(px: number): void {
    Object.defineProperty(document.documentElement, 'scrollHeight', {
        value: px,
        configurable: true,
    });
}

/** Stubs `matchMedia` for the hook's own `lg` breakpoint check (below-`lg` by default). */
function stubBelowLg(matches: boolean): void {
    vi.stubGlobal(
        'matchMedia',
        vi.fn().mockImplementation((query: string) => ({
            matches,
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        }))
    );
}

/**
 * The hook reads a module-level store that only resets when its LAST
 * subscriber leaves, so a test that leaked a mounted caller would hand the
 * next test a non-initial state. Every hook goes through `mount`, and
 * `afterEach` unmounts whatever a test did not unmount itself — isolation is
 * explicit here rather than riding on RTL's auto-cleanup.
 */
const mounted = new Set<() => void>();

interface MountedHook {
    result: { current: boolean };
    unmount: () => void;
}

function mount(options?: { enabled?: boolean }): MountedHook {
    const rendered = renderHook(() => useHideOnScrollDown(options));
    const unmount = () => {
        if (!mounted.delete(unmount)) return;
        rendered.unmount();
    };
    mounted.add(unmount);
    return { result: rendered.result, unmount };
}

describe('useHideOnScrollDown', () => {
    beforeEach(() => {
        stubBelowLg(true);
        stubDocumentHeight(5_000);
        scrollTo(0);
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => {
            cb(0);
            return 1;
        });
    });
    afterEach(() => {
        // Deleting the entry being visited is safe in `Set` iteration.
        for (const unmount of mounted) unmount();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        document.body.style.position = '';
        // Drop the own-property stub so the prototype getter is back for other files.
        Reflect.deleteProperty(document.documentElement, 'scrollHeight');
    });

    it('hides while scrolling down and shows again on the way up', () => {
        const { result } = mount();
        expect(result.current).toBe(false);

        scrollTo(300);
        expect(result.current).toBe(true);

        scrollTo(280);
        expect(result.current).toBe(false);
    });

    /**
     * ChatShell remounts on every conversation switch while the site header
     * stays mounted; a late caller must see the current state, not its own
     * fresh `false` (2026-09-15: conversation bar floated under a hidden header).
     */
    it('a caller mounted after the chrome hid reads the same hidden state', () => {
        const header = mount();
        scrollTo(300);
        expect(header.result.current).toBe(true);

        const bar = mount();
        expect(bar.result.current).toBe(true);

        scrollTo(280);
        expect(header.result.current).toBe(false);
        expect(bar.result.current).toBe(false);
    });

    /** When the last caller leaves, the next session must not inherit "hidden". */
    it('resets to visible once every caller has unmounted', () => {
        const first = mount();
        scrollTo(300);
        expect(first.result.current).toBe(true);
        first.unmount();

        const next = mount();
        expect(next.result.current).toBe(false);
    });

    it('ignores movement smaller than the jitter threshold', () => {
        const { result } = mount();
        scrollTo(300);
        expect(result.current).toBe(true);
        scrollTo(296);
        expect(result.current).toBe(true);
    });

    it('always shows near the top of the page', () => {
        const { result } = mount();
        scrollTo(300);
        scrollTo(40);
        expect(result.current).toBe(false);
    });

    /** MessageList pins to the bottom with scrollIntoView on every streamed token. */
    it('ignores programmatic scrolls that no user input preceded', () => {
        const now = vi.spyOn(performance, 'now').mockReturnValue(10_000);
        const { result } = mount();
        now.mockReturnValue(100_000);
        scrollTo(600, { byUser: false });
        expect(result.current).toBe(false);

        // The next real gesture measures from where auto-scroll left off.
        scrollTo(590);
        expect(result.current).toBe(false);
        scrollTo(700);
        expect(result.current).toBe(true);
    });

    /**
     * A caller can opt out (`enabled: false`) while another caller on the same
     * page is enabled. The disabled one must neither report "hidden" nor count
     * as a subscriber that keeps the store alive after the enabled one leaves.
     */
    it('an enabled and a disabled caller mounted together stay independent', () => {
        const disabled = mount({ enabled: false });
        const enabled = mount();
        scrollTo(300);
        expect(enabled.result.current).toBe(true);
        expect(disabled.result.current).toBe(false);

        enabled.unmount();
        const later = mount();
        expect(later.result.current).toBe(false);
        expect(disabled.result.current).toBe(false);
    });

    it('stays visible when disabled', () => {
        const { result } = mount({ enabled: false });
        scrollTo(500);
        expect(result.current).toBe(false);
    });

    /** `inert` (applied by callers) can't be media-query scoped — the hook itself must gate. */
    it('never reports hidden at lg and above, even while scrolling down', () => {
        stubBelowLg(false);
        const { result } = mount();
        scrollTo(300);
        expect(result.current).toBe(false);
    });

    /** `inert` would blur a control a keyboard user is on, so hiding is skipped
     *  while keyboard focus sits inside the chrome. */
    it('does not hide while keyboard focus sits inside [data-scroll-chrome]', () => {
        const chrome = document.createElement('div');
        chrome.setAttribute('data-scroll-chrome', '');
        const button = document.createElement('button');
        chrome.appendChild(button);
        document.body.appendChild(chrome);
        button.focus();

        const { result } = mount();
        scrollTo(300, { via: 'keydown' });
        expect(result.current).toBe(false);

        document.body.removeChild(chrome);
    });

    /**
     * Closing the drawer or the search overlay hands focus back to its trigger in the
     * header with `.focus()`, and iOS Safari keeps it there when the user then taps the
     * page. A touch scroll must still hide the chrome, or it never hides again.
     */
    it('hides on a touch scroll even when a restored focus sits inside the chrome', () => {
        const chrome = document.createElement('div');
        chrome.setAttribute('data-scroll-chrome', '');
        const button = document.createElement('button');
        chrome.appendChild(button);
        document.body.appendChild(chrome);
        button.focus();

        const { result } = mount();
        scrollTo(300);
        expect(result.current).toBe(true);

        document.body.removeChild(chrome);
    });

    it('hides on the same scroll once focus leaves the chrome', () => {
        const chrome = document.createElement('div');
        chrome.setAttribute('data-scroll-chrome', '');
        const button = document.createElement('button');
        chrome.appendChild(button);
        document.body.appendChild(chrome);
        // No focus() call — activeElement stays document.body.

        const { result } = mount();
        scrollTo(300);
        expect(result.current).toBe(true);

        document.body.removeChild(chrome);
    });

    /**
     * iOS Safari: opening the conversation-list drawer (vaul) pins `<body>` with
     * `position: fixed` (scrollY drops to 0) and, on release, `scrollTo`s back. That
     * restore landed inside the 1.5s window of the tap that opened the drawer, and
     * Safari does not focus a tapped button, so the focus guard did not stop it either:
     * the chrome hid itself and the header went `inert`.
     */
    it('ignores the scroll jump of a position-fixed body lock and its restore', () => {
        const { result } = mount();
        scrollTo(400);
        scrollTo(300);
        expect(result.current).toBe(false);

        document.body.style.position = 'fixed';
        scrollTo(0);
        document.body.style.position = '';
        scrollTo(300);

        expect(result.current).toBe(false);
    });

    it('still hides on a real scroll down after a position-fixed lock is released', () => {
        const { result } = mount();
        scrollTo(300);
        scrollTo(280);
        document.body.style.position = 'fixed';
        scrollTo(0);
        document.body.style.position = '';
        scrollTo(280);

        scrollTo(400);

        expect(result.current).toBe(true);
    });

    /**
     * On the chat page the transcript, not the window, scrolls. If the chrome ever
     * hid there, no window scroll could bring it back and the header stayed `inert`.
     */
    it('stays visible when the page is too short to leave the top band', () => {
        stubDocumentHeight(window.innerHeight + 40);
        const { result } = mount();

        scrollTo(300);

        expect(result.current).toBe(false);
    });

    it('shows hidden chrome again when a resize leaves the page too short to scroll', () => {
        const { result } = mount();
        scrollTo(300);
        expect(result.current).toBe(true);

        stubDocumentHeight(window.innerHeight);
        act(() => {
            window.dispatchEvent(new Event('resize'));
        });

        expect(result.current).toBe(false);
    });

    it('a resize never hides the chrome by itself', () => {
        const { result } = mount();
        scrollTo(300);
        scrollTo(280);
        expect(result.current).toBe(false);

        act(() => {
            window.dispatchEvent(new Event('resize'));
        });

        expect(result.current).toBe(false);
    });

    /**
     * iOS Safari does not focus a tapped button, so the focus guard above never
     * covers a tap. A downward scroll landing between the touchstart on the
     * hamburger and its click (momentum from an earlier flick) hid the header and
     * the tap was dropped.
     */
    it('does not hide while the latest touch started inside [data-scroll-chrome]', () => {
        const chrome = document.createElement('header');
        chrome.setAttribute('data-scroll-chrome', '');
        const button = document.createElement('button');
        chrome.appendChild(button);
        document.body.appendChild(chrome);
        const { result } = mount();
        scrollTo(300);
        scrollTo(280);
        expect(result.current).toBe(false);

        act(() => {
            button.dispatchEvent(new Event('touchstart', { bubbles: true }));
        });
        scrollTo(400, { byUser: false });

        expect(result.current).toBe(false);
        document.body.removeChild(chrome);
    });

    it('hides again once a later touch starts outside the chrome', () => {
        const chrome = document.createElement('header');
        chrome.setAttribute('data-scroll-chrome', '');
        const button = document.createElement('button');
        chrome.appendChild(button);
        document.body.appendChild(chrome);
        const { result } = mount();
        scrollTo(300);
        scrollTo(280);
        act(() => {
            button.dispatchEvent(new Event('touchstart', { bubbles: true }));
        });
        scrollTo(400, { byUser: false });

        act(() => {
            document.body.dispatchEvent(
                new Event('touchstart', { bubbles: true })
            );
        });
        scrollTo(500, { byUser: false });

        expect(result.current).toBe(true);
        document.body.removeChild(chrome);
    });

    describe('a touch inside [data-scroll-chrome]', () => {
        let button: HTMLButtonElement;
        let chrome: HTMLElement;
        beforeEach(() => {
            chrome = document.createElement('header');
            chrome.setAttribute('data-scroll-chrome', '');
            button = document.createElement('button');
            chrome.appendChild(button);
            document.body.appendChild(chrome);
        });
        afterEach(() => {
            chrome.remove();
        });

        const touch = (target: Element) =>
            act(() => {
                target.dispatchEvent(
                    new Event('touchstart', { bubbles: true })
                );
            });

        /**
         * A guarded move must still move the anchor: otherwise the next gesture
         * measures from the stale one and an upward scroll reads as "down".
         */
        it('moves the anchor even when it blocks a hide', () => {
            const { result } = mount();
            scrollTo(300);
            scrollTo(280);
            touch(button);
            scrollTo(400, { byUser: false });
            expect(result.current).toBe(false);

            touch(document.body);
            scrollTo(350, { byUser: false });

            expect(result.current).toBe(false);
        });

        /**
         * A tap on chrome that is still sliding out (not yet `inert`) reveals it,
         * so it does not go `inert` under the drawer that tap just opened.
         */
        it('reveals chrome that is hidden or hiding', () => {
            const { result } = mount();
            scrollTo(300);
            expect(result.current).toBe(true);

            touch(button);

            expect(result.current).toBe(false);
        });

        it('a touch outside the chrome does not reveal it', () => {
            const { result } = mount();
            scrollTo(300);

            touch(document.body);

            expect(result.current).toBe(true);
        });

        /** Keyboard scrolling is not a touch; the focus guard covers keys. */
        it('a later keydown clears the touch guard so keyboard scrolling hides again', () => {
            const { result } = mount();
            scrollTo(300);
            scrollTo(280);
            touch(button);
            act(() => {
                window.dispatchEvent(new Event('keydown'));
            });

            scrollTo(400, { byUser: false });

            expect(result.current).toBe(true);
        });
    });
});
