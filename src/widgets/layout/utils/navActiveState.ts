/**
 * 내비 항목의 "현재 경로" 판정. 헤더 링크와 모바일 드로어가 같은 규칙을 쓴다.
 */
import { NAV_VERTICALS } from '@/shared/config/assetClassNav';

/**
 * 헤더 "시장" 항목이 켜지는 구역의 뿌리(`/market`·`/fear-greed`·`/news`·`/economy`).
 *
 * 버티컬 뼈대(`assetClassNav`)에서 읽는다. 시장 구역 안의 이동은 시장 화면 위의 구역 줄이 맡고 헤더는 그
 * 구역 전체를 "시장" 하나로 켜므로, 같은 목록을 여기 또 적으면 한쪽만 갱신된다. 시황·주요 이슈·시장 기대·신호별
 * 종목은 모두 `/market` 아래라 따로 적지 않아도 함께 켜진다.
 */
const MARKET_SECTION_ROOTS: readonly string[] = NAV_VERTICALS.map(
    vertical => vertical.rootHref
);

/** "내 종목" 한 화면의 두 탭(관심 `/watchlist`, 보유 `/portfolio`). 둘 중 어디에 있어도 내 종목이 켜진다. */
const MY_STOCKS_ROOTS: readonly string[] = ['/watchlist', '/portfolio'];

/**
 * 경로가 `root` 자신이거나 그 하위(`root/…`)인지.
 *
 * 단순 `startsWith(root)`는 `/market-x`까지 `/market`의 하위로 본다 — 구분자(`/`)까지
 * 붙여 비교해야 형제 경로가 걸리지 않는다. `pathname`이 `null`(경로를 아직 모름)이면 `false`.
 */
export function isPathWithin(root: string, pathname: string | null): boolean {
    if (pathname === null) return false;
    return pathname === root || pathname.startsWith(`${root}/`);
}

/** 현재 경로가 시장 구역(시장·시황·이슈·뉴스·경제·공포 탐욕) 안인지. 헤더의 "시장" 활성 판정이다. */
export function isMarketSectionPath(pathname: string | null): boolean {
    return MARKET_SECTION_ROOTS.some(root => isPathWithin(root, pathname));
}

/** 현재 경로가 내 종목(관심·보유 탭) 화면인지. */
export function isMyStocksPath(pathname: string | null): boolean {
    return MY_STOCKS_ROOTS.some(root => isPathWithin(root, pathname));
}
