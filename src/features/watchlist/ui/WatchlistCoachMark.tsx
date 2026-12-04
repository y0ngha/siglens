'use client';

import { useTranslations } from 'next-intl';
import { BUTTON_GHOST } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { CloseIcon } from '@/shared/ui/StrokeIcons';
import { attachCoachMarkPlacement } from '../lib/coachMarkPlacement';

interface WatchlistCoachMarkProps {
    /** 트리거 버튼의 `aria-describedby`가 가리키는 id(AX-2). */
    id: string;
    onDismiss: () => void;
}

/*
 * 자리는 `attachCoachMarkPlacement`가 ☆ 사각형·뷰포트·☆ 왼쪽 그룹의 내용 끝으로 계산해 CSS 변수로
 * 넘긴다: 폭이 되면 ☆ 왼쪽 같은 줄(아래 탭 줄을 덮지 않는다), 안 되면 ☆ 아래에서 뷰포트 여백 안으로 clamp한다.
 * 본문은 누름을 통과시킨다(`pointer-events-none`, 닫기 버튼만 받는다) — 어느 자리에 놓여도 밑의 컨트롤을
 * 막지 않는다.
 * 세로 치수(`text-xs leading-relaxed`, `py-2`, `border`)는 `coachMarkPlacement.ts`의 높이 상수와 같다. 예전의
 * `right-0 w-60` 고정 배치는 390px에서 왼쪽이 화면 밖(x=-9)으로 나갔고, 1280px에서는 아래의
 * 타임프레임 선택기를 덮었다. 자리를 잡기 전(`data-side` 없음)에는 `invisible`이다(DS-6).
 * 포커스를 가져가지 않는다 — 안내지 조작이 아니다.
 */
const BUBBLE = cn(
    'pointer-events-none invisible absolute top-(--coach-top) left-(--coach-left) z-50 w-(--coach-width) rounded-lg border border-secondary-700 bg-secondary-900 px-3 py-2 text-xs leading-relaxed text-secondary-200 shadow-lg',
    'data-side:visible data-[side=start]:-translate-y-1/2',
    'motion-safe:animate-[fade-in_150ms_ease-out]'
);

/** ☆ 왼쪽 같은 줄(폭이 되면)이나 ☆ 아래의 1회 안내 말풍선. 닫기 버튼만 누를 수 있고 포커스는 옮기지 않는다. */
export function WatchlistCoachMark({ id, onDismiss }: WatchlistCoachMarkProps) {
    const t = useTranslations('features.watchlist');
    return (
        <div
            ref={attachCoachMarkPlacement}
            id={id}
            role="tooltip"
            className={BUBBLE}
        >
            <div className="flex items-start gap-2">
                <p className="min-w-0 flex-1">{t('coach.body')}</p>
                <button
                    type="button"
                    onClick={onDismiss}
                    aria-label={t('coach.dismiss')}
                    // 보이는 크기는 24px로 두고 누르는 영역만 44px로 넓힌다(음수 여백이 늘린 만큼을
                    // 되돌려 말풍선 높이는 그대로다).
                    className={cn(
                        BUTTON_GHOST,
                        'pointer-events-auto -my-2.5 -mr-2.5 size-11 shrink-0 rounded'
                    )}
                >
                    <CloseIcon className="size-3.5" />
                </button>
            </div>
        </div>
    );
}
