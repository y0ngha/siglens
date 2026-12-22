const quote = vi.hoisted(() => ({ useWatchlistQuote: vi.fn() }));
const openSearch = vi.hoisted(() => vi.fn());
vi.mock('@/features/watchlist/hooks/useWatchlist');
vi.mock('@/features/watchlist/hooks/useWatchlistQuote', () => quote);
// 흐름은 서버 액션(React Query)으로 받는다 — 이 테스트는 어떤 심볼을 보내고 받은 단어를 어디 붙이는지만 본다.
const trends = vi.hoisted(() => ({ useWatchlistTrends: vi.fn() }));
vi.mock('@/features/watchlist/hooks/useWatchlistTrends', () => trends);
const openWatchlistAdd = vi.hoisted(() => vi.fn());
vi.mock('@/features/watchlist/hooks/useOpenTickerSearch', () => ({
    useOpenTickerSearch: () => openSearch,
    useOpenWatchlistAdd: () => openWatchlistAdd,
}));

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useWatchlist } from '@/features/watchlist/hooks/useWatchlist';
import { HOME_WATCHLIST_EMPTY_HEIGHT } from '@/features/watchlist/lib/watchlistStyles';
import { HomeWatchlistCard } from '@/features/watchlist/ui/HomeWatchlistCard';
import {
    HOME_POPULAR_ANCHOR_ID,
    HOME_WATCHLIST_DESKTOP_COUNT,
    HOME_WATCHLIST_MOBILE_COUNT,
} from '@/shared/config/watchlist';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { LOCAL_STORAGE_RECENT_SYMBOLS_KEY } from '@/shared/lib/storageKeys';
import { koMessage } from '@/shared/test-utils/koMessage';

type Watchlist = ReturnType<typeof useWatchlist>;

function setWatchlist(symbols: string[], overrides: Partial<Watchlist> = {}) {
    vi.mocked(useWatchlist).mockReturnValue({
        items: symbols.map(symbol => ({
            symbol,
            companyName: null,
            addedAt: '2026-10-11T00:00:00.000Z',
        })),
        has: () => true,
        toggle: vi.fn(),
        add: vi.fn(),
        remove: vi.fn(),
        isHydrated: true,
        isAtLimit: false,
        limit: 20,
        isMember: false,
        isIdentityPending: false,
        ...overrides,
    });
}

describe('HomeWatchlistCard', () => {
    beforeEach(() => {
        localStorage.clear();
        quote.useWatchlistQuote.mockReturnValue({
            quote: { price: 100, changePct: -1, trend: [101, 100] },
            isSettled: true,
        });
        trends.useWatchlistTrends.mockReturnValue({});
    });

    it('하이드레이션 전에는 제목 없는 자리표시자만 그린다', () => {
        setWatchlist([], { isHydrated: false });
        render(<HomeWatchlistCard />);
        expect(screen.queryByRole('heading')).toBeNull();
    });

    it('담은 것도 본 것도 없으면 인기 종목으로 안내하고 검색 버튼은 두지 않는다', () => {
        setWatchlist([]);
        render(<HomeWatchlistCard />);
        expect(
            screen.getByRole('heading', {
                name: koMessage('features.watchlist.home.heading'),
            })
        ).toBeInTheDocument();
        expect(screen.getByText(/종목 옆의 별을 누르면/)).toBeInTheDocument();
        expect(
            screen.getByRole('link', {
                name: koMessage('features.watchlist.home.popular'),
            })
        ).toHaveAttribute('href', `#${HOME_POPULAR_ANCHOR_ID}`);
        expect(
            screen.queryByRole('button', {
                name: koMessage('features.ticker-search.search.overlayLabel'),
            })
        ).toBeNull();
        expect(openSearch).not.toHaveBeenCalled();
    });

    it('회원 자리(emptyAction=search)의 빈 카드는 채움 "종목 검색하기"로 검색을 연다', async () => {
        const user = userEvent.setup();
        setWatchlist([]);
        render(<HomeWatchlistCard emptyAction="search" />);
        const search = screen.getByRole('button', {
            name: koMessage('features.watchlist.home.searchCta'),
        });
        expect(search).toHaveClass(...BUTTON_PRIMARY.split(' '));
        expect(
            screen.queryByRole('link', {
                name: koMessage('features.watchlist.home.popular'),
            })
        ).toBeNull();
        await user.click(search);
        expect(openSearch).toHaveBeenCalledTimes(1);
    });

    it('자리표시자와 빈 카드는 같은 높이 상수를 쓴다(첫 방문자는 하이드레이션에 밀리지 않는다)', () => {
        const heightClasses = HOME_WATCHLIST_EMPTY_HEIGHT.split(' ');

        setWatchlist([], { isHydrated: false });
        const first = render(<HomeWatchlistCard />);
        heightClasses.forEach(cls =>
            expect(first.container.firstElementChild).toHaveClass(cls)
        );
        first.unmount();

        setWatchlist([]);
        render(<HomeWatchlistCard />);
        const empty = screen.getByRole('region', {
            name: koMessage('features.watchlist.home.heading'),
        });
        heightClasses.forEach(cls => expect(empty).toHaveClass(cls));
    });

    it('담은 것이 없고 최근 본 것이 있으면 최근 본 탭으로 연다', () => {
        setWatchlist([]);
        localStorage.setItem(
            LOCAL_STORAGE_RECENT_SYMBOLS_KEY,
            JSON.stringify([{ symbol: 'NVDA', label: '엔비디아', viewedAt: 1 }])
        );
        render(<HomeWatchlistCard />);
        expect(
            screen.getByRole('tab', {
                name: koMessage('features.watchlist.preview.tabRecent'),
            })
        ).toHaveAttribute('aria-selected', 'true');
        expect(
            screen.getByRole('link', {
                name: koMessage('features.watchlist.home.viewAll'),
            })
        ).toHaveAttribute('href', '/watchlist?tab=recent');
    });

    it('담은 것이 있으면 관심 탭으로 열고 PC 카드는 상한까지만 그린다', () => {
        const many = Array.from(
            { length: HOME_WATCHLIST_DESKTOP_COUNT + 3 },
            (_, i) => `S${i}`
        );
        setWatchlist(many);
        render(<HomeWatchlistCard />);
        expect(screen.getByRole('tab', { name: /관심/ })).toHaveAttribute(
            'aria-selected',
            'true'
        );
        // PC(기본 matchMedia 폴리필은 lg 미만이 아니다)는 카드 목록만 그린다: 카드 N개 + "종목 담기" 1개.
        expect(
            within(screen.getByRole('list')).getAllByRole('listitem')
        ).toHaveLength(HOME_WATCHLIST_DESKTOP_COUNT + 1);
        expect(screen.queryByRole('link', { name: /개 더 보기/ })).toBeNull();
        expect(quote.useWatchlistQuote).not.toHaveBeenCalledWith(
            `S${HOME_WATCHLIST_DESKTOP_COUNT}`,
            true
        );
    });

    it('담은 것만 있고 최근 본 탭을 고르면 최근 본 빈 안내를 그린다', async () => {
        setWatchlist(['AAPL']);
        const user = userEvent.setup();
        render(<HomeWatchlistCard />);
        await user.click(
            screen.getByRole('tab', {
                name: koMessage('features.watchlist.preview.tabRecent'),
            })
        );
        expect(
            screen.getByText(/아직 둘러본 종목이 없어요/)
        ).toBeInTheDocument();
        expect(screen.queryByText(/아직 담은 종목이 없어요/)).toBeNull();
    });

    it('최근 본 것만 있고 관심 탭을 고르면 관심 빈 안내를 그린다', async () => {
        setWatchlist([]);
        localStorage.setItem(
            LOCAL_STORAGE_RECENT_SYMBOLS_KEY,
            JSON.stringify([{ symbol: 'NVDA', label: '엔비디아', viewedAt: 1 }])
        );
        const user = userEvent.setup();
        render(<HomeWatchlistCard />);
        await user.click(screen.getByRole('tab', { name: /관심/ }));
        expect(screen.getByText(/아직 담은 종목이 없어요/)).toBeInTheDocument();
        expect(screen.queryByText(/아직 둘러본 종목이 없어요/)).toBeNull();
    });

    it('PC 격자는 보이는 카드의 심볼로 흐름을 묻고, 흐름이 있는 카드에만 단어를 붙인다', () => {
        const many = Array.from(
            { length: HOME_WATCHLIST_DESKTOP_COUNT + 2 },
            (_, i) => `S${i}`
        );
        setWatchlist(many);
        trends.useWatchlistTrends.mockReturnValue({
            S1: { trend: 'bearish', support: null, resistance: null },
        });
        render(<HomeWatchlistCard />);

        expect(trends.useWatchlistTrends).toHaveBeenLastCalledWith(
            many.slice(0, HOME_WATCHLIST_DESKTOP_COUNT),
            true
        );
        expect(screen.getByRole('link', { name: /S1/ })).toHaveTextContent(
            koMessage('shared.enumLabel.trend.bearish')
        );
        expect(screen.getByRole('link', { name: /S0/ })).not.toHaveTextContent(
            koMessage('shared.enumLabel.trend.bearish')
        );
    });

    it('lg 미만이면 행 목록만 그리고 나머지는 "더 보기"로 보낸다', () => {
        const original = window.matchMedia;
        window.matchMedia = vi.fn().mockImplementation((query: string) => ({
            matches: true,
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        }));
        try {
            const many = Array.from({ length: 5 }, (_, i) => `S${i}`);
            setWatchlist(many);
            render(<HomeWatchlistCard />);
            expect(
                within(screen.getByRole('list')).getAllByRole('listitem')
            ).toHaveLength(HOME_WATCHLIST_MOBILE_COUNT);
            expect(
                screen.getByRole('link', { name: '2개 더 보기' })
            ).toHaveAttribute('href', '/watchlist');
            // 흐름도 화면에 그리는 행만 묻는다.
            expect(trends.useWatchlistTrends).toHaveBeenLastCalledWith(
                many.slice(0, HOME_WATCHLIST_MOBILE_COUNT),
                true
            );
        } finally {
            window.matchMedia = original;
        }
    });
});
