import {
    CATEGORY_CONFIG,
    categoriesInRegion,
} from '@/entities/market-news/lib/categoryConfig';
import {
    hasRegionForRoot,
    NAV_CONTENT_GROUPS,
    NAV_VERTICALS,
    type NavContentGroup,
    type NavRegionId,
    type NavVertical,
} from '@/shared/config/assetClassNav';

/**
 * 푸터 링크 하나. 화면에 보이는 텍스트가 곧 **전체 이름**이다(`미국 시장 분석`).
 *
 * 열 제목 아래에 `미국`·`한국` 같은 짧은 라벨만 보이면 앵커 텍스트(보이는 글자)가 목적지 주제를
 * 말하지 못한다. 열 제목과 시각적으로 겹치는 비용을 내고 앵커가 주제를 말하게 한다. 숨김 텍스트는
 * 두지 않는다 — 보이는 글자가 곧 이름이라 `aria-label`도 `sr-only` 조각도 필요 없다.
 */
export interface FooterLink {
    readonly href: string;
    /** 화면에 보이는 전체 이름. */
    readonly label: string;
}

export interface FooterColumn {
    readonly id: string;
    readonly label: string;
    readonly links: readonly FooterLink[];
}

/** 완전 수식 키를 푸는 번역 함수. */
export type NavTranslator = (
    key: string,
    values?: Record<string, string>
) => string;

/**
 * 뉴스 지역 하나의 카테고리 링크(`/news/<slug>`). 카테고리가 여럿인 지역(지금은 미국)만 돌려준다 — 하나뿐인 지역
 * (한국·암호화폐)의 카테고리 페이지는 지역 링크와 같은 주소라 같은 줄이 두 번 나온다.
 *
 * 전 페이지에서 이 카테고리 페이지들로 가는 앵커는 푸터의 이 줄들뿐이라(헤더에는 드롭다운이 없다), 빼면 카테고리
 * 페이지가 지역 허브(`/news/us`) 한 곳에서만 링크되는 얕은 고아가 된다. 라벨은 그 페이지의 표시 이름
 * (`CATEGORY_CONFIG.labelKey`, `미국 주식` 등)이라 홀로 읽혀도 뜻이 통한다.
 */
function newsCategoryLinks(
    region: NavRegionId,
    tNav: NavTranslator
): readonly FooterLink[] {
    const categories = categoriesInRegion(region);
    if (categories.length < 2) return [];
    return categories.map(category => ({
        href: `/news/${CATEGORY_CONFIG[category].slug}`,
        label: tNav(CATEGORY_CONFIG[category].labelKey),
    }));
}

/**
 * 버티컬 1개를 푸터 열로 만든다.
 *
 * 지역에 속하지 않는 상위 허브(현재 `/news`)는 자기 열의 **첫 항목**으로 넣는다. 판정은
 * `assetClassNav`의 `hasRegionForRoot`가 소유한다 — 같은 식을 여기 또 적으면 두 표면이 각자
 * 판정하다 한쪽만 갱신된다. 뉴스 열은 지역 링크 바로 뒤에 그 지역의 카테고리 링크를 잇는다.
 */
export function columnOf(
    vertical: NavVertical,
    tNav: NavTranslator
): FooterColumn {
    const label = tNav(vertical.labelKey);
    const overview: readonly FooterLink[] = hasRegionForRoot(vertical)
        ? []
        : [
              {
                  href: vertical.rootHref,
                  label: tNav('shared.config.nav.overviewAll', { v0: label }),
              },
          ];
    return {
        id: vertical.id,
        label,
        links: [
            ...overview,
            ...vertical.regions.flatMap(region => [
                { href: region.href, label: tNav(region.fullLabelKey) },
                ...(vertical.id === 'news'
                    ? newsCategoryLinks(region.region, tNav)
                    : []),
            ]),
        ],
    };
}

/** 콘텐츠 묶음(시황 등)을 푸터 열로 만든다. 지역이 없어 링크마다 전체 이름이 곧 라벨이다. */
export function contentColumnOf(
    group: NavContentGroup,
    tNav: NavTranslator
): FooterColumn {
    return {
        id: group.id,
        label: tNav(group.labelKey),
        links: group.links.map(link => ({
            href: link.href,
            label: tNav(link.fullLabelKey),
        })),
    };
}

/** 푸터 사이트맵의 전체 열 — 헤더와 같은 순서(콘텐츠 묶음은 `after` 버티컬 바로 뒤). */
export function footerColumns(tNav: NavTranslator): readonly FooterColumn[] {
    return NAV_VERTICALS.flatMap(vertical => [
        columnOf(vertical, tNav),
        ...NAV_CONTENT_GROUPS.filter(group => group.after === vertical.id).map(
            group => contentColumnOf(group, tNav)
        ),
    ]);
}
