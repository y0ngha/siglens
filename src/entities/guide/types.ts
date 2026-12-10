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

/**
 * 항목이 늘 있는 분류(레포 시드가 채운다). 허브가 고정 링크로 거는 곳(홈, llms.txt, IndexNow 정적 목록)은
 * 이 목록만 쓴다 — `macro`는 크론 해설이 감사를 통과해야 채워지므로 비어 있는 동안 그 분류 허브는 404다.
 */
export const GUIDE_SEED_CATEGORIES = [
    'howto',
    'candlesticks',
    'chart-patterns',
    'indicators',
    'strategies',
] as const satisfies readonly (typeof GUIDE_CATEGORIES)[number][];
export type GuideSeedCategory = (typeof GUIDE_SEED_CATEGORIES)[number];

/** 항목의 출처. DB `guide_entries.origin`과 같은 값이다. */
export const GUIDE_ORIGINS = ['seed', 'generated'] as const;
export type GuideOrigin = (typeof GUIDE_ORIGINS)[number];

/** DB 문자열을 `GuideOrigin`으로 좁힌다. 모르는 값은 `null`. */
export function toGuideOrigin(value: unknown): GuideOrigin | null {
    return GUIDE_ORIGINS.find(origin => origin === value) ?? null;
}

/** 가이드 항목의 분류. 허브·카탈로그·sitemap이 `GUIDE_CATEGORIES` 순서로 묶는다. */
export type GuideCategory = (typeof GUIDE_CATEGORIES)[number];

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
}

/** `loadGuideCatalog`가 돌려주는 카탈로그. 카테고리 순서 → `order` 순으로 정렬돼 있다. */
export interface GuideCatalog {
    readonly entries: readonly GuideEntry[];
}
