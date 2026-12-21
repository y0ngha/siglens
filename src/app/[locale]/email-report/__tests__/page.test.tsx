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
vi.mock('@/features/email-report-settings/ui/ReportSymbolChip', () => ({
    ReportSymbolChip: ({
        symbol,
        name,
        mode,
    }: {
        symbol: string;
        name: string | null;
        mode: string;
    }) => <li data-mode={mode}>{name ?? symbol}</li>,
}));
vi.mock('@/app/[locale]/email-report/_lib/loadReportPreview', () => ({
    loadReportPreview: vi.fn(),
}));
vi.mock('@/entities/mail-alert/server/loadMailAlertManageView', () => ({
    loadMailAlertManageView: vi.fn(),
}));
const launched = vi.hoisted(() => ({ value: true }));
vi.mock(
    '@/entities/mail-alert/lib/mailAlertConstants',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/mail-alert/lib/mailAlertConstants')
        >()),
        isMailAlertLaunched: () => launched.value,
    })
);
vi.mock('@/shared/lib/seo', () => ({
    SITE_URL: 'https://siglens.io',
}));
vi.mock('next/navigation', () => ({
    redirect: vi.fn(() => {
        throw new Error('NEXT_REDIRECT');
    }),
}));
vi.mock('next/link', () => ({
    default: ({
        href,
        children,
        ...rest
    }: {
        href: string;
        children: React.ReactNode;
        [key: string]: unknown;
    }) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));

import { render, screen } from '@testing-library/react';
import EmailReportPage, {
    generateMetadata,
} from '@/app/[locale]/email-report/page';
import { koMessage } from '@/shared/test-utils/koMessage';

const params = (locale: string) => Promise.resolve({ locale });

describe('EmailReportPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        launched.value = true;
    });

    it('메타데이터는 색인하지 않고 로케일별 canonical을 단다', async () => {
        const ko = await generateMetadata({ params: params('ko') });
        const en = await generateMetadata({ params: params('en') });

        expect(ko.title).toBe(koMessage('shared.seo.emailReport.title'));
        expect(ko.robots).toEqual({ index: false, follow: false });
        expect(ko.alternates?.canonical).toBe(
            'https://siglens.io/email-report'
        );
        expect(en.title).toBe('Mail & Alerts');
        expect(en.alternates?.canonical).toBe(
            'https://siglens.io/en/email-report'
        );
    });

    it('화면 이름은 "메일과 알림"이고 두 구역 "정기 리포트"와 "알림"을 제목으로 가진다', async () => {
        render(await EmailReportPage({ params: params('ko') }));

        expect(
            screen.getByRole('heading', {
                level: 1,
                name: koMessage('app.email-report.page.411c76'),
            })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('region', {
                name: koMessage(
                    'features.email-report-settings.EmailReportSettingsSection.heading'
                ),
            })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('heading', {
                level: 2,
                name: koMessage(
                    'features.email-report-settings.EmailReportSettingsSection.heading'
                ),
            })
        ).toBeInTheDocument();
        const alerts = screen.getByRole('region', { name: '알림' });
        expect(alerts).toHaveTextContent(
            koMessage('app.email-report.alerts.intro')
        );
        expect(
            screen.getByRole('heading', {
                level: 3,
                name: koMessage('app.email-report.page.190fd1'),
            })
        ).toBeInTheDocument();
    });

    it('옛 이름("메일 리포트", "알림 메일")과 알림 설정으로 가는 카드 링크, 고르는 규칙 설명은 없다', async () => {
        const { container } = render(
            await EmailReportPage({ params: params('ko') })
        );

        expect(container).not.toHaveTextContent('메일 리포트');
        expect(container).not.toHaveTextContent('알림 메일');
        expect(container).not.toHaveTextContent('매입 금액');
        expect(
            screen.queryByRole('link', { name: /알림/ })
        ).not.toBeInTheDocument();
    });

    it('알림 공개 전에는 알림 구역을 그리지 않는다', async () => {
        launched.value = false;

        render(await EmailReportPage({ params: params('ko') }));

        expect(
            screen.queryByRole('region', { name: '알림' })
        ).not.toBeInTheDocument();
    });
});
