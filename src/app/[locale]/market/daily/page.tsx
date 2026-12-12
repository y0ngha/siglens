import type { Metadata } from 'next';
import {
    marketHubMetadata,
    renderMarketHub,
} from '@/app/[locale]/market/daily/_lib/marketHubRoute';
import { enterLocale } from '@/shared/lib/enterLocale';

// 1h — 새 글은 발행 때 태그로 무효화되므로 시간 기반은 상한선일 뿐이다. 글이 DB에 있어 리터럴이어야 ISR이 걸린다
// (src/app/CLAUDE.md#AP-1: import한 상수로 두면 조용히 무시된다). `/market/daily/us`·`/kr`과 같은 값이다.
export const revalidate = 3600;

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
