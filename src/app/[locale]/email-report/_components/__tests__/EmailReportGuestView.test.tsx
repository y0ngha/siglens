import { render, screen } from '@testing-library/react';
import { BUTTON_OUTLINE, BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { koMessage } from '@/shared/test-utils/koMessage';
import { EmailReportGuestView } from '../EmailReportGuestView';

const link = (key: string) =>
    screen.getByRole('link', { name: new RegExp(`^${koMessage(key)}`) });

describe('EmailReportGuestView', () => {
    it('샘플 메일 링크는 공개 샘플 페이지로 간다', () => {
        render(<EmailReportGuestView locale="ko" />);

        expect(link('app.email-report.guest.sample')).toHaveAttribute(
            'href',
            '/email-report/sample'
        );
    });

    it('가입은 테두리 버튼이고, 가입·로그인 모두 ?next=로 이 화면에 돌아온다', () => {
        render(<EmailReportGuestView locale="ko" />);

        const signup = link('app.email-report.guest.signup');
        expect(signup).toHaveAttribute('href', '/signup?next=%2Femail-report');
        for (const token of BUTTON_OUTLINE.split(' ')) {
            expect(signup).toHaveClass(token);
        }
        expect(signup).not.toHaveClass('bg-primary-600');
        expect(link('app.email-report.guest.login')).toHaveAttribute(
            'href',
            '/login?next=%2Femail-report'
        );
    });

    it('돌아올 경로는 요청 로케일의 경로다', () => {
        render(<EmailReportGuestView locale="en" />);

        // LocaleLink가 /en 접두사를 붙이고, next에는 로케일 경로가 실린다.
        expect(
            link('app.email-report.guest.signup').getAttribute('href')
        ).toMatch(/\/signup\?next=%2Fen%2Femail-report$/);
    });

    it('비회원 알림 설정 화면(/email-report/alerts)으로 가는 링크를 둔다', () => {
        render(<EmailReportGuestView locale="ko" />);

        expect(link('app.email-report.guest.alertsLink')).toHaveAttribute(
            'href',
            '/email-report/alerts'
        );
    });

    it('채움 버튼을 두지 않는다 — 가입은 선택이다(UX.md#UX-3)', () => {
        const { container } = render(<EmailReportGuestView locale="ko" />);

        expect(
            container.querySelector(
                `.${BUTTON_PRIMARY.split(' ').find(c => c.startsWith('bg-'))}`
            )
        ).toBeNull();
    });

    it('제목이 구역 이름이다', () => {
        render(<EmailReportGuestView locale="ko" />);

        expect(
            screen.getByRole('region', {
                name: koMessage('app.email-report.guest.title'),
            })
        ).toBeInTheDocument();
    });
});
