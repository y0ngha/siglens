vi.mock('@/features/watchlist/hooks/useWatchlist');
vi.mock('@/views/watchlist/WatchlistSection', () => ({
    WatchlistSection: ({ sort }: { sort: string }) => (
        <div data-testid="watchlist-section">{sort}</div>
    ),
}));
vi.mock('@/features/watchlist/ui/RecentSymbolsList', () => ({
    RecentSymbolsList: () => <div data-testid="recent-list" />,
}));
const openWatchlistAdd = vi.hoisted(() => vi.fn());
vi.mock('@/features/watchlist/hooks/useOpenTickerSearch', () => ({
    useOpenWatchlistAdd: () => openWatchlistAdd,
}));

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useWatchlist } from '@/features/watchlist/hooks/useWatchlist';
import { koMessage } from '@/shared/test-utils/koMessage';
import { WatchlistPageContent } from '@/views/watchlist/WatchlistPageContent';

describe('WatchlistPageContent', () => {
    function setWatchlist(
        overrides: Partial<ReturnType<typeof useWatchlist>> = {}
    ) {
        vi.mocked(useWatchlist).mockReturnValue({
            items: [],
            has: () => false,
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

    beforeEach(() => {
        window.history.replaceState(null, '', '/watchlist');
        setWatchlist();
    });

    it('?tab=recent면 최근 본 탭으로 연다', () => {
        window.history.replaceState(null, '', '/watchlist?tab=recent');
        render(<WatchlistPageContent />);
        expect(screen.getByTestId('recent-list')).toBeInTheDocument();
    });

    it('탭을 바꾸면 URL에 남기고, 관심 탭으로 돌아오면 파라미터를 지운다', async () => {
        const user = userEvent.setup();
        render(<WatchlistPageContent />);
        expect(screen.getByTestId('watchlist-section')).toHaveTextContent(
            'added'
        );
        await user.click(
            screen.getByRole('tab', {
                name: koMessage('features.watchlist.preview.tabRecent'),
            })
        );
        expect(window.location.search).toBe('?tab=recent');
        expect(screen.getByTestId('recent-list')).toBeInTheDocument();
        await user.click(screen.getByRole('tab', { name: /관심/ }));
        expect(window.location.search).toBe('');
    });

    it('정렬을 바꾸면 목록에 전달한다', async () => {
        setWatchlist({
            items: [
                {
                    symbol: 'AAPL',
                    companyName: 'Apple Inc.',
                    addedAt: '2026-12-01T00:00:00.000Z',
                },
            ],
        });
        const user = userEvent.setup();
        render(<WatchlistPageContent />);
        await user.selectOptions(screen.getByLabelText('정렬'), 'change');
        expect(screen.getByTestId('watchlist-section')).toHaveTextContent(
            'change'
        );
    });

    it('회원 여부를 모르는 동안의 빈 목록이면 관심 탭에 개수(0)를 그리지 않는다', () => {
        setWatchlist({ isIdentityPending: true });
        render(<WatchlistPageContent />);
        expect(screen.getByRole('tab', { name: '관심' })).toHaveTextContent(
            /^관심$/
        );
    });

    it('목록이 확정되면 관심 탭에 개수를 그린다', () => {
        render(<WatchlistPageContent />);
        expect(screen.getByRole('tab', { name: /관심/ })).toHaveTextContent(
            /^관심0$/
        );
    });

    it('종목 담기는 검색을 담기 모드로 연다', async () => {
        const user = userEvent.setup();
        render(<WatchlistPageContent />);
        await user.click(
            screen.getByRole('button', {
                name: koMessage('features.watchlist.common.add'),
            })
        );
        expect(openWatchlistAdd).toHaveBeenCalled();
    });

    it('담은 종목이 없다고 확정되면 정렬을 숨긴다', () => {
        render(<WatchlistPageContent />);
        expect(screen.queryByLabelText('정렬')).toBeNull();
    });

    it('목록을 불러오는 동안은 정렬을 그대로 두어 뒤늦게 나타나며 줄이 밀리지 않게 한다', () => {
        setWatchlist({ isHydrated: false });
        render(<WatchlistPageContent />);
        expect(screen.getByLabelText('정렬')).toBeInTheDocument();
    });
});
