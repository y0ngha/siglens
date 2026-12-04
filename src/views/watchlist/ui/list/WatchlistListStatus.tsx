'use client';

import { useTranslations } from 'next-intl';
import type { Ref } from 'react';
import { WATCHLIST_ROW_CHROME } from '@/features/watchlist/lib/watchlistStyles';
import { cn } from '@/shared/lib/cn';

/** 로딩 자리표시 행 수 — 목록이 오기 전 화면이 비어 보이지 않을 만큼만. */
const SKELETON_ROW_KEYS = [0, 1] as const;

/** 관심 목록이 확정되기 전의 로딩 상태. 스크린 리더에는 문장 하나로 알린다. */
export function WatchlistListSkeleton() {
    const t = useTranslations('features.watchlist');
    return (
        <div role="status" aria-busy="true" aria-live="polite">
            <span className="sr-only">{t('section.loading')}</span>
            <div className="space-y-2" aria-hidden="true">
                {SKELETON_ROW_KEYS.map(key => (
                    <div
                        key={key}
                        className={cn(
                            WATCHLIST_ROW_CHROME,
                            'h-16 animate-pulse'
                        )}
                    />
                ))}
            </div>
        </div>
    );
}

interface WatchlistEmptyStateProps {
    /** 마지막 행을 지운 뒤 포커스를 받을 안내 문장. 그래서 `tabIndex={-1}`이다. */
    titleRef?: Ref<HTMLParagraphElement>;
}

/**
 * 담은 종목이 없을 때의 안내. 담는 버튼은 바로 위 도구 줄의 "종목 담기" 하나다 — 여기에 검색 버튼을 또 두면
 * 같은 일을 하는 버튼이 두 개가 된다.
 */
export function WatchlistEmptyState({ titleRef }: WatchlistEmptyStateProps) {
    const t = useTranslations('features.watchlist');
    return (
        <div className="rounded-lg border border-dashed border-secondary-700 px-4 py-8 text-center text-sm text-secondary-400">
            <p
                ref={titleRef}
                tabIndex={-1}
                className="rounded font-medium text-secondary-200 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
            >
                {t('section.empty')}
            </p>
            <p className="mt-1">{t('section.emptyBody')}</p>
        </div>
    );
}
