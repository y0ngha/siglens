import type { Metadata } from 'next';
import type { MarketArticleRecordOf } from '@/entities/market-article/model';
import { rssAlternateTypes } from '@/shared/config/rssFeed';
import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locales';
import { brandTitle } from '@/shared/lib/brandName';
import { formatKoreanDate } from '@/shared/lib/legal';
import {
    localeAlternates,
    localeCanonical,
    localePageRobots,
    localePageSocial,
    routeOgImageUrl,
} from '@/shared/lib/seoAlternates';
import { buildArticleDescription } from '@/views/market-daily/lib/articleDescription';

interface DailyMetadataInput {
    readonly locale: Locale;
    /** 로케일 접두사 없는 경로(`/market/daily`, `/market/daily/us/2026-12-09`). */
    readonly path: string;
    /** 브랜드 없는 제목. 날짜와 수치가 들어 있어 `<title>`에는 접미사를 붙이지 않는다(아래). */
    readonly title: string;
    readonly description: string;
    /** 색인 대상인가. 한국어 화면에서만 의미가 있다 — 다른 로케일은 항상 noindex다. */
    readonly index: boolean;
    readonly type: 'website' | 'article';
    /**
     * 짧은 고정 제목(허브)은 `false`로 두어 레이아웃의 ` | 시그렌즈` 접미사를 받는다. 날짜와 수치가 든 글 제목은
     * 기본값(`true`)대로 접미사 없는 절대 제목이다.
     */
    readonly absoluteTitle?: boolean;
    /** 허브만: RSS 발견 링크. 색인 대상일 때만 붙는다. */
    readonly withRssLink?: boolean;
    /**
     * 이 경로에 자기 `opengraph-image` 라우트가 있으면 `true`. 공용 `/og-image.png`를 고정으로 박으면 라우트가 만든 카드가
     * 가려진다. 라우트가 없는 허브·월별·안내 화면은 공용 이미지를 쓴다.
     */
    readonly ownImage?: boolean;
    /**
     * 글만: `article:published_time`·`article:modified_time`. JSON-LD(`buildMarketArticleJsonLd`)의 `datePublished`·
     * `dateModified`와 같은 값(`publishedAt`·`updatedAt`)을 넘긴다. `type`이 `article`일 때만 실린다.
     */
    readonly articleTimes?: {
        readonly publishedAt: string | null;
        readonly updatedAt: string;
    };
}

/**
 * `/market/daily*`의 메타데이터. 허브·글·읽기 실패 안내가 한 함수를 쓴다 — 필드를 하나라도 빼면 Next가 루트 값을 상속해
 * 서로 다른 주소가 같은 메타를 갖는다(`src/app/CLAUDE.md#AP-3`).
 *
 * - **canonical은 언제나 한국어 주소다.** 영어·일본어·중국어 주소는 같은 한국어 본문을 `lang="ko"`로 보여 줄 뿐이라
 *   noindex이고, 색인 신호는 한국어 주소로 모은다(가이드의 번역 없는 항목과 같다). 한국어 noindex 글(표만 있는 글)은 자기 주소가 canonical이다.
 * - **hreflang은 싣지 않는다.** 다른 로케일이 번역본이 아니므로 대체 언어로 광고하면 thin content로 색인된다
 *   (`buildLanguageAlternates` 주석, 2026-07 노출 붕괴).
 * - **robots**: `index`는 호출부가 정한 색인 대상 여부이고, 로케일 게이트(`['ko']`)가 한 번 더 다른 로케일을 막는다.
 * - **글의 `<title>`은 절대 제목이다**(허브는 `absoluteTitle: false`로 접미사를 받는다). 날짜와 지수 등락이 든 제목에 레이아웃의 ` | 시그렌즈` 접미사까지 붙으면 검색 결과 폭 예산을 넘는다.
 *   소셜 카드 제목에는 브랜드를 붙인다. 소셜 카드의 로케일도 기본 로케일이다(본문이 한국어다).
 */
export function buildDailyMetadata({
    locale,
    path,
    title,
    description,
    index,
    type,
    withRssLink = false,
    ownImage = false,
    absoluteTitle = true,
    articleTimes,
}: DailyMetadataInput): Metadata {
    // RSS는 한국어 피드다 — 다른 로케일 화면이 한국어 피드를 구독 대상으로 광고하지 않는다(`rssAlternateTypes`).
    const rssTypes =
        index && withRssLink ? rssAlternateTypes(locale) : undefined;
    return {
        title: absoluteTitle ? { absolute: title } : title,
        description,
        alternates: localeAlternates(locale, path, {
            canonical: localeCanonical(DEFAULT_LOCALE, path),
            available: [DEFAULT_LOCALE],
            types: rssTypes,
        }),
        robots: localePageRobots(locale, { index, follow: true }, [
            DEFAULT_LOCALE,
        ]),
        ...localePageSocial(DEFAULT_LOCALE, path, {
            title: brandTitle(title, DEFAULT_LOCALE),
            description,
            type,
            ...(ownImage ? { image: routeOgImageUrl(path) } : {}),
            articleTimes:
                articleTimes === undefined
                    ? undefined
                    : {
                          ...(articleTimes.publishedAt === null
                              ? {}
                              : { publishedTime: articleTimes.publishedAt }),
                          modifiedTime: articleTimes.updatedAt,
                      },
        }),
    };
}

/**
 * 글의 메타 설명과 JSON-LD 설명이 **같은 문장**이도록 한 곳에서 만든다. 서술 요약이 있으면 그 문장들이고, 없거나 너무
 * 짧으면(표만 있는 글) `dataOnlyDescription`이 돌려주는 날짜가 든 고정 문구다. 번역 키는 호출부에서 리터럴로 부른다
 * (`i18n:extract`가 변수로 건넨 번역자의 키를 못 보고 카탈로그에서 지운다, `I18N.md#I18-18`).
 */
export function articleSeoDescription(
    article: Pick<MarketArticleRecordOf<unknown>, 'summary' | 'sessionDate'>,
    dataOnlyDescription: (date: string) => string
): string {
    return buildArticleDescription(
        article.summary,
        dataOnlyDescription(
            formatKoreanDate(new Date(article.sessionDate), DEFAULT_LOCALE)
        )
    );
}
