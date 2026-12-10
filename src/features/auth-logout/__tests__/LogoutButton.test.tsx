import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLogout } from '@/features/auth-logout/hooks/useLogout';
import { LogoutButton } from '@/features/auth-logout/ui/LogoutButton';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { koMessage } from '@/shared/test-utils/koMessage';

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: {}, sql: () => null })),
}));
vi.mock('@/features/auth-logout/hooks/useLogout');

const mockUseLogout = vi.mocked(useLogout);

describe('LogoutButton', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renders logout text when not pending', () => {
        mockUseLogout.mockReturnValue({ pending: false, logout: vi.fn() });
        render(<LogoutButton />);
        expect(
            screen.getByRole('button', {
                name: koMessage('features.auth-logout.LogoutButton.3879f0'),
            })
        ).toBeInTheDocument();
    });

    it('renders pending text when pending', () => {
        mockUseLogout.mockReturnValue({ pending: true, logout: vi.fn() });
        render(<LogoutButton />);
        expect(
            screen.getByRole('button', {
                name: koMessage('features.auth-logout.LogoutButton.3bc873'),
            })
        ).toBeInTheDocument();
    });

    it('is aria-disabled, not disabled, when pending', () => {
        mockUseLogout.mockReturnValue({ pending: true, logout: vi.fn() });
        render(<LogoutButton />);
        const button = screen.getByRole('button');
        expect(button).toHaveAttribute('aria-disabled', 'true');
        expect(button).not.toBeDisabled();
    });

    it('keeps focus and does not call logout again while pending', async () => {
        const logoutFn = vi.fn();
        mockUseLogout.mockReturnValue({ pending: true, logout: logoutFn });
        const user = userEvent.setup();
        render(<LogoutButton />);
        const button = screen.getByRole('button');
        button.focus();
        await user.click(button);
        await user.keyboard('{Enter}');
        expect(button).toHaveFocus();
        expect(logoutFn).not.toHaveBeenCalled();
    });

    it('calls logout on click', async () => {
        const logoutFn = vi.fn();
        mockUseLogout.mockReturnValue({ pending: false, logout: logoutFn });
        const user = userEvent.setup();
        render(<LogoutButton />);
        await user.click(screen.getByRole('button'));
        expect(logoutFn).toHaveBeenCalledTimes(1);
    });

    it('renders the shared outline button shape on the account page', () => {
        mockUseLogout.mockReturnValue({ pending: false, logout: vi.fn() });
        render(<LogoutButton variant="outline" />);
        expect(
            screen.getByRole('button', {
                name: koMessage('features.auth-logout.LogoutButton.3879f0'),
            })
        ).toHaveClass(...BUTTON_OUTLINE.split(' '));
    });

    it('has button type="button"', () => {
        mockUseLogout.mockReturnValue({ pending: false, logout: vi.fn() });
        render(<LogoutButton />);
        expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
    });
});
