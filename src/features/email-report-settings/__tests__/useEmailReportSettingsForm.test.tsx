import { act, renderHook } from '@testing-library/react';
import type { ChangeEvent } from 'react';
import type { EmailReportSettingsView } from '@/entities/email-report/model';
import {
    type SaveMutation,
    useEmailReportSettingsForm,
} from '@/features/email-report-settings/hooks/useEmailReportSettingsForm';
import { REPORT_SETTINGS_HEADING_ID } from '@/features/email-report-settings/lib/reportSymbolsPreviewIds';
import { trackFunnelEvent } from '@/shared/lib/funnel/trackFunnelEvent';

const showToast = vi.hoisted(() => vi.fn());
vi.mock('@/shared/lib/funnel/trackFunnelEvent', () => ({
    trackFunnelEvent: vi.fn(),
}));
vi.mock('@/shared/ui/ToastProvider', () => ({
    useToast: () => ({ showToast, dismiss: vi.fn() }),
}));

const INITIAL: EmailReportSettingsView = {
    enabled: true,
    daysOfWeek: [2],
    sendHour: 7,
    timezone: 'Europe/Paris',
    isSaved: true,
};

function makeSave(mutateAsync = vi.fn()): SaveMutation {
    return { mutateAsync, isPending: false } as unknown as SaveMutation;
}

function hourEvent(value: number): ChangeEvent<HTMLSelectElement> {
    return {
        target: { value: String(value) },
    } as ChangeEvent<HTMLSelectElement>;
}

/** 저장이 성공하면 보낸 값을 그대로 저장된 설정으로 돌려주는 뮤테이션. */
function echoSave() {
    return vi.fn(async (input: Omit<EmailReportSettingsView, 'isSaved'>) => ({
        status: 'ok' as const,
        settings: { ...input, isSaved: true },
    }));
}

describe('useEmailReportSettingsForm', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.history.replaceState({}, '', '/email-report');
    });

    it('요일 칩을 월요일부터 7개 내고, 마지막 남은 요일을 표시한다', () => {
        const { result } = renderHook(() =>
            useEmailReportSettingsForm(INITIAL, makeSave())
        );
        expect(
            result.current.weekdayOptions.map(
                ({ day, checked, isOnlyDay }) => ({
                    day,
                    checked,
                    isOnlyDay,
                })
            )
        ).toEqual([
            { day: 1, checked: false, isOnlyDay: false },
            { day: 2, checked: true, isOnlyDay: true },
            { day: 3, checked: false, isOnlyDay: false },
            { day: 4, checked: false, isOnlyDay: false },
            { day: 5, checked: false, isOnlyDay: false },
            { day: 6, checked: false, isOnlyDay: false },
            { day: 0, checked: false, isOnlyDay: false },
        ]);
    });

    it('시각 옵션은 24개다', () => {
        const { result } = renderHook(() =>
            useEmailReportSettingsForm(INITIAL, makeSave())
        );
        expect(result.current.hourOptions).toHaveLength(24);
    });

    describe('바꾸는 즉시 저장', () => {
        it('스위치를 끄면 다른 값은 그대로 두고 바로 저장하고 "껐어요"를 알린다', async () => {
            const heading = document.createElement('h2');
            heading.id = REPORT_SETTINGS_HEADING_ID;
            heading.tabIndex = -1;
            document.body.append(heading);
            const mutateAsync = echoSave();
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(INITIAL, makeSave(mutateAsync))
            );

            await act(async () => result.current.handleEnabledChange(false));

            expect(mutateAsync).toHaveBeenCalledExactlyOnceWith({
                enabled: false,
                daysOfWeek: [2],
                sendHour: 7,
                timezone: 'Europe/Paris',
            });
            expect(result.current.enabled).toBe(false);
            expect(showToast).toHaveBeenCalledExactlyOnceWith({
                message: '정기 리포트를 껐어요',
            });
            // 눌린 스위치가 사라지므로 포커스를 구역 제목으로 옮긴다.
            expect(heading).toHaveFocus();
            heading.remove();
        });

        it('받기 버튼은 켠 값으로 저장하고 "켰어요"를 알리며 포커스를 구역 제목으로 옮긴다', async () => {
            const heading = document.createElement('h2');
            heading.id = REPORT_SETTINGS_HEADING_ID;
            heading.tabIndex = -1;
            document.body.append(heading);
            const mutateAsync = echoSave();
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(
                    { ...INITIAL, enabled: false },
                    makeSave(mutateAsync)
                )
            );

            await act(async () => result.current.handleEnable());

            expect(mutateAsync).toHaveBeenCalledWith(
                expect.objectContaining({ enabled: true, daysOfWeek: [2] })
            );
            expect(result.current.enabled).toBe(true);
            expect(showToast).toHaveBeenCalledExactlyOnceWith({
                message: '정기 리포트를 켰어요',
            });
            expect(heading).toHaveFocus();
            heading.remove();
        });

        it('요일을 더하면 바로 저장하고 "저장했어요"를 알린다', async () => {
            const mutateAsync = echoSave();
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(INITIAL, makeSave(mutateAsync))
            );

            await act(async () => result.current.handleDayToggle(5));

            expect(mutateAsync).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({ daysOfWeek: [2, 5] })
            );
            expect(showToast).toHaveBeenCalledExactlyOnceWith({
                message: '저장했어요',
            });
        });

        it('마지막 남은 요일을 끄려 하면 바뀐 것이 없어 저장하지 않는다', async () => {
            const mutateAsync = echoSave();
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(INITIAL, makeSave(mutateAsync))
            );

            await act(async () => result.current.handleDayToggle(2));

            expect(mutateAsync).not.toHaveBeenCalled();
            expect(showToast).not.toHaveBeenCalled();
        });

        it('시각을 바꾸면 바로 저장한다', async () => {
            const mutateAsync = echoSave();
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(INITIAL, makeSave(mutateAsync))
            );

            await act(async () =>
                result.current.handleHourChange(hourEvent(20))
            );

            expect(mutateAsync).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({ sendHour: 20 })
            );
            expect(result.current.sendHour).toBe(20);
        });

        it('저장이 가는 동안의 요일·시각 변경은 화면에 보이고, 지금 요청이 끝나면 마지막 값 하나만 이어서 저장한다', async () => {
            const first = Promise.withResolvers<{
                status: 'ok';
                settings: EmailReportSettingsView;
            }>();
            const mutateAsync = vi
                .fn()
                .mockReturnValueOnce(first.promise)
                .mockImplementation(echoSave());
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(INITIAL, makeSave(mutateAsync))
            );

            act(() => result.current.handleHourChange(hourEvent(20)));
            expect(result.current.isSaving).toBe(true);
            act(() => result.current.handleDayToggle(5));
            act(() => result.current.handleHourChange(hourEvent(21)));

            // 요청은 겹치지 않고, 바꾼 값은 바로 화면에 보인다.
            expect(mutateAsync).toHaveBeenCalledTimes(1);
            expect(result.current.sendHour).toBe(21);
            expect(
                result.current.weekdayOptions.find(o => o.day === 5)?.checked
            ).toBe(true);

            await act(async () =>
                first.resolve({
                    status: 'ok',
                    settings: { ...INITIAL, sendHour: 20 },
                })
            );

            // 중간 값(요일만 바뀐 값)은 건너뛰고 마지막 화면 값을 한 번 저장한다.
            expect(mutateAsync).toHaveBeenCalledTimes(2);
            expect(mutateAsync).toHaveBeenLastCalledWith(
                expect.objectContaining({ sendHour: 21, daysOfWeek: [2, 5] })
            );
            expect(result.current.sendHour).toBe(21);
            expect(result.current.isSaving).toBe(false);
            // 앞선 요청의 결과(20시)가 화면을 덮거나 따로 알리지 않는다 — 마지막 저장의 결과 하나만 알린다.
            expect(showToast).toHaveBeenCalledExactlyOnceWith({
                message: expect.any(String),
            });
        });

        it('앞선 저장이 실패해도 기다리던 최신 값이 저장되면 그 값이 남는다', async () => {
            const first = Promise.withResolvers<never>();
            const mutateAsync = vi
                .fn()
                .mockReturnValueOnce(first.promise)
                .mockImplementation(echoSave());
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(INITIAL, makeSave(mutateAsync))
            );

            act(() => result.current.handleHourChange(hourEvent(20)));
            act(() => result.current.handleHourChange(hourEvent(22)));
            await act(async () => first.reject(new Error('boom')));

            expect(mutateAsync).toHaveBeenCalledTimes(2);
            expect(result.current.sendHour).toBe(22);
            expect(showToast).toHaveBeenCalledTimes(1);
            expect(showToast).not.toHaveBeenCalledWith({
                message: '저장에 실패했어요. 잠시 후 다시 시도해 주세요.',
            });
        });

        it('저장이 가는 동안 수신 켜기·끄기는 받지 않고 포커스도 옮기지 않는다', async () => {
            const heading = document.createElement('h2');
            heading.id = REPORT_SETTINGS_HEADING_ID;
            heading.tabIndex = -1;
            document.body.append(heading);
            const other = document.createElement('button');
            document.body.append(other);
            other.focus();
            const pending = Promise.withResolvers<{
                status: 'ok';
                settings: EmailReportSettingsView;
            }>();
            const mutateAsync = vi.fn(() => pending.promise);
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(INITIAL, makeSave(mutateAsync))
            );

            act(() => result.current.handleHourChange(hourEvent(20)));
            act(() => result.current.handleEnabledChange(false));

            expect(mutateAsync).toHaveBeenCalledTimes(1);
            expect(result.current.enabled).toBe(true);
            expect(other).toHaveFocus();
            await act(async () =>
                pending.resolve({
                    status: 'ok',
                    settings: { ...INITIAL, sendHour: 20 },
                })
            );
            expect(mutateAsync).toHaveBeenCalledTimes(1);
            expect(result.current.enabled).toBe(true);
            heading.remove();
            other.remove();
        });
    });

    describe('저장 실패', () => {
        it('서버가 오류 결과를 돌려주면 값을 되돌리고 그 이유를 알린다', async () => {
            const mutateAsync = vi.fn().mockResolvedValue({
                status: 'error',
                code: 'storage_unavailable',
                message: '저장에 실패했어요. 잠시 후 다시 시도해 주세요.',
            });
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(INITIAL, makeSave(mutateAsync))
            );

            await act(async () => result.current.handleEnabledChange(false));

            expect(result.current.enabled).toBe(true);
            expect(showToast).toHaveBeenCalledExactlyOnceWith({
                message: '저장에 실패했어요. 잠시 후 다시 시도해 주세요.',
            });
        });

        it('저장 액션이 던지면 값을 되돌리고 일반 실패 문구를 알린다', async () => {
            const mutateAsync = vi.fn().mockRejectedValue(new Error('boom'));
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(INITIAL, makeSave(mutateAsync))
            );

            await act(async () =>
                result.current.handleHourChange(hourEvent(3))
            );

            expect(result.current.sendHour).toBe(7);
            expect(showToast).toHaveBeenCalledExactlyOnceWith({
                message: '저장에 실패했어요. 잠시 후 다시 시도해 주세요.',
            });
            expect(result.current.isSaving).toBe(false);
        });

        it('실패한 뒤에는 다시 저장할 수 있다', async () => {
            const mutateAsync = vi
                .fn()
                .mockRejectedValueOnce(new Error('boom'))
                .mockImplementation(echoSave());
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(INITIAL, makeSave(mutateAsync))
            );

            await act(async () =>
                result.current.handleHourChange(hourEvent(3))
            );
            await act(async () =>
                result.current.handleHourChange(hourEvent(4))
            );

            expect(result.current.sendHour).toBe(4);
        });
    });

    describe('report_enabled 퍼널 이벤트', () => {
        const OFF: EmailReportSettingsView = { ...INITIAL, enabled: false };

        it('꺼짐에서 켜짐으로 저장되면 settings 출처로 한 번 보낸다', async () => {
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(OFF, makeSave(echoSave()))
            );

            await act(async () => result.current.handleEnable());
            await act(async () =>
                result.current.handleHourChange(hourEvent(9))
            );

            expect(trackFunnelEvent).toHaveBeenCalledExactlyOnceWith(
                'report_enabled',
                { source: 'settings' }
            );
        });

        it('?from=nudge로 열었으면 nudge 출처로 보낸다', async () => {
            window.history.replaceState({}, '', '/email-report?from=nudge');
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(OFF, makeSave(echoSave()))
            );

            await act(async () => result.current.handleEnable());

            expect(trackFunnelEvent).toHaveBeenCalledExactlyOnceWith(
                'report_enabled',
                { source: 'nudge' }
            );
        });

        it('이미 켜져 있던 설정을 바꾸면 보내지 않는다', async () => {
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(INITIAL, makeSave(echoSave()))
            );

            await act(async () => result.current.handleDayToggle(4));

            expect(trackFunnelEvent).not.toHaveBeenCalled();
        });

        it('켜기가 실패하면 보내지 않는다', async () => {
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(
                    OFF,
                    makeSave(vi.fn().mockRejectedValue(new Error('boom')))
                )
            );

            await act(async () => result.current.handleEnable());

            expect(trackFunnelEvent).not.toHaveBeenCalled();
        });
    });

    describe('저장하는 시간대와 그 안내', () => {
        function withBrowserZone<T>(zone: string, run: () => T): T {
            const real = Intl.DateTimeFormat.prototype.resolvedOptions;
            const spy = vi
                .spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
                .mockImplementation(function (this: Intl.DateTimeFormat) {
                    return { ...real.call(this), timeZone: zone };
                });
            const value = run();
            spy.mockRestore();
            return value;
        }

        it('처음 설정하는 회원은 브라우저 시간대로 저장한다', async () => {
            const mutateAsync = echoSave();
            const { result } = withBrowserZone('Pacific/Auckland', () =>
                renderHook(() =>
                    useEmailReportSettingsForm(
                        {
                            ...INITIAL,
                            enabled: false,
                            isSaved: false,
                            timezone: 'Asia/Seoul',
                        },
                        makeSave(mutateAsync)
                    )
                )
            );

            await act(async () => result.current.handleEnable());

            expect(mutateAsync).toHaveBeenCalledWith(
                expect.objectContaining({ timezone: 'Pacific/Auckland' })
            );
        });

        it('저장된 설정은 다른 기기에서 열어도 저장된 시간대를 유지한다', async () => {
            const mutateAsync = echoSave();
            const { result } = withBrowserZone('Pacific/Auckland', () =>
                renderHook(() =>
                    useEmailReportSettingsForm(INITIAL, makeSave(mutateAsync))
                )
            );

            await act(async () => result.current.handleDayToggle(4));

            expect(mutateAsync).toHaveBeenCalledWith(
                expect.objectContaining({ timezone: 'Europe/Paris' })
            );
        });

        it('서울 시간대는 "한국 시간 기준이에요."라고 알린다', () => {
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(
                    { ...INITIAL, timezone: 'Asia/Seoul' },
                    makeSave()
                )
            );

            expect(result.current.timezoneHint).toBe('한국 시간 기준이에요.');
        });

        it('다른 시간대는 IANA 이름이 아니라 읽는 이름으로 알린다', () => {
            const { result } = renderHook(() =>
                useEmailReportSettingsForm(INITIAL, makeSave())
            );

            expect(result.current.timezoneHint).toMatch(/ 기준이에요\.$/);
            expect(result.current.timezoneHint).not.toContain('Europe/Paris');
        });
    });
});
