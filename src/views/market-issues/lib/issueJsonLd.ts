import { marketIssuePath } from '@/entities/market-issue/lib/issuePaths';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import { SITE_NAME } from '@/shared/config/brand';
import { DEFAULT_LOCALE, LOCALE_HREFLANG } from '@/shared/i18n/locales';
import {
    buildBreadcrumbJsonLd,
    ORGANIZATION_JSON_LD_ID,
    SITE_URL,
} from '@/shared/lib/seo';

/**
 * 이슈 페이지는 한국어 색인 전용이다(다른 로케일은 같은 한국어 본문을 noindex로 보여 줄 뿐이다). 그래서 주소와 언어는
 * 기본 로케일로 고정한다(`views/market-daily/lib/articleJsonLd.ts`와 같은 이유).
 */
const WEBSITE_REF = { '@type': 'WebSite', '@id': `${SITE_URL}#website` };
const ARTICLE_IMAGE_URL = `${SITE_URL}/og-image.png`;

/** 글쓴이는 사람이 아니라 사이트다: 기사 묶음을 규칙으로 고르고 AI가 문장으로 정리한 글이다. */
const PUBLISHER_REF = {
    '@type': 'Organization',
    '@id': ORGANIZATION_JSON_LD_ID,
    name: SITE_NAME,
} as const;

type IssueJsonLdSource = Pick<
    MarketIssueRecord,
    'slug' | 'titleKo' | 'firstSeen' | 'lastSeen'
>;

/**
 * 이슈의 `Article`. `datePublished`는 이슈가 처음 보도된 시각(`first_seen`)이고 `dateModified`는 마지막 기사 시각
 * (`last_seen`)이다. 요청 시각을 쓰지 않는다: 이슈가 이어지는 동안 같은 주소가 갱신되고, 그 갱신이 마지막 기사 시각이다.
 */
export function buildMarketIssueJsonLd(
    issue: IssueJsonLdSource,
    description: string
): Record<string, unknown> {
    const url = `${SITE_URL}${marketIssuePath(issue.slug)}`;
    return {
        '@context': 'https://schema.org',
        '@type': 'Article',
        '@id': `${url}#article`,
        headline: issue.titleKo,
        description,
        url,
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        inLanguage: LOCALE_HREFLANG[DEFAULT_LOCALE],
        datePublished: issue.firstSeen,
        dateModified: issue.lastSeen,
        isPartOf: WEBSITE_REF,
        image: ARTICLE_IMAGE_URL,
        author: PUBLISHER_REF,
        publisher: { '@id': ORGANIZATION_JSON_LD_ID },
    };
}

/** 화면의 `Breadcrumb`에 보이는 글자와 같은 이름을 쓴다(`buildBreadcrumbJsonLd` JSDoc). */
export function buildMarketIssueBreadcrumbJsonLd(
    marketName: string,
    issue: Pick<MarketIssueRecord, 'slug' | 'titleKo'>
): Record<string, unknown> {
    return buildBreadcrumbJsonLd(
        [
            { name: marketName, url: '/market' },
            { name: issue.titleKo, url: marketIssuePath(issue.slug) },
        ],
        DEFAULT_LOCALE
    );
}
