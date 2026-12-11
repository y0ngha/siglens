import type { SignalType } from '@y0ngha/siglens-core';

/**
 * 카테고리 순서 = 허브·카탈로그·sitemap 정렬 순서. `howto`(실전 가이드)가 첫째다 —
 * 방문자의 질문("어떻게 보나")에 답하는 묶음이라 용어 사전보다 앞에 둔다.
 */
export const GUIDE_CATEGORIES = [
    'howto',
    'candlesticks',
    'chart-patterns',
    'indicators',
    'strategies',
    'macro',
] as const;

/** 가이드 항목의 분류. 허브·카탈로그·sitemap이 `GUIDE_CATEGORIES` 순서로 묶는다. */
export type GuideCategory = (typeof GUIDE_CATEGORIES)[number];

/**
 * 항목이 늘 있는 분류(레포 시드가 채운다). 허브가 고정 링크로 거는 곳(홈, llms.txt, IndexNow 정적 목록)은
 * 이 목록만 쓴다 — `macro`는 크론 해설이 감사를 통과해야 채워지므로 비어 있는 동안 그 분류 허브는 404다.
 */
export const GUIDE_SEED_CATEGORIES = GUIDE_CATEGORIES.filter(
    (category): category is Exclude<GuideCategory, 'macro'> =>
        category !== 'macro'
);
export type GuideSeedCategory = (typeof GUIDE_SEED_CATEGORIES)[number];

/** 차트를 읽는 법을 다루는 분류인가. `macro`(시장 용어 해설)는 차트 가이드의 한 갈래가 아니라서 이동 경로와 출구가 다르다. */
export function isChartGuideCategory(category: GuideCategory): boolean {
    return category !== 'macro';
}

/**
 * 시장 용어 해설 허브를 색인하는 최소 항목 수. 감사를 통과한 글이 이보다 적으면 얇은 목록 한 장이라 noindex이고
 * sitemap에도 싣지 않는다(항목 페이지는 통과한 글마다 따로 색인된다).
 */
export const GUIDE_MACRO_HUB_INDEX_MIN_ENTRIES = 3;

/** 분류 허브를 색인해도 되는가. `macro`만 항목 수 문턱이 있고 나머지는 항상 `true`다(항목이 없으면 허브가 404다). */
export function isGuideCategoryIndexable(
    category: GuideCategory,
    count: number
): boolean {
    return category !== 'macro' || count >= GUIDE_MACRO_HUB_INDEX_MIN_ENTRIES;
}

/** 항목의 출처. DB `guide_entries.origin`과 같은 값이다. */
export const GUIDE_ORIGINS = ['seed', 'generated'] as const;
export type GuideOrigin = (typeof GUIDE_ORIGINS)[number];

/** DB 문자열을 `GuideOrigin`으로 좁힌다. 모르는 값은 `null`. */
export function toGuideOrigin(value: unknown): GuideOrigin | null {
    return GUIDE_ORIGINS.find(origin => origin === value) ?? null;
}

/** DB 문자열 등 외부 값을 `GuideCategory`로 좁힌다. */
export function isGuideCategory(value: unknown): value is GuideCategory {
    return (
        typeof value === 'string' &&
        (GUIDE_CATEGORIES as readonly string[]).includes(value)
    );
}

/** 항목 하단 FAQ 한 쌍(JSON-LD FAQPage 입력). */
export interface GuideFaqItem {
    readonly q: string;
    readonly a: string;
}

/** 목록·검색·sitemap이 쓰는 가벼운 항목 모양(본문 제외). */
export interface GuideEntrySummary {
    readonly slug: string;
    readonly category: GuideCategory;
    readonly order: number;
    readonly title: string;
    readonly aliases: readonly string[];
    readonly summary: string;
    /** ISO 8601. */
    readonly updatedAt: string;
    /**
     * howto 글이 다루는 용어 항목 slug(비-howto). 역참조("이 항목으로 답하는 질문")와
     * 라이브 모듈의 패턴 탐지 대상이 여기서 나온다. 용어 항목은 빈 배열.
     */
    readonly about: readonly string[];
    /** 라이브 모듈이 섹터 신호 스캐너에서 고를 신호 타입. 없으면 빈 배열. */
    readonly signals: readonly SignalType[];
    /** 데모 차트를 빌려 올 항목 slug(`about` 중 하나). 없으면 자기 slug의 데모. */
    readonly demoFrom: string | null;
}

/** 상세 페이지가 쓰는 항목 전체(본문·SEO·FAQ 포함). */
export interface GuideEntry extends GuideEntrySummary {
    readonly seoTitle: string;
    readonly seoDescription: string;
    readonly demoCaption: string | null;
    readonly bodyMd: string;
    readonly faq: readonly GuideFaqItem[];
    readonly related: readonly string[];
    /** 요청 로케일 번역이 없어 ko 내용을 대신 보여 주는가. */
    readonly isFallback: boolean;
    /**
     * 색인해도 되는가. 시드 글은 항상 `true`이고, 생성 해설은 발행 때의 SEO 점검(`generation.seo.reasons`)에 걸린 이유가
     * 없을 때만 `true`다. `false`인 글은 공개 주소는 열려 있되 `noindex`이고 sitemap에 싣지 않는다.
     */
    readonly indexable: boolean;
    /** 항목의 출처. 생성 해설(`generated`)은 글쓴이가 운영자 개인이 아니라 사이트다. */
    readonly origin: GuideOrigin;
    /**
     * 공개된 시각(ISO 8601). 생성 해설은 읽기 감사를 통과한 시각(없으면 만든 시각)이고, 시드 글은 첫 발행 시각을 몰라 `null`이다
     * (`updatedAt`은 마지막 수정이라 발행 시각이 아니다).
     */
    readonly publishedAt: string | null;
}

/** `loadGuideCatalog`가 돌려주는 카탈로그. 카테고리 순서 → `order` 순으로 정렬돼 있다. */
export interface GuideCatalog {
    readonly entries: readonly GuideEntry[];
}
