import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { Tier } from '@y0ngha/siglens-core';
import type { ReactNode } from 'react';
import type { ChartConclusionPeek } from '@/entities/analysis/lib/chartConclusionPeek';
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import { useChartConclusionPeek } from '@/widgets/analysis/hooks/useChartConclusionPeek';

const fetchPeek = vi.fn();
const userTier = vi.fn<() => { tier: Tier; isLoading: boolean }>();

vi.mock('@/widgets/analysis/utils/fetchChartConclusionPeek', () => ({
    fetchChartConclusionPeek: (...args: unknown[]) => fetchPeek(...args),
}));
vi.mock('@/features/symbol-model/hooks/useUserTier', () => ({
    useUserTier: () => userTier(),
}));

const PEEK: ChartConclusionPeek = {
    trend: 'neutral',
    support: 95,
    resistance: null,
};

function setup() {
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const hook = renderHook(
        () => useChartConclusionPeek('AAPL', 'us-equity', 'etf'),
        {
            wrapper,
        }
    );
    return { client, ...hook };
}

describe('useChartConclusionPeek', () => {
    beforeEach(() => {
        fetchPeek.mockReset();
        userTier.mockReturnValue({ tier: 'free', isLoading: false });
    });

    it('응답 전에는 pending이다', () => {
        fetchPeek.mockReturnValue(new Promise(() => {}));
        const { result } = setup();
        expect(result.current).toEqual({ status: 'pending' });
    });

    it('보는 사람의 tier가 정해지기 전에는 묻지 않고 pending이다', () => {
        userTier.mockReturnValue({ tier: 'free', isLoading: true });
        const { result } = setup();
        expect(result.current).toEqual({ status: 'pending' });
        expect(fetchPeek).not.toHaveBeenCalled();
    });

    it('캐시된 분석이 있으면 ready와 그 요약이다', async () => {
        fetchPeek.mockResolvedValue(PEEK);
        const { result } = setup();
        await waitFor(() =>
            expect(result.current).toEqual({ status: 'ready', peek: PEEK })
        );
        expect(fetchPeek).toHaveBeenCalledWith(
            {
                symbol: 'AAPL',
                locale: 'ko',
                marketProfile: 'us-equity',
                instrumentKind: 'etf',
            },
            expect.any(AbortSignal)
        );
    });

    it('캐시가 없으면(null) none이다', async () => {
        fetchPeek.mockResolvedValue(null);
        const { result } = setup();
        await waitFor(() => expect(result.current).toEqual({ status: 'none' }));
    });

    it('조회가 실패해도 오류 대신 none이고 다시 묻지 않는다', async () => {
        fetchPeek.mockRejectedValue(new Error('peek failed: 500'));
        const { result } = setup();
        await waitFor(() => expect(result.current).toEqual({ status: 'none' }));
        expect(fetchPeek).toHaveBeenCalledTimes(1);
    });

    it('결과를 보는 사람의 tier 키에 담는다', async () => {
        userTier.mockReturnValue({ tier: 'member', isLoading: false });
        fetchPeek.mockResolvedValue(PEEK);
        const { client, result } = setup();
        await waitFor(() => expect(result.current.status).toBe('ready'));
        expect(
            client.getQueryData(
                QUERY_KEYS.chartConclusionPeek('AAPL', 'ko', 'member', 'etf')
            )
        ).toEqual(PEEK);
        expect(
            client.getQueryData(
                QUERY_KEYS.chartConclusionPeek('AAPL', 'ko', 'free', 'etf')
            )
        ).toBeUndefined();
    });

    it('미스는 바로 낡은 값이라 다시 마운트하면 다시 묻고, 결과는 다시 묻지 않는다', async () => {
        fetchPeek.mockResolvedValue(null);
        const first = setup();
        await waitFor(() =>
            expect(first.result.current).toEqual({ status: 'none' })
        );
        first.unmount();
        fetchPeek.mockResolvedValue(PEEK);
        const { result, unmount } = renderHook(
            () => useChartConclusionPeek('AAPL', 'us-equity', 'etf'),
            {
                wrapper: ({ children }: { children: ReactNode }) => (
                    <QueryClientProvider client={first.client}>
                        {children}
                    </QueryClientProvider>
                ),
            }
        );
        await waitFor(() =>
            expect(result.current).toEqual({ status: 'ready', peek: PEEK })
        );
        expect(fetchPeek).toHaveBeenCalledTimes(2);
        unmount();

        renderHook(() => useChartConclusionPeek('AAPL', 'us-equity', 'etf'), {
            wrapper: ({ children }: { children: ReactNode }) => (
                <QueryClientProvider client={first.client}>
                    {children}
                </QueryClientProvider>
            ),
        });
        expect(fetchPeek).toHaveBeenCalledTimes(2);
    });
});
