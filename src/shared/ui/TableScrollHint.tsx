import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import { ArrowRightIcon } from '@/shared/ui/StrokeIcons';

interface TableScrollHintProps {
    readonly className?: string;
}

/**
 * 좁은 화면에서 옆으로 넘치는 표 바로 위에 두는 안내 한 줄. 모바일에는 스크롤바가 보이지 않아 표가 잘린 것처럼
 * 보이기 때문이다. `sm` 이상에서는 표가 대개 다 들어가서 숨긴다. 보조기술에는 표를 감싼 `region`의 이름이
 * 같은 일을 하므로 읽히지 않게 둔다.
 */
export function TableScrollHint({ className }: TableScrollHintProps) {
    const t = useTranslations('shared.ui');
    return (
        <p
            aria-hidden="true"
            className={cn(
                'flex items-center gap-1 text-xs text-secondary-400 sm:hidden',
                className
            )}
        >
            {t('TableScrollHint.hint')}
            <ArrowRightIcon className="size-3.5" />
        </p>
    );
}
