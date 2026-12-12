/** 시장 글 허브·글 페이지의 JSON-LD(CollectionPage·Article·BreadcrumbList) 빌더. 모양은 `views/guide/lib/guideJsonLd.ts`를 따른다. */
import {
    MARKET_DAILY_PATH,
    marketDailyMarketHubPath,
    marketDailyPathOf,
} from '@/entities/market-article/lib/articlePaths';
import type {
    MarketArticleListItem,
    MarketArticleRecordOf,
} from '@/entities/market-article/model';
import { SITE_NAME } from '@/shared/config/brand';
import { DEFAULT_LOCALE, LOCALE_HREFLANG } from '@/shared/i18n/locales';
import {
    buildArticlePublisherJsonLd,
    buildBreadcrumbJsonLd,
    ORGANIZATION_JSON_LD_ID,
    SITE_URL,
} from '@/shared/lib/seo';

/**
 * 시장 글은 한국어 색인 전용이다 — 영어·일본어·중국어 화면은 같은 한국어 본문을 noindex로 보여 줄 뿐이라 JSON-LD를 내지
 * 않는다(색인 대상이 아닌 페이지가 정식 `Article`이라고 주장하지 않는다). 그래서 주소와 언어는 기본 로케일로 고정한다.
 */
const WEBSITE_REF = { '@type': 'WebSite', '@id': `${SITE_URL}#website` };
const ARTICLE_LANGUAGE = LOCALE_HREFLANG[DEFAULT_LOCALE];

/**
 * 글쓴이. 사람이 쓴 글이 아니라 규칙으로 모은 시세에 AI가 문장을 붙인 글이라 운영 개인이 아니라 사이트(`Organization`)다.
 * `name`을 인라인으로 함께 싣는다 — 리치 결과 검사기는 다른 페이지의 `@id`를 따라가지 않는다.
 */
const PUBLISHER_REF = {
    '@type': 'Organization',
    '@id': ORGANIZATION_JSON_LD_ID,
    name: SITE_NAME,
} as const;

function articleUrl(article: {
    kind: MarketArticleListItem['kind'];
    market?: MarketArticleListItem['market'];
    slug: string;
}): string {
    return `${SITE_URL}${marketDailyPathOf(article)}`;
}

/** 장 마감·장 시작 전 글 모두 이 필드만 읽는다(`data`의 모양과 무관). */
type ArticleJsonLdSource = Pick<
    MarketArticleRecordOf<unknown>,
    'kind' | 'market' | 'title' | 'slug' | 'publishedAt' | 'updatedAt'
>;

/**
 * 글의 `NewsArticle`(장 마감·장 시작 전, 미국·한국 공통). 그날 시세와 뉴스를 날짜 단위로 전하는 글이라 `Article`보다 구체적인
 * 유형이다. `datePublished`는 **최초 발행 시각**이고 `dateModified`는 마지막 변경(표 스냅샷 갱신 포함)이다.
 * 발행 시각을 모르는 행은 `datePublished`를 빈 문자열로 둔다 — 요청 시각으로 채우면 거짓이 되고, 빈 값은 발행 직전
 * SEO 자가 점검(`seoSelfCheck`의 `jsonld_missing_field`)이 잡아 색인 대상에서 뺀다.
 */
export function buildMarketArticleJsonLd(
    article: ArticleJsonLdSource,
    description: string
): Record<string, unknown> {
    const url = articleUrl(article);
    return {
        '@context': 'https://schema.org',
        '@type': 'NewsArticle',
        '@id': `${url}#article`,
        headline: article.title,
        description,
        url,
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        inLanguage: ARTICLE_LANGUAGE,
        datePublished: article.publishedAt ?? '',
        dateModified: article.updatedAt,
        isPartOf: WEBSITE_REF,
        // og:image와 같은 글별 공유 카드(`opengraph-image` 라우트)다. 사이트 공통 이미지가 아니다.
        image: `${url}/opengraph-image`,
        author: PUBLISHER_REF,
        publisher: buildArticlePublisherJsonLd(),
    };
}

/**
 * 허브·글 브레드크럼. 이름은 화면의 `Breadcrumb`에 보이는 글자와 같아야 한다(`buildBreadcrumbJsonLd` JSDoc) —
 * 뷰와 라우트가 같은 문자열(`hubTitle`, 글 제목)을 쓰는 것이 계약이다.
 */
export function buildMarketDailyBreadcrumbJsonLd(
    hubTitle: string,
    article?: Pick<ArticleJsonLdSource, 'kind' | 'title' | 'slug'> &
        Partial<Pick<ArticleJsonLdSource, 'market'>>
): Record<string, unknown> {
    // 허브 줄은 별칭(`/market/daily`)이 아니라 화면의 `Breadcrumb`와 같은 canonical 주소다(글의 시장 허브, 글이 없으면 미국).
    const hub = {
        name: hubTitle,
        url: marketDailyMarketHubPath(article?.market ?? 'us'),
    };
    return buildBreadcrumbJsonLd(
        article === undefined
            ? [hub]
            : [
                  hub,
                  {
                      name: article.title,
                      url: marketDailyPathOf(article),
                  },
              ],
        DEFAULT_LOCALE
    );
}

interface HubJsonLdInput {
    readonly name: string;
    readonly description: string;
    readonly items: readonly (Pick<
        MarketArticleListItem,
        'kind' | 'slug' | 'title' | 'status' | 'indexable'
    > &
        Partial<Pick<MarketArticleListItem, 'market'>>)[];
}

/**
 * 허브의 `CollectionPage` + `ItemList`. 목록에는 **색인 대상 글만** 싣는다 — 허브 화면에는 표만 있는 글도 보이지만
 * noindex인 글을 구조화 데이터가 정식 항목으로 권하면 색인 지시와 어긋난다.
 */
export function buildMarketDailyHubJsonLd({
    name,
    description,
    items,
}: HubJsonLdInput): Record<string, unknown> {
    const url = `${SITE_URL}${MARKET_DAILY_PATH}`;
    const listed = items.filter(
        item => item.status === 'published' && item.indexable
    );
    return {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        '@id': `${url}#webpage`,
        name,
        description,
        url,
        inLanguage: ARTICLE_LANGUAGE,
        isPartOf: WEBSITE_REF,
        publisher: { '@id': ORGANIZATION_JSON_LD_ID },
        mainEntity: {
            '@type': 'ItemList',
            numberOfItems: listed.length,
            itemListElement: listed.map((item, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                name: item.title,
                url: articleUrl(item),
            })),
        },
    };
}
