'use client';

import { useTranslations } from 'next-intl';
import { HOME_POPULAR_ANCHOR_ID } from '@/shared/config/watchlist';
import { cn } from '@/shared/lib/cn';
import { LINK_ACCENT } from '@/shared/lib/linkStyles';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { StarIcon } from '@/shared/ui/StrokeIcons';
import { HOME_WATCHLIST_EMPTY_HEIGHT } from '../../lib/watchlistStyles';
import { OpenTickerSearchButton } from '../OpenTickerSearchButton';

/** 빈 카드의 다음 행동. 비회원은 아래 인기 종목으로, 검색 바로 아래에 카드가 서는 회원은 종목 검색으로 보낸다. */
export type HomeWatchlistEmptyAction = 'popular' | 'search';

interface HomeWatchlistEmptyCardProps {
    /** 카드 `section`을 이름 짓는 제목 id. 채워진 카드와 같은 id를 쓴다. */
    headingId: string;
    action?: HomeWatchlistEmptyAction;
}

/**
 * 담은 것도 최근 본 것도 없을 때의 홈 카드 — 한 줄짜리 안내와 다음 행동 하나.
 *
 * - `popular`(비회원, 오늘의 시장 아래): 아래 인기 종목으로 가는 글자 링크. 첫 방문자의 모바일 화면을 늘리지 않으려고
 *   검색 버튼은 두지 않는다.
 * - `search`(회원, 검색 바로 아래): "내 관심종목"을 보러 온 회원에게 담을 종목을 찾는 채움 버튼 "종목 검색하기".
 *
 * 제목은 시각적으로 숨기되(`sr-only`) 영역 이름은 그대로 남는다.
 */
export function HomeWatchlistEmptyCard({
    headingId,
    action = 'popular',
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
            {action === 'search' ? (
                <OpenTickerSearchButton className="w-full sm:w-auto">
                    {t('home.searchCta')}
                </OpenTickerSearchButton>
            ) : (
                <a
                    href={`#${HOME_POPULAR_ANCHOR_ID}`}
                    className={cn(
                        LINK_ACCENT,
                        'inline-flex min-h-10 shrink-0 items-center rounded px-2 text-sm'
                    )}
                >
                    {t('home.popular')}
                </a>
            )}
        </section>
    );
}
