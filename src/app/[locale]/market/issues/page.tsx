import type { Metadata } from 'next';
import {
    issuesIndexMetadata,
    renderIssuesIndex,
} from '@/app/[locale]/market/issues/_lib/issuesIndexRoute';
import { enterLocale } from '@/shared/lib/enterLocale';

// 1h — 이슈가 공개되거나 내려가면 `market-issues` 태그가 바로 무효화하므로 시간 기반은 상한선일 뿐이다. 값이 DB에 있어 리터럴이어야
// ISR이 걸린다(src/app/CLAUDE.md#AP-1). 데이터 캐시의 수명(`ISSUE_LIST_CACHE_SECONDS`)과 같아야 한다.
export const revalidate = 3600;

interface IssuesIndexRouteProps {
    readonly params: Promise<{ locale: string }>;
}

export async function generateMetadata({
    params,
}: IssuesIndexRouteProps): Promise<Metadata> {
    return issuesIndexMetadata(params, 'us');
}

/** 주요 이슈 인덱스의 미국 탭(기본) — 미국 시장의 지금 이어지는 이슈, 최근 이슈, 월별 보관함 링크. 한국 탭은 `/market/issues/kr`이다. */
export default async function MarketIssuesIndexRoute({
    params,
}: IssuesIndexRouteProps) {
    return renderIssuesIndex(enterLocale((await params).locale), 'us');
}
