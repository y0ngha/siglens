import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { loadGuideCatalog } from '@/entities/guide/api';
import {
    isChartGuideCategory,
    isGuideCategoryIndexable,
} from '@/entities/guide/types';
import { resolveLocale } from '@/shared/i18n/locales';
import { enterLocale } from '@/shared/lib/enterLocale';
import { guideCategoryPath } from '@/shared/lib/guidePaths';
import { buildHubMetadata, routeOgImageUrl } from '@/shared/lib/seoAlternates';
import { JsonLd } from '@/shared/ui/JsonLd';
import { GuideCategoryPage } from '@/views/guide/GuideCategoryPage';
import {
    countGuideHubEntries,
    loadGuideCategoryCopy,
    loadGuideHubSeoCopy,
} from '@/views/guide/lib/guideCopy';
import {
    buildGuideBreadcrumbJsonLd,
    buildGuideCollectionJsonLd,
} from '@/views/guide/lib/guideJsonLd';
import {
    entriesInCategory,
    renderGuideUnavailable,
    requireCategory,
} from '../_lib/guideRoute';

// `/guide`와 같은 근거(src/app/CLAUDE.md#AP-1: 리터럴).
export const revalidate = 86400;

// 빈 배열 = on-demand ISR. 이게 없으면 동적 세그먼트가 매 요청 렌더(ƒ)로 남는다(src/app/CLAUDE.md#AP-1).
export async function generateStaticParams() {
    return [];
}

interface GuideCategoryRouteProps {
    readonly params: Promise<{ locale: string; category: string }>;
}

/** 분류 페이지 메타데이터 — 모르는 분류·항목 없는 분류는 404, 카탈로그 실패는 noindex. */
export async function generateMetadata({
    params,
}: GuideCategoryRouteProps): Promise<Metadata> {
    const { locale: rawLocale, category: categorySegment } = await params;
    const locale = resolveLocale(rawLocale);
    const category = requireCategory(categorySegment);
    const catalog = await loadGuideCatalog(locale);
    const inCategory =
        catalog === null ? [] : entriesInCategory(catalog.entries, category);
    const count = inCategory.length;
    // 허브를 색인할지는 SEO 점검에 걸려 noindex인 글을 빼고 센다(sitemap 빌더와 같은 기준).
    const indexableCount = inCategory.filter(entry => entry.indexable).length;
    // 항목이 없는 분류(시드 전의 howto 등)는 빈 목록 페이지를 색인시키지 않는다. 카탈로그를 못 읽은 경우(null)는 안내가 맡는다.
    if (catalog !== null && count === 0) notFound();
    const [copy, seo] = await Promise.all([
        loadGuideCategoryCopy(locale),
        loadGuideHubSeoCopy(
            locale,
            countGuideHubEntries(catalog?.entries ?? [])
        ),
    ]);
    return buildHubMetadata({
        params,
        locale,
        path: guideCategoryPath(category),
        title: copy.seoTitle[category],
        description: seo.categoryDescription(category, count),
        keywords: [copy.label[category], ...seo.hubSeoKeywords.slice(0, 1)],
        // 시장 용어 해설 허브만 자기 공유 카드가 있다(`opengraph-image`). 다른 분류는 공용 이미지다.
        image:
            category === 'macro'
                ? routeOgImageUrl(guideCategoryPath(category))
                : undefined,
        // 카탈로그를 못 읽었거나 시장 용어 해설 글이 문턱(3편)보다 적으면 noindex다.
        degraded:
            catalog === null ||
            !isGuideCategoryIndexable(category, indexableCount),
    });
}

/**
 * 분류 페이지 — 그 분류의 항목 목록과 CollectionPage·BreadcrumbList 구조화데이터. CollectionPage는 색인 대상 허브에만 낸다
 * (noindex인 허브에 구조화데이터를 내지 않는다: 메타데이터 robots와 같은 술어).
 */
export default async function GuideCategoryRoute({
    params,
}: GuideCategoryRouteProps) {
    const { locale: rawLocale, category: categorySegment } = await params;
    const locale = enterLocale(rawLocale);
    const category = requireCategory(categorySegment);
    const catalog = await loadGuideCatalog(locale);
    if (catalog === null) return renderGuideUnavailable(locale);

    const inCategory = entriesInCategory(catalog.entries, category);
    // 항목이 없는 분류는 404다 — 빈 목록이 soft 404로 색인되지 않게 한다.
    if (inCategory.length === 0) notFound();
    const [copy, seo] = await Promise.all([
        loadGuideCategoryCopy(locale),
        loadGuideHubSeoCopy(locale, countGuideHubEntries(catalog.entries)),
    ]);
    const path = guideCategoryPath(category);
    return (
        <>
            {isGuideCategoryIndexable(
                category,
                inCategory.filter(entry => entry.indexable).length
            ) && (
                <JsonLd
                    data={buildGuideCollectionJsonLd({
                        locale,
                        path,
                        name: copy.label[category],
                        description: seo.categoryDescription(
                            category,
                            inCategory.length
                        ),
                        entries: inCategory,
                    })}
                />
            )}
            <JsonLd
                data={buildGuideBreadcrumbJsonLd({
                    locale,
                    hubTitle: seo.hubTitle,
                    omitHub: !isChartGuideCategory(category),
                    category: { id: category, label: copy.label[category] },
                })}
            />
            <GuideCategoryPage
                locale={locale}
                category={category}
                entries={catalog.entries}
            />
        </>
    );
}
