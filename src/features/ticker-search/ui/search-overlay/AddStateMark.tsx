'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import { StarIcon } from '@/shared/ui/StrokeIcons';

/**
 * 담기 모드 결과 행의 끝에 붙는 상태 표시(DESIGN.md#DS-22). 담긴 행은 채운 별과 "담김", 아닌 행은 빈 별과
 * "담기"다. 누를 수 있는 것은 행 전체(버튼)이고 이 표시는 그 상태를 보여 주기만 한다.
 */
export function AddStateMark({ added }: { readonly added: boolean }) {
    const t = useTranslations('features.ticker-search');
    return (
        <span
            aria-hidden="true"
            className={cn(
                'inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border px-3 text-xs font-medium',
                added
                    ? 'border-primary-500 bg-primary-500/15 text-primary-300'
                    : 'border-border-control text-secondary-300'
            )}
        >
            <StarIcon filled={added} className="size-4" />
            {added ? t('addMode.markAdded') : t('addMode.markAdd')}
        </span>
    );
}
