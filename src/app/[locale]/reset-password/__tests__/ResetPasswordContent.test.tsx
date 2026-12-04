const { resetFormSpy, searchParamsRef } = vi.hoisted(() => ({
    resetFormSpy: vi.fn(),
    searchParamsRef: { value: new URLSearchParams() },
}));

vi.mock('next/navigation', () => ({
    useSearchParams: () => searchParamsRef.value,
}));
vi.mock('@/features/auth-password-reset/ui/ResetPasswordForm', () => ({
    ResetPasswordForm: (props: { email: string; token: string }) => {
        resetFormSpy(props);
        return <div data-testid="reset-form" />;
    },
}));

import { render, screen } from '@testing-library/react';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ResetPasswordContent } from '../ResetPasswordContent';

describe('ResetPasswordContent', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        searchParamsRef.value = new URLSearchParams();
    });

    it('renders the form with email and token when both present', () => {
        searchParamsRef.value = new URLSearchParams({
            email: 'user@example.com',
            token: 'tok123',
        });
        render(<ResetPasswordContent />);
        expect(resetFormSpy).toHaveBeenCalledWith({
            email: 'user@example.com',
            token: 'tok123',
        });
    });

    it('shows the missing-params alert when token is absent', () => {
        searchParamsRef.value = new URLSearchParams({
            email: 'user@example.com',
        });
        render(<ResetPasswordContent />);
        expect(resetFormSpy).not.toHaveBeenCalled();
        expect(screen.getByRole('alert')).toHaveTextContent(
            koMessage('entities.auth.error.invalidResetLink')
        );
    });

    it('shows the missing-params alert when email is absent', () => {
        searchParamsRef.value = new URLSearchParams({ token: 'tok123' });
        render(<ResetPasswordContent />);
        expect(resetFormSpy).not.toHaveBeenCalled();
        expect(screen.getByRole('alert')).toHaveTextContent(
            koMessage('entities.auth.error.invalidResetLink')
        );
    });

    it('shows the missing-params alert when both absent', () => {
        render(<ResetPasswordContent />);
        expect(screen.getByRole('alert')).toHaveTextContent(
            koMessage('entities.auth.error.invalidResetLink')
        );
    });
    it('잘못된 링크면 "재설정 링크 다시 받기"를 주 버튼으로 보인다', () => {
        searchParamsRef.value = new URLSearchParams({
            email: 'user@example.com',
        });
        render(<ResetPasswordContent />);
        const link = screen.getByRole('link', {
            name: koMessage('app.reset-password.page.requestNewLink'),
        });
        expect(link).toHaveAttribute('href', '/forgot-password');
        expect(link).toHaveClass(...BUTTON_PRIMARY.split(' '));
    });

    it('링크가 맞으면 다시 받기는 폼 아래 보조 링크로 남는다', () => {
        searchParamsRef.value = new URLSearchParams({
            email: 'user@example.com',
            token: 'tok123',
        });
        render(<ResetPasswordContent />);
        const link = screen.getByRole('link', {
            name: koMessage('app.reset-password.page.7ba818'),
        });
        expect(link).toHaveAttribute('href', '/forgot-password');
        expect(link).not.toHaveClass('bg-primary-600');
    });
});
