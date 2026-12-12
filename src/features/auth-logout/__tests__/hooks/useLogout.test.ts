// @vitest-environment jsdom
import { renderHook, act } from '@testing-library/react';
import { useLogout } from '@/features/auth-logout/hooks/useLogout';
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import { defined } from '@/shared/test-utils/defined';
import { IntlTestProvider } from '@/shared/test-utils/intlRenderWrapper';

const mockSetQueryData = vi.fn();
const mockRemoveQueries = vi.fn();
const mockLogoutAction = vi.fn().mockResolvedValue(undefined);

const mockGetQueryData = vi.fn();
const mockInvalidateQueries = vi.fn();

vi.mock('@tanstack/react-query', () => ({
    useQueryClient: () => ({
        getQueryData: mockGetQueryData,
        setQueryData: mockSetQueryData,
        removeQueries: mockRemoveQueries,
        invalidateQueries: mockInvalidateQueries,
    }),
}));

vi.mock('@/features/auth-logout/actions/logoutAction', () => ({
    logoutAction: (...args: unknown[]) => mockLogoutAction(...args),
}));

const mockShowToast = vi.fn();
vi.mock('@/shared/ui/ToastProvider', () => ({
    useOptionalToast: () => ({ showToast: mockShowToast, dismiss: vi.fn() }),
}));

describe('useLogout', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns pending: false and a logout function', () => {
        const { result } = renderHook(() => useLogout(), {
            wrapper: IntlTestProvider,
        });

        expect(result.current.pending).toBe(false);
        expect(typeof result.current.logout).toBe('function');
    });

    it('calls setQueryData with null for currentUser key and invokes logoutAction on logout', async () => {
        const { result } = renderHook(() => useLogout(), {
            wrapper: IntlTestProvider,
        });

        await act(async () => {
            result.current.logout();
        });

        expect(mockSetQueryData).toHaveBeenCalledWith(
            QUERY_KEYS.currentUser(),
            null
        );
        expect(mockLogoutAction).toHaveBeenCalled();
    });

    it('removes the portfolio holdings query from the cache on logout', async () => {
        const { result } = renderHook(() => useLogout(), {
            wrapper: IntlTestProvider,
        });

        await act(async () => {
            result.current.logout();
        });

        expect(mockRemoveQueries).toHaveBeenCalledWith({
            queryKey: QUERY_KEYS.portfolioHoldings(),
        });
        expect(mockRemoveQueries).toHaveBeenCalledWith({
            queryKey: QUERY_KEYS.emailReportSettings(),
        });
        // 종목 알림 상태(종목마다 한 항목)는 접두사 키로 모두 지운다.
        expect(mockRemoveQueries).toHaveBeenCalledWith({
            queryKey: QUERY_KEYS.mailAlertSymbolStates(),
        });
        expect(mockRemoveQueries).toHaveBeenCalledWith({
            queryKey: QUERY_KEYS.mailAlertFearGreedStates(),
        });
    });

    // The post-logout redirect is a soft navigation, so these entries would
    // otherwise be served to the next member who signs in on the same tab.
    it('removes the watchlist and registered-providers queries from the cache on logout', async () => {
        const { result } = renderHook(() => useLogout(), {
            wrapper: IntlTestProvider,
        });

        await act(async () => {
            result.current.logout();
        });

        // 회원 전용 키만 정확히 지운다 — `['llm']` 접두사 전체를 지우면 전역 쿼리까지 날아간다.
        const removedKeys = mockRemoveQueries.mock.calls.map(
            ([filters]) => filters.queryKey
        );
        expect(removedKeys).toEqual(
            expect.arrayContaining([
                QUERY_KEYS.watchlist(),
                QUERY_KEYS.registeredProviders(),
            ])
        );
        expect(removedKeys).not.toContainEqual(['llm']);
    });

    it('clears the cache before calling logoutAction', async () => {
        const { result } = renderHook(() => useLogout(), {
            wrapper: IntlTestProvider,
        });

        await act(async () => {
            result.current.logout();
        });

        expect(mockRemoveQueries.mock.invocationCallOrder.at(-1)!).toBeLessThan(
            mockLogoutAction.mock.invocationCallOrder[0]!
        );
    });

    // A redirecting action never resolves on the client, so the toast cannot
    // wait for it; the redirect is soft and the toast host survives it.
    it('confirms the logout with a toast as the action starts, after the caches are cleared', async () => {
        const { result } = renderHook(() => useLogout(), {
            wrapper: IntlTestProvider,
        });

        await act(async () => {
            result.current.logout();
        });

        expect(mockShowToast).toHaveBeenCalledWith({
            message: '로그아웃했어요',
        });
        const toastAt = defined(mockShowToast.mock.invocationCallOrder[0]);
        expect(toastAt).toBeGreaterThan(
            defined(mockRemoveQueries.mock.invocationCallOrder.at(-1))
        );
        expect(toastAt).toBeLessThan(
            defined(mockLogoutAction.mock.invocationCallOrder[0])
        );
    });

    it('rethrows the redirect that ends a successful logout and keeps the success toast', async () => {
        mockLogoutAction.mockRejectedValueOnce(new Error('NEXT_REDIRECT'));
        const { result } = renderHook(() => useLogout(), {
            wrapper: IntlTestProvider,
        });

        // Rethrown inside the transition, so React reports it the way Next's
        // redirect would surface (the router consumes it in the real app).
        await expect(
            act(async () => {
                result.current.logout();
            })
        ).rejects.toThrow('NEXT_REDIRECT');

        expect(mockShowToast).toHaveBeenCalledTimes(1);
        expect(mockShowToast).toHaveBeenCalledWith({
            message: '로그아웃했어요',
        });
        expect(mockInvalidateQueries).not.toHaveBeenCalled();
    });

    it('on a failed request restores the member, refetches member data and says it failed', async () => {
        const member = { id: 'u1', email: 'a@b.c' };
        mockGetQueryData.mockReturnValueOnce(member);
        mockLogoutAction.mockRejectedValueOnce(new Error('network down'));
        const { result } = renderHook(() => useLogout(), {
            wrapper: IntlTestProvider,
        });

        await act(async () => {
            result.current.logout();
        });

        expect(mockSetQueryData).toHaveBeenLastCalledWith(
            QUERY_KEYS.currentUser(),
            member
        );
        expect(mockInvalidateQueries).toHaveBeenCalledWith({
            queryKey: QUERY_KEYS.watchlist(),
        });
        expect(mockShowToast).toHaveBeenLastCalledWith({
            message: '로그아웃하지 못했어요. 다시 시도해 주세요.',
        });
    });

    it('logout function is always callable after re-render', () => {
        const { result, rerender } = renderHook(() => useLogout(), {
            wrapper: IntlTestProvider,
        });

        rerender();

        expect(typeof result.current.logout).toBe('function');
    });
});
