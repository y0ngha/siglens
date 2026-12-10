import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DeleteAccountConfirm } from '@/features/account-delete/ui/DeleteAccountConfirm';
import { koMessage } from '@/shared/test-utils/koMessage';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
    usePathname: () => '/account/delete',
    useSearchParams: () => new URLSearchParams(),
}));

vi.mock('next/link', () => ({
    default: ({
        href,
        children,
        ...props
    }: {
        href: string;
        children: React.ReactNode;
        [key: string]: unknown;
    }) => (
        <a href={href} {...props}>
            {children}
        </a>
    ),
}));

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: {}, sql: () => null })),
}));

let deleteState = { error: null as unknown };
const mockDeleteAction = vi.fn();

vi.mock('@/features/account-delete/hooks/useDeleteAccountForm', () => ({
    useDeleteAccountForm: () => [deleteState, mockDeleteAction],
}));

describe('Account Delete Flow', () => {
    const USER_EMAIL = 'user@example.com';

    beforeEach(() => {
        vi.clearAllMocks();
        deleteState = { error: null };
    });

    it('renders confirmation form with user email displayed', () => {
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        expect(screen.getByText(USER_EMAIL)).toBeInTheDocument();
        expect(
            screen.getByLabelText(
                koMessage('features.account-delete.DeleteAccountConfirm.56dd08')
            )
        ).toBeInTheDocument();
    });

    it('disables submit button when email does not match', () => {
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        const submitButton = screen.getByRole('button', {
            name: koMessage(
                'features.account-delete.DeleteAccountConfirm.009e27'
            ),
        });
        expect(submitButton).toBeDisabled();
    });

    it('enables submit button when email matches', async () => {
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        const user = userEvent.setup();
        await user.type(screen.getByLabelText(/내 이메일/), USER_EMAIL);
        const submitButton = screen.getByRole('button', {
            name: koMessage(
                'features.account-delete.DeleteAccountConfirm.009e27'
            ),
        });
        expect(submitButton).toBeEnabled();
    });

    it('shows mismatch hint when email partially typed', async () => {
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        const user = userEvent.setup();
        await user.type(screen.getByLabelText(/내 이메일/), 'wrong');
        expect(
            screen.getByText(
                koMessage('entities.auth.error.deleteHintMismatch')
            )
        ).toBeInTheDocument();
    });

    it('shows match hint when email matches', async () => {
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        const user = userEvent.setup();
        await user.type(screen.getByLabelText(/내 이메일/), USER_EMAIL);
        expect(
            screen.getByText(koMessage('entities.auth.error.deleteHintMatch'))
        ).toBeInTheDocument();
    });

    it('shows cancel link to account page', () => {
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        const cancelLink = screen.getByRole('link', { name: '취소' });
        expect(cancelLink).toHaveAttribute('href', '/account');
    });

    it('shows error alert when delete action fails', () => {
        deleteState = {
            error: {
                code: 'unexpected',
                message: 'raw internal text',
            },
        };
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        // 표시는 코드로 번역한다 — 액션의 `message`는 그대로 나가지 않는다.
        expect(
            screen.getByText(
                koMessage('entities.auth.error.accountDeleteFailed')
            )
        ).toBeInTheDocument();
    });
});
