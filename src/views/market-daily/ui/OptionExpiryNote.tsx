import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';

interface OptionExpiryNoteProps {
    /** `optionExpiryNote`가 고른 문구. `null`이면 만기일이 아니라 아무것도 그리지 않는다. */
    readonly text: string | null;
}

/** 일정 구역 위쪽의 옵션 만기 안내 한 줄. 표가 아니라 그날의 성격을 알리는 문장이라 카드 면으로 따로 띄운다. */
export function OptionExpiryNote({ text }: OptionExpiryNoteProps) {
    if (text === null) return null;
    return (
        <p
            className={cn(
                SURFACE_CARD,
                'mb-4 px-3 py-2 text-sm text-secondary-200'
            )}
        >
            {text}
        </p>
    );
}
