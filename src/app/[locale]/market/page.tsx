import type { Metadata } from 'next';
import { US_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import { enterLocale } from '@/shared/lib/enterLocale';
import { marketMetadata } from './marketMetadata';
import { MarketRouteBody } from './MarketRouteBody';

// 5분 — 엣지(Cloudflare)는 HTML을 `s-maxage` 동안 보관하는데 발행의 태그 무효화는 오리진 캐시만 비운다. 그래서 이 주기가
// 새 글이 이 화면의 마감 글 카드에 보이기까지의 지연을 정한다. 캐시된 데이터(`unstable_cache`, 1시간 이상)는 그대로 읽으므로 짧은 주기가
// 늘리는 것은 페이지 렌더다(실패나 빈 결과처럼 캐시에 남지 않는 읽기만 재생성 때 다시 나간다).
// 단일 페이지라 재생성 비용이 작다(종목 페이지는 6~24h로 길게 — 거긴 종목 수가 많고 클라 refetch가 신선도를 책임짐).
// 리터럴 강제 — 상수를 import하면 Next의 정적 분석이 깨진다(src/app/CLAUDE.md#AP-1).
export const revalidate = 300;

const SCOPE = US_DASHBOARD_SCOPE;

interface LocaleParams {
    readonly params: Promise<{ locale: string }>;
}

/** 미국 시장 허브 메타데이터 — 두 로더가 모두 비면 noindex(`marketMetadata`). */
export async function generateMetadata({
    params,
}: LocaleParams): Promise<Metadata> {
    return marketMetadata(params, SCOPE);
}

/** 미국 시장 허브 — scope만 정하고 본문·구조화데이터는 공유 본문(`MarketRouteBody`)이 그린다. */
export default async function MarketPage({ params }: LocaleParams) {
    const locale = enterLocale((await params).locale);
    return <MarketRouteBody scope={SCOPE} locale={locale} />;
}
