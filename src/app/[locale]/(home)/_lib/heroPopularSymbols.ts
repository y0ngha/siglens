import { POPULAR_PREVIEW_GROUPS } from '@/features/ticker-search/lib/popularPreview';

/** 히어로 검색 아래 인기 종목 칩 수. 390px에서 두 줄 안에 든다. */
const HERO_POPULAR_CHIP_LIMIT = 5;

/** 자산군마다 앞에서 고르는 수 — 미국, 한국, 암호화폐가 모두 칩에 나오게 한다. */
const PER_GROUP = 2;

/**
 * 홈 히어로의 인기 종목 칩. 출처는 검색 빈 화면과 같은 `POPULAR_PREVIEW_GROUPS`다 — 두 곳이 다른 목록을 들면
 * 한쪽만 바뀐다. 표시 이름도 같은 `features.ticker-search.popularName` 표에서 페이지가 찾는다.
 */
export const HERO_POPULAR_SYMBOLS: readonly string[] =
    POPULAR_PREVIEW_GROUPS.flatMap(group =>
        group.items.slice(0, PER_GROUP)
    ).slice(0, HERO_POPULAR_CHIP_LIMIT);
