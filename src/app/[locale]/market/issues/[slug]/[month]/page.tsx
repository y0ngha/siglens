import type { Metadata } from 'next';
import {
    issuesMonthMetadata,
    renderIssuesMonth,
} from '@/app/[locale]/market/issues/_lib/issuesMonthRoute';
import { enterLocale } from '@/shared/lib/enterLocale';

// 1h — 이슈 목록 데이터 캐시의 수명(`ISSUE_LIST_CACHE_SECONDS`)과 같은 값이다. 값이 DB에 있어 리터럴이어야 ISR이 걸린다
// (src/app/CLAUDE.md#AP-1).
export const revalidate = 3600;

// 빈 배열 = on-demand ISR. 달은 시간이 지나며 늘어 빌드에서 미리 굽지 않는다(빌드에는 DB가 없을 수 있다).
export async function generateStaticParams() {
    return [];
}

/**
 * 폴더 이름이 `[slug]`인 것은 같은 단계의 이슈 경로(`issues/[slug]`)와 동적 세그먼트 이름이 같아야 해서다(Next는 같은 자리의 다른
 * 이름을 거부한다). 이 라우트에서 `slug`는 연(`2026`)이고 `month`는 두 자리 월(`12`)이다.
 */
interface IssuesMonthRouteProps {
    readonly params: Promise<{ locale: string; slug: string; month: string }>;
}

export async function generateMetadata({
    params,
}: IssuesMonthRouteProps): Promise<Metadata> {
    return issuesMonthMetadata(params);
}

/** 한 달에 처음 보도된 이슈 목록. */
export default async function MarketIssuesMonthRoute({
    params,
}: IssuesMonthRouteProps) {
    const { locale, slug: year, month } = await params;
    return renderIssuesMonth(enterLocale(locale), year, month);
}
