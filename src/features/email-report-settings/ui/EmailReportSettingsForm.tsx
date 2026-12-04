'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import type { EmailReportSettingsView } from '@/entities/email-report/model';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { NativeSelect } from '@/shared/ui/NativeSelect';
import { Switch } from '@/shared/ui/Switch';
import {
    type SaveMutation,
    useEmailReportSettingsForm,
} from '../hooks/useEmailReportSettingsForm';
import { REPORT_SETTINGS_HEADING_ID } from '../lib/reportSymbolsPreviewIds';
import { EmailReportSettingsHeading } from './EmailReportSettingsHeading';
import { FIELD_LABEL } from './fieldLabelStyle';
import { WeekdayPicker } from './WeekdayPicker';

const ENABLE_BUTTON = cn(BUTTON_PRIMARY, 'h-11 w-full px-5 text-sm sm:w-auto');

interface EmailReportSettingsFormProps {
    /** 폼이 시작하는 값. 마운트 뒤 바뀌어도 따라가지 않는다(`EmailReportSettingsSection` 참고). */
    readonly initial: EmailReportSettingsView;
    readonly save: SaveMutation;
}

/**
 * 정기 리포트 수신 설정 — 받기 버튼(꺼져 있을 때) 또는 수신 스위치(켜져 있을 때), 받을 요일, 받을 시각. 어느
 * 것이든 바꾸는 즉시 저장하고 결과는 토스트로 알린다(저장 버튼 없음, DESIGN.md#DS-21). 상태와 저장 흐름은
 * `useEmailReportSettingsForm`이 갖는다.
 */
export function EmailReportSettingsForm({
    initial,
    save,
}: EmailReportSettingsFormProps) {
    const t = useTranslations('features.email-report-settings');
    const hourId = useId();
    const form = useEmailReportSettingsForm(initial, save);

    return (
        <div className="space-y-5">
            {/* 꺼져 있을 때 이 화면에서 할 일은 리포트를 받기 시작하는 것 하나다. 그래서 스위치 대신 채움 버튼 하나를
                제목 바로 아래에 둔다(이 화면의 유일한 주 버튼). 켜진 뒤에는 제목 줄의 스위치로 끈다. */}
            <EmailReportSettingsHeading>
                {form.enabled && (
                    <Switch
                        checked
                        onCheckedChange={form.handleEnabledChange}
                        pending={form.isSaving}
                        labelledBy={REPORT_SETTINGS_HEADING_ID}
                    />
                )}
            </EmailReportSettingsHeading>
            {!form.enabled && (
                <button
                    type="button"
                    onClick={form.handleEnable}
                    className={ENABLE_BUTTON}
                >
                    {t('EmailReportSettingsSection.enableButton')}
                </button>
            )}

            <WeekdayPicker
                options={form.weekdayOptions}
                disabled={!form.enabled}
                onToggle={form.handleDayToggle}
            />

            <div>
                <label htmlFor={hourId} className={FIELD_LABEL}>
                    {t('EmailReportSettingsSection.f0cf28')}
                </label>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <NativeSelect
                        wrapperClassName="w-full sm:w-40"
                        className="h-11"
                        id={hourId}
                        value={form.sendHour}
                        disabled={!form.enabled}
                        onChange={form.handleHourChange}
                    >
                        {form.hourOptions.map(({ value, label }) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </NativeSelect>
                    <p className="text-xs text-secondary-400">
                        {form.timezoneHint}
                    </p>
                </div>
            </div>
        </div>
    );
}
