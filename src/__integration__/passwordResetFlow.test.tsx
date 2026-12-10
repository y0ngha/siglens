import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ForgotPasswordForm } from '@/features/auth-password-reset/ui/ForgotPasswordForm';
import { ResetPasswordForm } from '@/features/auth-password-reset/ui/ResetPasswordForm';
import { koMessage } from '@/shared/test-utils/koMessage';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
    usePathname: () => '/forgot-password',
    useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: {}, sql: () => null })),
}));

let forgotState = { submitted: false, error: null };
const mockForgotAction = vi.fn();

vi.mock('@/features/auth-password-reset/hooks/useForgotPasswordForm', () => ({
    useForgotPasswordForm: () => [forgotState, mockForgotAction],
}));

let resetState = { error: null };
const mockResetAction = vi.fn();

vi.mock('@/features/auth-password-reset/hooks/useResetPasswordForm', () => ({
    useResetPasswordForm: () => [resetState, mockResetAction],
}));

describe('Password Reset Flow', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        forgotState = { submitted: false, error: null };
        resetState = { error: null };
    });

    describe('Forgot Password', () => {
        it('renders email input and submit button', () => {
            render(<ForgotPasswordForm />);
            expect(screen.getByLabelText('이메일')).toBeInTheDocument();
            expect(
                screen.getByRole('button', {
                    name: koMessage(
                        'features.auth-password-reset.ForgotPasswordForm.f4d6d3'
                    ),
                })
            ).toBeInTheDocument();
        });

        it('allows email input', async () => {
            render(<ForgotPasswordForm />);
            const user = userEvent.setup();
            await user.type(
                screen.getByLabelText('이메일'),
                'user@example.com'
            );
            expect(screen.getByLabelText('이메일')).toHaveValue(
                'user@example.com'
            );
        });

        it('shows success notice after submission', () => {
            forgotState = { submitted: true, error: null };
            render(<ForgotPasswordForm />);
            expect(
                screen.getByText(
                    koMessage(
                        'features.auth-password-reset.ForgotPasswordForm.fe04f2'
                    )
                )
            ).toBeInTheDocument();
            expect(
                screen.queryByRole('button', {
                    name: koMessage(
                        'features.auth-password-reset.ForgotPasswordForm.f4d6d3'
                    ),
                })
            ).not.toBeInTheDocument();
        });
    });

    describe('Reset Password', () => {
        it('renders new password fields and submit button', () => {
            render(
                <ResetPasswordForm
                    email="user@example.com"
                    token="test-token"
                />
            );
            expect(
                screen.getByLabelText(
                    koMessage(
                        'features.auth-password-reset.ResetPasswordForm.783ba8'
                    )
                )
            ).toBeInTheDocument();
            expect(
                screen.getByLabelText(
                    koMessage(
                        'features.auth-password-reset.ResetPasswordForm.2fe1f8'
                    )
                )
            ).toBeInTheDocument();
            expect(
                screen.getByRole('button', {
                    name: koMessage(
                        'features.auth-password-reset.ResetPasswordForm.4c7b96'
                    ),
                })
            ).toBeInTheDocument();
        });

        it('shows mismatch error when passwords differ', async () => {
            render(
                <ResetPasswordForm
                    email="user@example.com"
                    token="test-token"
                />
            );
            const user = userEvent.setup();
            await user.type(
                screen.getByLabelText(
                    koMessage(
                        'features.auth-password-reset.ResetPasswordForm.783ba8'
                    )
                ),
                'NewPassword1!'
            );
            await user.type(
                screen.getByLabelText(
                    koMessage(
                        'features.auth-password-reset.ResetPasswordForm.2fe1f8'
                    )
                ),
                'DifferentPass1!'
            );
            await user.click(
                screen.getByRole('button', {
                    name: koMessage(
                        'features.auth-password-reset.ResetPasswordForm.4c7b96'
                    ),
                })
            );
            expect(
                screen.getByText(
                    koMessage(
                        'features.auth-password-reset.ResetPasswordForm.c3b85c'
                    )
                )
            ).toBeInTheDocument();
        });

        it('shows invalid token error', () => {
            resetState = {
                error: { code: 'invalid_token', message: '' },
            } as unknown as typeof resetState;
            render(
                <ResetPasswordForm email="user@example.com" token="invalid" />
            );
            expect(
                screen.getByText(
                    koMessage('entities.auth.error.invalidResetToken')
                )
            ).toBeInTheDocument();
        });
    });
});
