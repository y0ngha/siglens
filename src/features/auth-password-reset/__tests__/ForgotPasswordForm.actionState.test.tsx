import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { requestPasswordResetAction } from '@/features/auth-password-reset/actions/requestPasswordResetAction';
import { ForgotPasswordForm } from '@/features/auth-password-reset/ui/ForgotPasswordForm';
import { koMessage } from '@/shared/test-utils/koMessage';

vi.mock(
    '@/features/auth-password-reset/actions/requestPasswordResetAction',
    () => ({ requestPasswordResetAction: vi.fn() })
);

const mockRequestAction = vi.mocked(requestPasswordResetAction);

describe('ForgotPasswordForm with the real action state', () => {
    beforeEach(() => {
        mockRequestAction.mockReset();
    });

    it('keeps the typed email after the action reports a format error', async () => {
        mockRequestAction.mockResolvedValue({
            submitted: false,
            errorCode: 'invalid_email',
        });
        const user = userEvent.setup();
        render(<ForgotPasswordForm />);

        await user.type(screen.getByLabelText('이메일'), 'user@example');
        await user.click(
            screen.getByRole('button', {
                name: koMessage(
                    'features.auth-password-reset.ForgotPasswordForm.f4d6d3'
                ),
            })
        );
        await screen.findByRole('alert');

        expect(screen.getByLabelText('이메일')).toHaveValue('user@example');
    });

    it('submits the typed email to the action', async () => {
        mockRequestAction.mockResolvedValue({ submitted: true });
        const user = userEvent.setup();
        render(<ForgotPasswordForm />);

        await user.type(screen.getByLabelText('이메일'), 'user@example.com');
        await user.click(
            screen.getByRole('button', {
                name: koMessage(
                    'features.auth-password-reset.ForgotPasswordForm.f4d6d3'
                ),
            })
        );
        await screen.findByText(
            koMessage('features.auth-password-reset.ForgotPasswordForm.fe04f2')
        );

        const formData = mockRequestAction.mock.calls.find(
            ([, data]) => data.get('email') === 'user@example.com'
        );
        expect(formData).not.toBeUndefined();
    });
});
