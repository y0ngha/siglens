import type { GuideEntry, GuideEntrySummary } from '@/entities/guide/types';
import { guideCategoryPath } from '@/shared/lib/guidePaths';
import { SITE_URL } from '@/shared/lib/seo';
import type { SitemapEntry } from '../model';
import { buildGuideSitemapEntries } from './buildGuideSitemapEntries';

type GuideSitemapSource = GuideEntrySummary & Pick<GuideEntry, 'indexable'>;

const MACRO_CATEGORY = 'macro';
const MACRO_HUB_URL = `${SITE_URL}${guideCategoryPath(MACRO_CATEGORY)}`;

function isMacroGuideUrl(url: string): boolean {
    return url === MACRO_HUB_URL || url.startsWith(`${MACRO_HUB_URL}/`);
}

/**
 * 차트 가이드 sitemap 엔트리를 둘로 가른다.
 *
 * - `staticEntries`: 허브(`/guide`)와 시드 분류(차트 가이드). **시장 용어 해설(`macro`) 항목을 빼고** 만든다 — 허브 lastmod가
 *   생성 해설이 새로 나올 때마다 움직이지 않아 정적 sitemap의 날짜가 코드·시드가 바뀔 때만 바뀐다.
 * - `macroEntries`: 시장 용어 해설 분류 허브(항목 3개 이상일 때만)와 항목. 크론이 해설을 내는 만큼 늘고 바뀌어서 시장 콘텐츠
 *   sitemap(`/sitemap-market.xml`)이 맡는다.
 *
 * 항목의 색인 판정(`indexable`)과 분류 허브의 문턱(`isGuideCategoryIndexable`)은 `buildGuideSitemapEntries`가 그대로 적용한다.
 */
export function splitGuideSitemapEntries(
    entries: readonly GuideSitemapSource[],
    now: Date
): {
    readonly staticEntries: SitemapEntry[];
    readonly macroEntries: SitemapEntry[];
} {
    return {
        staticEntries: buildGuideSitemapEntries(
            entries.filter(entry => entry.category !== MACRO_CATEGORY),
            now
        ),
        macroEntries: buildGuideSitemapEntries(entries, now).filter(entry =>
            isMacroGuideUrl(entry.url)
        ),
    };
}
