import type { Metadata } from 'next';
import { KR_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import { enterLocale } from '@/shared/lib/enterLocale';
import { marketMetadata } from '../marketMetadata';
import { MarketRouteBody } from '../MarketRouteBody';

// 5분 — 미국 라우트(`/market`)와 같다: 엣지가 HTML을 `s-maxage` 동안 보관하고 발행이 엣지를 비우지 못하므로 새 마감 글 카드가
// 빨리 보이려면 짧아야 한다. 캐시된 데이터(1시간 이상)는 그대로 읽는다.
// 리터럴 강제 — 상수를 import하면 Next의 정적 분석이 깨진다(src/app/CLAUDE.md#AP-1).
export const revalidate = 300;

const SCOPE = KR_DASHBOARD_SCOPE;

interface LocaleParams {
    readonly params: Promise<{ locale: string }>;
}

/** 한국 시장 허브 메타데이터 — 두 로더가 모두 비면 noindex(`marketMetadata`). */
export async function generateMetadata({
    params,
}: LocaleParams): Promise<Metadata> {
    return marketMetadata(params, SCOPE);
}

/** 한국 시장 허브 — scope만 정하고 본문·구조화데이터는 공유 본문(`MarketRouteBody`)이 그린다. */
export default async function MarketKrPage({ params }: LocaleParams) {
    const locale = enterLocale((await params).locale);
    return <MarketRouteBody scope={SCOPE} locale={locale} />;
}
