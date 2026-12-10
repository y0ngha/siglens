import { MARKET_EXPECTATIONS_PATH } from '@/entities/market-expectations/lib/expectationsPath';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import {
    buildBreadcrumbJsonLd,
    buildWebPageJsonLd,
    ORGANIZATION_JSON_LD_ID,
    SITE_URL,
} from '@/shared/lib/seo';

/**
 * 시장 기대 페이지의 `WebPage`. 색인은 한국어 화면 하나뿐이라 주소와 언어를 기본 로케일로 고정한다. `dateModified`는
 * 화면 값의 기준 시각(가장 늦은 `asOf`)이다 — 요청 시각이 아니라 값이 마지막으로 바뀐 시각이어야 한다.
 *
 * FAQPage 마크업은 두지 않는다. 질문과 답은 화면에 보이는 글로만 있다(`FaqSection`에 `buildFaqJsonLd`를 잇지 않는다).
 */
export function buildMarketExpectationsJsonLd({
    name,
    description,
    dateModified,
}: {
    readonly name: string;
    readonly description: string;
    readonly dateModified: string;
}): Record<string, unknown> {
    return {
        ...buildWebPageJsonLd({
            url: `${SITE_URL}${MARKET_EXPECTATIONS_PATH}`,
            name,
            description,
            locale: DEFAULT_LOCALE,
        }),
        dateModified,
        publisher: { '@id': ORGANIZATION_JSON_LD_ID },
    };
}

/** 화면의 `Breadcrumb` 글자와 같은 이름을 쓴다(`buildBreadcrumbJsonLd` JSDoc). */
export function buildMarketExpectationsBreadcrumbJsonLd(
    title: string
): Record<string, unknown> {
    return buildBreadcrumbJsonLd(
        [{ name: title, url: MARKET_EXPECTATIONS_PATH }],
        DEFAULT_LOCALE
    );
}
