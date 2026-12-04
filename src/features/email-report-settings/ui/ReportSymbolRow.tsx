'use client';

import { useTranslations } from 'next-intl';
import { BUTTON_OUTLINE, TOUCH_TARGET_44 } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { Switch } from '@/shared/ui/Switch';
import { useReportSymbolMode } from '../hooks/useReportSymbolMode';
import { useReportSymbolToggle } from '../hooks/useReportSymbolToggle';

interface ReportSymbolRowProps {
    /** 액션에 넘기는 종목 심볼. 이름이 있으면 그 옆에 작게 보인다. */
    symbol: string;
    /** 보유·관심종목 행의 표시명. 없으면 심볼만 보인다. */
    name: string | null;
    /** 서버가 계산한 결과: 이 종목이 상세 카드로 실리는지. */
    isDetail: boolean;
}

/** 보이는 높이 36px, 누를 높이 44px(DESIGN.md#DS-23). */
const REMOVE_BUTTON = cn(
    BUTTON_OUTLINE,
    TOUCH_TARGET_44,
    'h-9 shrink-0 px-3 text-sm aria-disabled:cursor-not-allowed aria-disabled:text-secondary-500'
);

/**
 * 리포트에 담기는 종목 한 줄: 이름, "상세" 스위치, "빼기". 줄 자체는 서버가 계산한 값이고 컨트롤만 상호작용이다.
 * 스위치는 계산된 결과를 보여 주며, 켜면 상세로 끄면 요약으로 저장한다(`useReportSymbolMode`). "빼기"는 이 종목을
 * 리포트에서만 뺀다 — 보유·관심종목 목록은 그대로다(`useReportSymbolToggle`).
 */
export function ReportSymbolRow({
    symbol,
    name,
    isDetail,
}: ReportSymbolRowProps) {
    const t = useTranslations('features.email-report-settings');
    const display = name ?? symbol;
    const mode = useReportSymbolMode(symbol, isDetail);
    const remove = useReportSymbolToggle(symbol, 'exclude', display);

    return (
        <li className="flex min-h-11 items-center gap-3 py-2">
            <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
                <span className="truncate text-sm text-secondary-100">
                    {display}
                </span>
                {name !== null && (
                    <span className="shrink-0 text-xs text-secondary-400 tabular-nums">
                        {symbol}
                    </span>
                )}
            </div>
            {/* 보이는 글자("상세")는 스위치 이름에 들어 있다. 이름에는 종목도 넣어 줄마다 구분되게 한다. */}
            <span aria-hidden="true" className="text-sm text-secondary-300">
                {t('ReportSymbolsPreview.bb4464')}
            </span>
            <Switch
                checked={mode.checked}
                onCheckedChange={mode.toggle}
                pending={mode.pending}
                ariaLabel={t('ReportSymbolRow.detailSwitch', { v0: display })}
            />
            <button
                type="button"
                onClick={remove.toggle}
                aria-disabled={remove.pending || undefined}
                aria-label={t('ReportSymbolChip.exclude', { v0: display })}
                className={REMOVE_BUTTON}
            >
                {t('ReportSymbolRow.remove')}
            </button>
        </li>
    );
}
