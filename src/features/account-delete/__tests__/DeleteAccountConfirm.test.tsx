import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDeleteAccountForm } from '@/features/account-delete/hooks/useDeleteAccountForm';
import { DeleteAccountConfirm } from '@/features/account-delete/ui/DeleteAccountConfirm';
import type { DeleteAccountFormState } from '@/shared/lib/auth/formTypes';
import { catalogMessage, koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: {}, sql: () => null })),
}));
vi.mock('@/features/account-delete/hooks/useDeleteAccountForm');
vi.mock('next/link', () => ({
    default: ({
        children,
        ...props
    }: {
        children: React.ReactNode;
        href: string;
    }) => <a {...props}>{children}</a>,
}));

const mockFormAction = vi.fn();
const mockUseDeleteAccountForm = vi.mocked(useDeleteAccountForm);

function setFormState(state: DeleteAccountFormState) {
    mockUseDeleteAccountForm.mockReturnValue([state, mockFormAction, false]);
}

const USER_EMAIL = 'user@example.com';

describe('DeleteAccountConfirm', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        setFormState({ error: null });
    });

    it('renders user email display', () => {
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        expect(screen.getByText(USER_EMAIL)).toBeInTheDocument();
    });

    it('renders email confirmation input', () => {
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        expect(
            screen.getByLabelText(
                koMessage('features.account-delete.DeleteAccountConfirm.56dd08')
            )
        ).toBeInTheDocument();
    });

    it('shows default hint when input is empty', () => {
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        expect(
            screen.getByText(koMessage('entities.auth.error.deleteHintDefault'))
        ).toBeInTheDocument();
    });

    it('shows mismatch hint when input does not match email', async () => {
        const user = userEvent.setup();
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        await user.type(
            screen.getByLabelText(
                koMessage('features.account-delete.DeleteAccountConfirm.56dd08')
            ),
            'wrong@test.com'
        );
        expect(
            screen.getByText(
                koMessage('entities.auth.error.deleteHintMismatch')
            )
        ).toBeInTheDocument();
    });

    it('shows match hint and enables submit when input matches email', async () => {
        const user = userEvent.setup();
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        await user.type(
            screen.getByLabelText(
                koMessage('features.account-delete.DeleteAccountConfirm.56dd08')
            ),
            USER_EMAIL
        );
        expect(
            screen.getByText(koMessage('entities.auth.error.deleteHintMatch'))
        ).toBeInTheDocument();
        expect(
            screen.getByRole('button', {
                name: koMessage(
                    'features.account-delete.DeleteAccountConfirm.009e27'
                ),
            })
        ).toBeEnabled();
    });

    it('disables submit button when email does not match', () => {
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        expect(
            screen.getByRole('button', {
                name: koMessage(
                    'features.account-delete.DeleteAccountConfirm.009e27'
                ),
            })
        ).toBeDisabled();
    });

    it('renders cancel link to /account', () => {
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        const cancelLink = screen.getByRole('link', { name: '취소' });
        expect(cancelLink).toHaveAttribute('href', '/account');
    });

    it('shows error alert when state has error', () => {
        setFormState({
            error: {
                code: 'not_authenticated',
                message: '로그인이 필요합니다.',
            },
        });
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        expect(screen.getByRole('alert')).toHaveTextContent(
            koMessage('entities.auth.error.notAuthenticated')
        );
    });

    /**
     * 회귀: `deleteAccount`가 그대로 넘기는 코드(`user_not_found`)의 `message`는
     * 로그용 한국어 원문이다. 그 `message`를 띄우면 영어 화면에도 한국어가 나갔다.
     */
    it('maps pass-through error codes to the active locale instead of the raw message', () => {
        setFormState({
            error: {
                code: 'user_not_found',
                message: '계정을 찾지 못했어요.',
            },
        });
        renderWithIntl(<DeleteAccountConfirm userEmail={USER_EMAIL} />, {
            locale: 'en',
        });
        expect(screen.getByRole('alert')).toHaveTextContent(
            catalogMessage('en', 'entities.auth.error.userNotFound')
        );
        expect(screen.getByRole('alert')).not.toHaveTextContent(
            '계정을 찾지 못했어요.'
        );
    });

    it('falls back to the generic delete-failed message for unmapped codes', () => {
        setFormState({
            error: { code: 'unexpected', message: 'raw internal text' },
        });
        renderWithIntl(<DeleteAccountConfirm userEmail={USER_EMAIL} />, {
            locale: 'en',
        });
        expect(screen.getByRole('alert')).toHaveTextContent(
            catalogMessage('en', 'entities.auth.error.accountDeleteFailed')
        );
    });

    it('renders warning list items', () => {
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        expect(
            screen.getByText(/이메일, 닉네임, 프로필 사진이 바로 영구 삭제/)
        ).toBeInTheDocument();
    });

    it('matches case-insensitively', async () => {
        const user = userEvent.setup();
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        await user.type(
            screen.getByLabelText(
                koMessage('features.account-delete.DeleteAccountConfirm.56dd08')
            ),
            USER_EMAIL.toUpperCase()
        );
        expect(
            screen.getByRole('button', {
                name: koMessage(
                    'features.account-delete.DeleteAccountConfirm.009e27'
                ),
            })
        ).toBeEnabled();
    });
});
