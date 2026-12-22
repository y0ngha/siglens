'use client';

import { useTranslations } from 'next-intl';
import { HOME_POPULAR_ANCHOR_ID } from '@/shared/config/watchlist';
import { cn } from '@/shared/lib/cn';
import { LINK_ACCENT } from '@/shared/lib/linkStyles';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { StarIcon } from '@/shared/ui/StrokeIcons';
import { HOME_WATCHLIST_EMPTY_HEIGHT } from '../../lib/watchlistStyles';

interface HomeWatchlistEmptyCardProps {
    /** 카드 `section`을 이름 짓는 제목 id. 채워진 카드와 같은 id를 쓴다. */
    headingId: string;
}

/** 인기 종목은 접힌 줄(`details#popular`) 안에 있다. 줄을 펼친 다음 브라우저가 앵커로 내려가게 한다. */
function openPopularRow(): void {
    const row = document.getElementById(HOME_POPULAR_ANCHOR_ID);
    if (row instanceof HTMLDetailsElement) row.open = true;
}

/**
 * 담은 것도 최근 본 것도 없을 때의 홈 카드 — 한 줄짜리 안내와 다음 행동 하나(아래 인기 종목으로 가는 글자 링크).
 * 회원과 비회원이 같다. 홈의 채움 버튼은 히어로의 "검색" 하나라 여기에 검색 버튼을 두지 않는다.
 *
 * 제목은 시각적으로 숨기되(`sr-only`) 영역 이름은 그대로 남는다.
 */
export function HomeWatchlistEmptyCard({
    headingId,
}: HomeWatchlistEmptyCardProps) {
    const t = useTranslations('features.watchlist');
    return (
        <section
            aria-labelledby={headingId}
            className={cn(
                SURFACE_CARD,
                HOME_WATCHLIST_EMPTY_HEIGHT,
                'flex flex-wrap items-center gap-x-3 gap-y-1 p-4'
            )}
        >
            <h2 id={headingId} className="sr-only">
                {t('home.heading')}
            </h2>
            <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-900/30 text-primary-400"
            >
                <StarIcon className="size-5" />
            </span>
            <p className="min-w-0 flex-1 basis-56 text-sm leading-relaxed text-secondary-400">
                {t('common.emptyBody')}
            </p>
            <a
                href={`#${HOME_POPULAR_ANCHOR_ID}`}
                onClick={openPopularRow}
                className={cn(
                    LINK_ACCENT,
                    'inline-flex min-h-10 shrink-0 items-center rounded px-2 text-sm'
                )}
            >
                {t('home.popular')}
            </a>
        </section>
    );
}
