import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { MailAlertsSection } from '../MailAlertsSection';

describe('MailAlertsSection', () => {
    it('"알림" 제목으로 이름 붙은 구역 안에 안내 한 줄과 본문을 그린다', () => {
        render(
            <MailAlertsSection>
                <p>본문</p>
            </MailAlertsSection>
        );

        const region = screen.getByRole('region', { name: '알림' });
        expect(
            screen.getByRole('heading', { level: 2, name: '알림' })
        ).toBeInTheDocument();
        expect(region).toHaveTextContent(
            koMessage('app.email-report.alerts.intro')
        );
        expect(region).toContainElement(screen.getByText('본문'));
    });
});
