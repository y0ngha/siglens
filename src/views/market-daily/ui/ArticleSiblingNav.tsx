import { getTranslations } from 'next-intl/server';
import { marketDailyPathOf } from '@/entities/market-article/lib/articlePaths';
import type {
    MarketArticleAdjacent,
    MarketArticleAdjacentEntry,
} from '@/entities/market-article/model';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { cn } from '@/shared/lib/cn';
import { formatKoreanDate } from '@/shared/lib/legal';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

interface ArticleSiblingNavProps {
    /** 이 글과 같은 시장·같은 종류에서 이웃한 색인 대상 글. 둘 다 없으면 아무것도 그리지 않는다. */
    readonly adjacent: MarketArticleAdjacent;
    /** 이 글의 종류. 링크 문구(`마감 시황`, `개장 전 시황`)를 가른다. */
    readonly kind: 'close' | 'preopen';
}

/** 이웃 칸: 카드 면 위에 칸 전체가 눌린다. 호버는 면 색을 덮지 않고 라벨 밑줄로 알린다(`SURFACE_CARD`가 면을 정한다). */
const LINK_CLASSES = cn(
    SURFACE_CARD,
    'group flex min-h-11 flex-1 touch-manipulation flex-col justify-center px-4 py-3 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none'
);

function sessionLabel(entry: MarketArticleAdjacentEntry): string {
    return formatKoreanDate(new Date(entry.sessionDate), DEFAULT_LOCALE);
}

/**
 * 시황 글 아래의 "이전·다음 시황" 링크. 같은 시장의 같은 종류 글(마감은 마감끼리, 개장 전은 개장 전끼리)을 날짜순으로 잇는다.
 * 색인 대상 글에만 건다(`findAdjacentIndexable`) — 표만 있는 글이나 실패한 날은 건너뛰고 그다음 글을 잇는다. 크롤러가 글에서
 * 글로 따라가고 읽는 사람은 어제와 내일의 시황으로 넘어간다. 한 쪽만 있으면 그쪽만 그린다(자리를 비우지 않는다).
 *
 * 글 본문은 한국어(`lang="ko"`) 안에 있으므로 문구는 기본 로케일로 읽는다. 링크 글자는 `LINK_ACTION`이 아니라 칸 전체가 눌리는
 * 이웃 칸이다: 날짜가 함께 보여야 어느 날의 글인지 안다.
 */
export async function ArticleSiblingNav({
    adjacent,
    kind,
}: ArticleSiblingNavProps) {
    const { previous, next } = adjacent;
    if (previous === null && next === null) return null;
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-daily',
    });
    return (
        <nav
            aria-label={t('adjacentLabel')}
            className="mt-10 flex flex-col gap-3 sm:flex-row"
        >
            {previous !== null && (
                <Link
                    href={marketDailyPathOf(previous)}
                    prefetch={false}
                    rel="prev"
                    className={LINK_CLASSES}
                >
                    <span className="text-sm font-medium text-primary-300 underline-offset-4 group-hover:underline">
                        {kind === 'preopen'
                            ? t('adjacentPreviousPreopen')
                            : t('adjacentPreviousClose')}
                    </span>
                    <span className="mt-0.5 text-xs text-secondary-400">
                        {sessionLabel(previous)}
                    </span>
                </Link>
            )}
            {next !== null && (
                <Link
                    href={marketDailyPathOf(next)}
                    prefetch={false}
                    rel="next"
                    className={cn(LINK_CLASSES, 'sm:items-end sm:text-right')}
                >
                    <span className="text-sm font-medium text-primary-300 underline-offset-4 group-hover:underline">
                        {kind === 'preopen'
                            ? t('adjacentNextPreopen')
                            : t('adjacentNextClose')}
                    </span>
                    <span className="mt-0.5 text-xs text-secondary-400">
                        {sessionLabel(next)}
                    </span>
                </Link>
            )}
        </nav>
    );
}
