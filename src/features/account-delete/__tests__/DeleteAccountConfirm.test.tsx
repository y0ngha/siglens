import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDeleteAccountForm } from '@/features/account-delete/hooks/useDeleteAccountForm';
import { DeleteAccountConfirm } from '@/features/account-delete/ui/DeleteAccountConfirm';
import type { DeleteAccountFormState } from '@/shared/lib/auth/formTypes';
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
            screen.getByLabelText('계속하려면 내 이메일을 정확히 입력해 주세요')
        ).toBeInTheDocument();
    });

    it('shows default hint when input is empty', () => {
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        expect(
            screen.getByText('이메일이 맞아야 탈퇴할 수 있어요.')
        ).toBeInTheDocument();
    });

    it('shows mismatch hint when input does not match email', async () => {
        const user = userEvent.setup();
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        await user.type(
            screen.getByLabelText(
                '계속하려면 내 이메일을 정확히 입력해 주세요'
            ),
            'wrong@test.com'
        );
        expect(screen.getByText('내 이메일과 달라요.')).toBeInTheDocument();
    });

    it('shows match hint and enables submit when input matches email', async () => {
        const user = userEvent.setup();
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        await user.type(
            screen.getByLabelText(
                '계속하려면 내 이메일을 정확히 입력해 주세요'
            ),
            USER_EMAIL
        );
        expect(
            screen.getByText('이메일이 맞아요. 이제 탈퇴할 수 있어요.')
        ).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: '계정 영구 삭제' })
        ).toBeEnabled();
    });

    it('disables submit button when email does not match', () => {
        render(<DeleteAccountConfirm userEmail={USER_EMAIL} />);
        expect(
            screen.getByRole('button', { name: '계정 영구 삭제' })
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
            '로그인이 필요해요.'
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
            'We could not find that account.'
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
            'An error occurred while deleting your account. Please try again in a moment.'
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
                '계속하려면 내 이메일을 정확히 입력해 주세요'
            ),
            USER_EMAIL.toUpperCase()
        );
        expect(
            screen.getByRole('button', { name: '계정 영구 삭제' })
        ).toBeEnabled();
    });
});
