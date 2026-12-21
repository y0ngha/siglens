const action = vi.hoisted(() => vi.fn());
vi.mock('@/entities/analysis/actions/peekCachedTrendsAction', () => ({
    peekCachedTrendsAction: action,
}));

import { renderHook, waitFor } from '@testing-library/react';
import { createQueryClientWrapper } from '@/__tests__/utils/createQueryClientWrapper';
import { useWatchlistTrends } from '@/features/watchlist/hooks/useWatchlistTrends';

describe('useWatchlistTrends', () => {
    beforeEach(() => {
        action.mockReset().mockResolvedValue({ AAPL: 'bullish' });
    });

    it('보이는 행의 심볼을 한 번에 보내고 받은 흐름을 돌려준다', async () => {
        const { wrapper } = createQueryClientWrapper();
        const { result } = renderHook(
            () => useWatchlistTrends(['AAPL', 'MSFT'], true),
            { wrapper }
        );

        await waitFor(() =>
            expect(result.current).toEqual({ AAPL: 'bullish' })
        );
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
});
