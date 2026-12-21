/**
 * 자산군(지역) × 버티컬 내비게이션의 **단일 소스**.
 *
 * 사이트는 미국 주식으로 출발해 암호화폐·한국 주식으로 넓어졌는데, 확장이 미국
 * 페이지 안쪽으로 흡수되면서 "자산군"이 2차 개념으로 숨었다(암호화폐 뉴스를 보려면
 * "미국 시장 뉴스 허브"를 거쳐야 했다). 이 배열은 자산군을 1차 축으로 끌어올린
 * 결과이며, 아래 **세 표면**이 전부 여기서 파생된다.
 *
 * 1. `widgets/layout/HeaderNav*` — 데스크톱 드롭다운
 * 2. `widgets/layout/HeaderMobileMenu` — 모바일 드로어(섹션 + 지역 링크)
 * 3. `widgets/layout/Footer` — 평탄화한 전체 링크
 *
 * **왜 단일 소스여야 하는가**: 2026-08 감사에서 헤더와 홈 히어로가 같은 목적지를
 * 다른 라벨로 가리키고 한쪽만 갱신된 이력이 있다. 버티컬마다 지역 개수가 다른
 * 지금(뉴스·공포탐욕 3 / 나머지 2)은 드리프트 확률이 더 높다. 여기 한 곳만 고치면 세 표면이
 * 동시에 따라온다.
 *
 * **지역 개수가 버티컬마다 다른 것은 의도다.** 데이터가 없는 지역은 메뉴에 열지
 * 않는다 — 눌렀더니 "표본이 부족합니다"만 나오는 링크는 없는 것만 못하다.
 * (2026-08-19 자산군 내비게이션 설계 결정.)
 */

import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locales';
import { RADAR_SITE_URL } from './radar';

/** 지역(자산군) 축. 암호화폐는 지리적 지역이 아니지만 사용자에게는 같은 층의 선택지다. */
export type NavRegionId = 'us' | 'kr' | 'crypto';

/** 버티컬 축 — 헤더 1단 메뉴에 대응한다. */
export type NavVerticalId = 'market' | 'fear-greed' | 'news' | 'economy';

export interface NavRegionLink {
    readonly region: NavRegionId;
    /**
     * 드롭다운/탭에 보이는 짧은 라벨의 **메시지 키**(`미국`).
     *
     * 문자열이 아니라 키인 이유: 이 모듈은 모듈 스코프 상수라 훅을 부를 수 없고
     * 서버·클라이언트 양쪽에서 import된다. 키를 들고 다니면 번역 시점을 소비자가
     * 정한다. **네임스페이스까지 포함한 완전 수식 키**다 — 내비 트리는 이 모듈의
     * 키와 `entities/market-news`의 카테고리 키를 같은 필드에 섞어 담으므로
     * 소비자가 네임스페이스를 짐작할 수 없다. 소비자는 `useTranslations()`(루트)로 푼다.
     */
    readonly labelKey: string;
    /**
     * 맥락 없이 홀로 읽혀도 뜻이 통하는 라벨의 메시지 키(`미국 시장 분석`).
     * 푸터와 `aria-label`이 쓴다 — 푸터는 버티컬 그룹핑 없이 평탄하게 나열하므로
     * 짧은 라벨만 쓰면 `미국 · 한국 · 미국 · 한국`처럼 의미를 잃는다.
     */
    readonly fullLabelKey: string;
    readonly href: string;
}

export interface NavVertical {
    readonly id: NavVerticalId;
    /** 1단 메뉴 라벨의 메시지 키. 지역 수식어(`미국`)를 **붙이지 않는다** — 지역은 2단이 정한다. */
    readonly labelKey: string;
    /**
     * 버티컬의 대표 목적지 — 활성 상태 판정(하위 경로 접두사)이 쓴다.
     *
     * 대부분은 첫 지역(미국)의 href와 같다. **뉴스만 다르다**: `/news`가 3지역
     * 상위 허브라 대표 목적지이고, 미국은 `/news/us`라는 별도 지역 허브를 갖는다.
     * 그래서 "rootHref === regions[0].href"를 불변식으로 두지 않는다.
     * 모든 지역 href가 rootHref로 시작해야 한다는 것만 테스트가 고정한다.
     */
    readonly rootHref: string;
    readonly regions: readonly NavRegionLink[];
}

export const NAV_VERTICALS: readonly NavVertical[] = [
    {
        id: 'market',
        labelKey: 'shared.config.nav.vertical.market',
        rootHref: '/market',
        regions: [
            {
                region: 'us',
                labelKey: 'shared.config.nav.region.us',
                fullLabelKey: 'shared.config.nav.full.market.us',
                href: '/market',
            },
            {
                region: 'kr',
                labelKey: 'shared.config.nav.region.kr',
                fullLabelKey: 'shared.config.nav.full.market.kr',
                href: '/market/kr',
            },
        ],
    },
    {
        id: 'fear-greed',
        labelKey: 'shared.config.nav.vertical.fear-greed',
        rootHref: '/fear-greed',
        regions: [
            {
                region: 'us',
                labelKey: 'shared.config.nav.region.us',
                fullLabelKey: 'shared.config.nav.full.fear-greed.us',
                href: '/fear-greed',
            },
            {
                region: 'kr',
                labelKey: 'shared.config.nav.region.kr',
                fullLabelKey: 'shared.config.nav.full.fear-greed.kr',
                href: '/fear-greed/kr',
            },
            {
                region: 'crypto',
                labelKey: 'shared.config.nav.region.crypto',
                fullLabelKey: 'shared.config.nav.full.fear-greed.crypto',
                href: '/fear-greed/crypto',
            },
        ],
    },
    {
        id: 'news',
        labelKey: 'shared.config.nav.vertical.news',
        rootHref: '/news',
        regions: [
            {
                region: 'us',
                labelKey: 'shared.config.nav.region.us',
                fullLabelKey: 'shared.config.nav.full.news.us',
                href: '/news/us',
            },
            {
                region: 'kr',
                labelKey: 'shared.config.nav.region.kr',
                fullLabelKey: 'shared.config.nav.full.news.kr',
                href: '/news/kr',
            },
            {
                region: 'crypto',
                labelKey: 'shared.config.nav.region.crypto',
                fullLabelKey: 'shared.config.nav.full.news.crypto',
                href: '/news/crypto',
            },
        ],
    },
    {
        id: 'economy',
        labelKey: 'shared.config.nav.vertical.economy',
        rootHref: '/economy',
        regions: [
            {
                region: 'us',
                labelKey: 'shared.config.nav.region.us',
                fullLabelKey: 'shared.config.nav.full.economy.us',
                href: '/economy',
            },
            {
                region: 'kr',
                labelKey: 'shared.config.nav.region.kr',
                fullLabelKey: 'shared.config.nav.full.economy.kr',
                href: '/economy/kr',
            },
        ],
    },
] as const;

/**
 * 지역 축이 없는 **콘텐츠 묶음** — 시황 글·주요 이슈·시장 기대처럼 지역이 아니라 글의 종류로 나뉘는
 * 목적지들.
 *
 * `NAV_VERTICALS`에 넣지 않는 이유: 그 배열은 "버티컬 × 지역" 격자를 전제로 지역 탭·사이트맵
 * 정합성 테스트가 지역 키(`region`)를 읽는다. 지역이 없는 링크를 거기 섞으면 그 소비자들이 전부
 * 분기를 늘려야 한다. 헤더·드로어·푸터만 이 배열을 추가로 읽고, `after`가 가리키는 버티컬 바로 뒤에 놓인다.
 *
 * 시황 글 허브(`/market/daily`)가 미국·한국 두 시장을 한 화면에 모으므로 지역 링크로 쪼개지 않는다.
 * 눌러서 도착하는 곳이 하나라야 "다음에 할 일"이 흐려지지 않는다.
 */
export type NavContentGroupId = 'briefing';

export interface NavContentLink {
    /** 라벨의 완전 수식 메시지 키(헤더·드로어). */
    readonly labelKey: string;
    /** 맥락 없이 읽혀도 뜻이 통하는 라벨의 메시지 키(푸터). */
    readonly fullLabelKey: string;
    readonly href: string;
}

/**
 * 다른 오리진으로 나가는 링크 — 헤더·드로어에만 싣는다(푸터는 자기 링크를 따로 갖는다).
 *
 * `NavContentLink`와 따로 두는 이유: 내부 경로(`LocaleLink`)가 아니라 절대 URL이라 새 탭·`noopener`와 "밖으로 나감" 표시가
 * 붙고, 활성 상태가 될 수 없으며, 그 목적지를 읽을 수 있는 로케일이 따로 있다.
 */
export interface NavExternalLink {
    /** 라벨의 완전 수식 메시지 키(헤더·드로어). */
    readonly labelKey: string;
    /** 절대 URL. */
    readonly href: string;
    /** 이 링크를 내는 로케일. 목적지가 한국어 전용이면 `[DEFAULT_LOCALE]`이다. */
    readonly locales: readonly Locale[];
}

export interface NavContentGroup {
    readonly id: NavContentGroupId;
    readonly labelKey: string;
    /** 활성 판정의 대표 경로. 그룹 링크 각각은 하위 경로까지 활성으로 본다. */
    readonly rootHref: string;
    /** 이 버티컬 바로 뒤에 놓는다. */
    readonly after: NavVerticalId;
    readonly links: readonly NavContentLink[];
    /**
     * 내부 링크 뒤에 붙는 외부 링크(헤더·드로어 전용). 푸터 열은 `links`만 읽는다 — 푸터는 같은 목적지를 이미 갖고 있어
     * 여기서 파생하면 두 번 나온다.
     */
    readonly externalLinks: readonly NavExternalLink[];
}

export const NAV_CONTENT_GROUPS: readonly NavContentGroup[] = [
    {
        id: 'briefing',
        labelKey: 'shared.config.nav.vertical.briefing',
        rootHref: '/market/daily',
        after: 'market',
        links: [
            {
                labelKey: 'shared.config.nav.content.daily',
                fullLabelKey: 'shared.config.nav.full.briefing.daily',
                href: '/market/daily',
            },
            {
                labelKey: 'shared.config.nav.content.issues',
                fullLabelKey: 'shared.config.nav.full.briefing.issues',
                href: '/market/issues',
            },
            {
                labelKey: 'shared.config.nav.content.expectations',
                fullLabelKey: 'shared.config.nav.full.briefing.expectations',
                href: '/market/expectations',
            },
        ],
        // 종목 레이더 — 한국어 전용 외부 대시보드. 홈 본문에서 뺀 진입점을 메뉴가 이어받는다(2026-12-12).
        externalLinks: [
            {
                labelKey: 'shared.config.nav.content.radar',
                href: RADAR_SITE_URL,
                locales: [DEFAULT_LOCALE],
            },
        ],
    },
] as const;

/**
 * 한 버티컬의 지역 링크 조회 — 페이지가 자기 지역 탭 스트립을 그릴 때 쓴다.
 *
 * 페이지가 `NAV_VERTICALS`를 직접 훑어 `find`하면 오타 난 id가 조용히
 * `undefined`가 되어 탭이 통째로 사라진다. 여기서 한 번 던져 배선 실수를 드러낸다.
 */
export function regionsOf(verticalId: NavVerticalId): readonly NavRegionLink[] {
    const vertical = NAV_VERTICALS.find(v => v.id === verticalId);
    if (!vertical) {
        throw new Error(`[assetClassNav] unknown vertical: ${verticalId}`);
    }
    return vertical.regions;
}

/**
 * 버티컬의 한 지역 허브 경로(`market` + `kr` → `/market/kr`). 그 지역에 화면이 없으면 `null`.
 *
 * `regionsOf`와 달리 던지지 않는다 — 호출부(프리웜·RSS)는 화면이 없는 지역(크립토 시장
 * 브리핑)을 **걸러내는 쪽**이라, 없음이 오류가 아니라 정상 분기다. 경로를 따로 적으면
 * 내비·sitemap과 갈라져 sitemap 대조에서 조용히 탈락한다.
 */
export function regionHrefOf(
    verticalId: NavVerticalId,
    region: NavRegionId
): string | null {
    return (
        regionsOf(verticalId).find(link => link.region === region)?.href ?? null
    );
}

/** 모든 지역 링크를 버티컬 순서대로 평탄화. 푸터와 사이트맵 정합성 테스트가 쓴다. */
export const ALL_NAV_REGION_LINKS: readonly NavRegionLink[] =
    NAV_VERTICALS.flatMap(v => v.regions);

/**
 * 이 버티컬의 루트가 지역 링크로 도달 가능한가.
 *
 * `/market`·`/fear-greed`·`/economy`는 자기 버티컬의 미국 지역 URL이기도 해서
 * 이미 지역 목록에 들어 있다. `/news`만 다르다 — 세 지역이 각자 다른 URL이라
 * 허브가 어느 지역에도 속하지 않는다.
 *
 * **판정식은 여기 한 곳에만 둔다.** 헤더 트리(`NAV_TREE.overview`)와 푸터가 같은
 * 식을 각자 적고 있으면, 그건 이 모듈이 생긴 사고(헤더와 히어로가 같은 목적지를
 * 다르게 부르다 한쪽만 갱신됨)와 같은 모양이다.
 */
export function hasRegionForRoot(vertical: NavVertical): boolean {
    return vertical.regions.some(r => r.href === vertical.rootHref);
}

/**
 * 시장 구역 줄(`shared/ui/MarketSectionNav`)의 항목. 배열 순서가 곧 줄의 순서다.
 *
 * 지역별 주소는 여기 한 곳에서 만든다. 버티컬 항목(요약·뉴스·경제·공포 탐욕)은 `NAV_VERTICALS`의 지역 링크를 그대로 읽고,
 * 지역 축이 없는 콘텐츠 묶음(시황·주요 이슈·시장 기대)만 지역별 주소를 적는다. 그 지역에 화면이 없으면 주소를 두지 않고,
 * 줄은 그 항목을 뺀다(눌렀더니 빈 화면인 링크는 두지 않는다, 이 파일 머리말).
 */
export type MarketSectionItemId =
    | 'summary'
    | 'daily'
    | 'issues'
    | 'news'
    | 'economy'
    | 'fear-greed'
    | 'expectations';

/** 줄 오른쪽 끝 지역 전환의 순서. */
export const MARKET_SECTION_REGIONS: readonly NavRegionId[] = [
    'us',
    'kr',
    'crypto',
];

type RegionHrefs = Readonly<Partial<Record<NavRegionId, string>>>;

function verticalRegionHrefs(verticalId: NavVerticalId): RegionHrefs {
    return Object.fromEntries(
        regionsOf(verticalId).map(link => [link.region, link.href])
    );
}

const MARKET_SECTION_ITEMS: readonly {
    readonly id: MarketSectionItemId;
    readonly hrefs: RegionHrefs;
}[] = [
    { id: 'summary', hrefs: verticalRegionHrefs('market') },
    { id: 'daily', hrefs: { us: '/market/daily/us', kr: '/market/daily/kr' } },
    { id: 'issues', hrefs: { us: '/market/issues', kr: '/market/issues/kr' } },
    { id: 'news', hrefs: verticalRegionHrefs('news') },
    { id: 'economy', hrefs: verticalRegionHrefs('economy') },
    { id: 'fear-greed', hrefs: verticalRegionHrefs('fear-greed') },
    { id: 'expectations', hrefs: { us: '/market/expectations' } },
];

export interface MarketSectionLink {
    readonly id: MarketSectionItemId;
    readonly href: string;
}

/**
 * 한 지역 줄의 항목(그 지역에 없는 항목은 뺀다).
 *
 * `krIssues`는 한국 주요 이슈 단계(`isMarketIssuesKrEnabled`)다. 꺼져 있으면 `/market/issues/kr`이 없는 주소(404)라 뺀다. 이 모듈은
 * 환경 변수를 읽지 않으므로 호출부가 넘긴다.
 */
export function marketSectionLinks(
    region: NavRegionId,
    krIssues: boolean
): readonly MarketSectionLink[] {
    return MARKET_SECTION_ITEMS.flatMap(({ id, hrefs }) => {
        const href = hrefs[region];
        if (href === undefined) return [];
        if (id === 'issues' && region === 'kr' && !krIssues) return [];
        return [{ id, href }];
    });
}

/**
 * 지역 전환의 목적지. 지금 항목의 그 지역 주소이고, 그 지역에 그 항목이 없으면 그 지역의 첫 항목이다
 * (시장 기대에서 한국을 누르면 한국 요약으로 간다).
 */
export function marketSectionRegionHref(
    item: MarketSectionItemId,
    region: NavRegionId,
    krIssues: boolean
): string {
    const links = marketSectionLinks(region, krIssues);
    const target = links.find(link => link.id === item) ?? links[0];
    if (target === undefined) {
        throw new Error(
            `[assetClassNav] region has no market section: ${region}`
        );
    }
    return target.href;
}
