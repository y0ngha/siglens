vi.mock('@/features/watchlist/hooks/useWatchlist');
vi.mock('@/features/watchlist/hooks/useWatchlistCoachMark', () => ({
    useWatchlistCoachMark: vi.fn(() => ({
        visible: false,
        dismiss: vi.fn(),
        hide: vi.fn(),
    })),
}));
const toast = vi.hoisted(() => ({ showToast: vi.fn(), dismiss: vi.fn() }));
vi.mock('@/shared/ui/ToastProvider', () => ({ useToast: () => toast }));

import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useWatchlist } from '@/features/watchlist/hooks/useWatchlist';
import { useWatchlistCoachMark } from '@/features/watchlist/hooks/useWatchlistCoachMark';
import { WatchlistToggleButton } from '@/features/watchlist/ui/WatchlistToggleButton';
import { WATCHLIST_MAX_LOCAL } from '@/shared/config/watchlist';
import { koMessage } from '@/shared/test-utils/koMessage';

const mockUseWatchlist = vi.mocked(useWatchlist);
const mockUseCoach = vi.mocked(useWatchlistCoachMark);
type Watchlist = ReturnType<typeof useWatchlist>;

function setWatchlist(overrides: Partial<Watchlist> = {}): Watchlist {
    const value: Watchlist = {
        items: [],
        has: vi.fn(() => false),
        toggle: vi.fn(async () => 'added' as const),
        add: vi.fn(async () => 'added' as const),
        remove: vi.fn(async () => true),
        isHydrated: true,
        isAtLimit: false,
        isIdentityPending: false,
        isMember: false,
        limit: WATCHLIST_MAX_LOCAL,
        ...overrides,
    };
    mockUseWatchlist.mockReturnValue(value);
    return value;
}

describe('WatchlistToggleButton', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockUseCoach.mockReturnValue({
            visible: false,
            dismiss: vi.fn(),
            hide: vi.fn(),
        });
    });

    it('담기 전: aria-pressed=false, 이름은 상태와 무관한 "관심종목: 애플"', () => {
        setWatchlist();
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
            />
        );
        const button = screen.getByRole('button', { name: '관심종목: 애플' });
        expect(button).toHaveAttribute('aria-pressed', 'false');
        expect(button).toBeEnabled();
    });

    it('담긴 뒤: aria-pressed=true, 이름은 그대로 "관심종목: 애플"', () => {
        setWatchlist({ has: vi.fn(() => true) });
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
            />
        );
        expect(
            screen.getByRole('button', { name: '관심종목: 애플' })
        ).toHaveAttribute('aria-pressed', 'true');
    });

    it('담긴 상태는 버튼 모양에도 보인다(켜진 고스트 아이콘 버튼 BUTTON_ICON_GHOST_ON)', () => {
        setWatchlist({ has: vi.fn(() => true) });
        const { unmount } = render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
            />
        );
        expect(
            screen.getByRole('button', { name: '관심종목: 애플' })
        ).toHaveClass('bg-primary-500/15', 'text-primary-300');
        unmount();

        setWatchlist({ has: vi.fn(() => false) });
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
            />
        );
        const idle = screen.getByRole('button', { name: '관심종목: 애플' });
        expect(idle).not.toHaveClass('border');
        expect(idle).toHaveClass('hover:bg-secondary-700/50');
        expect(idle).not.toHaveClass('bg-primary-500/15');
    });

    it('하이드레이션 전에는 빈 ☆ 비활성이지만 자리는 차지한다', () => {
        setWatchlist({ isHydrated: false });
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
            />
        );
        const button = screen.getByRole('button', { name: '관심종목: 애플' });
        expect(button).toBeDisabled();
        expect(button.className).toContain('size-11');
    });

    it('상한이면 aria-disabled + 설명 텍스트가 연결되고, 포커스는 받되 클릭은 아무 일도 하지 않는다', async () => {
        const wl = setWatchlist({ isAtLimit: true });
        const user = userEvent.setup();
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
            />
        );
        const button = screen.getByRole('button', { name: '관심종목: 애플' });
        expect(button).toHaveAttribute('aria-disabled', 'true');
        expect(button).toBeEnabled();
        expect(button).toHaveAccessibleDescription(
            `관심종목은 최대 ${WATCHLIST_MAX_LOCAL}개까지 담을 수 있어요. 관심종목 페이지에서 정리해 주세요.`
        );
        await user.tab();
        expect(button).toHaveFocus();
        await user.click(button);
        expect(wl.toggle).not.toHaveBeenCalled();
    });

    it('클릭하면 toggle(entry, source)를 부른다', async () => {
        const wl = setWatchlist();
        const user = userEvent.setup();
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="home_onboarding"
            />
        );
        await user.click(screen.getByRole('button'));
        expect(wl.toggle).toHaveBeenCalledWith(
            { symbol: 'AAPL', label: '애플' },
            'home_onboarding'
        );
    });

    it('successToast면 담기 성공에 "담았어요 · 관심종목 보기" 토스트를 띄운다(빼기엔 안 띄운다)', async () => {
        setWatchlist({ toggle: vi.fn(async () => 'added' as const) });
        const user = userEvent.setup();
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
                successToast
            />
        );
        await user.click(screen.getByRole('button'));
        await waitFor(() =>
            expect(toast.showToast).toHaveBeenCalledWith({
                message: '관심종목에 담았어요',
                link: { href: '/watchlist', label: '관심종목 보기' },
            })
        );
    });

    it('동작을 넘기면(메일을 받지 않는 회원) 토스트의 동작은 그 하나뿐이다 — 관심종목 링크를 함께 두지 않는다', async () => {
        setWatchlist({ toggle: vi.fn(async () => 'added' as const) });
        const onAction = vi.fn();
        const resolveAddedAction = vi.fn(async () => ({
            label: '메일로 받기',
            onAction,
        }));
        const user = userEvent.setup();
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
                successToast
                resolveAddedAction={resolveAddedAction}
            />
        );
        await user.click(screen.getByRole('button'));
        await waitFor(() =>
            expect(toast.showToast).toHaveBeenCalledWith({
                message: '관심종목에 담았어요',
                action: { label: '메일로 받기', onAction },
            })
        );
    });

    it('담기를 먼저 보내고, "메일로 받기" 조회는 담기가 끝난 뒤에야 시작한다(서버 액션 줄에서 담기가 밀리지 않는다)', async () => {
        const calls: string[] = [];
        let finishAdd: (outcome: 'added') => void = () => {};
        const toggle = vi.fn(
            () =>
                new Promise<'added'>(resolve => {
                    calls.push('add');
                    finishAdd = resolve;
                })
        );
        const resolveAddedAction = vi.fn(async () => {
            calls.push('offer');
            return null;
        });
        setWatchlist({ toggle });
        const user = userEvent.setup();
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
                successToast
                resolveAddedAction={resolveAddedAction}
            />
        );
        await user.click(screen.getByRole('button'));

        // 클릭 직후(사용자가 곧바로 다른 화면으로 가는 순간)에는 담기만 나가 있고 조회는 아직 없다. 조회가 먼저
        // 줄을 서면 담기가 그 뒤에서 버려진다.
        expect(calls).toEqual(['add']);
        expect(resolveAddedAction).not.toHaveBeenCalled();

        finishAdd('added');
        await waitFor(() => expect(calls).toEqual(['add', 'offer']));
        await waitFor(() =>
            expect(toast.showToast).toHaveBeenCalledWith({
                message: '관심종목에 담았어요',
                link: { href: '/watchlist', label: '관심종목 보기' },
            })
        );
    });

    it('담기가 실패하면 "메일로 받기"를 조회하지 않는다', async () => {
        setWatchlist({ toggle: vi.fn(async () => 'failed' as const) });
        const resolveAddedAction = vi.fn(async () => null);
        const user = userEvent.setup();
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
                successToast
                resolveAddedAction={resolveAddedAction}
            />
        );
        await user.click(screen.getByRole('button'));
        expect(resolveAddedAction).not.toHaveBeenCalled();
        expect(toast.showToast).not.toHaveBeenCalled();
    });

    it('동작 판정이 null이면(이미 메일을 받는 회원) 평소대로 "관심종목 보기" 링크를 둔다', async () => {
        setWatchlist({ toggle: vi.fn(async () => 'added' as const) });
        const user = userEvent.setup();
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
                successToast
                resolveAddedAction={vi.fn(async () => null)}
            />
        );
        await user.click(screen.getByRole('button'));
        await waitFor(() =>
            expect(toast.showToast).toHaveBeenCalledWith({
                message: '관심종목에 담았어요',
                link: { href: '/watchlist', label: '관심종목 보기' },
            })
        );
    });

    it('동작 판정이 던져도 평소대로 "관심종목 보기" 링크를 두고 처리되지 않은 거절을 남기지 않는다', async () => {
        const unhandled = vi.fn();
        process.on('unhandledRejection', unhandled);
        setWatchlist({ toggle: vi.fn(async () => 'added' as const) });
        const user = userEvent.setup();
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
                successToast
                resolveAddedAction={vi.fn(() =>
                    Promise.reject(new Error('down'))
                )}
            />
        );
        await user.click(screen.getByRole('button'));
        await waitFor(() =>
            expect(toast.showToast).toHaveBeenCalledWith({
                message: '관심종목에 담았어요',
                link: { href: '/watchlist', label: '관심종목 보기' },
            })
        );
        await act(async () => {});
        process.off('unhandledRejection', unhandled);
        expect(unhandled).not.toHaveBeenCalled();
    });

    it('뺄 때는 동작을 정하지 않는다(조회도 하지 않는다)', async () => {
        setWatchlist({
            has: vi.fn(() => true),
            toggle: vi.fn(async () => 'removed' as const),
        });
        const resolveAddedAction = vi.fn(async () => null);
        const user = userEvent.setup();
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
                successToast
                resolveAddedAction={resolveAddedAction}
            />
        );
        await user.click(screen.getByRole('button'));
        expect(resolveAddedAction).not.toHaveBeenCalled();
        expect(toast.showToast).not.toHaveBeenCalled();
    });

    it('successToast가 없으면 토스트를 띄우지 않는다', async () => {
        setWatchlist();
        const user = userEvent.setup();
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="home_onboarding"
            />
        );
        await user.click(screen.getByRole('button'));
        expect(toast.showToast).not.toHaveBeenCalled();
    });

    it('코치 마크가 보이면 role=tooltip이 버튼의 aria-describedby로 연결되고, 첫 토글에 dismiss된다', async () => {
        const dismiss = vi.fn();
        mockUseCoach.mockReturnValue({ visible: true, dismiss, hide: vi.fn() });
        setWatchlist();
        const user = userEvent.setup();
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
                showCoachMark
            />
        );
        const tooltip = screen.getByRole('tooltip');
        expect(tooltip).toHaveTextContent(
            koMessage('features.watchlist.coach.body')
        );
        expect(
            screen.getByRole('button', { name: '관심종목: 애플' })
        ).toHaveAttribute('aria-describedby', tooltip.id);
        expect(document.activeElement).not.toBe(tooltip);
        await user.click(
            screen.getByRole('button', { name: '관심종목: 애플' })
        );
        expect(dismiss).toHaveBeenCalledTimes(1);
    });

    it('코치 마크 말풍선을 누르면 dismiss를 부른다(닫기 버튼은 두지 않는다)', async () => {
        const dismiss = vi.fn();
        mockUseCoach.mockReturnValue({ visible: true, dismiss, hide: vi.fn() });
        setWatchlist();
        const user = userEvent.setup();
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
                showCoachMark
            />
        );
        expect(
            screen.queryByRole('button', {
                name: koMessage(
                    'widgets.dashboard.MarketDataErrorNotice.76bb07'
                ),
            })
        ).toBeNull();
        await user.click(screen.getByRole('tooltip'));
        expect(dismiss).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['비회원', { isMember: false }, false],
        ['회원', { isMember: true }, true],
        ['회원, 하이드레이션 전', { isMember: true, isHydrated: false }, false],
    ] as const)(
        '관심종목이 비어 있는 %s의 코치 마크 enabled는 정해진 값이다',
        (_, overrides, enabled) => {
            setWatchlist(overrides);
            render(
                <WatchlistToggleButton
                    symbol="AAPL"
                    label="애플"
                    source="symbol_header"
                    showCoachMark
                />
            );
            expect(mockUseCoach).toHaveBeenCalledWith({ enabled });
        }
    );

    it('회원이어도 관심종목이 있으면 코치 마크를 켜지 않는다', () => {
        setWatchlist({
            isMember: true,
            items: [
                {
                    symbol: 'X',
                    companyName: null,
                    addedAt: '2026-10-09T00:00:00.000Z',
                },
            ],
        });
        render(
            <WatchlistToggleButton
                symbol="AAPL"
                label="애플"
                source="symbol_header"
                showCoachMark
            />
        );
        expect(mockUseCoach).toHaveBeenCalledWith({ enabled: false });
    });
});
