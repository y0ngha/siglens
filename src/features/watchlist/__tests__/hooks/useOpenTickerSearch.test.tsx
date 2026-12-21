import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import {
    useOpenTickerSearch,
    useOpenWatchlistAdd,
} from '@/features/watchlist/hooks/useOpenTickerSearch';
import {
    HEADER_SEARCH_INPUT_ID,
    SearchOverlayTriggerContext,
} from '@/shared/model/SearchOverlayTriggerContext';

function setBelowLg(matches: boolean) {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    }));
}

function withOverlay(open: () => void, openWatchlistAdd = vi.fn()) {
    return function Wrapper({ children }: { children: ReactNode }) {
        return (
            <SearchOverlayTriggerContext value={{ open, openWatchlistAdd }}>
                {children}
            </SearchOverlayTriggerContext>
        );
    };
}

describe('useOpenTickerSearch', () => {
    let input: HTMLInputElement;
    beforeEach(() => {
        input = document.createElement('input');
        input.id = HEADER_SEARCH_INPUT_ID;
        document.body.append(input);
    });
    afterEach(() => input.remove());

    it('lg 미만이면 검색 오버레이를 연다', () => {
        setBelowLg(true);
        const open = vi.fn();
        const { result } = renderHook(() => useOpenTickerSearch(), {
            wrapper: withOverlay(open),
        });
        result.current();
        expect(open).toHaveBeenCalledTimes(1);
        expect(input).not.toHaveFocus();
    });

    it('lg 이상이면 오버레이 대신 헤더 검색 입력에 포커스를 보낸다', () => {
        setBelowLg(false);
        const open = vi.fn();
        const { result } = renderHook(() => useOpenTickerSearch(), {
            wrapper: withOverlay(open),
        });
        result.current();
        expect(open).not.toHaveBeenCalled();
        expect(input).toHaveFocus();
    });

    it('경계 질의는 lg(1023.98px)다 — 헤더 검색의 lg:hidden/lg:flex와 같은 값', () => {
        setBelowLg(false);
        const { result } = renderHook(() => useOpenTickerSearch(), {
            wrapper: withOverlay(vi.fn()),
        });
        result.current();
        expect(window.matchMedia).toHaveBeenCalledWith(
            '(max-width: 1023.98px)'
        );
    });

    /** 홈은 히어로 검색이 주인공이라 CSS가 헤더 검색을 통째로 숨긴다 — 숨은 입력에 포커스를 보내면 아무 일도 없다. */
    it('lg 이상이어도 헤더 검색 입력이 숨어 있으면(홈) 오버레이를 연다', () => {
        setBelowLg(false);
        const wrapper = document.createElement('div');
        wrapper.style.display = 'none';
        wrapper.append(input);
        document.body.append(wrapper);
        const open = vi.fn();
        const { result } = renderHook(() => useOpenTickerSearch(), {
            wrapper: withOverlay(open),
        });
        result.current();
        expect(open).toHaveBeenCalledTimes(1);
        expect(input).not.toHaveFocus();
        wrapper.remove();
    });

    it('오버레이 프로바이더가 없으면 뷰포트와 무관하게 입력 포커스만 시도한다', () => {
        setBelowLg(true);
        const { result } = renderHook(() => useOpenTickerSearch());
        result.current();
        expect(input).toHaveFocus();
    });
});

describe('useOpenWatchlistAdd', () => {
    it('뷰포트와 무관하게 오버레이를 담기 모드로 연다', () => {
        setBelowLg(false);
        const open = vi.fn();
        const openWatchlistAdd = vi.fn();
        const { result } = renderHook(() => useOpenWatchlistAdd(), {
            wrapper: withOverlay(open, openWatchlistAdd),
        });
        result.current();
        expect(openWatchlistAdd).toHaveBeenCalledTimes(1);
        expect(open).not.toHaveBeenCalled();
    });

    it('오버레이 프로바이더가 없으면 헤더 검색 입력에 포커스를 보낸다', () => {
        const input = document.createElement('input');
        input.id = HEADER_SEARCH_INPUT_ID;
        document.body.append(input);
        const { result } = renderHook(() => useOpenWatchlistAdd());
        result.current();
        expect(input).toHaveFocus();
        input.remove();
    });
});
