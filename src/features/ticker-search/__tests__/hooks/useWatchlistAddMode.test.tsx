// `useWatchlist`의 쓰기 결과(added·removed·at_limit·failed)와 `notify`로 오는 문구를 직접 정한다.
const watchlist = vi.hoisted(() => ({
    symbols: new Set<string>(),
    isHydrated: true,
    toggle: vi.fn(),
    add: vi.fn(),
}));
vi.mock('@/features/watchlist/hooks/useWatchlist', () => ({
    useWatchlist: () => ({
        has: (symbol: string) => watchlist.symbols.has(symbol),
        toggle: watchlist.toggle,
        add: watchlist.add,
        isHydrated: watchlist.isHydrated,
        limit: 50,
    }),
}));

import { act, renderHook } from '@testing-library/react';
import { useWatchlistAddMode } from '@/features/ticker-search/hooks/useWatchlistAddMode';

type Notify = (message: string) => void;

/** `useWatchlist`가 상한·실패 때 하듯 `notify`로 문구를 보낸 뒤 결과를 돌려준다. */
function failWith(outcome: 'at_limit' | 'failed', message: string) {
    return (_entry: unknown, _source: unknown, notify?: Notify) => {
        notify?.(message);
        return Promise.resolve(outcome);
    };
}

describe('useWatchlistAddMode', () => {
    beforeEach(() => {
        watchlist.symbols = new Set();
        watchlist.isHydrated = true;
        watchlist.toggle.mockReset();
        watchlist.add.mockReset();
    });

    describe('행 버튼(toggleSymbol)', () => {
        it('담으면 "담았어요"를 알리고 토스트 대신 받을 notify를 넘긴다', async () => {
            watchlist.toggle.mockResolvedValue('added');
            const { result } = renderHook(() => useWatchlistAddMode());

            await act(() => result.current.toggleSymbol('AAPL', '애플'));

            expect(watchlist.toggle).toHaveBeenCalledWith(
                { symbol: 'AAPL', label: '애플' },
                'search',
                expect.any(Function)
            );
            expect(result.current.status?.message).toBe('애플 담았어요');
        });

        it('빼면 "뺐어요"를 알린다', async () => {
            watchlist.toggle.mockResolvedValue('removed');
            const { result } = renderHook(() => useWatchlistAddMode());

            await act(() => result.current.toggleSymbol('AAPL', '애플'));

            expect(result.current.status?.message).toBe('애플 뺐어요');
        });

        it('상한이면 useWatchlist가 보낸 상한 문구(한도 숫자 포함)를 그대로 보인다', async () => {
            watchlist.toggle.mockImplementation(
                failWith('at_limit', '관심종목은 최대 50개까지 담을 수 있어요')
            );
            const { result } = renderHook(() => useWatchlistAddMode());

            await act(() => result.current.toggleSymbol('AAPL', '애플'));

            expect(result.current.status?.message).toBe(
                '관심종목은 최대 50개까지 담을 수 있어요'
            );
        });

        it('실패하면 일반 문구가 아니라 서버가 준 구체적인 문구를 보인다', async () => {
            watchlist.toggle.mockImplementation(
                failWith('failed', '없는 종목이에요')
            );
            const { result } = renderHook(() => useWatchlistAddMode());

            await act(() => result.current.toggleSymbol('ZZZZ', 'ZZZZ'));

            expect(result.current.status?.message).toBe('없는 종목이에요');
        });

        it('같은 결과가 이어져도 매번 새 id로 다시 알린다', async () => {
            watchlist.toggle.mockResolvedValue('added');
            const { result } = renderHook(() => useWatchlistAddMode());

            await act(() => result.current.toggleSymbol('AAPL', '애플'));
            const firstId = result.current.status?.id;
            await act(() => result.current.toggleSymbol('AAPL', '애플'));

            expect(result.current.status?.message).toBe('애플 담았어요');
            expect(result.current.status?.id).not.toBe(firstId);
        });
    });

    describe('검색 키(addSymbol)', () => {
        it('담겨 있지 않으면 담기만 한다(토글하지 않는다)', async () => {
            watchlist.add.mockResolvedValue('added');
            const { result } = renderHook(() => useWatchlistAddMode());

            await act(() => result.current.addSymbol('AAPL', '애플'));

            expect(watchlist.add).toHaveBeenCalledWith(
                { symbol: 'AAPL', label: '애플' },
                'search',
                expect.any(Function)
            );
            expect(watchlist.toggle).not.toHaveBeenCalled();
            expect(result.current.status?.message).toBe('애플 담았어요');
        });

        it('이미 담겨 있으면 빼지 않고 "이미 담겨 있어요"만 알린다', async () => {
            watchlist.symbols = new Set(['AAPL']);
            const { result } = renderHook(() => useWatchlistAddMode());

            await act(() => result.current.addSymbol('AAPL', '애플'));

            expect(watchlist.add).not.toHaveBeenCalled();
            expect(watchlist.toggle).not.toHaveBeenCalled();
            expect(result.current.status?.message).toBe(
                '애플 이미 담겨 있어요'
            );
        });

        it('실패하면 서버 문구를 보인다', async () => {
            watchlist.add.mockImplementation(
                failWith('failed', '지금은 담을 수 없어요')
            );
            const { result } = renderHook(() => useWatchlistAddMode());

            await act(() => result.current.addSymbol('AAPL', '애플'));

            expect(result.current.status?.message).toBe(
                '지금은 담을 수 없어요'
            );
        });
    });

    describe('목록을 아직 모를 때(하이드레이션 전)', () => {
        beforeEach(() => {
            watchlist.isHydrated = false;
            watchlist.symbols = new Set(['AAPL']);
        });

        it('isPending이고, 담긴 종목도 담기지 않은 것으로 본다', () => {
            const { result } = renderHook(() => useWatchlistAddMode());

            expect(result.current.isPending).toBe(true);
            expect(result.current.isAdded('AAPL')).toBe(false);
        });

        it('행이나 검색 키를 눌러도 쓰지 않는다', async () => {
            const { result } = renderHook(() => useWatchlistAddMode());

            await act(() => result.current.toggleSymbol('AAPL', '애플'));
            await act(() => result.current.addSymbol('AAPL', '애플'));

            expect(watchlist.toggle).not.toHaveBeenCalled();
            expect(watchlist.add).not.toHaveBeenCalled();
            expect(result.current.status).toBeNull();
        });
    });
});
