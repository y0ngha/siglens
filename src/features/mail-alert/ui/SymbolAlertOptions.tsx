'use client';

import type { FearGreedLabel } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import {
    FEAR_GREED_ALERT_ZONES,
    SYMBOL_ALERT_CATEGORIES,
} from '@/entities/mail-alert/lib/mailAlertConstants';
import type {
    MailAlertLinkAuth,
    SymbolAlertCategory,
} from '@/entities/mail-alert/model';
import { BUTTON_CHIP, BUTTON_CHIP_SELECTED } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { Switch } from '@/shared/ui/Switch';
import {
    useSymbolAlertOption,
    type SymbolAlertOptionNotice,
} from '../hooks/useSymbolAlertOption';
import type { AlertOptionTarget } from '../lib/alertTopicSwitchRequest';

/**
 * 종목 알림의 세부 선택 스위치와 칩이 화면(종목 패널, 메일 설정)마다 다르게 받는 것. 값이 화면에 어떻게 반영되는지(`onChange`),
 * 결과를 어디에 알리는지(`onNotice`)는 화면이 정한다.
 */
/** 공포 탐욕 구간 칩이 쓰는 연결. 종목과 시장이 함께 쓴다(시장에는 범주가 없다). */
export interface ZoneOptionBindings {
    /** 선택이 붙는 종목 또는 시장. */
    readonly target: AlertOptionTarget;
    readonly link?: MailAlertLinkAuth;
    readonly onZoneChange: (zone: FearGreedLabel, on: boolean) => void;
    readonly onNotice: (notice: SymbolAlertOptionNotice) => void;
    readonly onSubscriberRemoved: () => void;
    readonly onSaved?: () => void;
    readonly mutationKey?: readonly unknown[];
}

/** 종목의 범주 스위치까지 쓰는 연결. */
export interface SymbolAlertOptionBindings extends ZoneOptionBindings {
    readonly onCategoryChange: (
        category: SymbolAlertCategory,
        on: boolean
    ) => void;
}

interface CategoryRowProps {
    readonly category: SymbolAlertCategory;
    readonly label: string;
    /** 매수·매도 줄 아래에 붙는, 어떤 신호가 들어가는지 알리는 보조 문장. */
    readonly hint?: string;
    readonly checked: boolean;
    readonly bindings: SymbolAlertOptionBindings;
    readonly className: string;
}

function CategoryRow({
    category,
    label,
    hint,
    checked,
    bindings,
    className,
}: CategoryRowProps) {
    const labelId = useId();
    const hintId = useId();
    const { pending, toggle } = useSymbolAlertOption({
        target: bindings.target,
        part: 'signals',
        value: category,
        link: bindings.link,
        onChange: on => bindings.onCategoryChange(category, on),
        onNotice: bindings.onNotice,
        onSubscriberRemoved: bindings.onSubscriberRemoved,
        onSaved: bindings.onSaved,
        mutationKey: bindings.mutationKey,
    });
    return (
        <li className={className}>
            <div className="min-w-0">
                <span id={labelId} className="block text-sm text-secondary-100">
                    {label}
                </span>
                {hint !== undefined && (
                    <span
                        id={hintId}
                        className="mt-0.5 block text-xs text-secondary-400"
                    >
                        {hint}
                    </span>
                )}
            </div>
            <Switch
                checked={checked}
                onCheckedChange={toggle}
                pending={pending}
                labelledBy={labelId}
                describedBy={hint === undefined ? undefined : hintId}
            />
        </li>
    );
}

interface SymbolCategorySwitchesProps {
    /** 지금 켜 둔 범주. */
    readonly categories: readonly SymbolAlertCategory[];
    readonly bindings: SymbolAlertOptionBindings;
    /** 줄 모양. 패널과 메일 설정이 줄 여백을 달리 쓴다. */
    readonly rowClassName: string;
}

/**
 * 종목 알림의 범주 다섯 줄(추세, 지지선·저항선, 매매 계획, 매수 신호, 매도 신호). `<ul>` 안에 놓는 `<li>` 묶음이다.
 * 매수·매도 줄에는 그 범주에 드는 신호 이름을 보조 문장으로 보인다.
 */
export function SymbolCategorySwitches({
    categories,
    bindings,
    rowClassName,
}: SymbolCategorySwitchesProps) {
    const t = useTranslations('features.mail-alert');
    const labels: Record<SymbolAlertCategory, string> = {
        trend: t('categoryTrend'),
        level: t('categoryLevel'),
        plan: t('categoryPlan'),
        bullish: t('categoryBullish'),
        bearish: t('categoryBearish'),
    };
    const hints: Partial<Record<SymbolAlertCategory, string>> = {
        bullish: t('hintBullish'),
        bearish: t('hintBearish'),
    };
    return (
        <>
            {SYMBOL_ALERT_CATEGORIES.map(category => (
                <CategoryRow
                    key={category}
                    category={category}
                    label={labels[category]}
                    hint={hints[category]}
                    checked={categories.includes(category)}
                    bindings={bindings}
                    className={rowClassName}
                />
            ))}
        </>
    );
}

interface ZoneChipProps {
    readonly zone: FearGreedLabel;
    readonly label: string;
    readonly selected: boolean;
    /** 마지막 하나는 끌 수 없다(전부 끄려면 위의 스위치를 끈다). */
    readonly isLast: boolean;
    readonly bindings: ZoneOptionBindings;
}

function ZoneChip({ zone, label, selected, isLast, bindings }: ZoneChipProps) {
    const t = useTranslations('features.mail-alert');
    const { pending, toggle } = useSymbolAlertOption({
        target: bindings.target,
        part: 'fearGreed',
        value: zone,
        link: bindings.link,
        onChange: on => bindings.onZoneChange(zone, on),
        onNotice: bindings.onNotice,
        onSubscriberRemoved: bindings.onSubscriberRemoved,
        onSaved: bindings.onSaved,
        mutationKey: bindings.mutationKey,
    });
    const handleClick = (): void => {
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — 저장 중 재호출은 `useSymbolAlertOption.toggle`이 `isPending`으로 한 번 더 막는다
        if (pending) return;
        // 마지막 하나는 칩으로 끌 수 없다. 칩은 고른 모양 그대로 두고 왜 안 되는지만 알린다.
        if (selected && isLast) {
            bindings.onNotice({ tone: 'error', text: t('zoneKeepOne') });
            return;
        }
        toggle(!selected);
    };
    return (
        <button
            type="button"
            aria-pressed={selected}
            aria-disabled={pending}
            onClick={handleClick}
            className={cn(
                selected ? BUTTON_CHIP_SELECTED : BUTTON_CHIP,
                pending && 'cursor-not-allowed'
            )}
        >
            {label}
        </button>
    );
}

interface FearGreedZoneChipsProps {
    /** 지금 받는 구간. */
    readonly zones: readonly FearGreedLabel[];
    readonly bindings: ZoneOptionBindings;
}

/** 공포 탐욕 알림을 받을 구간을 고르는 칩 다섯 개(약한 쪽부터). 고른 칩은 굵게 보이고 `aria-pressed`로 알린다. */
export function FearGreedZoneChips({
    zones,
    bindings,
}: FearGreedZoneChipsProps) {
    const t = useTranslations('features.mail-alert');
    const captionId = useId();
    const labels: Record<FearGreedLabel, string> = {
        EXTREME_FEAR: t('zoneExtremeFear'),
        FEAR: t('zoneFear'),
        NEUTRAL: t('zoneNeutral'),
        GREED: t('zoneGreed'),
        EXTREME_GREED: t('zoneExtremeGreed'),
    };
    return (
        <div role="group" aria-labelledby={captionId}>
            <p id={captionId} className="text-xs text-secondary-400">
                {t('zonesCaption')}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
                {FEAR_GREED_ALERT_ZONES.map(zone => (
                    <ZoneChip
                        key={zone}
                        zone={zone}
                        label={labels[zone]}
                        selected={zones.includes(zone)}
                        isLast={zones.length === 1}
                        bindings={bindings}
                    />
                ))}
            </div>
        </div>
    );
}
