import { marketIssuePath } from '@/entities/market-issue/lib/issuePaths';
import {
    firstSentence,
    type IssueListItem,
} from '@/entities/market-issue/lib/issueSummaries';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { formatKoreanDate } from '@/shared/lib/legal';
import { ROW_LINK_CLASSES } from '@/shared/lib/rowLinkStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';

interface IssueRowListProps {
    readonly items: readonly IssueListItem[];
}

/**
 * 이슈 목록(제목, 요약 첫 문장, 처음 보도된 날짜가 한 줄, 줄 전체가 링크). 인덱스와 월별 보관함이 같은 줄 모양을 쓴다. 제목과
 * 요약은 한국어 원문이라 `lang="ko"`를 달고, 호출부가 이 목록을 `lang="ko"` 영역에 둔다.
 */
export function IssueRowList({ items }: IssueRowListProps) {
    return (
        <ul className="mt-3">
            {items.map(item => (
                <li
                    key={item.slug}
                    className="border-t border-secondary-700 first:border-t-0"
                >
                    <Link
                        href={marketIssuePath(item.slug)}
                        prefetch={false}
                        className={ROW_LINK_CLASSES}
                    >
                        <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium text-secondary-100">
                                {item.titleKo}
                            </span>
                            <span className="mt-0.5 line-clamp-2 block text-xs text-secondary-400">
                                {firstSentence(item.summaryKo)}
                            </span>
                            <span className="mt-0.5 block text-xs text-secondary-400">
                                {formatKoreanDate(
                                    new Date(item.firstSeen),
                                    DEFAULT_LOCALE
                                )}
                            </span>
                        </span>
                        <ChevronDownIcon className="size-4 shrink-0 -rotate-90 text-secondary-500" />
                    </Link>
                </li>
            ))}
        </ul>
    );
}
