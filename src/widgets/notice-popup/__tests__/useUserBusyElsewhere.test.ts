// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useUserBusyElsewhere } from '../hooks/useUserBusyElsewhere';

function mount(html: string): HTMLElement {
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    return host;
}

describe('useUserBusyElsewhere', () => {
    afterEach(() => {
        document.body.innerHTML = '';
        vi.useRealTimers();
    });

    it.each([
        ['열린 네이티브 dialog', '<dialog open></dialog>'],
        ['펼친 vaul 시트', '<div data-vaul-drawer data-sheet-expanded></div>'],
        ['모달 시트', '<div data-vaul-drawer data-modal-sheet></div>'],
        [
            '다른 aria-modal 대화상자',
            '<div role="dialog" aria-modal="true"></div>',
        ],
    ])('%s가 있으면 바쁘고, 사라지면 한가하다', async (_name, html) => {
        const { result } = renderHook(() => useUserBusyElsewhere(true));
        expect(result.current).toBe(false);

        // MutationObserver 콜백은 마이크로태스크라 비동기 act로 흘려보낸다.
        let host: HTMLElement | null = null;
        await act(async () => {
            host = mount(html);
        });
        expect(result.current).toBe(true);

        await act(async () => {
            host?.remove();
        });
        expect(result.current).toBe(false);
    });

    it('접힌(peek) vaul 시트는 세지 않는다', () => {
        mount('<div data-vaul-drawer></div>');
        const { result } = renderHook(() => useUserBusyElsewhere(true));
        expect(result.current).toBe(false);
    });

    it('공지 자신의 대화상자는 세지 않는다', () => {
        mount(
            '<div role="dialog" aria-modal="true" data-testid="notice-modal-content"></div>'
        );
        const { result } = renderHook(() => useUserBusyElsewhere(true));
        expect(result.current).toBe(false);
    });

    it('contenteditable에 포커스가 있으면 바쁘다', () => {
        const host = mount('<div contenteditable="true" tabindex="0"></div>');
        const { result } = renderHook(() => useUserBusyElsewhere(true));
        act(() => (host.firstElementChild as HTMLElement).focus());
        expect(result.current).toBe(true);
    });

    it('입력칸에서 다음 입력칸으로 옮겨 가는 사이(focusout 직후)에는 한가함으로 읽지 않고 한 틱 뒤에 다시 읽는다', () => {
        vi.useFakeTimers();
        const host = mount('<input id="a" /><input id="b" />');
        const [a, b] = host.querySelectorAll('input');
        a.focus();
        const { result } = renderHook(() => useUserBusyElsewhere(true));
        expect(result.current).toBe(true);

        act(() => {
            a.blur();
        });
        // focusout 직후에는 아직 이전 판정을 유지한다.
        expect(result.current).toBe(true);
        act(() => {
            b.focus();
            vi.advanceTimersByTime(0);
        });
        expect(result.current).toBe(true);

        act(() => {
            b.blur();
            vi.advanceTimersByTime(0);
        });
        expect(result.current).toBe(false);
    });

    it('enabled가 false면 듣지 않고 false다', () => {
        mount('<dialog open></dialog>');
        const { result } = renderHook(() => useUserBusyElsewhere(false));
        expect(result.current).toBe(false);
    });
});
