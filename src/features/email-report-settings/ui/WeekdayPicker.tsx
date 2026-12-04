'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type FocusEvent } from 'react';
import type { Weekday } from '@/entities/email-report/model';
import { cn } from '@/shared/lib/cn';
import type { WeekdayOption } from '../hooks/useEmailReportSettingsForm';
import { FIELD_LABEL } from './fieldLabelStyle';

interface WeekdayPickerProps {
    readonly options: readonly WeekdayOption[];
    /** 수신이 꺼져 요일을 고를 수 없다. 칩은 비활성 토큰으로 보이되 고른 요일은 채움으로 남는다. */
    readonly disabled: boolean;
    readonly onToggle: (day: Weekday) => void;
}

type ChipTone = 'on' | 'off' | 'onDisabled' | 'offDisabled';

// 비활성은 `opacity-*`가 아니라 명시 토큰으로 낸다(DESIGN.md#DS-3) — 불투명도는 글자와 경계를
// 함께 배경 쪽으로 끌어 대비를 무너뜨린다.
const CHIP_TONE: Record<ChipTone, string> = {
    on: 'cursor-pointer border-primary-500 bg-primary-600/15 font-semibold text-secondary-50',
    off: 'cursor-pointer border-border-control text-secondary-300 hover:bg-secondary-800',
    onDisabled:
        'cursor-not-allowed border-border-control bg-secondary-700 font-semibold text-secondary-500',
    offDisabled: 'cursor-not-allowed border-border-control text-secondary-500',
};

// 일곱 칸이 늘 한 줄이다(그리드 한 칸씩). 줄바꿈 흐름일 때는 폭에 따라 6+1·5+2로 끊겨 "일"이 혼자 남았다.
// 좁은 화면(360px)에서는 칸 폭이 35px쯤이 되지만 높이는 44px라 누를 높이는 지킨다(DESIGN.md#DS-23).
const CHIP =
    'inline-flex h-11 w-full min-w-0 items-center justify-center rounded-lg border px-1 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-500';

function chipTone(checked: boolean, disabled: boolean): ChipTone {
    if (disabled) return checked ? 'onDisabled' : 'offDisabled';
    return checked ? 'on' : 'off';
}

/**
 * 받을 요일 칩 묶음(`EmailReportSettingsForm`). 체크박스는 시각적으로 숨기고 라벨 칩이 보인다.
 *
 * 마지막 남은 요일은 끌 수 없다. 그 칸을 누르면 값은 그대로 두고 그때 한 번 안내("최소 하루는 골라야
 * 해요.")를 보인다. 안내를 늘 띄우면 요일을 고른 상태에서도 오류처럼 읽혔다.
 * - 안내는 그것을 띄운 선택 상태에만 붙는다(`hintFor`). 고른 요일이 바뀌거나(다른 요일 누름, 저장 실패로
 *   되돌림) 수신이 꺼지면 저절로 사라지고, 포커스가 묶음을 떠나도 지운다.
 * - 안내 줄은 높이를 늘 잡아 두어 나타나고 사라질 때 아래가 밀리지 않는다. 라이브 영역이라 늘 마운트하고
 *   내용만 바꾼다(`Toast`와 같은 이유).
 * - 마지막 남은 칸에는 같은 설명을 숨은 글로 늘 연결한다(`aria-describedby`) — 누르기 전에도 왜 꺼지지
 *   않는지 읽힌다.
 */
export function WeekdayPicker({
    options,
    disabled,
    onToggle,
}: WeekdayPickerProps) {
    const t = useTranslations('features.email-report-settings');
    const onlyDayHintId = useId();
    const selectionKey = options
        .filter(option => option.checked)
        .map(option => option.day)
        .join(',');
    const [hintFor, setHintFor] = useState<string | null>(null);
    // 수신이 꺼지면 안내를 지운다 — 다시 켰을 때 누른 적 없는 안내가 되살아나지 않게(렌더 중 조정, REACT.md#EF-1).
    if (disabled && hintFor !== null) setHintFor(null);
    const showsLastDayHint = !disabled && hintFor === selectionKey;
    const handleChange = (day: Weekday, isOnlyDay: boolean): void => {
        if (isOnlyDay) {
            setHintFor(selectionKey);
            return;
        }
        setHintFor(null);
        onToggle(day);
    };
    // 포커스가 칸 사이를 옮겨 다니는 동안은 남겨 두고, 묶음 밖으로 나가면 지운다.
    const handleBlur = (event: FocusEvent<HTMLInputElement>): void => {
        const group = event.currentTarget.closest('fieldset');
        if (!group?.contains(event.relatedTarget)) setHintFor(null);
    };
    const hint = t('EmailReportSettingsSection.f1ce16');
    return (
        <fieldset disabled={disabled}>
            <legend className={FIELD_LABEL}>
                {t('EmailReportSettingsSection.b081bb')}
            </legend>
            <div className="grid grid-cols-7 gap-1.5">
                {options.map(({ day, label, checked, isOnlyDay }) => (
                    <label
                        key={day}
                        className={cn(
                            CHIP,
                            CHIP_TONE[chipTone(checked, disabled)]
                        )}
                    >
                        <input
                            type="checkbox"
                            className="sr-only"
                            checked={checked}
                            aria-describedby={
                                isOnlyDay ? onlyDayHintId : undefined
                            }
                            onChange={() => handleChange(day, isOnlyDay)}
                            onBlur={handleBlur}
                        />
                        {label}
                    </label>
                ))}
            </div>
            <span id={onlyDayHintId} className="sr-only">
                {hint}
            </span>
            {/* text-xs 한 줄 높이(16px)를 늘 잡아 둔다. */}
            <p
                role="status"
                className="mt-2 min-h-4 text-xs text-secondary-400"
            >
                {showsLastDayHint ? hint : null}
            </p>
        </fieldset>
    );
}
