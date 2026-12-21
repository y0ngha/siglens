vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: vi.fn(),
}));
vi.mock(
    '@/features/email-report-settings/ui/EmailReportSettingsSection',
    () => ({
        EmailReportSettingsSection: () => (
            <div data-testid="settings-section" />
        ),
    })
);
vi.mock('@/app/[locale]/email-report/_lib/loadReportPreview', () => ({
    loadReportPreview: vi.fn(),
}));
vi.mock('@/entities/mail-alert/server/loadMailAlertManageView', () => ({
    loadMailAlertManageView: vi.fn(),
}));
vi.mock('next/navigation', () => ({
    redirect: vi.fn(() => {
        throw new Error('NEXT_REDIRECT');
    }),
}));

import { render, screen } from '@testing-library/react';
import { redirect } from 'next/navigation';
import { loadReportPreview } from '@/app/[locale]/email-report/_lib/loadReportPreview';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { loadMailAlertManageView } from '@/entities/mail-alert/server/loadMailAlertManageView';
import { koMessage } from '@/shared/test-utils/koMessage';
import { EmailReportGuard, EmailReportSkeleton } from '../EmailReportGuard';

describe('EmailReportGuard', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    /** 로그인으로 튕겨 내지 않고 그 자리에서 샘플 메일과 가입 안내를 보인다. */
    it('비로그인이면 로그인으로 보내지 않고 비회원 안내를 그리며, 종목·알림을 읽지 않는다', async () => {
        vi.mocked(getCurrentUser).mockResolvedValue(null);

        render(await EmailReportGuard({ locale: 'en' }));

        expect(redirect).not.toHaveBeenCalled();
        expect(
            screen.getByRole('region', {
                name: koMessage('app.email-report.guest.title'),
            })
        ).toBeInTheDocument();
        expect(screen.queryByTestId('settings-section')).toBeNull();
        expect(
            screen.queryByRole('heading', {
                name: koMessage('app.email-report.page.190fd1'),
            })
        ).toBeNull();
        expect(loadReportPreview).not.toHaveBeenCalled();
        expect(loadMailAlertManageView).not.toHaveBeenCalled();
    });

    it('로그인 회원의 가드는 정기 리포트 구역(폼, 리포트에 담기는 종목)을 그린다', async () => {
        vi.mocked(getCurrentUser).mockResolvedValue({ id: 'u-1' } as never);

        render(await EmailReportGuard({ locale: 'ko' }));

        expect(screen.getByTestId('settings-section')).toBeInTheDocument();
        expect(
            screen.getByRole('heading', {
                level: 3,
                name: koMessage('app.email-report.page.190fd1'),
            })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('region', {
                name: koMessage('app.email-report.guest.title'),
            })
        ).toBeNull();
        expect(redirect).not.toHaveBeenCalled();
    });

    /** 세션을 읽기 전의 골격은 회원 화면과 같은 구역·제목 줄이고, 자리 표시만 채운다 — 같은 요청에 종목을 두 번 읽지 않는다. */
    it('골격은 회원 화면의 구역 제목을 그대로 두고 종목을 읽지 않는다', () => {
        render(<EmailReportSkeleton />);

        expect(
            screen.getByRole('heading', {
                level: 2,
                name: koMessage(
                    'features.email-report-settings.EmailReportSettingsSection.heading'
                ),
            })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('heading', {
                level: 3,
                name: koMessage('app.email-report.page.190fd1'),
            })
        ).toBeInTheDocument();
        expect(screen.queryByTestId('settings-section')).toBeNull();
        expect(getCurrentUser).not.toHaveBeenCalled();
        expect(loadReportPreview).not.toHaveBeenCalled();
    });
});
