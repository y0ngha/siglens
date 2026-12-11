import { loadGuideCatalog } from '@/entities/guide/api';
import { guideSlugsForIndicators } from '@/entities/market-article/lib/relatedGuideSlugs';
import type { CalendarRow } from '@/entities/market-article/model';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';

/** 글 끝에 이어 줄 용어 해설 한 편. */
export interface ArticleRelatedGuide {
    readonly slug: string;
    readonly title: string;
}

/**
 * 글에 나온 지표(발표된 지표, 다음 일정·오늘 일정의 지표)와 이름이 맞는 거시 용어 해설을 가이드 카탈로그에서 찾는다.
 * 카탈로그에 있는(= 감사를 통과해 공개된) 항목만 돌려주므로 404로 가는 링크를 만들지 않는다.
 *
 * 카탈로그는 데이터 캐시(24시간)를 거치는 읽기라 글 페이지의 ISR 렌더를 동적으로 바꾸지 않는다. 이 링크는 선택적 보강이라
 * 읽지 못하면(`null`) 빈 배열로 두고 렌더의 재생성 주기도 낮추지 않는다(`src/app/CLAUDE.md#AP-1`).
 * 맞는 지표가 없으면 카탈로그를 읽지 않는다.
 */
export async function resolveRelatedGuides(
    rows: readonly CalendarRow[]
): Promise<ArticleRelatedGuide[]> {
    const slugs = guideSlugsForIndicators(
        rows.flatMap(row => [row.event, row.nameKo])
    );
    if (slugs.length === 0) return [];
    const catalog = await loadGuideCatalog(DEFAULT_LOCALE);
    if (catalog === null) return [];
    return slugs.flatMap(slug => {
        const entry = catalog.entries.find(
            candidate =>
                candidate.slug === slug && candidate.category === 'macro'
        );
        return entry === undefined ? [] : [{ slug, title: entry.title }];
    });
}
