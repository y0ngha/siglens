import type { getTranslations } from 'next-intl/server';
import { marketDailyPathOf } from '@/entities/market-article/lib/articlePaths';
import type { MarketArticleListItem } from '@/entities/market-article/model';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { formatKoreanDate } from '@/shared/lib/legal';
import { ROW_LINK_CLASSES } from '@/shared/lib/rowLinkStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';

/** `views.market-daily` 네임스페이스의 번역자(`getTranslations`의 결과). */
export type MarketDailyTranslator = Awaited<ReturnType<typeof getTranslations>>;

function itemDate(item: Pick<MarketArticleListItem, 'sessionDate'>): string {
    return formatKoreanDate(new Date(item.sessionDate), DEFAULT_LOCALE);
}

/**
 * 목록 한 줄의 보조 문구. 장 마감 글은 날짜(표만 있으면 그 안내), 장 시작 전 글은 "개장 전"을 붙여 같은 날짜의 두 글을
 * 가른다. 번역 키는 리터럴로 부른다(`i18n:extract`가 변수로 건넨 키를 못 본다, `I18N.md#I18-18`).
 */
function itemCaption(
    item: MarketArticleListItem,
    t: MarketDailyTranslator
): string {
    const date = itemDate(item);
    const dataOnly = item.status === 'data_only';
    if (item.kind === 'preopen')
        return dataOnly
            ? t('hubItemPreopenDataOnly', { date })
            : t('hubItemPreopen', { date });
    return dataOnly ? t('hubItemDataOnly', { date }) : date;
}

interface ArticleRowListProps {
    readonly items: readonly MarketArticleListItem[];
    readonly t: MarketDailyTranslator;
}

/**
 * 시장 글 목록(제목과 날짜가 한 줄, 줄 전체가 링크). 허브(`/market/daily`)와 시장 허브·월별 보관함이 같은 줄 모양을 쓴다. 제목과
 * 보조 문구는 한국어 원문이라 호출부가 `lang="ko"` 영역에 둔다.
 */
export function ArticleRowList({ items, t }: ArticleRowListProps) {
    return (
        <ul className="mt-3">
            {items.map(item => (
                <li
                    key={`${item.market}:${item.kind}:${item.slug}`}
                    className="border-t border-secondary-700 first:border-t-0"
                >
                    <Link
                        href={marketDailyPathOf(item)}
                        prefetch={false}
                        className={ROW_LINK_CLASSES}
                    >
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium text-secondary-100">
                                {item.title}
                            </span>
                            <span className="mt-0.5 block text-xs text-secondary-400">
                                {itemCaption(item, t)}
                            </span>
                        </span>
                        <ChevronDownIcon className="size-4 shrink-0 -rotate-90 text-secondary-500" />
                    </Link>
                </li>
            ))}
        </ul>
    );
}
