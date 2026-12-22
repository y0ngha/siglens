const userTier = vi.hoisted(() => ({ useUserTier: vi.fn() }));
vi.mock('@/features/symbol-model/hooks/useUserTier', () => userTier);
const action = vi.hoisted(() => vi.fn());
vi.mock('@/entities/analysis/actions/peekCachedTrendsAction', () => ({
    peekCachedTrendsAction: action,
}));

import { renderHook, waitFor } from '@testing-library/react';
import { createQueryClientWrapper } from '@/__tests__/utils/createQueryClientWrapper';
import { useWatchlistTrends } from '@/features/watchlist/hooks/useWatchlistTrends';

const OUTLOOK = { trend: 'bullish', support: 90, resistance: 110 };

describe('useWatchlistTrends', () => {
    beforeEach(() => {
        userTier.useUserTier.mockReturnValue({
            tier: 'free',
            isLoading: false,
        });
        action.mockReset().mockResolvedValue({ AAPL: OUTLOOK });
    });

    it('보이는 행의 심볼을 한 번에 보내고 받은 흐름을 돌려준다', async () => {
        const { wrapper } = createQueryClientWrapper();
        const { result } = renderHook(
            () => useWatchlistTrends(['AAPL', 'MSFT'], true),
            { wrapper }
        );

        await waitFor(() => expect(result.current).toEqual({ AAPL: OUTLOOK }));
        expect(action).toHaveBeenCalledTimes(1);
        expect(action).toHaveBeenCalledWith(['AAPL', 'MSFT'], 'ko');
    });

    it('받기 전에는 빈 결과다', () => {
        action.mockReturnValue(new Promise(() => {}));
        const { wrapper } = createQueryClientWrapper();
        const { result } = renderHook(
            () => useWatchlistTrends(['AAPL'], true),
            { wrapper }
        );

        expect(result.current).toEqual({});
    });

    it('뷰포트가 정해지기 전(enabled=false)에는 요청하지 않는다', () => {
        const { wrapper } = createQueryClientWrapper();
        renderHook(() => useWatchlistTrends(['AAPL'], false), { wrapper });

        expect(action).not.toHaveBeenCalled();
    });

    it('그릴 행이 없으면 요청하지 않는다', () => {
        const { wrapper } = createQueryClientWrapper();
        const { result } = renderHook(() => useWatchlistTrends([], true), {
            wrapper,
        });

        expect(action).not.toHaveBeenCalled();
        expect(result.current).toEqual({});
    });

    it('등급을 알기 전에는 묻지 않고, 등급이 바뀌면 다시 묻는다', async () => {
        userTier.useUserTier.mockReturnValue({ tier: 'free', isLoading: true });
        const { wrapper } = createQueryClientWrapper();
        const { rerender } = renderHook(
            () => useWatchlistTrends(['AAPL'], true),
            { wrapper }
        );
        expect(action).not.toHaveBeenCalled();

        for (const [index, tier] of ['member', 'free'].entries()) {
            userTier.useUserTier.mockReturnValue({ tier, isLoading: false });
            rerender();
            await waitFor(() =>
                expect(action).toHaveBeenCalledTimes(index + 1)
            );
        }
    });
});
