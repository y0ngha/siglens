'use client';

import type { Trend } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import {
    HOME_WATCHLIST_DESKTOP_COUNT,
    HOME_WATCHLIST_MOBILE_COUNT,
} from '@/shared/config/watchlist';
import { cn } from '@/shared/lib/cn';
import { LINK_ACCENT } from '@/shared/lib/linkStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { useIsBelowLg } from '../../hooks/useIsBelowLg';
import type { WatchlistPreviewItem } from '../../hooks/useWatchlistPreview';
import { useWatchlistTrends } from '../../hooks/useWatchlistTrends';
import type { WatchlistPreviewTab } from '../../lib/watchlistTabs';
import { MiniQuoteRow, type MiniOutlookProps } from '../MiniQuoteRow';
import { HomeWatchlistAddCard } from './HomeWatchlistAddCard';
import { HomeWatchlistDesktopCard } from './HomeWatchlistDesktopCard';

interface HomeWatchlistItemsProps {
    tab: WatchlistPreviewTab;
    /** 지금 탭의 전체 행. 뷰포트별 상한까지만 그린다. */
    rows: WatchlistPreviewItem[];
    /** 모바일 "더 보기"의 목적지 — 지금 탭이 열린 `/watchlist`. */
    moreHref: string;
}

/**
 * 홈 카드 탭 패널의 본문. 뷰포트에 맞는 한쪽만 그린다 — 숨긴 쪽도 시세를 요청하지 않게.
 * `isBelowLg`가 null인 구간은 하이드레이션 렌더뿐이고, 그때는 카드가 자리표시자를 그리므로
 * 빈 본문이 보이는 프레임은 없다.
 *
 * 행마다 저항선까지 남은 거리를, 모르면(비회원, 저항선 위) 흐름 한 단어를 붙인다. 보이는 행의 심볼을 한 번에 보내
 * 캐시된 분석만 받고(`useWatchlistTrends`), 캐시가 없는 행은 비워 둔다. 순서는 담은 순서 그대로다 — 값이 늦게 와서
 * 행이 자리를 바꾸면 누르려던 종목이 달라진다. 시세는 행이 각자 받는다.
 */
export function HomeWatchlistItems({
    tab,
    rows,
    moreHref,
}: HomeWatchlistItemsProps) {
    const t = useTranslations('features.watchlist');
    const tLabel = useTranslations('shared.enumLabel');
    const isBelowLg = useIsBelowLg();
    const mobileItems = rows.slice(0, HOME_WATCHLIST_MOBILE_COUNT);
    const desktopItems = rows.slice(0, HOME_WATCHLIST_DESKTOP_COUNT);
    const visibleItems = isBelowLg === false ? desktopItems : mobileItems;
    const trends = useWatchlistTrends(
        visibleItems.map(item => item.symbol),
        isBelowLg !== null
    );
    // 키는 리터럴로 부른다 — 변수로 부르면 i18n 추출기가 키를 못 보고 지운다(`I18N.md#I18-18`).
    const trendLabel: Record<Trend, string> = {
        bullish: tLabel('trend.bullish'),
        bearish: tLabel('trend.bearish'),
        neutral: tLabel('trend.neutral'),
    };
    const outlookOf = (
        symbol: string
    ): Pick<MiniOutlookProps, 'trendLabel' | 'resistance'> => {
        const outlook = trends[symbol];
        return {
            trendLabel: outlook?.trend ? trendLabel[outlook.trend] : null,
            resistance: outlook?.resistance ?? null,
        };
    };

    if (rows.length === 0) {
        // 키는 정적으로 적는다 — i18n 추출기가 동적 조회를 보지 못한다.
        return (
            <p className="py-6 text-center text-sm text-secondary-400">
                {tab === 'watchlist'
                    ? t('preview.emptyWatchlist')
                    : t('preview.emptyRecent')}
            </p>
        );
    }

    const hiddenOnMobile = rows.length - mobileItems.length;

    if (isBelowLg === false) {
        return (
            <ul className="grid grid-cols-6 gap-3">
                {desktopItems.map(item => (
                    <HomeWatchlistDesktopCard
                        key={item.symbol}
                        item={item}
                        {...outlookOf(item.symbol)}
                    />
                ))}
                <li>
                    <HomeWatchlistAddCard />
                </li>
            </ul>
        );
    }
    if (isBelowLg === null) return null;
    return (
        <>
            <ul className="-mx-1.5">
                {mobileItems.map(item => (
                    <MiniQuoteRow
                        key={item.symbol}
                        item={item}
                        quotesEnabled
                        {...outlookOf(item.symbol)}
                    />
                ))}
            </ul>
            {hiddenOnMobile > 0 && (
                <Link
                    href={moreHref}
                    prefetch={false}
                    className={cn(
                        LINK_ACCENT,
                        'mt-1 flex min-h-11 items-center justify-center rounded-lg text-sm'
                    )}
                >
                    {t('home.more', { v0: hiddenOnMobile })}
                </Link>
            )}
        </>
    );
}
