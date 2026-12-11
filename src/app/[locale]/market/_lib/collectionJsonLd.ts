import { DEFAULT_LOCALE, LOCALE_HREFLANG } from '@/shared/i18n/locales';
import {
    buildBreadcrumbJsonLd,
    ORGANIZATION_JSON_LD_ID,
    SITE_URL,
} from '@/shared/lib/seo';

/**
 * 시장 목록 화면(시장별 허브, 월별 보관함, 주요 이슈 인덱스)의 구조화 데이터. 이 화면들은 한국어 색인 전용이라 주소와 언어는
 * 기본 로케일로 고정한다(`views/market-daily/lib/articleJsonLd.ts`와 같은 이유). 모양은 그 파일의 허브(`CollectionPage` +
 * `ItemList`)를 따르되 주소를 호출부가 정한다 — 그 빌더는 전체 허브(`/market/daily`) 주소로 고정돼 있다.
 */
const WEBSITE_REF = { '@type': 'WebSite', '@id': `${SITE_URL}#website` };
const LANGUAGE = LOCALE_HREFLANG[DEFAULT_LOCALE];

/** 목록에 싣는 항목. `path`는 로케일 접두사 없는 경로다. */
export interface CollectionJsonLdItem {
    readonly name: string;
    readonly path: string;
}

interface CollectionJsonLdInput {
    readonly path: string;
    readonly name: string;
    readonly description: string;
    /** **색인 대상 항목만** 넘긴다 — 화면에는 noindex 항목도 보이지만 구조화 데이터가 그것을 정식 항목으로 권하면 색인 지시와 어긋난다. */
    readonly items: readonly CollectionJsonLdItem[];
}

/** `CollectionPage` + `ItemList`. 항목 순서가 곧 `position`이다. */
export function buildCollectionJsonLd({
    path,
    name,
    description,
    items,
}: CollectionJsonLdInput): Record<string, unknown> {
    const url = `${SITE_URL}${path}`;
    return {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        '@id': `${url}#webpage`,
        name,
        description,
        url,
        inLanguage: LANGUAGE,
        isPartOf: WEBSITE_REF,
        publisher: { '@id': ORGANIZATION_JSON_LD_ID },
        mainEntity: {
            '@type': 'ItemList',
            numberOfItems: items.length,
            itemListElement: items.map((item, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                name: item.name,
                url: `${SITE_URL}${item.path}`,
            })),
        },
    };
}

/**
 * 브레드크럼. 이름은 화면의 `Breadcrumb`에 보이는 글자와 같아야 한다(`buildBreadcrumbJsonLd` JSDoc): 호출부가 뷰와 같은 번역
 * 문자열을 넘긴다. 마지막 마디가 이 화면이다.
 */
export function buildCollectionBreadcrumbJsonLd(
    trail: readonly { readonly name: string; readonly path: string }[]
): Record<string, unknown> {
    return buildBreadcrumbJsonLd(
        trail.map(item => ({ name: item.name, url: item.path })),
        DEFAULT_LOCALE
    );
}
