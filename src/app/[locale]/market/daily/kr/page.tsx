import type { Metadata } from 'next';
import {
    marketHubMetadata,
    renderMarketHub,
} from '@/app/[locale]/market/daily/_lib/marketHubRoute';
import { enterLocale } from '@/shared/lib/enterLocale';

// 1h — 새 글은 발행 때 태그로 무효화되므로 시간 기반은 상한선일 뿐이다. 글이 DB에 있어 리터럴이어야 ISR이 걸린다
// (src/app/CLAUDE.md#AP-1). 전체 허브(`/market/daily`)와 같은 값이다.
export const revalidate = 3600;

interface MarketDailyKrHubRouteProps {
    readonly params: Promise<{ locale: string }>;
}

export async function generateMetadata({
    params,
}: MarketDailyKrHubRouteProps): Promise<Metadata> {
    return marketHubMetadata(params, 'kr');
}

/** kr 시장 허브 — 그 시장의 마감·개장 전 글 목록과 월별 보관함 링크. */
export default async function MarketDailyKrHubRoute({
    params,
}: MarketDailyKrHubRouteProps) {
    const locale = enterLocale((await params).locale);
    return renderMarketHub(locale, 'kr');
}
