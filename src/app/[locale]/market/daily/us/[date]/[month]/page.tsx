import type { Metadata } from 'next';
import {
    monthMetadata,
    renderMonth,
} from '@/app/[locale]/market/daily/_lib/monthRoute';
import { enterLocale } from '@/shared/lib/enterLocale';

// 1h — 새 글은 발행 때 태그로 무효화되므로 시간 기반은 상한선일 뿐이다. 글이 DB에 있어 리터럴이어야 ISR이 걸린다
// (src/app/CLAUDE.md#AP-1). 데이터 캐시의 수명(`loadMonthArticlesStatic`)과 같은 값이다.
export const revalidate = 3600;

// 빈 배열 = on-demand ISR. 달은 시간이 지나며 늘어 빌드에서 미리 굽지 않는다(빌드에는 DB가 없을 수 있다).
export async function generateStaticParams() {
    return [];
}

/**
 * 폴더 이름이 `[date]`인 것은 같은 단계의 글 경로(`us/[date]`)와 동적 세그먼트 이름이 같아야 해서다(Next는 같은 자리의 다른
 * 이름을 거부한다). 이 라우트에서 `date`는 연(`2026`)이고 `month`는 두 자리 월(`12`)이다.
 */
interface MonthUsRouteProps {
    readonly params: Promise<{ locale: string; date: string; month: string }>;
}

export async function generateMetadata({
    params,
}: MonthUsRouteProps): Promise<Metadata> {
    return monthMetadata(params, 'us');
}

/** us 시장의 월별 보관함. */
export default async function MarketDailyUsMonthRoute({
    params,
}: MonthUsRouteProps) {
    const { locale: rawLocale, date: year, month } = await params;
    return renderMonth(enterLocale(rawLocale), 'us', year, month);
}
