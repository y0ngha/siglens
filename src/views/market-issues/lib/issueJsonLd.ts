import { marketIssuePath } from '@/entities/market-issue/lib/issuePaths';
import {
    issueModifiedAt,
    issuePublishedAt,
} from '@/entities/market-issue/lib/issuePublishedAt';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import { SITE_NAME } from '@/shared/config/brand';
import { DEFAULT_LOCALE, LOCALE_HREFLANG } from '@/shared/i18n/locales';
import {
    buildArticlePublisherJsonLd,
    buildBreadcrumbJsonLd,
    ORGANIZATION_JSON_LD_ID,
    SITE_URL,
} from '@/shared/lib/seo';

/**
 * 이슈 페이지는 한국어 색인 전용이다(다른 로케일은 같은 한국어 본문을 noindex로 보여 줄 뿐이다). 그래서 주소와 언어는
 * 기본 로케일로 고정한다(`views/market-daily/lib/articleJsonLd.ts`와 같은 이유).
 */
const WEBSITE_REF = { '@type': 'WebSite', '@id': `${SITE_URL}#website` };

/** 글쓴이는 사람이 아니라 사이트다: 기사 묶음을 규칙으로 고르고 AI가 문장으로 정리한 글이다. */
const PUBLISHER_REF = {
    '@type': 'Organization',
    '@id': ORGANIZATION_JSON_LD_ID,
    name: SITE_NAME,
} as const;

type IssueJsonLdSource = Pick<
    MarketIssueRecord,
    'slug' | 'titleKo' | 'firstSeen' | 'lastSeen' | 'verification'
>;

/**
 * 이슈의 `Article`. `datePublished`는 페이지가 공개된 시각(브리프가 검증을 통과한 시각, `issuePublishedAt`)이고 `dateModified`는
 * 페이지가 마지막으로 바뀐 시각(`issueModifiedAt`: 마지막 기사, 브리프 검증, 해설 중 가장 늦은 것)이다. 첫 기사 시각(`first_seen`)은 페이지가 생기기 전이라 쓰지 않는다(통과 기록이 없는 옛 행만
 * 그 값으로 대신한다). 요청 시각을 쓰지 않는다: 이슈가 이어지는 동안 같은 주소가 갱신되고, 그 갱신이 마지막 기사 시각이다.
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
        datePublished: issuePublishedAt(issue),
        dateModified: issueModifiedAt(issue),
        isPartOf: WEBSITE_REF,
        // og:image와 같은 이슈별 공유 카드(`opengraph-image` 라우트)다. 사이트 공통 이미지가 아니다.
        image: `${url}/opengraph-image`,
        author: PUBLISHER_REF,
        publisher: buildArticlePublisherJsonLd(),
    };
}

/** 브레드크럼 한 마디(화면 이름과 사이트 경로). */
interface IssueCrumb {
    readonly name: string;
    readonly path: string;
}

/**
 * 화면의 `Breadcrumb`에 보이는 글자와 같은 이름을 쓴다(`buildBreadcrumbJsonLd` JSDoc): 그 이슈의 시장(미국 시장, 한국 시장) >
 * 그 시장의 주요 이슈 목록 > 이슈 제목. 앞 두 마디는 화면과 같은 값을 호출부가 넘긴다. 홈은 `buildBreadcrumbJsonLd`가 앞에 붙인다.
 */
export function buildMarketIssueBreadcrumbJsonLd(
    market: IssueCrumb,
    issues: IssueCrumb,
    issue: Pick<MarketIssueRecord, 'slug' | 'titleKo'>
): Record<string, unknown> {
    return buildBreadcrumbJsonLd(
        [
            { name: market.name, url: market.path },
            { name: issues.name, url: issues.path },
            { name: issue.titleKo, url: marketIssuePath(issue.slug) },
        ],
        DEFAULT_LOCALE
    );
}
