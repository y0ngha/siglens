import type { Metadata } from 'next';
import {
    issuesIndexMetadata,
    renderIssuesIndex,
} from '@/app/[locale]/market/issues/_lib/issuesIndexRoute';
import { enterLocale } from '@/shared/lib/enterLocale';

// 1h — `/market/issues`와 같은 값이다(그 페이지의 주석 참고). 값이 DB에 있어 리터럴이어야 ISR이 걸린다(src/app/CLAUDE.md#AP-1).
export const revalidate = 3600;

interface IssuesKrIndexRouteProps {
    readonly params: Promise<{ locale: string }>;
}

export async function generateMetadata({
    params,
}: IssuesKrIndexRouteProps): Promise<Metadata> {
    return issuesIndexMetadata(params, 'kr');
}

/** 주요 이슈 인덱스의 한국 탭 — 한국 시장의 지금 이어지는 이슈, 최근 이슈, 월별 보관함 링크. */
export default async function MarketIssuesKrIndexRoute({
    params,
}: IssuesKrIndexRouteProps) {
    return renderIssuesIndex(enterLocale((await params).locale), 'kr');
}
