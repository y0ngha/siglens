import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useResetPasswordForm } from '@/features/auth-password-reset/hooks/useResetPasswordForm';
import { ResetPasswordForm } from '@/features/auth-password-reset/ui/ResetPasswordForm';
import type { ResetPasswordFormState } from '@/shared/lib/auth/formTypes';
import { koMessage } from '@/shared/test-utils/koMessage';

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: {}, sql: () => null })),
}));
vi.mock('@/features/auth-password-reset/hooks/useResetPasswordForm');

const mockFormAction = vi.fn();
const mockUseResetPasswordForm = vi.mocked(useResetPasswordForm);

function setFormState(state: ResetPasswordFormState) {
    mockUseResetPasswordForm.mockReturnValue([state, mockFormAction, false]);
}

describe('ResetPasswordForm', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        setFormState({ error: null });
    });

    it('renders new password and confirm password fields', () => {
        render(<ResetPasswordForm email="user@test.com" token="abc123" />);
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
    });

    it('renders submit button', () => {
        render(<ResetPasswordForm email="user@test.com" token="abc123" />);
        expect(
            screen.getByRole('button', {
                name: koMessage(
                    'features.auth-password-reset.ResetPasswordForm.4c7b96'
                ),
            })
        ).toBeInTheDocument();
    });

    it('renders hidden email and token inputs', () => {
        render(<ResetPasswordForm email="user@test.com" token="abc123" />);
        const emailHidden = document.querySelector(
            'input[type="hidden"][name="email"]'
        ) as HTMLInputElement;
        const tokenHidden = document.querySelector(
            'input[type="hidden"][name="token"]'
        ) as HTMLInputElement;
        expect(emailHidden.value).toBe('user@test.com');
        expect(tokenHidden.value).toBe('abc123');
    });

    it('shows invalid_token error', () => {
        setFormState({
            error: { code: 'invalid_token', message: '' },
        });
        render(<ResetPasswordForm email="user@test.com" token="abc123" />);
        expect(screen.getByRole('alert')).toHaveTextContent(
            '재설정 링크가 맞지 않거나 이미 썼어요'
        );
    });

    it('shows expired_token error', () => {
        setFormState({
            error: { code: 'expired_token', message: '' },
        });
        render(<ResetPasswordForm email="user@test.com" token="abc123" />);
        expect(screen.getByRole('alert')).toHaveTextContent(
            '재설정 링크가 만료됐어요'
        );
    });

    it('shows password field error when field is password', () => {
        setFormState({
            error: {
                code: 'weak_password',
                field: 'password',
                message: '비밀번호가 너무 짧습니다.',
            },
        });
        render(<ResetPasswordForm email="user@test.com" token="abc123" />);
        expect(screen.getByRole('alert')).toHaveTextContent(
            koMessage('entities.auth.error.passwordWeak')
        );
    });

    it('allows typing in password fields', async () => {
        const user = userEvent.setup();
        render(<ResetPasswordForm email="user@test.com" token="abc123" />);
        await user.type(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.783ba8'
                )
            ),
            'newpass123'
        );
        await user.type(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.2fe1f8'
                )
            ),
            'newpass123'
        );
        expect(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.783ba8'
                )
            )
        ).toHaveValue('newpass123');
        expect(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.2fe1f8'
                )
            )
        ).toHaveValue('newpass123');
    });

    it('does not show error when state has no error', () => {
        render(<ResetPasswordForm email="user@test.com" token="abc123" />);
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('shows same_password error', () => {
        setFormState({
            error: { code: 'same_password', message: '' },
        });
        render(<ResetPasswordForm email="user@test.com" token="abc123" />);
        expect(screen.getByRole('alert')).toHaveTextContent(
            koMessage('entities.auth.error.samePassword')
        );
    });

    it('shows redis_unavailable error', () => {
        setFormState({
            error: { code: 'redis_unavailable', message: '' },
        });
        render(<ResetPasswordForm email="user@test.com" token="abc123" />);
        expect(screen.getByRole('alert')).toHaveTextContent(
            koMessage('entities.auth.error.redisUnavailable')
        );
    });

    it('shows the localized message of an unexpected error in the form banner', () => {
        setFormState({
            error: {
                code: 'unexpected',
                message: '비밀번호 재설정 중 오류가 발생했습니다.',
            },
        });
        render(<ResetPasswordForm email="user@test.com" token="abc123" />);
        expect(screen.getByRole('alert')).toHaveTextContent(
            '비밀번호 재설정 중 오류가 발생했습니다.'
        );
    });

    it('blocks submission and shows a confirm-mismatch error when passwords differ, without calling the form action', async () => {
        const user = userEvent.setup();
        render(<ResetPasswordForm email="user@test.com" token="abc123" />);
        await user.type(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.783ba8'
                )
            ),
            'newpass123'
        );
        await user.type(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.2fe1f8'
                )
            ),
            'different123'
        );
        await user.click(
            screen.getByRole('button', {
                name: koMessage(
                    'features.auth-password-reset.ResetPasswordForm.4c7b96'
                ),
            })
        );

        expect(mockFormAction).not.toHaveBeenCalled();
        expect(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.2fe1f8'
                )
            )
        ).toHaveAttribute('aria-invalid', 'true');
    });

    it('submits via the form action when both password fields match', async () => {
        const user = userEvent.setup();
        render(<ResetPasswordForm email="user@test.com" token="abc123" />);
        await user.type(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.783ba8'
                )
            ),
            'newpass123'
        );
        await user.type(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.2fe1f8'
                )
            ),
            'newpass123'
        );
        await user.click(
            screen.getByRole('button', {
                name: koMessage(
                    'features.auth-password-reset.ResetPasswordForm.4c7b96'
                ),
            })
        );

        expect(mockFormAction).toHaveBeenCalledTimes(1);
        expect(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.2fe1f8'
                )
            )
        ).not.toHaveAttribute('aria-invalid', 'true');
    });

    it('clears the confirm-mismatch error as soon as either password field changes again', async () => {
        const user = userEvent.setup();
        render(<ResetPasswordForm email="user@test.com" token="abc123" />);
        await user.type(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.783ba8'
                )
            ),
            'newpass123'
        );
        await user.type(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.2fe1f8'
                )
            ),
            'different123'
        );
        await user.click(
            screen.getByRole('button', {
                name: koMessage(
                    'features.auth-password-reset.ResetPasswordForm.4c7b96'
                ),
            })
        );
        expect(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.2fe1f8'
                )
            )
        ).toHaveAttribute('aria-invalid', 'true');

        await user.type(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.783ba8'
                )
            ),
            '4'
        );
        expect(
            screen.getByLabelText(
                koMessage(
                    'features.auth-password-reset.ResetPasswordForm.2fe1f8'
                )
            )
        ).not.toHaveAttribute('aria-invalid', 'true');
    });
});
