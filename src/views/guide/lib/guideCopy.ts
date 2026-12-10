/** 가이드 화면·메타데이터가 읽는 분류별·허브 문구를 한 번에 불러온다(번역 키는 모두 정적 리터럴). */
import { getTranslations } from 'next-intl/server';
import type { GuideCategory } from '@/entities/guide/types';
import type { Locale } from '@/shared/i18n/locales';

/**
 * 실전 가이드 수를 문구에 적기 시작하는 최소 편수. 이보다 적은 수("3가지")를 적으면 얇은 페이지로 읽혀
 * 검색 스니펫에서 손해라, 그 아래에서는 수를 뺀 문구를 쓰고 이 편수부터 수가 들어간 문구로 바꾼다.
 */
export const HOWTO_COUNT_DISPLAY_MIN = 20;

/** 분류마다 달라지는 문구 한 벌. 모든 분류 키가 항상 채워져 있다. */
export interface GuideCategoryCopy {
    /** 칩·브레드크럼·제목에 쓰는 표시명. */
    readonly label: Readonly<Record<GuideCategory, string>>;
    /** 분류 허브 상단의 한 단락. */
    readonly intro: Readonly<Record<GuideCategory, string>>;
    /** 분류 허브 `<title>`(브랜드 접미사 제외). */
    readonly seoTitle: Readonly<Record<GuideCategory, string>>;
}

/**
 * 분류별 문구를 불러온다.
 *
 * `t('리터럴')`을 키마다 직접 적는 이유: 번역자를 다른 파일의 헬퍼에 넘겨 거기서 키를 부르거나
 * `t(`category.${c}`)` 같은 동적 조회를 쓰면 i18n 추출기가 사용 중인 키로 세지 못해 `--write` 한 번에
 * 카탈로그에서 지워진다. 번역자를 이 함수 안에서 선언해 모든 소비자가 같은 정적 키를 읽게 한다.
 */
export async function loadGuideCategoryCopy(
    locale: Locale
): Promise<GuideCategoryCopy> {
    const t = await getTranslations({ locale, namespace: 'views.guide' });
    return {
        label: {
            howto: t('categoryHowto'),
            candlesticks: t('categoryCandlesticks'),
            'chart-patterns': t('categoryChartPatterns'),
            indicators: t('categoryIndicators'),
            strategies: t('categoryStrategies'),
            macro: t('categoryMacro'),
        },
        intro: {
            howto: t('categoryIntroHowto'),
            candlesticks: t('categoryIntroCandlesticks'),
            'chart-patterns': t('categoryIntroChartPatterns'),
            indicators: t('categoryIntroIndicators'),
            strategies: t('categoryIntroStrategies'),
            macro: t('categoryIntroMacro'),
        },
        seoTitle: {
            howto: t('categorySeoTitleHowto'),
            candlesticks: t('categorySeoTitleCandlesticks'),
            'chart-patterns': t('categorySeoTitleChartPatterns'),
            indicators: t('categorySeoTitleIndicators'),
            strategies: t('categorySeoTitleStrategies'),
            macro: t('categorySeoTitleMacro'),
        },
    };
}

/** 허브·분류 허브의 `generateMetadata`가 읽는 SEO 문구. 분류 문구는 위 함수가 맡는다. */
export interface GuideHubSeoCopy {
    readonly hubTitle: string;
    readonly hubSeoTitle: string;
    readonly hubSeoDescription: string;
    readonly hubSeoKeywords: readonly string[];
    /**
     * 분류 허브 설명 — 분류마다 문장이 다르다(같은 틀에 이름만 바꾸면 4개가 사실상 중복 description이다).
     * `{count}`만 ICU로 채운다.
     */
    readonly categoryDescription: (
        category: GuideCategory,
        count: number
    ) => string;
}

/** 허브 문구에 들어가는 항목 수. 용어(howto가 아닌 항목)와 실전 가이드(howto)를 따로 센다. */
export interface GuideHubCounts {
    readonly terms: number;
    readonly howto: number;
}

/** 카탈로그를 용어 항목과 실전 가이드(howto)로 나눠 센다. */
export function countGuideHubEntries(
    entries: readonly { readonly category: GuideCategory }[]
): GuideHubCounts {
    const howto = entries.filter(entry => entry.category === 'howto').length;
    return { terms: entries.length - howto, howto };
}

type HubSeoDescriptionKey =
    | 'hubSeoDescriptionWithHowto'
    | 'hubSeoDescriptionWithHowtoNoCount'
    | 'hubSeoDescription';

/** `views.guide` 네임스페이스 번역자 중 `hubSeoDescription`이 부르는 모양만. */
export type HubSeoDescriptionTranslator = (
    key: HubSeoDescriptionKey,
    values: Readonly<Record<string, string | number>>
) => string;

/**
 * 허브 SEO 설명 — 실전 가이드 편수(`counts.howto`)에 따라 세 문구 중 하나다. 실전 가이드가 아직 없으면(시드 전)
 * "0편"을 적지 않는 문구로 돌아가고, `HOWTO_COUNT_DISPLAY_MIN` 미만이면 편수를 뺀 문구를 쓴다.
 *
 * 번역자를 인자로 받지만 키는 여전히 이 파일의 `t('리터럴')`이다 — i18n 추출기는 파일 단위로 `t…('키')` 호출을
 * 세므로, 매개변수 이름이 `t`로 시작하고 같은 파일에 있는 한 `--write`가 키를 지우지 않는다.
 */
export function hubSeoDescription(
    t: HubSeoDescriptionTranslator,
    counts: GuideHubCounts
): string {
    if (counts.howto >= HOWTO_COUNT_DISPLAY_MIN)
        return t('hubSeoDescriptionWithHowto', {
            terms: counts.terms,
            howto: counts.howto,
        });
    if (counts.howto > 0)
        return t('hubSeoDescriptionWithHowtoNoCount', {
            terms: counts.terms,
        });
    return t('hubSeoDescription', { terms: counts.terms });
}

/** 허브·분류 허브의 SEO 문구. 허브 설명은 `hubSeoDescription`이 고른다. */
export async function loadGuideHubSeoCopy(
    locale: Locale,
    counts: GuideHubCounts
): Promise<GuideHubSeoCopy> {
    const t = await getTranslations({ locale, namespace: 'views.guide' });
    return {
        hubTitle: t('hubTitle'),
        hubSeoTitle: t('hubSeoTitle'),
        hubSeoDescription: hubSeoDescription(t, counts),
        hubSeoKeywords: t('hubSeoKeywords')
            .split(',')
            .map(keyword => keyword.trim())
            .filter(keyword => keyword !== ''),
        // 정적 리터럴 키 — 동적 조회는 i18n 추출기가 못 센다(위 `loadGuideCategoryCopy` 참고).
        categoryDescription: (category, count) => {
            switch (category) {
                case 'howto':
                    return count >= HOWTO_COUNT_DISPLAY_MIN
                        ? t('categorySeoDescriptionHowto', { count })
                        : t('categorySeoDescriptionHowtoNoCount');
                case 'candlesticks':
                    return t('categorySeoDescriptionCandlesticks', { count });
                case 'chart-patterns':
                    return t('categorySeoDescriptionChartPatterns', { count });
                case 'indicators':
                    return t('categorySeoDescriptionIndicators', { count });
                case 'strategies':
                    return t('categorySeoDescriptionStrategies', { count });
                case 'macro':
                    return t('categorySeoDescriptionMacro', { count });
                default: {
                    // 분류가 추가되면 여기서 컴파일 에러가 난다 — 문구 키를 함께 추가해야 한다.
                    const exhaustive: never = category;
                    throw new Error(
                        `Unhandled guide category: ${String(exhaustive)}`
                    );
                }
            }
        },
    };
}
