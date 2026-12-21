import { useTranslations } from 'next-intl';
import { issueListPathOf } from '@/entities/market-issue/lib/issuePaths';
import { isMarketIssuesKrEnabled } from '@/shared/api/marketIssuesEnabled';
import type { MarketIssueMarket } from '@/shared/config/marketIssues';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

interface AllIssuesLinkProps {
    /** 그 화면의 시장. 그 시장의 이슈 목록으로 간다(한국 목록이 꺼져 있으면 미국 목록). 기본은 미국이다. */
    readonly market?: MarketIssueMarket;
    readonly className?: string;
}

/**
 * 주요 이슈 인덱스(`/market/issues`, 한국 화면은 `/market/issues/kr`)로 가는 링크. 활성 이슈 띠(`ActiveIssuesStrip`) 아래에 붙고, 띠가 없는 날(이슈가 없는 날)에도
 * `/market`·`/news`가 이 링크를 그려 인덱스가 고아 페이지가 되지 않게 한다(`src/app/CLAUDE.md#AP-4`). 서버에서 그린다.
 */
export function AllIssuesLink({
    market = 'us',
    className,
}: AllIssuesLinkProps) {
    const t = useTranslations('widgets.market-issues');
    return (
        <Link
            href={issueListPathOf(market, isMarketIssuesKrEnabled())}
            prefetch={false}
            className={cn(LINK_ACTION, className)}
        >
            {t('strip.viewAll')} <span aria-hidden="true">→</span>
        </Link>
    );
}
