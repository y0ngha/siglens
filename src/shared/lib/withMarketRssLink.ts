import type { Metadata } from 'next';
import { marketRssAlternateTypes } from '@/shared/config/rssFeed';
import type { Locale } from '@/shared/i18n/locales';

/**
 * 메타데이터에 시장 RSS 피드(`/rss/market.xml`) 발견 링크(`<link rel="alternate" type="application/rss+xml">`)를 얹는다.
 *
 * 공유 메타데이터 빌더(`buildDailyMetadata`, `buildIssueMetadata`, `buildExpectationsMetadata`)는 그대로 두고 라우트가 결과를
 * 감싼다. 페이지가 `alternates`를 선언하면 레이아웃 값이 교체되므로(`src/app/CLAUDE.md#AP-3`) canonical·languages는 빌더가 정한
 * 그대로 두고 `types`만 더한다.
 *
 * 색인 대상 한국어 화면에만 건다: noindex 화면은 구독할 만한 콘텐츠가 없고, 다른 로케일 화면이 한국어 피드를 광고하지 않는다.
 * `seoAlternates`에 두지 않는다 — 그 모듈이 `rssFeed`를 import하면 `seo`와 순환해 로드 순서에 따라 TDZ 오류가 난다.
 */
export function withMarketRssLink(
    metadata: Metadata,
    locale: Locale,
    index: boolean
): Metadata {
    const types = index ? marketRssAlternateTypes(locale) : undefined;
    if (types === undefined) return metadata;
    return {
        ...metadata,
        alternates: {
            ...metadata.alternates,
            types: { ...metadata.alternates?.types, ...types },
        },
    };
}
