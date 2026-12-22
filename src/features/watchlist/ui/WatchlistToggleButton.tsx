'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import type { WatchlistSource } from '@/entities/watchlist/model';
import {
    BUTTON_ICON_GHOST,
    BUTTON_ICON_GHOST_ON,
} from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { StarIcon } from '@/shared/ui/StrokeIcons';
import type { ToastAction } from '@/shared/ui/Toast';
import { useToast } from '@/shared/ui/ToastProvider';
import { useWatchlist } from '../hooks/useWatchlist';
import { useWatchlistCoachMark } from '../hooks/useWatchlistCoachMark';
import { WatchlistCoachMark } from './WatchlistCoachMark';

interface WatchlistToggleButtonProps {
    symbol: string;
    /** 표시명(회사명). 담을 때 저장되는 라벨이다. 모르면 심볼을 넘긴다. */
    label: string;
    source: WatchlistSource;
    /** 담기 성공에 "관심종목에 담았어요 · 관심종목 보기" 토스트(종목 헤더만). */
    successToast?: boolean;
    /**
     * 담기 토스트의 동작을 바꿀지 정한다(종목 헤더가 "메일로 받기"를 넘긴다). `null`을 돌려주면 평소대로
     * "관심종목 보기" 링크다. 토스트의 동작은 늘 하나다. 담기가 저장된 **뒤에만** 부른다 — 서버 액션이라 먼저 부르면
     * 담기가 그 뒤에 줄을 선다. 실패를 던지지 말고 `null`로 돌려줘야 한다 — 그래도 던지면 이 버튼이 `null`로 받아
     * 평소 링크를 둔다(담기 자체는 이미 끝났다).
     */
    resolveAddedAction?: () => Promise<ToastAction | null>;
    /**
     * 관심종목이 비어 있는 **회원**에게 1회 코치 마크(종목 헤더만). 비회원에게는 띄우지 않는다 — 처음 온 사람이 분석을
     * 막 보는 순간 결론과 탭을 덮는다. 담기 자체는 비회원도 되고, 담은 뒤 토스트가 무엇이 됐는지 말해 준다.
     */
    showCoachMark?: boolean;
    className?: string;
}

/*
 * 헤더 컨트롤 줄(공유·설정 기어)과 같은 `BUTTON_ICON_GHOST` 언어. 담긴 상태는 `BUTTON_ICON_GHOST_ON`(채운 별 + 옅은 면)으로
 * 컨트롤 자체에 보인다(DESIGN.md#DS-22). 하이드레이션 전에도 같은 크기로 그려 자리를 고정한다(레이아웃 시프트 0).
 * 상한으로 막힌 상태는 상수의 `aria-disabled:` 색을 쓴다(opacity가 아니라 색 토큰, DS-3).
 */
/**
 * 종목 헤더·`/watchlist` 최근 본 행의 ☆ 토글. 상한에 걸리면 `aria-disabled`로 포커스는 받되
 * 누름은 막고, 이유는 숨은 설명(`aria-describedby`)으로 읽힌다.
 */
export function WatchlistToggleButton({
    symbol,
    label,
    source,
    successToast = false,
    resolveAddedAction,
    showCoachMark = false,
    className,
}: WatchlistToggleButtonProps) {
    const t = useTranslations('features.watchlist');
    const limitId = useId();
    const coachId = useId();
    const { has, toggle, isHydrated, isAtLimit, limit, items, isMember } =
        useWatchlist();
    const { showToast } = useToast();
    const coach = useWatchlistCoachMark({
        enabled: showCoachMark && isMember && isHydrated && items.length === 0,
    });

    const pressed = isHydrated && has(symbol);
    const blockedByLimit = !pressed && isAtLimit;
    const preHydration = !isHydrated;
    const describedBy =
        [blockedByLimit ? limitId : null, coach.visible ? coachId : null]
            .filter(Boolean)
            .join(' ') || undefined;

    const handleClick = async (): Promise<void> => {
        // 상한은 aria-disabled라 포커스는 받는다 — 클릭만 막는다.
        if (blockedByLimit) return;
        if (coach.visible) coach.dismiss();
        // 담기를 먼저 보내고, 토스트 동작("메일로 받기") 조회는 담기가 끝난 뒤에 시작한다. Next의 서버 액션은 한 번에
        // 하나씩 줄을 서서 나가므로, 조회를 먼저(또는 함께) 띄우면 담기가 그 뒤에 서고 — 낙관적 갱신으로 ☆는 이미
        // 켜져 있어 — 바로 다른 화면으로 가면 담기 요청이 나가지도 못하고 버려졌다. 토스트가 조회만큼 늦게 뜨는 쪽이 낫다.
        const outcome = await toggle({ symbol, label }, source);
        if (outcome !== 'added' || !successToast) return;
        const action =
            resolveAddedAction === undefined
                ? null
                : await resolveAddedAction().catch(() => null);
        showToast(
            action === null
                ? {
                      message: t('toast.added'),
                      link: {
                          href: '/watchlist',
                          label: t('toast.viewWatchlist'),
                      },
                  }
                : { message: t('toast.added'), action }
        );
    };

    return (
        <div className={cn('relative inline-block', className)}>
            <button
                type="button"
                aria-pressed={pressed}
                aria-label={t('toggle.label', { v0: label })}
                aria-describedby={describedBy}
                disabled={preHydration}
                aria-disabled={blockedByLimit || undefined}
                onClick={handleClick}
                className={pressed ? BUTTON_ICON_GHOST_ON : BUTTON_ICON_GHOST}
            >
                <StarIcon filled={pressed} className="size-5" />
            </button>
            {blockedByLimit && (
                <span id={limitId} className="sr-only">
                    {t('toggle.limit', { v0: limit })}
                </span>
            )}
            {coach.visible && (
                <WatchlistCoachMark
                    id={coachId}
                    onDismiss={coach.dismiss}
                    onHide={coach.hide}
                />
            )}
        </div>
    );
}
