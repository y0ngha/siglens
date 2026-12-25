import type { Metadata } from 'next';
import {
    marketHubMetadata,
    renderMarketHub,
} from '@/app/[locale]/market/daily/_lib/marketHubRoute';
import { enterLocale } from '@/shared/lib/enterLocale';

// 5분 — 엣지(Cloudflare)는 HTML을 `s-maxage` 동안 보관하는데 발행의 태그 무효화는 오리진 캐시만 비운다. 그래서 이 주기가
// 새 글이 목록에 보이기까지의 지연을 정한다. 캐시된 데이터(`unstable_cache`, 1시간)는 그대로 읽으므로 짧은 주기가
// 늘리는 것은 페이지 렌더다(실패나 빈 결과처럼 캐시에 남지 않는 읽기만 재생성 때 다시 나간다).
// 글이 DB에 있어 리터럴이어야 ISR이 걸린다(src/app/CLAUDE.md#AP-1: import한 상수로 두면 조용히 무시된다).
// `/market/daily/us`·`/kr`과 같은 값이다.
export const revalidate = 300;

interface DailyHubRouteProps {
    readonly params: Promise<{ locale: string }>;
}

/**
 * `/market/daily`는 시황 허브의 입구이고 기본 탭인 미국 화면을 그대로 낸다(탭: 미국 | 한국, 한국은 `/market/daily/kr`). 미국 허브
 * (`/market/daily/us`)와 같은 데이터·같은 본문이라 **canonical·구조화 데이터·사이트맵은 `/market/daily/us` 한 곳**이다 — 이 주소는
 * 색인 신호를 거기로 모으는 별칭이다(리다이렉트하지 않는 이유: 글·보관함·홈·메일이 이 주소를 입구로 이미 가리키고, 응답이 200이어야 한 번에 열린다).
 * 메타데이터와 본문이 같은 함수(`marketHubMetadata`·`renderMarketHub`)를 쓰므로 둘이 어긋날 수 없다.
 */
export async function generateMetadata({
    params,
}: DailyHubRouteProps): Promise<Metadata> {
    return marketHubMetadata(params, 'us');
}

export default async function MarketDailyHubRoute({
    params,
}: DailyHubRouteProps) {
    const locale = enterLocale((await params).locale);
    return renderMarketHub(locale, 'us');
}
