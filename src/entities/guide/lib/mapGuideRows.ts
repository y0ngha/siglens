import { isSignalType } from '@/shared/config/signalTypes';
import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locales';
import { isPlainRecord } from '@/shared/lib/isPlainRecord';
import {
    GUIDE_CATEGORIES,
    isGuideCategory,
    toGuideOrigin,
    type GuideCatalog,
    type GuideEntry,
    type GuideFaqItem,
} from '../types';

/** `guide_entries` ⨝ `guide_entry_contents` 한 행(조인 결과). */
export interface GuideRow {
    readonly slug: string;
    readonly category: string;
    readonly sortOrder: number;
    readonly related: readonly string[];
    readonly about: readonly string[];
    readonly signals: readonly string[];
    readonly demoFrom: string | null;
    readonly origin: string;
    readonly locale: string;
    readonly title: string;
    readonly aliases: readonly string[];
    readonly summary: string;
    readonly seoTitle: string;
    readonly seoDescription: string;
    readonly demoCaption: string | null;
    readonly bodyMd: string;
    /** jsonb라 모양을 믿지 않는다. */
    readonly faq: unknown;
    /** `generated` 행의 검증 기록(jsonb라 모양을 믿지 않는다). 시드 행은 null. */
    readonly generation: unknown;
    /** `generated` 행을 만든 시각. 시드 행은 null. */
    readonly generatedAt: Date | null;
    /** 읽기 감사를 통과한 시각. 시드 행은 null. */
    readonly auditPassedAt: Date | null;
    readonly entryUpdatedAt: Date;
    readonly contentUpdatedAt: Date;
}

/** jsonb faq를 `{q, a}` 문자열 쌍만 남겨 좁힌다. 모양이 틀린 항목은 버린다. */
function toFaq(value: unknown): GuideFaqItem[] {
    if (!Array.isArray(value)) return [];
    return value.flatMap((item): GuideFaqItem[] => {
        if (item === null || typeof item !== 'object') return [];
        const q: unknown = 'q' in item ? item.q : undefined;
        const a: unknown = 'a' in item ? item.a : undefined;
        return typeof q === 'string' && typeof a === 'string' ? [{ q, a }] : [];
    });
}

/**
 * 색인해도 되는 항목인가: 시드 글은 항상, 생성 해설은 `generation.seo.reasons`가 비었거나 점검 기록이 없을 때(점검 전의 옛
 * 행). 이유 목록이 있으면 하나라도 noindex다.
 */
export function isGuideRowIndexable(
    origin: string,
    generation: unknown
): boolean {
    if (origin === 'seed') return true;
    if (!isPlainRecord(generation) || !isPlainRecord(generation.seo))
        return true;
    const { reasons } = generation.seo;
    return !Array.isArray(reasons) || reasons.length === 0;
}

/** 요청 로케일 > ko > (무시). 조회가 두 로케일만 가져오지만 입력을 믿지 않는다. */
function localePriority(row: GuideRow, locale: Locale): number {
    if (row.locale === locale) return 2;
    return row.locale === DEFAULT_LOCALE ? 1 : 0;
}

/**
 * 요청 로케일 행 + ko 행을 받아 카탈로그로 만든다. slug마다 요청 로케일 행이 있으면 그것을,
 * 없으면 ko 행을 쓰고 `isFallback`을 세운다. 둘 다 없는 slug와 알 수 없는 카테고리 행은 버린다.
 * 카테고리 순서 → `order` → slug로 정렬한다.
 */
export function mapGuideRows(
    rows: readonly GuideRow[],
    locale: Locale
): GuideCatalog {
    const candidates = rows.flatMap(row => {
        const origin = toGuideOrigin(row.origin);
        return isGuideCategory(row.category) &&
            origin !== null &&
            localePriority(row, locale) > 0
            ? [{ row, category: row.category }]
            : [];
    });
    // reduce 안의 지역 Map 누적 — 복사하며 쌓으면 O(N²)라 CONVENTIONS의 지역 누적 예외를 쓴다.
    const chosen = candidates.reduce((bySlug, candidate) => {
        const current = bySlug.get(candidate.row.slug);
        if (
            current === undefined ||
            localePriority(candidate.row, locale) >
                localePriority(current.row, locale)
        ) {
            bySlug.set(candidate.row.slug, candidate);
        }
        return bySlug;
    }, new Map<string, (typeof candidates)[number]>());

    const entries = [...chosen.values()]
        .map(({ row, category }): GuideEntry => {
            const origin = toGuideOrigin(row.origin) ?? 'seed';
            const published = row.auditPassedAt ?? row.generatedAt;
            const updatedAt =
                row.contentUpdatedAt > row.entryUpdatedAt
                    ? row.contentUpdatedAt
                    : row.entryUpdatedAt;
            return {
                slug: row.slug,
                category,
                order: row.sortOrder,
                title: row.title,
                aliases: row.aliases,
                summary: row.summary,
                updatedAt: updatedAt.toISOString(),
                seoTitle: row.seoTitle,
                seoDescription: row.seoDescription,
                demoCaption: row.demoCaption,
                bodyMd: row.bodyMd,
                faq: toFaq(row.faq),
                related: row.related,
                about: row.about,
                signals: row.signals.filter(isSignalType),
                demoFrom: row.demoFrom,
                isFallback: row.locale !== locale,
                indexable: isGuideRowIndexable(row.origin, row.generation),
                origin,
                publishedAt:
                    origin === 'generated' && published !== null
                        ? published.toISOString()
                        : null,
            };
        })
        .toSorted(
            (a, b) =>
                GUIDE_CATEGORIES.indexOf(a.category) -
                    GUIDE_CATEGORIES.indexOf(b.category) ||
                a.order - b.order ||
                a.slug.localeCompare(b.slug)
        );

    return { entries };
}
