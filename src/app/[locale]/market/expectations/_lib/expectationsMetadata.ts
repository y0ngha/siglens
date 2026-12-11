import type { Metadata } from 'next';
import { MARKET_EXPECTATIONS_PATH } from '@/entities/market-expectations/lib/expectationsPath';
import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locales';
import { brandTitle } from '@/shared/lib/brandName';
import {
    localeAlternates,
    localeCanonical,
    localePageRobots,
    localePageSocial,
    routeOgImageUrl,
} from '@/shared/lib/seoAlternates';

interface ExpectationsMetadataInput {
    readonly locale: Locale;
    /** 브랜드 없는 제목. 날짜와 수치가 들어 있어 `<title>`에는 접미사를 붙이지 않는다. */
    readonly title: string;
    readonly description: string;
    /** 색인 대상인가(`ExpectationsDisplay.indexable`). 한국어 화면에서만 의미가 있다. */
    readonly index: boolean;
}

/**
 * `/market/expectations`의 메타데이터. 모든 필드를 명시한다(`src/app/CLAUDE.md#AP-3`).
 *
 * - canonical은 언제나 한국어 주소다. 다른 로케일 주소는 같은 한국어 본문을 보여 줄 뿐이라 noindex이고 색인 신호는
 *   한국어 주소로 모은다. hreflang은 싣지 않는다(번역본이 아니다).
 * - `index`는 값이 신선하고(금리 구역 26시간 이내) 구역이 3개 이상일 때만 참이다. 로케일 게이트(`['ko']`)가 한 번 더 막는다.
 * - `<title>`은 절대 제목이다: 날짜와 확률이 든 제목에 레이아웃 접미사까지 붙으면 검색 결과 폭을 넘는다.
 */
export function buildExpectationsMetadata({
    locale,
    title,
    description,
    index,
}: ExpectationsMetadataInput): Metadata {
    return {
        title: { absolute: title },
        description,
        alternates: localeAlternates(locale, MARKET_EXPECTATIONS_PATH, {
            canonical: localeCanonical(
                DEFAULT_LOCALE,
                MARKET_EXPECTATIONS_PATH
            ),
            available: [DEFAULT_LOCALE],
        }),
        robots: localePageRobots(locale, { index, follow: true }, [
            DEFAULT_LOCALE,
        ]),
        ...localePageSocial(DEFAULT_LOCALE, MARKET_EXPECTATIONS_PATH, {
            title: brandTitle(title, DEFAULT_LOCALE),
            description,
            type: 'website',
            image: routeOgImageUrl(MARKET_EXPECTATIONS_PATH),
        }),
    };
}
