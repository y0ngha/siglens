// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    useBodyScrollLock,
    usePageScrollLocked,
} from '@/shared/hooks/useBodyScrollLock';

const root = document.documentElement;

/** 고전 스크롤바 폭을 흉내 낸다 — jsdom은 레이아웃이 없어 `clientWidth`가 0이다. */
function stubScrollbarWidth(px: number): void {
    vi.spyOn(root, 'clientWidth', 'get').mockReturnValue(
        window.innerWidth - px
    );
}

describe('useBodyScrollLock', () => {
    afterEach(() => {
        root.style.overflow = '';
        root.style.removeProperty('scrollbar-gutter');
        document.body.style.overflow = '';
        vi.restoreAllMocks();
    });

    /**
     * 메인 호스트의 `<html>`은 `overflow-x-hidden`이라 `<body>`의 overflow가 뷰포트로
     * 가지 않는다. 잠금은 뷰포트를 정하는 `<html>`에 걸려야 한다.
     */
    it('locks <html>, not <body>, while mounted and restores the previous value on unmount', () => {
        stubScrollbarWidth(0);
        root.style.overflow = 'auto';
        const { unmount } = renderHook(() => useBodyScrollLock());
        expect(root.style.overflow).toBe('hidden');
        expect(document.body.style.overflow).toBe('');
        unmount();
        expect(root.style.overflow).toBe('auto');
    });

    it('does nothing while inactive and follows the active flag', () => {
        stubScrollbarWidth(0);
        const { rerender, unmount } = renderHook(
            ({ active }) => useBodyScrollLock(active),
            { initialProps: { active: false } }
        );
        expect(root.style.overflow).toBe('');
        rerender({ active: true });
        expect(root.style.overflow).toBe('hidden');
        rerender({ active: false });
        expect(root.style.overflow).toBe('');
        unmount();
    });

    it('keeps the lock until the last owner releases it, in any order', () => {
        stubScrollbarWidth(0);
        const first = renderHook(() => useBodyScrollLock());
        const second = renderHook(() => useBodyScrollLock());
        first.unmount();
        expect(root.style.overflow).toBe('hidden');
        second.unmount();
        expect(root.style.overflow).toBe('');
    });

    it('reserves the gutter of a classic scrollbar so the page does not shift', () => {
        stubScrollbarWidth(15);
        const { unmount } = renderHook(() => useBodyScrollLock());
        expect(root.style.getPropertyValue('scrollbar-gutter')).toBe('stable');
        unmount();
        expect(root.style.getPropertyValue('scrollbar-gutter')).toBe('');
    });

    it('adds no gutter when the scrollbar takes no width (overlay scrollbars)', () => {
        stubScrollbarWidth(0);
        const { unmount } = renderHook(() => useBodyScrollLock());
        expect(root.style.getPropertyValue('scrollbar-gutter')).toBe('');
        unmount();
    });

    it('restores a gutter value that was already set inline', () => {
        stubScrollbarWidth(15);
        root.style.setProperty('scrollbar-gutter', 'auto');
        const { unmount } = renderHook(() => useBodyScrollLock());
        unmount();
        expect(root.style.getPropertyValue('scrollbar-gutter')).toBe('auto');
    });
});

describe('usePageScrollLocked', () => {
    afterEach(() => {
        root.style.overflow = '';
        vi.restoreAllMocks();
    });

    it('reports true while any owner holds the lock and false after the last releases it', () => {
        stubScrollbarWidth(0);
        const reader = renderHook(() => usePageScrollLocked());
        expect(reader.result.current).toBe(false);

        const first = renderHook(() => useBodyScrollLock());
        const second = renderHook(() => useBodyScrollLock());
        expect(reader.result.current).toBe(true);

        first.unmount();
        expect(reader.result.current).toBe(true);
        second.unmount();
        expect(reader.result.current).toBe(false);
        reader.unmount();
    });
});
