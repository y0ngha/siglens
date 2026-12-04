'use client';

/**
 * @file 수신 설정 폼의 상태·즉시 저장 훅과 폼 UI가 받는 모양.
 */

import { useLocale, useTranslations } from 'next-intl';
import {
    type ChangeEvent,
    useCallback,
    useMemo,
    useRef,
    useState,
} from 'react';
import type { useEmailReportSettings } from '@/entities/email-report/hooks/useEmailReportSettings';
import {
    DEFAULT_EMAIL_REPORT_TIMEZONE,
    WEEKDAYS_MONDAY_FIRST,
} from '@/entities/email-report/lib/emailReportConstants';
import type {
    EmailReportSettingsView,
    Weekday,
} from '@/entities/email-report/model';
import { useUrlSearchParam } from '@/shared/hooks/useUrlSearchParam';
import { INTL_LOCALE, resolveLocale } from '@/shared/i18n/locales';
import { trackFunnelEvent } from '@/shared/lib/funnel/trackFunnelEvent';
import { useToast } from '@/shared/ui/ToastProvider';
import { REPORT_SETTINGS_HEADING_ID } from '../lib/reportSymbolsPreviewIds';
import {
    reportSettingsDraftOf,
    saveReportSettingsDraft,
    type ReportSettingsDraft,
} from '../lib/saveReportSettings';
import { createScheduleLabelFormatters } from '../lib/scheduleLabels';
import {
    SEND_HOURS,
    detectBrowserTimeZone,
    resolveInitialTimezone,
    toggleWeekday,
} from '../lib/settingsForm';

/** 요일 칩 하나 — 월요일부터 화면 순서대로 온다. */
export interface WeekdayOption {
    readonly day: Weekday;
    readonly label: string;
    readonly checked: boolean;
    /** 마지막 남은 요일이라 끌 수 없다. */
    readonly isOnlyDay: boolean;
}

/** 발송 시각 `<option>` 하나. */
export interface HourOption {
    readonly value: number;
    readonly label: string;
}

/**
 * [[useEmailReportSettingsForm]]이 폼 UI에 넘기는 값과 핸들러. 핸들러는 화면 값이나 저장 상태가 바뀌면 새로
 * 만들어진다.
 */
export interface EmailReportSettingsFormState {
    readonly enabled: boolean;
    readonly sendHour: number;
    /** 발송 시각이 어느 시간대 기준인지 알리는 한 문장. */
    readonly timezoneHint: string;
    readonly weekdayOptions: readonly WeekdayOption[];
    readonly hourOptions: readonly HourOption[];
    /**
     * 저장 요청이 가는 중. 그동안 수신 켜기·끄기는 받지 않고(스위치가 진행 중 모양이다), 요일·시각 변경은 화면에 바로
     * 보인 뒤 지금 요청이 끝나면 마지막 값으로 한 번 더 저장한다.
     */
    readonly isSaving: boolean;
    /**
     * 수신을 켜거나 끈다. 켜면 받기 버튼이, 끄면 스위치가 화면에서 사라지므로 포커스를 구역 제목으로 옮긴다
     * (REACT.md#AX-6).
     */
    readonly handleEnabledChange: (next: boolean) => void;
    /** "정기 리포트 받기" 버튼 — `handleEnabledChange(true)`. */
    readonly handleEnable: () => void;
    readonly handleDayToggle: (day: Weekday) => void;
    readonly handleHourChange: (event: ChangeEvent<HTMLSelectElement>) => void;
}

/** 폼 훅이 받는 저장 뮤테이션 — `useEmailReportSettings().save`의 모양. */
export type SaveMutation = ReturnType<typeof useEmailReportSettings>['save'];

/**
 * 정기 리포트 수신 설정 폼의 상태와 즉시 저장(`EmailReportSettingsForm` 전용).
 *
 * 받기 버튼·스위치·요일·시각은 바꾸는 즉시 저장하고 결과를 토스트로 알린다. 저장 버튼은 없다(DESIGN.md#DS-21). 실패하면 화면을
 * 마지막으로 저장된 값으로 되돌리고 이유를 알린다. 요청은 겹치지 않는다 — 늦게 온 옛 응답이 새 값을 덮지 않게 한다.
 * 저장이 가는 동안 요일·시각을 바꾸면 그 값을 화면에 보이고 기다리게 했다가, 지금 요청이 끝나면 마지막 값 하나만
 * 저장한다(중간 값은 건너뛴다). 수신 켜기·끄기는 저장 중에는 받지 않는다(스위치가 진행 중이다). 폼은
 * `initial`(마운트 시점 값)로 시작하고 이후 바뀌어도 따라가지 않는다.
 *
 * 리포트를 켜는 것(받기 버튼)이 수신 동의다(서버가 동의 시각과 화면 `settings`를 남긴다). 꺼짐에서 켜짐으로 저장에 성공하면
 * `report_enabled` 퍼널 이벤트를 한 번 보낸다.
 */
export function useEmailReportSettingsForm(
    initial: EmailReportSettingsView,
    { mutateAsync }: SaveMutation
): EmailReportSettingsFormState {
    // 마운트 시점 값. 화면 값과 "마지막으로 저장된 값"이 같은 객체에서 시작한다.
    const [initialDraft] = useState<ReportSettingsDraft>(() =>
        reportSettingsDraftOf(initial)
    );
    const [draft, setDraft] = useState<ReportSettingsDraft>(initialDraft);
    const [isSaving, setSaving] = useState(false);
    const [timezone] = useState(() =>
        resolveInitialTimezone(initial, detectBrowserTimeZone())
    );
    // 마지막으로 서버가 확인해 준 값. 실패한 저장을 이 값으로 되돌린다.
    const savedRef = useRef<ReportSettingsDraft>(initialDraft);
    // 같은 틱의 두 번째 변경을 막는다(`isSaving` 상태는 다음 렌더에야 보인다).
    const savingRef = useRef(false);
    // 저장이 가는 동안 바뀐 마지막 값. 지금 요청이 끝나면 이 값을 저장한다.
    const queuedRef = useRef<{
        readonly draft: ReportSettingsDraft;
        readonly successText: string;
    } | null>(null);

    const t = useTranslations('features.email-report-settings');
    const locale = useLocale();
    const { showToast } = useToast();
    // 넛지에서 왔는지는 URL 쿼리로 안다. `useSearchParams`가 아니라 `useUrlSearchParam`을 쓰는 이유:
    // 전자는 가장 가까운 Suspense까지 CSR bailout시킨다.
    const from = useUrlSearchParam('from');

    const labels = useMemo(
        () => createScheduleLabelFormatters(INTL_LOCALE[resolveLocale(locale)]),
        [locale]
    );
    const weekdayOptions = useMemo(
        () =>
            WEEKDAYS_MONDAY_FIRST.map(day => {
                const checked = draft.daysOfWeek.includes(day);
                return {
                    day,
                    label: labels.weekday(day),
                    checked,
                    isOnlyDay: checked && draft.daysOfWeek.length === 1,
                };
            }),
        [draft.daysOfWeek, labels]
    );
    const hourOptions = useMemo(
        () =>
            SEND_HOURS.map(hour => ({ value: hour, label: labels.hour(hour) })),
        [labels]
    );
    const commit = useCallback(
        async (next: ReportSettingsDraft, successText: string) => {
            if (savingRef.current) {
                queuedRef.current = { draft: next, successText };
                setDraft(next);
                return;
            }
            let job: {
                readonly draft: ReportSettingsDraft;
                readonly successText: string;
            } | null = { draft: next, successText };
            while (job !== null) {
                queuedRef.current = null;
                await saveReportSettingsDraft(
                    {
                        save: mutateAsync,
                        timezone,
                        show: setDraft,
                        getSaved: () => savedRef.current,
                        setSaved: saved => {
                            savedRef.current = saved;
                        },
                        notify: message => showToast({ message }),
                        onEnabled: () =>
                            trackFunnelEvent('report_enabled', {
                                source: from === 'nudge' ? 'nudge' : 'settings',
                            }),
                        failureText: t('EmailReportSettingsSection.dcc8a2'),
                        // 가드용 ref와 화면용 상태를 한 자리에서 함께 쓴다(REACT.md#EF-6).
                        setSaving: saving => {
                            savingRef.current = saving;
                            setSaving(saving);
                        },
                        isSuperseded: () => queuedRef.current !== null,
                    },
                    job.draft,
                    job.successText
                );
                job = queuedRef.current;
            }
        },
        [mutateAsync, timezone, showToast, from, t]
    );

    const timezoneHint =
        timezone === DEFAULT_EMAIL_REPORT_TIMEZONE
            ? t('EmailReportSettingsSection.timezoneSeoul')
            : t('EmailReportSettingsSection.timezoneOther', {
                  v0: labels.timeZoneName(timezone),
              });

    const handleEnabledChange = useCallback(
        (next: boolean) => {
            // 저장 중에는 받지 않는다 — 컨트롤이 그대로 남으니 포커스도 옮기지 않는다.
            if (savingRef.current) return;
            void commit(
                { ...draft, enabled: next },
                next
                    ? t('EmailReportSettingsSection.enabledToast')
                    : t('EmailReportSettingsSection.disabledToast')
            );
            // 켜면 받기 버튼이, 끄면 스위치가 사라진다 — 눌린 컨트롤이 없어지기 전에 포커스를 구역 제목으로 옮긴다.
            document.getElementById(REPORT_SETTINGS_HEADING_ID)?.focus();
        },
        [commit, draft, t]
    );
    const handleEnable = useCallback(() => {
        handleEnabledChange(true);
    }, [handleEnabledChange]);
    const handleDayToggle = useCallback(
        (day: Weekday) => {
            const daysOfWeek = toggleWeekday(draft.daysOfWeek, day);
            // 마지막 남은 요일은 끌 수 없다 — 바뀐 것이 없으니 저장하지 않는다.
            if (daysOfWeek === draft.daysOfWeek) return;
            void commit(
                { ...draft, daysOfWeek },
                t('EmailReportSettingsSection.savedToast')
            );
        },
        [commit, draft, t]
    );
    const handleHourChange = useCallback(
        (event: ChangeEvent<HTMLSelectElement>) => {
            void commit(
                { ...draft, sendHour: Number(event.target.value) },
                t('EmailReportSettingsSection.savedToast')
            );
        },
        [commit, draft, t]
    );

    return {
        enabled: draft.enabled,
        sendHour: draft.sendHour,
        timezoneHint,
        weekdayOptions,
        hourOptions,
        isSaving,
        handleEnabledChange,
        handleEnable,
        handleDayToggle,
        handleHourChange,
    };
}
