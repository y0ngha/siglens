import { useTranslations } from 'next-intl';
import { marketIssuePath } from '@/entities/market-issue/lib/issuePaths';
import {
    firstSentence,
    type ActiveIssueSummary,
} from '@/entities/market-issue/lib/issueSummaries';
import { MARKET_ISSUE_ACTIVE_LIMIT } from '@/entities/market-issue/model';
import type { MarketIssueMarket } from '@/shared/config/marketIssues';
import { cn } from '@/shared/lib/cn';
import { ROW_LINK_CLASSES } from '@/shared/lib/rowLinkStyles';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SUBSECTION } from '@/shared/lib/typographyStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';
import { AllIssuesLink } from './AllIssuesLink';

/** 띠가 읽는 필드만. 글에 박제된 이슈(`SnapshotActiveIssue`)도 이 모양으로 옮겨 넘긴다. */
export type StripIssue = Pick<
    ActiveIssueSummary,
    'slug' | 'titleKo' | 'summaryKo'
>;

interface ActiveIssuesStripProps {
    /** 검증된 브리프가 있는 활성 이슈. 호출부가 거른 뒤 넘긴다(미검증 이슈는 이 컴포넌트가 보지 못한다). */
    readonly issues: readonly StripIssue[];
    /**
     * `card`: 제목이 있는 카드(`/news`, `/market`). `embedded`: 다른 카드 안의 한 구역(홈 "오늘의 시장" 카드 안, 카드 안의
     * 카드를 만들지 않는다).
     */
    readonly variant: 'card' | 'embedded';
    /** 제목 단계. 다른 섹션 안에 들어가면 `h3`. */
    readonly headingLevel?: 'h2' | 'h3';
    /** 제목 `id`는 한 화면에서 겹치지 않게 호출부가 정한다. */
    readonly headingId?: string;
    /**
     * 제목 문구. 기본은 "지금 시장을 움직이는 이슈"라 지금 시점이 아닌 화면(발행된 글)은 맞는 문구를 넘긴다.
     * 호출부가 번역한 문자열이다.
     */
    readonly heading?: string;
    /** 목록 아래에 "주요 이슈 전체 보기"(`/market/issues`) 링크를 둔다. 기본은 둔다. */
    readonly showAllLink?: boolean;
    /** 띠가 싣는 이슈의 시장. 전체 보기 링크가 그 시장의 목록으로 간다(`AllIssuesLink`). 기본은 미국이다. */
    readonly market?: MarketIssueMarket;
}

const DEFAULT_HEADING_ID = 'active-market-issues-heading';

/**
 * 지금 시장을 움직이는 주요 이슈 최대 3건. `/news`(지역 카드 아래), 홈 "오늘의 시장", `/market`에서 이슈 페이지로 들어가는 입구다
 * (고아 페이지 금지, `src/app/CLAUDE.md#AP-4`).
 *
 * **서버에서 그린다.** 이슈 목록은 ISR HTML에 이미 들어 있어(데이터 캐시, 이슈가 공개·퇴장하면 태그로 다시 굽는다) 클라이언트가
 * 나중에 채우지 않는다. 그래서 화면이 처음 그려질 때 띠가 있거나 없거나 둘 중 하나로 정해져 있고, 이 컴포넌트가 중간에
 * 나타나 아래 내용을 밀지 않는다(레이아웃 이동 없음). 이슈가 없으면(`issues`가 빈 배열) 아무것도 그리지 않고 자리도 잡지
 * 않는다 — 비어 있는 자리를 예약하면 이슈가 없는 대부분의 날에 빈칸이 남는다.
 *
 * 이슈의 제목과 요약은 한국어 원문이라 `lang="ko"`를 단다. 머리말 같은 크롬 문구만 화면 로케일을 따른다.
 */
export function ActiveIssuesStrip({
    issues,
    variant,
    headingLevel = 'h2',
    headingId = DEFAULT_HEADING_ID,
    heading,
    showAllLink = true,
    market,
}: ActiveIssuesStripProps) {
    const t = useTranslations('widgets.market-issues');
    const shown = issues.slice(0, MARKET_ISSUE_ACTIVE_LIMIT);
    if (shown.length === 0) return null;

    const Heading = headingLevel;
    return (
        <section
            aria-labelledby={headingId}
            className={cn(variant === 'card' && [SURFACE_CARD, 'p-5'])}
        >
            <Heading id={headingId} className={HEADING_SUBSECTION}>
                {heading ?? t('strip.heading')}
            </Heading>
            <ul className="mt-2">
                {shown.map(issue => (
                    <li key={issue.slug}>
                        <Link
                            href={marketIssuePath(issue.slug)}
                            prefetch={false}
                            className={ROW_LINK_CLASSES}
                        >
                            <span className="min-w-0 flex-1">
                                <span
                                    lang="ko"
                                    className="block text-sm font-medium text-secondary-100"
                                >
                                    {issue.titleKo}
                                </span>
                                <span
                                    lang="ko"
                                    className="mt-0.5 line-clamp-2 block text-xs text-secondary-400"
                                >
                                    {firstSentence(issue.summaryKo)}
                                </span>
                            </span>
                            <ChevronDownIcon className="size-4 shrink-0 -rotate-90 text-secondary-500" />
                        </Link>
                    </li>
                ))}
            </ul>
            {showAllLink && <AllIssuesLink market={market} />}
        </section>
    );
}
