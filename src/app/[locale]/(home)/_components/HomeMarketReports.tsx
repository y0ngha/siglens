import { useTranslations } from 'next-intl';
import {
    marketDailyMarketHubPath,
    marketDailyPathOf,
} from '@/entities/market-article/lib/articlePaths';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import type { MarketArticleMarketValue } from '@/shared/db/constants';
import type { Locale } from '@/shared/i18n/locales';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { formatKoreanDate } from '@/shared/lib/legal';
import { ROW_LINK_CLASSES } from '@/shared/lib/rowLinkStyles';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION, LABEL_KO } from '@/shared/lib/typographyStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';
import type { HomeMarketReportsData } from '../_lib/loadHomeMarketReports';

const HEADING_ID = 'home-market-reports-heading';

const MARKET_ORDER: readonly MarketArticleMarketValue[] = ['us', 'kr'];

interface HomeMarketReportsProps {
    readonly locale: Locale;
    readonly reports: HomeMarketReportsData;
}

/**
 * 홈 "시황" — 시장(미국, 한국)별 최근 3세션의 장 마감·장 시작 전 글을 모두 보인다(`selectRecentSessionReports`, 시장당 최대 6줄,
 * 최신 세션부터이고 세션 안은 마감 글이 먼저). 데스크톱은 두 시장이 나란히, 모바일은 미국이 먼저인 세로 배치다. 글이 없는 시장은
 * 반쪽을 빼고, 둘 다 없으면 구역 자체를 그리지 않는다(빈 자리표시자는 홈에 두지 않는다).
 *
 * 링크: 전체 보기는 각 시장 반쪽에만 둔다. 그 시장 허브의 canonical 주소(`/market/daily/us`, `/market/daily/kr`)로 가고(`/market/daily`는 입구
 * 별칭이라 링크에서 피해 색인 신호를 나누지 않는다), 구역 제목 줄에는 따로 두지 않는다(반쪽 링크와 겹치고, 한국 글만 있어도 미국 허브로 가기 때문).
 *
 * 높이: 전체 보기 링크는 시장 제목 줄에 얹고, 행은 44px 터치 목표(DS-23)를 지킨다. 줄 수가 늘어난 만큼은 운영자 결정(2026-12-12)으로 홈 길이
 * 상한(e2e home.spec.ts)을 올려 받았다.
 *
 * 서버가 HTML에 담아 오는 동기 컴포넌트라 하이드레이션 뒤에 나타나 아래를 밀지 않는다. 글 제목은 한국어 원문이라 `lang="ko"`를
 * 달고, 줄의 보조 문구(날짜·종류)와 제목·링크 문구는 화면 로케일을 따른다. 목록 로더가 `/market/daily` 허브와 같은 캐시 항목을
 * 읽으므로 다른 로케일에서도 같은 글이 보인다(`/market/daily`가 모든 로케일에서 서는 것과 같다).
 */
export function HomeMarketReports({ locale, reports }: HomeMarketReportsProps) {
    const t = useTranslations('app.home.marketReports');
    const marketLabel: Record<MarketArticleMarketValue, string> = {
        us: t('marketUs'),
        kr: t('marketKr'),
    };
    const halves = MARKET_ORDER.map(market => ({
        market,
        items: reports[market],
    })).filter(({ items }) => items.length > 0);
    if (halves.length === 0) return null;

    const caption = (item: MarketArticleListItem): string => {
        const date = formatKoreanDate(new Date(item.sessionDate), locale);
        return item.kind === 'preopen'
            ? t('captionPreopen', { date })
            : t('captionClose', { date });
    };

    return (
        <div className="page-container pt-6 sm:pt-8">
            <section
                aria-labelledby={HEADING_ID}
                className={cn(SURFACE_CARD, 'p-4 sm:p-5')}
            >
                <h2 id={HEADING_ID} className={HEADING_SECTION}>
                    {t('heading')}
                </h2>
                <div
                    className={cn(
                        'mt-1 grid grid-cols-1 gap-3',
                        halves.length > 1 && 'sm:grid-cols-2'
                    )}
                >
                    {halves.map(({ market, items }) => (
                        <div key={market}>
                            <div className="flex items-center justify-between gap-3">
                                <h3 className={LABEL_KO}>
                                    {marketLabel[market]}
                                </h3>
                                <Link
                                    href={marketDailyMarketHubPath(market)}
                                    prefetch={false}
                                    className={LINK_ACTION}
                                >
                                    {t('viewAllMarket', {
                                        market: marketLabel[market],
                                    })}{' '}
                                    <span aria-hidden="true">→</span>
                                </Link>
                            </div>
                            <ul className="mt-1">
                                {items.map(item => (
                                    <li
                                        key={`${item.market}:${item.kind}:${item.slug}`}
                                        className="border-t border-secondary-700 first:border-t-0"
                                    >
                                        <Link
                                            href={marketDailyPathOf(item)}
                                            prefetch={false}
                                            className={cn(
                                                ROW_LINK_CLASSES,
                                                'py-1.5'
                                            )}
                                        >
                                            <span className="min-w-0 flex-1">
                                                <span
                                                    lang="ko"
                                                    className="block text-sm font-medium text-secondary-100"
                                                >
                                                    {item.title}
                                                </span>
                                                <span className="mt-0.5 block text-xs text-secondary-400">
                                                    {caption(item)}
                                                </span>
                                            </span>
                                            <ChevronDownIcon className="size-4 shrink-0 -rotate-90 text-secondary-500" />
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            </section>
        </div>
    );
}
