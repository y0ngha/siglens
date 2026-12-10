import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useMarketWrapMailOpen } from '@/features/mail-alert/hooks/useMarketWrapMailOpen';
import { QUERY_KEYS, QUERY_STALE_TIME_MS } from '@/shared/config/queryConfig';

const fetchMock = vi.hoisted(() => vi.fn());

function setup() {
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return {
        client,
        ...renderHook(() => useMarketWrapMailOpen(), { wrapper }),
    };
}

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('useMarketWrapMailOpen', () => {
    it('GET 라우트를 읽어 열림 여부를 돌려준다', async () => {
        fetchMock.mockResolvedValue(
            new Response(JSON.stringify({ open: true }), { status: 200 })
        );
        const { result } = setup();

        expect(result.current).toBeUndefined();
        await waitFor(() => expect(result.current).toBe(true));
        expect(fetchMock).toHaveBeenCalledWith(
            '/api/mail-alert/market-wrap-open',
            expect.objectContaining({ signal: expect.any(AbortSignal) })
        );
    });

    it('queryConfig의 키로 캐시하고 staleTime은 QUERY_STALE_TIME_MS다', async () => {
        fetchMock.mockResolvedValue(
            new Response(JSON.stringify({ open: false }), { status: 200 })
        );
        const { client, result } = setup();
        await waitFor(() => expect(result.current).toBe(false));

        const query = client
            .getQueryCache()
            .find({ queryKey: QUERY_KEYS.marketWrapMailOpen() });
        expect(query).toBeDefined();
        expect(query?.state.data).toBe(false);
        expect(query?.observers[0].options.staleTime).toBe(QUERY_STALE_TIME_MS);
    });

    it('2xx가 아니면 값이 없다(호출부는 닫힘으로 둔다)', async () => {
        fetchMock.mockResolvedValue(new Response('', { status: 503 }));
        const { client, result } = setup();

        await waitFor(() =>
            expect(
                client.getQueryCache().find({
                    queryKey: QUERY_KEYS.marketWrapMailOpen(),
                })?.state.status
            ).toBe('error')
        );
        expect(result.current).toBeUndefined();
    });
});
