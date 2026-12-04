const auth = vi.hoisted(() => ({
    hint: false,
    user: null as { id: string } | null,
}));
vi.mock('@/entities/auth/hooks/useAuthHint', () => ({
    useAuthHint: () => auth.hint,
}));
vi.mock('@/entities/auth/hooks/useCurrentUser', () => ({
    useCurrentUser: () => ({ data: auth.user }),
}));
vi.mock('@/features/watchlist/ui/HomeWatchlistCard', () => ({
    HomeWatchlistCard: ({ emptyAction }: { emptyAction: string }) => (
        <div data-testid="card" data-empty-action={emptyAction} />
    ),
}));

import { render, screen } from '@testing-library/react';
import { HomeWatchlistSlot } from '@/features/watchlist/ui/home/HomeWatchlistSlot';

describe('HomeWatchlistSlot', () => {
    afterEach(() => {
        auth.hint = false;
        auth.user = null;
    });

    it('비회원(서버 HTML·첫 렌더 포함)은 빈 카드에서 인기 종목으로 안내한다', () => {
        render(<HomeWatchlistSlot />);
        expect(screen.getAllByTestId('card')).toHaveLength(1);
        expect(screen.getByTestId('card')).toHaveAttribute(
            'data-empty-action',
            'popular'
        );
    });

    it.each([
        ['힌트 쿠키', { hint: true, user: null }],
        ['확정된 세션', { hint: false, user: { id: 'u1' } }],
    ])('회원(%s)은 빈 카드에서 종목 검색으로 보낸다', (_label, state) => {
        auth.hint = state.hint;
        auth.user = state.user;
        render(<HomeWatchlistSlot />);
        expect(screen.getAllByTestId('card')).toHaveLength(1);
        expect(screen.getByTestId('card')).toHaveAttribute(
            'data-empty-action',
            'search'
        );
    });
});
