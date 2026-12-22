'use client';

/**
 * 좁은 화면(sm 미만)의 봉 주기 선택 상자. 칩 줄(`TimeframeSelector`)과 같은 props·잠금 판정을 쓴다.
 */

import { useTranslations } from 'next-intl';
import { TIMEFRAMES } from '@/shared/config/market';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { cn } from '@/shared/lib/cn';
import { timeframeLabel } from '@/shared/lib/timeframeLabel';
import type { TimeframeSelectorProps } from './TimeframeSelector';
import { isTimeframeLocked, pickTimeframe } from './utils/timeframeLock';

interface TimeframeSelectProps extends TimeframeSelectorProps {
    className?: string;
}

export function TimeframeSelect({
    value,
    onChange,
    isFreeTier = false,
    isTierHydrated = true,
    timeframes = TIMEFRAMES,
    onLockedClick,
    className,
}: TimeframeSelectProps) {
    const t = useTranslations('widgets.chart');
    const locale = useResolvedLocale();
    const tier = { isFreeTier, isTierHydrated };

    return (
        <select
            aria-label={t('TimeframeSelect.label')}
            value={value}
            disabled={!isTierHydrated}
            title={isTierHydrated ? undefined : t('TimeframeSelector.fd0418')}
            onChange={event => {
                const next = timeframes.find(tf => tf === event.target.value);
                if (next === undefined) return;
                // 잠긴 프레임은 `value`가 그대로라 React가 선택을 되돌린다.
                pickTimeframe(next, isTimeframeLocked(next, tier), {
                    onChange,
                    onLockedClick,
                });
            }}
            // 16px 글자라 iOS가 포커스 때 화면을 확대하지 않는다. 폭은 고정이라 긴 "회원 전용" 항목이 h1을 밀지 않는다.
            className={cn(
                'h-11 w-24 shrink-0 rounded-lg border border-border-control bg-secondary-900 px-2 text-base text-secondary-200 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none disabled:text-secondary-500',
                className
            )}
        >
            {timeframes.map(timeframe => {
                const label = timeframeLabel(timeframe, locale);
                return (
                    <option key={timeframe} value={timeframe}>
                        {isTimeframeLocked(timeframe, tier)
                            ? t('TimeframeSelector.lockedLabel', { v0: label })
                            : label}
                    </option>
                );
            })}
        </select>
    );
}
