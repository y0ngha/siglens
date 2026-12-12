const launched = vi.hoisted(() => ({ value: true }));
vi.mock('@/entities/auth/hooks/useAuthHint', () => ({ useAuthHint: vi.fn() }));
vi.mock('@/entities/email-report/actions/getEmailReportSettingsAction', () => ({
    getEmailReportSettingsAction: vi.fn(),
}));
vi.mock('@/entities/mail-alert/actions/getSymbolMailAlertStateAction', () => ({
    getSymbolMailAlertStateAction: vi.fn(),
}));
vi.mock(
    '@/entities/mail-alert/lib/mailAlertConstants',
    async importOriginal => ({
        ...(await importOriginal<object>()),
        isMailAlertLaunched: () => launched.value,
    })
);

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useAuthHint } from '@/entities/auth/hooks/useAuthHint';
import { getEmailReportSettingsAction } from '@/entities/email-report/actions/getEmailReportSettingsAction';
import type { EmailReportSettingsView } from '@/entities/email-report/model';
import { getSymbolMailAlertStateAction } from '@/entities/mail-alert/actions/getSymbolMailAlertStateAction';
import { useMailAlertStarOffer } from '@/features/mail-alert/hooks/useMailAlertStarOffer';
import { subscribeSymbolAlertPanelRequests } from '@/features/mail-alert/lib/symbolAlertPanelRequests';
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import { createQueryWrapper } from './support';

const REPORT: EmailReportSettingsView = {
    enabled: false,
    daysOfWeek: [1],
    sendHour: 7,
    timezone: 'Asia/Seoul',
    isSaved: true,
};
const ALERT_OFF = {
    status: 'ready',
    owner: 'member',
    maskedEmail: 'm***@example.com',
    signals: false,
    fearGreed: false,
    categories: [],
    fearGreedZones: [],
    portfolio: false,
} as const;

function render() {
    return renderHook(() => useMailAlertStarOffer('NFLX'), {
        wrapper: createQueryWrapper(),
    }).result.current;
}

describe('useMailAlertStarOffer', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        launched.value = true;
        vi.mocked(useAuthHint).mockReturnValue(true);
        vi.mocked(getEmailReportSettingsAction).mockResolvedValue(REPORT);
        vi.mocked(getSymbolMailAlertStateAction).mockResolvedValue(ALERT_OFF);
    });

    it('메일을 하나도 받지 않는 회원이면 "메일로 받기"를 주고, 누르면 이 종목의 알림 패널을 열어 달라고 알린다', async () => {
        const requested = vi.fn();
        const unsubscribe = subscribeSymbolAlertPanelRequests(requested);

        const action = await render()();

        expect(action?.label).toBe('메일로 받기');
        action?.onAction();
        expect(requested).toHaveBeenCalledWith('NFLX');
        unsubscribe();
    });

    it('정기 리포트가 켜져 있으면 null이다(평소 "관심종목 보기")', async () => {
        vi.mocked(getEmailReportSettingsAction).mockResolvedValue({
            ...REPORT,
            enabled: true,
        });

        expect(await render()()).toBeNull();
    });

    it('비회원이면 아무것도 조회하지 않고 null이다', async () => {
        vi.mocked(useAuthHint).mockReturnValue(false);

        expect(await render()()).toBeNull();
        expect(getEmailReportSettingsAction).not.toHaveBeenCalled();
        expect(getSymbolMailAlertStateAction).not.toHaveBeenCalled();
    });

    it('조회가 실패하면 평소 동작으로 물러난다(null)', async () => {
        vi.mocked(getEmailReportSettingsAction).mockRejectedValue(
            new Error('down')
        );

        expect(await render()()).toBeNull();
    });

    it('알림 공개 전이면 아무것도 조회하지 않고 null이다', async () => {
        launched.value = false;

        expect(await render()()).toBeNull();
        expect(getEmailReportSettingsAction).not.toHaveBeenCalled();
        expect(getSymbolMailAlertStateAction).not.toHaveBeenCalled();
    });

    it('헤더 알림 버튼이 이미 읽어 둔 이 종목의 상태를 다시 묻지 않고, 다음 ☆에서도 캐시를 쓴다', async () => {
        const client = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        client.setQueryData(
            QUERY_KEYS.mailAlertSymbolState('NFLX', 'member'),
            ALERT_OFF
        );
        const resolve = renderHook(() => useMailAlertStarOffer('NFLX'), {
            wrapper: ({ children }: { children: ReactNode }) => (
                <QueryClientProvider client={client}>
                    {children}
                </QueryClientProvider>
            ),
        }).result.current;

        expect(await resolve()).not.toBeNull();
        expect(await resolve()).not.toBeNull();

        expect(getSymbolMailAlertStateAction).not.toHaveBeenCalled();
        // 리포트 설정은 처음 한 번만 묻고 그다음은 캐시다.
        expect(getEmailReportSettingsAction).toHaveBeenCalledTimes(1);
    });

    it('리포트 설정 캐시가 오래됐으면 다시 물어 그 사이 켠 리포트를 반영한다', async () => {
        const client = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
        // 2분 전에 읽은 "꺼짐". 그 사이 다른 탭에서 켰다.
        client.setQueryData(QUERY_KEYS.emailReportSettings(), REPORT, {
            updatedAt: Date.now() - 2 * 60_000,
        });
        vi.mocked(getEmailReportSettingsAction).mockResolvedValue({
            ...REPORT,
            enabled: true,
        });
        const resolve = renderHook(() => useMailAlertStarOffer('NFLX'), {
            wrapper: ({ children }: { children: ReactNode }) => (
                <QueryClientProvider client={client}>
                    {children}
                </QueryClientProvider>
            ),
        }).result.current;

        expect(await resolve()).toBeNull();
        expect(getEmailReportSettingsAction).toHaveBeenCalledTimes(1);
    });
});
