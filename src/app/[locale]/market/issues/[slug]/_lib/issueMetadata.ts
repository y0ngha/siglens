import type { Metadata } from 'next';
import { marketIssuePath } from '@/entities/market-issue/lib/issuePaths';
import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locales';
import { brandTitle } from '@/shared/lib/brandName';
import {
    localeAlternates,
    localeCanonical,
    localePageRobots,
    localePageSocial,
    routeOgImageUrl,
} from '@/shared/lib/seoAlternates';

interface IssueMetadataInput {
    readonly locale: Locale;
    readonly slug: string;
    /** 브랜드 없는 제목. 날짜가 들어 있어 `<title>`에는 접미사를 붙이지 않는다. */
    readonly title: string;
    readonly description: string;
    /** 색인 대상인가(`isIssueIndexable`). 한국어 화면에서만 의미가 있다. */
    readonly index: boolean;
    /** 이슈 본문이 있으면 `true` — 이슈마다 자기 `opengraph-image`가 있다. 읽지 못한 안내 메타는 공용 이미지를 쓴다. */
    readonly ownImage?: boolean;
    /**
     * `article:published_time`(브리프가 검증을 통과한 시각)과 `article:modified_time`(마지막 기사 시각). JSON-LD
     * (`buildMarketIssueJsonLd`)의 `datePublished`·`dateModified`와 같은 값이다. 이슈를 읽지 못한 안내 메타는 넘기지 않는다.
     */
    readonly articleTimes?: {
        readonly publishedTime: string;
        readonly modifiedTime: string;
    };
}

/**
 * `/market/issues/[slug]`의 메타데이터. 모든 필드를 명시한다(`src/app/CLAUDE.md#AP-3`).
 *
 * - canonical은 언제나 한국어 주소다. 다른 로케일 주소는 같은 한국어 본문을 보여 줄 뿐이라 noindex이고 색인 신호는
 *   한국어 주소로 모은다. hreflang은 싣지 않는다(번역본이 아니다).
 * - `index`는 공개 이슈이면서 매체 3곳과 기사 5건을 채울 때만 참이다. 로케일 게이트(`['ko']`)가 한 번 더 막는다.
 * - `<title>`은 절대 제목이다: 날짜가 든 제목에 레이아웃 접미사까지 붙으면 검색 결과 폭을 넘는다.
 * - RSS 항목은 두지 않는다(피드 알림은 이슈마다 울리는 소음이 된다).
 */
export function buildIssueMetadata({
    locale,
    slug,
    title,
    description,
    index,
    ownImage = false,
    articleTimes,
}: IssueMetadataInput): Metadata {
    const path = marketIssuePath(slug);
    return {
        title: { absolute: title },
        description,
        alternates: localeAlternates(locale, path, {
            canonical: localeCanonical(DEFAULT_LOCALE, path),
            available: [DEFAULT_LOCALE],
        }),
        robots: localePageRobots(locale, { index, follow: true }, [
            DEFAULT_LOCALE,
        ]),
        ...localePageSocial(DEFAULT_LOCALE, path, {
            title: brandTitle(title, DEFAULT_LOCALE),
            description,
            type: 'article',
            ...(ownImage ? { image: routeOgImageUrl(path) } : {}),
            articleTimes,
        }),
    };
}
