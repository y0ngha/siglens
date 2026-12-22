import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { getNewsCardsAction } from '@/entities/news-article/actions/getNewsCardsAction';
import { useWaitForNewsCards } from '@/entities/news-article/hooks/useWaitForNewsCards';
import {
    MAX_POLL_DURATION_MS,
    EMPTY_SNAPSHOT_MAX_POLLS,
} from '@/shared/config/cardPollingConfig';
import type { NewsDisplayItem } from '@/shared/lib/types';

vi.mock('@/entities/news-article/actions/getNewsCardsAction', () => ({
    getNewsCardsAction: vi.fn(),
}));

// 폴링 간격만 줄이고 상한들은 실제 값을 쓴다 — 여기서 리터럴을 복제하면
// `cardPollingConfig`가 단일 출처라는 계약이 조용히 깨진다.
vi.mock('@/shared/config/cardPollingConfig', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/config/cardPollingConfig')
    >()),
    POLL_INTERVAL_MS: 50,
    MAX_CONSECUTIVE_FAILURES: 2,
}));

const mockGetCards = getNewsCardsAction as ReturnType<typeof vi.fn>;

const ENRICHED_ITEM = {
    id: '1',
    title: 'News 1',
    sentiment: 'bullish',
    priceImpact: 'high',
} as unknown as NewsDisplayItem;

const PENDING_ITEM = {
    id: '2',
    title: 'News 2',
    sentiment: null,
    priceImpact: null,
} as unknown as NewsDisplayItem;

/** 폴러가 `useQuery`로 돈다 — 테스트마다 새 QueryClient(캐시 공유 없음). */
function makeQueryWrapper() {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return function QueryWrapper({ children }: { children: ReactNode }) {
        return (
            <QueryClientProvider client={client}>
                {children}
            </QueryClientProvider>
        );
    };
}

/** fake timer를 act 안에서 진행한다 — 폴링 effect·쿼리 업데이트가 함께 flush된다. */
const advance = (ms: number) =>
    act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
    });

describe('useWaitForNewsCards', () => {
    afterEach(() => {
        vi.useRealTimers();
        mockGetCards.mockReset();
        vi.restoreAllMocks();
    });

    it('returns isReady true immediately when initiallyReady is true', () => {
        const { result } = renderHook(() => useWaitForNewsCards('AAPL', true), {
            wrapper: makeQueryWrapper(),
        });
        expect(result.current.isReady).toBe(true);
        expect(result.current.pollError).toBeNull();
    });

    it('returns isReady false initially when initiallyReady is false', () => {
        mockGetCards.mockResolvedValue([PENDING_ITEM]);
        const { result } = renderHook(
            () => useWaitForNewsCards('AAPL', false),
            { wrapper: makeQueryWrapper() }
        );
        expect(result.current.isReady).toBe(false);
    });

    it('becomes ready when polling returns enriched cards', async () => {
        mockGetCards.mockResolvedValue([ENRICHED_ITEM]);
        const { result } = renderHook(
            () => useWaitForNewsCards('AAPL', false),
            { wrapper: makeQueryWrapper() }
        );

        await waitFor(() => {
            expect(result.current.isReady).toBe(true);
        });
    });

    it('enabled=false면 폴링하지 않고, true가 되면 폴링을 시작해 준비 상태가 된다', async () => {
        vi.useFakeTimers();
        mockGetCards.mockResolvedValue([ENRICHED_ITEM]);
        const { result, rerender } = renderHook(
            ({ enabled }) => useWaitForNewsCards('PCLOF', false, enabled),
            { wrapper: makeQueryWrapper(), initialProps: { enabled: false } }
        );

        await advance(120);
        expect(mockGetCards).not.toHaveBeenCalled();
        expect(result.current.isReady).toBe(false);

        rerender({ enabled: true });

        await advance(200);
        expect(result.current.isReady).toBe(true);
    });

    it('does not call getNewsCardsAction when initiallyReady is true', () => {
        renderHook(() => useWaitForNewsCards('AAPL', true), {
            wrapper: makeQueryWrapper(),
        });
        expect(mockGetCards).not.toHaveBeenCalled();
    });

    /**
     * [회귀] `cardPollingConfig`의 계약은 "5분 안에 안 채워지면 포기"이고 형제 훅
     * (`useNewsCardPolling`)은 지키고 있었는데 이 훅만 상한이 없었다 — 보강될 카드가
     * 없는 종목에서 탭이 열려 있는 내내 3초마다 server action POST + Neon 조회가
     * 나갔다.
     */
    it('MAX_POLL_DURATION_MS를 넘기면 폴링을 멈춘다', async () => {
        vi.useFakeTimers();
        mockGetCards.mockResolvedValue([PENDING_ITEM]);
        const nowSpy = vi.spyOn(Date, 'now');
        const t0 = 1_700_000_000_000;
        nowSpy.mockReturnValue(t0);

        renderHook(() => useWaitForNewsCards('AAPL', false), {
            wrapper: makeQueryWrapper(),
        });

        await advance(0);
        expect(mockGetCards).toHaveBeenCalled();
        const callsBeforeDeadline = mockGetCards.mock.calls.length;

        // 시계를 상한 너머로 밀면 그 뒤 첫 결과에서 스스로 접는다 — 판정이 결과마다
        // 돌기 때문에 상한을 넘긴 뒤 요청이 최대 한 번 더 나갈 수 있다.
        nowSpy.mockReturnValue(t0 + MAX_POLL_DURATION_MS + 1);
        await advance(160); // 3 tick 분량
        const callsAfterDeadline = mockGetCards.mock.calls.length;
        await advance(160);

        expect(callsAfterDeadline).toBeLessThanOrEqual(callsBeforeDeadline + 1);
        expect(mockGetCards.mock.calls.length).toBe(callsAfterDeadline);
    });

    it('기사가 아예 없으면 EMPTY_SNAPSHOT_MAX_POLLS에서 접는다', async () => {
        // 빈 목록은 보강될 것이 없다 — 5분을 다 기다릴 이유가 없다.
        vi.useFakeTimers();
        mockGetCards.mockResolvedValue([]);
        const { result } = renderHook(
            () => useWaitForNewsCards('AAPL', false),
            {
                wrapper: makeQueryWrapper(),
            }
        );

        await advance(3_000);
        expect(mockGetCards.mock.calls.length).toBe(EMPTY_SNAPSHOT_MAX_POLLS);
        // 더 기다려도 준비되지 않는다고 알린다.
        expect(result.current).toMatchObject({
            isReady: false,
            hasEnded: true,
            pollError: null,
        });

        const settled = mockGetCards.mock.calls.length;
        await advance(160);
        expect(mockGetCards.mock.calls.length).toBe(settled);
    });

    it('기사가 있지만 아직 보강 전이면 20회에서 접지 않는다', async () => {
        // 조기 종료는 "기사가 아예 없다"에만 걸려야 한다. 이 조건이 빠지면 무조건
        // 20회(60초)에서 접혀 5분 계약이 사라지고, 하필 LLM 보강을 기다리는
        // 꼬리 케이스가 그 대상이다.
        vi.useFakeTimers();
        mockGetCards.mockResolvedValue([PENDING_ITEM]);
        const { result } = renderHook(
            () => useWaitForNewsCards('AAPL', false),
            {
                wrapper: makeQueryWrapper(),
            }
        );

        await advance(3_000);
        expect(mockGetCards.mock.calls.length).toBeGreaterThan(
            EMPTY_SNAPSHOT_MAX_POLLS
        );
        expect(result.current.hasEnded).toBe(false);
    });

    it('symbol prop이 바뀌면 옛 요청의 늦은 응답으로 isReady를 열지 않는다', async () => {
        // 프로덕션에서 종목 전환은 remount라 이 전이가 그대로 나오지는 않는다
        // (Next가 `[symbol]` 세그먼트를 param으로 keying). 여기서 prop을 갈아끼우는
        // 것은 **effect 재시작 + 늦은 응답**이라는 같은 형상을 최소 비용으로
        // 재현하기 위해서다 — 실제로 막는 대상은 언마운트 후 쓰기다.
        vi.useFakeTimers();
        let resolveStale: ((items: NewsDisplayItem[]) => void) | undefined;
        mockGetCards.mockImplementationOnce(
            () =>
                new Promise<NewsDisplayItem[]>(resolve => {
                    resolveStale = resolve;
                })
        );

        const { rerender, result } = renderHook(
            ({ symbol }) => useWaitForNewsCards(symbol, false),
            { wrapper: makeQueryWrapper(), initialProps: { symbol: 'AAPL' } }
        );

        await advance(0);
        expect(resolveStale).toBeDefined();

        // 새 종목은 보강된 카드가 없다.
        mockGetCards.mockResolvedValue([PENDING_ITEM]);
        rerender({ symbol: 'MSFT' });

        // 옛 종목의 응답이 이제 도착한다.
        resolveStale?.([ENRICHED_ITEM]);
        await advance(120);

        expect(result.current.isReady).toBe(false);
    });

    it('sets pollError after consecutive failures', async () => {
        mockGetCards.mockRejectedValue(new Error('fetch failed'));
        const { result } = renderHook(
            () => useWaitForNewsCards('AAPL', false),
            { wrapper: makeQueryWrapper() }
        );

        await waitFor(() => {
            expect(result.current.pollError).not.toBeNull();
        });

        expect(result.current.pollError?.message).toBe('fetch failed');
    });
});
