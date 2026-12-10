import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEmailReportSettings } from '@/entities/email-report/hooks/useEmailReportSettings';
import type {
    EmailReportSettingsView,
    RawEmailReportSettingsInput,
} from '@/entities/email-report/model';
import { REPORT_SETTINGS_HEADING_ID } from '@/features/email-report-settings/lib/reportSymbolsPreviewIds';
import { EmailReportSettingsSection } from '@/features/email-report-settings/ui/EmailReportSettingsSection';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { trackFunnelEvent } from '@/shared/lib/funnel/trackFunnelEvent';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ToastProvider } from '@/shared/ui/ToastProvider';

vi.mock('@/entities/email-report/hooks/useEmailReportSettings');
vi.mock('@/shared/lib/funnel/trackFunnelEvent', () => ({
    trackFunnelEvent: vi.fn(),
}));

const mockUseSettings = vi.mocked(useEmailReportSettings);
type HookReturn = ReturnType<typeof useEmailReportSettings>;

const SAVED: EmailReportSettingsView = {
    enabled: true,
    daysOfWeek: [1, 3],
    sendHour: 21,
    timezone: 'Europe/Berlin',
    isSaved: true,
};
const OFF: EmailReportSettingsView = { ...SAVED, enabled: false };
const ENABLE = '정기 리포트 받기';

function setup(overrides: Partial<HookReturn> = {}) {
    // 기본은 보낸 값을 그대로 저장된 설정으로 돌려준다.
    const mutateAsync = vi.fn(async (input: RawEmailReportSettingsInput) => ({
        status: 'ok' as const,
        settings: { ...input, isSaved: true } as EmailReportSettingsView,
    }));
    const refetch = vi.fn();
    mockUseSettings.mockReturnValue({
        settings: SAVED,
        isPending: false,
        isError: false,
        refetch,
        save: {
            mutateAsync,
            isPending: false,
        } as unknown as HookReturn['save'],
        ...overrides,
    });
    return { mutateAsync, refetch };
}

/** 저장 결과는 토스트로 알린다 — 실제 토스트 프로바이더 안에서 그린다. */
function show() {
    return render(
        <ToastProvider>
            <EmailReportSettingsSection />
        </ToastProvider>
    );
}

const reportSwitch = () => screen.getByRole('switch', { name: '정기 리포트' });

describe('EmailReportSettingsSection', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.history.replaceState({}, '', '/email-report');
    });

    describe('조회 상태', () => {
        it('조회 중이면 제목은 그대로 두고 로딩 상태를 알린다', () => {
            setup({ isPending: true, settings: undefined });
            show();

            expect(
                screen.getByRole('heading', { name: '정기 리포트' })
            ).toHaveAttribute('id', REPORT_SETTINGS_HEADING_ID);
            expect(
                screen.getByText(
                    koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.e61b39'
                    )
                )
            ).toBeInTheDocument();
            expect(screen.queryByRole('switch')).not.toBeInTheDocument();
        });

        it('조회 실패면 다시 시도 버튼이 refetch를 부른다', async () => {
            const { refetch } = setup({ isError: true, settings: undefined });
            show();

            expect(screen.getByRole('alert')).toHaveTextContent(
                koMessage(
                    'features.email-report-settings.EmailReportSettingsSection.4ba4b5'
                )
            );
            await userEvent.click(
                screen.getByRole('button', { name: '다시 시도' })
            );

            expect(refetch).toHaveBeenCalledTimes(1);
        });
    });

    it('저장된 설정으로 스위치·요일·시각을 채우고, 저장 버튼은 없다', () => {
        setup();
        show();

        expect(reportSwitch()).toBeChecked();
        const checked = screen
            .getAllByRole('checkbox')
            .filter(box => (box as HTMLInputElement).checked);
        expect(checked).toHaveLength(2);
        expect(
            screen.getByLabelText(
                koMessage(
                    'features.email-report-settings.EmailReportSettingsSection.f0cf28'
                )
            )
        ).toHaveValue('21');
        expect(
            screen.queryByRole('button', { name: /저장/ })
        ).not.toBeInTheDocument();
        // 고르는 규칙을 문장으로 설명하지 않는다.
        expect(screen.queryByText(/최대 \d+개는 일봉 차트/)).toBeNull();
    });

    it('시간대는 IANA 이름이 아니라 읽는 이름으로 알리고, 서울은 "한국 시간"이라고 한다', () => {
        setup();
        const { unmount } = show();
        expect(screen.queryByText(/Europe\/Berlin/)).not.toBeInTheDocument();
        unmount();

        setup({ settings: { ...SAVED, timezone: 'Asia/Seoul' } });
        show();

        expect(
            screen.getByText(
                koMessage(
                    'features.email-report-settings.EmailReportSettingsSection.timezoneSeoul'
                )
            )
        ).toBeInTheDocument();
    });

    describe('꺼져 있을 때', () => {
        it('이 화면의 주 버튼은 채움 "정기 리포트 받기" 하나이고 스위치는 없다', () => {
            setup({ settings: OFF });
            show();

            const button = screen.getByRole('button', { name: ENABLE });
            BUTTON_PRIMARY.split(' ').forEach(token =>
                expect(button).toHaveClass(token)
            );
            expect(screen.queryByRole('switch')).not.toBeInTheDocument();
            expect(
                screen.getByText(
                    koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.description'
                    )
                )
            ).toBeInTheDocument();
        });

        it('요일·시각 입력은 비활성이다', () => {
            setup({ settings: OFF });
            show();

            expect(
                screen.getByLabelText(
                    koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.f0cf28'
                    )
                )
            ).toBeDisabled();
            expect(screen.getAllByRole('checkbox')[0]).toBeDisabled();
        });

        it('받기 버튼을 누르면 바로 켠 값으로 저장하고 토스트로 알리며, 스위치로 바뀌고 포커스가 제목으로 간다', async () => {
            const { mutateAsync } = setup({ settings: OFF });
            show();

            await userEvent.click(screen.getByRole('button', { name: ENABLE }));

            expect(mutateAsync).toHaveBeenCalledExactlyOnceWith({
                enabled: true,
                daysOfWeek: [1, 3],
                sendHour: 21,
                timezone: 'Europe/Berlin',
            });
            expect(
                await screen.findByText(
                    koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.enabledToast'
                    )
                )
            ).toBeInTheDocument();
            expect(reportSwitch()).toBeChecked();
            expect(
                screen.queryByRole('button', { name: ENABLE })
            ).not.toBeInTheDocument();
            expect(
                screen.getByRole('heading', { name: '정기 리포트' })
            ).toHaveFocus();
            expect(
                screen.getByLabelText(
                    koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.f0cf28'
                    )
                )
            ).toBeEnabled();
        });

        it('켜기가 실패하면 받기 버튼으로 되돌리고 이유를 알린다', async () => {
            const { mutateAsync } = setup({ settings: OFF });
            mutateAsync.mockResolvedValue({
                status: 'error',
                code: 'storage_unavailable',
                message: '저장에 실패했어요. 잠시 후 다시 시도해 주세요.',
            } as never);
            show();

            await userEvent.click(screen.getByRole('button', { name: ENABLE }));

            expect(
                await screen.findByText(
                    '저장에 실패했어요. 잠시 후 다시 시도해 주세요.'
                )
            ).toBeInTheDocument();
            expect(
                screen.getByRole('button', { name: ENABLE })
            ).toBeInTheDocument();
            expect(screen.queryByRole('switch')).not.toBeInTheDocument();
        });
    });

    describe('켜져 있을 때 바꾸는 즉시 저장', () => {
        it('스위치를 끄면 바로 저장하고 "껐어요"를 알리며 받기 버튼으로 바뀐다', async () => {
            const { mutateAsync } = setup();
            show();

            await userEvent.click(reportSwitch());

            expect(mutateAsync).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({ enabled: false, daysOfWeek: [1, 3] })
            );
            expect(
                await screen.findByText(
                    koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.disabledToast'
                    )
                )
            ).toBeInTheDocument();
            expect(
                screen.getByRole('button', { name: ENABLE })
            ).toBeInTheDocument();
        });

        it('시각을 바꾸면 바로 저장하고 "저장했어요"를 알린다', async () => {
            const { mutateAsync } = setup();
            show();

            await userEvent.selectOptions(
                screen.getByLabelText(
                    koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.f0cf28'
                    )
                ),
                '6'
            );

            expect(mutateAsync).toHaveBeenCalledExactlyOnceWith({
                enabled: true,
                daysOfWeek: [1, 3],
                sendHour: 6,
                timezone: 'Europe/Berlin',
            });
            expect(
                await screen.findByText(
                    koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.savedToast'
                    )
                )
            ).toBeInTheDocument();
            expect(
                screen.getByLabelText(
                    koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.f0cf28'
                    )
                )
            ).toHaveValue('6');
        });

        it('요일을 고르면 바로 저장한다', async () => {
            const { mutateAsync } = setup();
            show();

            await userEvent.click(screen.getByRole('checkbox', { name: '금' }));

            expect(mutateAsync).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({ daysOfWeek: [1, 3, 5] })
            );
            expect(
                await screen.findByText(
                    koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.savedToast'
                    )
                )
            ).toBeInTheDocument();
        });

        it('마지막 남은 요일은 해제할 수 없다(저장도 가지 않는다)', async () => {
            const { mutateAsync } = setup({
                settings: { ...SAVED, daysOfWeek: [1] },
            });
            show();

            // 고른 상태에서는 안내가 없다 — 늘 보이면 오류처럼 읽혔다.
            const hintLine = within(
                screen.getByRole('group', {
                    name: koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.b081bb'
                    ),
                })
            ).getByRole('status');
            expect(hintLine).toBeEmptyDOMElement();

            const monday = screen.getByRole('checkbox', { name: '월' });
            await userEvent.click(monday);

            expect(mutateAsync).not.toHaveBeenCalled();
            expect(monday).toBeChecked();
            expect(hintLine).toHaveTextContent(
                koMessage(
                    'features.email-report-settings.EmailReportSettingsSection.f1ce16'
                )
            );

            // 다른 요일을 고르면 안내는 사라진다.
            await userEvent.click(screen.getByRole('checkbox', { name: '수' }));
            expect(hintLine).toBeEmptyDOMElement();
        });

        it('저장이 실패하면 값을 되돌리고 서버가 준 이유를 알린다', async () => {
            const { mutateAsync } = setup();
            mutateAsync.mockResolvedValue({
                status: 'error',
                code: 'invalid_hour',
                message: '올바른 시각을 골라 주세요.',
            } as never);
            show();

            await userEvent.selectOptions(
                screen.getByLabelText(
                    koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.f0cf28'
                    )
                ),
                '6'
            );

            expect(
                await screen.findByText('올바른 시각을 골라 주세요.')
            ).toBeInTheDocument();
            expect(
                screen.getByLabelText(
                    koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.f0cf28'
                    )
                )
            ).toHaveValue('21');
        });

        it('스위치를 끄면 포커스가 구역 제목으로 가고, 저장이 가는 동안 받기 버튼을 눌러도 요청이 겹치지 않는다', async () => {
            const { mutateAsync } = setup();
            const pending = Promise.withResolvers<never>();
            mutateAsync.mockReturnValue(pending.promise);
            show();

            await userEvent.click(reportSwitch());

            // 눌린 스위치는 사라졌다 — 포커스가 body로 떨어지지 않는다.
            expect(
                screen.getByRole('heading', { name: '정기 리포트' })
            ).toHaveFocus();
            await userEvent.click(screen.getByRole('button', { name: ENABLE }));
            expect(mutateAsync).toHaveBeenCalledTimes(1);
        });

        it('시각 저장이 가는 동안 스위치는 진행 중으로 보이고 눌러도 요청이 겹치지 않는다', async () => {
            const { mutateAsync } = setup();
            const pending = Promise.withResolvers<never>();
            mutateAsync.mockReturnValue(pending.promise);
            show();

            await userEvent.selectOptions(
                screen.getByLabelText(
                    koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.f0cf28'
                    )
                ),
                '6'
            );

            await waitFor(() =>
                expect(reportSwitch()).toHaveAttribute('aria-busy', 'true')
            );
            expect(reportSwitch()).not.toBeDisabled();
            await userEvent.click(reportSwitch());
            expect(mutateAsync).toHaveBeenCalledTimes(1);
            expect(reportSwitch()).toBeChecked();
        });
    });

    /**
     * 꺼진 상태는 묶음 `opacity-*`가 아니라 칩의 비활성 토큰으로 보인다(DESIGN.md#DS-3) —
     * 불투명도는 요일 안내·시간대 안내 글자까지 라이트 테마 4.5:1 아래로 끌어내린다.
     */
    describe('수신을 끈 요일·시각 묶음', () => {
        it('불투명도로 흐리게 하지 않는다', () => {
            setup({ settings: OFF });
            const { container } = show();

            expect(container.querySelector('[class*="opacity-"]')).toBeNull();
        });

        it('고른 요일 칩은 비활성 채움 토큰으로 보인다', () => {
            setup({ settings: OFF });
            show();

            const checkedChip = screen
                .getByRole('checkbox', { name: '월' })
                .closest('label');
            expect(checkedChip).toHaveClass(
                'bg-secondary-700',
                'text-secondary-500',
                'border-border-control'
            );
        });

        it('고르지 않은 요일 칩은 비활성 글자 토큰으로 보인다', () => {
            setup({ settings: OFF });
            show();

            const uncheckedChip = screen
                .getByRole('checkbox', { name: '화' })
                .closest('label');
            expect(uncheckedChip).toHaveClass('text-secondary-500');
        });
    });

    describe('report_enabled 퍼널 이벤트', () => {
        it('받기 버튼으로 켜면 settings 출처로 한 번 보낸다', async () => {
            setup({ settings: OFF });
            show();

            await userEvent.click(screen.getByRole('button', { name: ENABLE }));
            await screen.findByText(
                koMessage(
                    'features.email-report-settings.EmailReportSettingsSection.enabledToast'
                )
            );

            expect(trackFunnelEvent).toHaveBeenCalledExactlyOnceWith(
                'report_enabled',
                { source: 'settings' }
            );
        });

        it('?from=nudge로 열었으면 nudge 출처로 보낸다', async () => {
            window.history.replaceState({}, '', '/email-report?from=nudge');
            setup({ settings: OFF });
            show();

            await userEvent.click(screen.getByRole('button', { name: ENABLE }));
            await screen.findByText(
                koMessage(
                    'features.email-report-settings.EmailReportSettingsSection.enabledToast'
                )
            );

            expect(trackFunnelEvent).toHaveBeenCalledWith('report_enabled', {
                source: 'nudge',
            });
        });

        it('켜진 채 시각만 바꾸면 보내지 않는다', async () => {
            setup();
            show();

            await userEvent.selectOptions(
                screen.getByLabelText(
                    koMessage(
                        'features.email-report-settings.EmailReportSettingsSection.f0cf28'
                    )
                ),
                '6'
            );
            await screen.findByText(
                koMessage(
                    'features.email-report-settings.EmailReportSettingsSection.savedToast'
                )
            );

            expect(trackFunnelEvent).not.toHaveBeenCalled();
        });
    });
});
