import {
    CATEGORY_CONFIG,
    categoriesInRegion,
} from '@/entities/market-news/lib/categoryConfig';
/**
 * 헤더·모바일 드로어가 그리는 내비 트리(`NAV_TREE`)와 그 노드 타입.
 */
import {
    hasRegionForRoot,
    NAV_CONTENT_GROUPS,
    NAV_VERTICALS,
    type NavContentGroup,
    type NavContentGroupId,
    type NavRegionLink,
    type NavVertical,
    type NavVerticalId,
} from '@/shared/config/assetClassNav';
import type { Locale } from '@/shared/i18n/locales';

/** 지역 안에서 한 번에 갈 수 있는 최종 목적지. */
interface NavLeafLink {
    /** 라벨의 완전 수식 메시지 키. 트리는 모듈 스코프 상수라 여기서 번역할 수 없다. */
    readonly labelKey: string;
    readonly href: string;
}

/** 헤더·드로어가 한 줄로 그리는 링크. 지역 링크와 콘텐츠 묶음 링크가 같은 모양을 공유한다. */
interface NavLinkNode {
    readonly labelKey: string;
    readonly href: string;
    /**
     * 이 링크 안의 최종 목적지들. 비어 있으면 링크 자체가 최종 목적지다.
     *
     * 뉴스 미국만 비어 있지 않다 — 그 지역만 카테고리가 여러 개라서다.
     */
    readonly children: readonly NavLeafLink[];
    /** 하위 경로까지 활성으로 볼지. 상세 페이지가 딸린 콘텐츠 허브 링크만 켠다. */
    readonly matchSubpaths?: boolean;
    /**
     * 다른 오리진으로 나가는 링크. 있으면 새 탭으로 열고 "밖으로 나감" 표시를 붙이며 활성이 될 수 없다.
     * `locales`에 없는 로케일에서는 그리지 않는다(`isLinkVisible`).
     */
    readonly external?: { readonly locales: readonly Locale[] };
}

/** 이 로케일의 화면에 링크를 그리는지. 내부 링크는 항상 그린다. */
export function isLinkVisible(link: NavLinkNode, locale: Locale): boolean {
    return (
        link.external === undefined || link.external.locales.includes(locale)
    );
}

export interface NavVerticalNode extends Omit<NavVertical, 'id' | 'regions'> {
    readonly id: NavVerticalId | NavContentGroupId;
    readonly regions: readonly NavLinkNode[];
    /**
     * 루트 접두사 매칭에서 뺄 경로. 다른 그룹이 소유한 하위 경로(`/market`의 `/market/daily`)가
     * 시장 메뉴까지 켜지 않게 한다. 없으면 빈 목록이다.
     */
    readonly excludedRoots?: readonly string[];
    /**
     * 버티컬 루트가 지역 링크 어디에도 없을 때의 "전체" 항목. 없으면 `null`.
     *
     * 뉴스만 해당한다 — `/news`는 3지역 상위 허브라 지역 목록(`/news/us` 등)에
     * 들어 있지 않다. 이 항목이 없으면 **`/news`로 가는 내부 앵커가 사이트 전체에
     * 0개가 된다**(헤더 트리거는 `<button>`, 푸터·히어로는 지역만 평탄화한다).
     * 이미 순위를 가진 URL의 주제를 바꾸면서 내부 링크까지 끊는 조합이라,
     * 이 한 줄이 SEO 회귀를 막는 지점이다.
     */
    readonly overview: NavLeafLink | null;
}

/**
 * 헤더·드로어가 그리는 **2단 내비 트리**.
 *
 * `shared/config/assetClassNav`의 버티컬×지역 뼈대에, 뉴스 미국 지역만
 * `entities/market-news`의 카테고리를 자식으로 붙인다.
 *
 * **왜 여기서 합치는가**: 자식 목록의 출처(`CATEGORY_CONFIG`)는 entities에 있고
 * 뼈대(`NAV_VERTICALS`)는 shared에 있다. shared는 entities를 import할 수 없으므로
 * (FSD 의존 방향) 두 층을 다 볼 수 있는 widgets에서 합성한다. 뼈대를 entities로
 * 내리면 `shared/ui/RegionTabs`가 그걸 못 읽는다.
 *
 * **왜 2단인가**: 1단만 두면 미국 주식 뉴스에 닿기까지 헤더 → 지역 허브 → 카테고리로
 * 클릭이 두 번이다. 자산군을 1차 축으로 올린 목적이 "바로 들어가기"인데 허브를
 * 한 겹 더 만들면 오히려 멀어진다. 지역 허브 페이지는 그대로 두되(색인·푸터·사이트맵),
 * 헤더에서는 최종 목적지로 직행한다.
 */
export const NAV_TREE: readonly NavVerticalNode[] = NAV_VERTICALS.flatMap(
    vertical => [
        verticalNodeOf(vertical),
        ...NAV_CONTENT_GROUPS.filter(group => group.after === vertical.id).map(
            contentNodeOf
        ),
    ]
);

/** 콘텐츠 묶음의 트리 노드. 지역이 없어 개요 항목도 자식도 없고, 내부 링크는 하위 경로까지 활성이다. 외부 링크는 맨 뒤다. */
function contentNodeOf(group: NavContentGroup): NavVerticalNode {
    return {
        id: group.id,
        labelKey: group.labelKey,
        rootHref: group.rootHref,
        overview: null,
        regions: [
            ...group.links.map(link => ({
                labelKey: link.labelKey,
                href: link.href,
                children: [],
                matchSubpaths: true,
            })),
            ...group.externalLinks.map(link => ({
                labelKey: link.labelKey,
                href: link.href,
                children: [],
                external: { locales: link.locales },
            })),
        ],
    };
}

function verticalNodeOf(vertical: NavVertical): NavVerticalNode {
    return {
        ...vertical,
        excludedRoots: NAV_CONTENT_GROUPS.filter(
            group => group.after === vertical.id
        ).flatMap(group => group.links.map(link => link.href)),
        // 판정식은 `assetClassNav`가 소유한다 — 푸터(`utils/footerColumns.ts`)와
        // 같은 규칙을 두 곳에 손으로 적어 두면 한쪽만 갱신된다.
        overview: hasRegionForRoot(vertical)
            ? null
            : {
                  labelKey: 'shared.config.nav.all',
                  href: vertical.rootHref,
              },
        regions: vertical.regions.map(region => ({
            ...region,
            children: vertical.id === 'news' ? newsLeavesOf(region.region) : [],
        })),
    };
}

/**
 * 뉴스 지역 하나의 카테고리 링크들. 카테고리가 하나뿐인 지역(한국·암호화폐)은
 * 빈 배열을 돌려준다 — 지역 링크와 똑같은 목적지 하나를 자식으로 또 그리면
 * 같은 줄이 두 번 나온다.
 */
function newsLeavesOf(region: NavRegionLink['region']): readonly NavLeafLink[] {
    const categories = categoriesInRegion(region);
    if (categories.length < 2) return [];
    return categories.map(cat => ({
        // 표시용 키를 쓴다 — `koLabel`은 AI 프롬프트 입력이라 한국어로 남는다.
        labelKey: CATEGORY_CONFIG[cat].labelKey,
        href: `/news/${CATEGORY_CONFIG[cat].slug}`,
    }));
}
