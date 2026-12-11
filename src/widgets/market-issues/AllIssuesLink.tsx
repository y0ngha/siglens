import { useTranslations } from 'next-intl';
import { MARKET_ISSUES_PATH } from '@/entities/market-issue/lib/issuePaths';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

interface AllIssuesLinkProps {
    readonly className?: string;
}

/**
 * 주요 이슈 인덱스(`/market/issues`)로 가는 링크. 활성 이슈 띠(`ActiveIssuesStrip`) 아래에 붙고, 띠가 없는 날(이슈가 없는 날)에도
 * `/market`·`/news`가 이 링크를 그려 인덱스가 고아 페이지가 되지 않게 한다(`src/app/CLAUDE.md#AP-4`). 서버에서 그린다.
 */
export function AllIssuesLink({ className }: AllIssuesLinkProps) {
    const t = useTranslations('widgets.market-issues');
    return (
        <Link
            href={MARKET_ISSUES_PATH}
            prefetch={false}
            className={cn(LINK_ACTION, className)}
        >
            {t('strip.viewAll')} <span aria-hidden="true">→</span>
        </Link>
    );
}
