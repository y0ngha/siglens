vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: vi.fn(),
}));
vi.mock('@/entities/mail-alert/server/loadMailAlertManageView', () => ({
    loadMailAlertManageView: vi.fn(),
}));
vi.mock('@/app/[locale]/email-report/_components/MailAlertsBody', () => ({
    MailAlertsBody: vi.fn(() => <div data-testid="body" />),
}));

import { render, screen } from '@testing-library/react';
import { MailAlertsBody } from '@/app/[locale]/email-report/_components/MailAlertsBody';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { loadMailAlertManageView } from '@/entities/mail-alert/server/loadMailAlertManageView';
import type { MailAlertManageLoad } from '@/entities/mail-alert/server/mailAlertFlows';
import type { AuthUserRecord } from '@/shared/lib/auth/types';
import {
    MemberMailAlerts,
    MemberMailAlertsSkeleton,
} from '../MemberMailAlerts';

const LOAD: MailAlertManageLoad = { status: 'unavailable' };

describe('MemberMailAlerts', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(loadMailAlertManageView).mockResolvedValue(LOAD);
    });

    it('비회원이면 아무것도 읽지 않고 그리지 않는다(같은 요청의 가드가 로그인으로 보낸다)', async () => {
        vi.mocked(getCurrentUser).mockResolvedValue(null);

        await expect(MemberMailAlerts({ locale: 'ko' })).resolves.toBeNull();
        expect(loadMailAlertManageView).not.toHaveBeenCalled();
    });

    it('회원이면 서명 링크 없이(세션으로) 읽어 설정 화면용 본문에 넘긴다', async () => {
        vi.mocked(getCurrentUser).mockResolvedValue({
            id: 'user-1',
        } as AuthUserRecord);

        render(await MemberMailAlerts({ locale: 'en' }));

        expect(loadMailAlertManageView).toHaveBeenCalledExactlyOnceWith(
            undefined
        );
        expect(screen.getByTestId('body')).toBeInTheDocument();
        expect(
            vi.mocked(MailAlertsBody).mock.calls.map(([props]) => props)
        ).toEqual([
            {
                load: LOAD,
                link: undefined,
                locale: 'en',
                surface: 'settings',
            },
        ]);
    });
});

describe('MemberMailAlertsSkeleton', () => {
    it('보조 기술에서 숨긴 자리 표시다', () => {
        const { container } = render(<MemberMailAlertsSkeleton />);

        expect(container.firstElementChild).toHaveAttribute(
            'aria-hidden',
            'true'
        );
    });
});
