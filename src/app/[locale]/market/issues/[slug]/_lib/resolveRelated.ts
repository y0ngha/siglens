import { loadGuideCatalog } from '@/entities/guide/api';
import { loadMarketExpectationsStatic } from '@/entities/market-expectations/api/loadMarketExpectations';
import type { ExpectationRowModel } from '@/entities/market-expectations/lib/displayModel';
import {
    hasRelatedExpectations,
    pickRelatedExpectationRow,
    relatedGuideSlugs,
} from '@/entities/market-issue/lib/issueRelated';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';

/** 이슈 페이지가 본문에 덧붙이는 관련 자료. 둘 다 보강이라 없으면 그 구역을 그리지 않는다. */
export interface IssueRelated {
    readonly expectation: ExpectationRowModel | null;
    readonly guide: { readonly slug: string; readonly title: string } | null;
}

/**
 * 이슈에 이어 줄 시장 기대 한 줄과 용어 해설 한 편. 둘 다 데이터 캐시를 거치는 읽기라 ISR 렌더를 동적으로 바꾸지 않는다.
 * 읽지 못해도(`degraded`·`missing`) 이슈 본문은 그대로 나가야 하므로 빈 값으로 두고 이 렌더의 재생성 주기도 낮추지 않는다
 * (`src/app/CLAUDE.md#AP-1`: 선택적 보강은 revalidate를 낮추지 않는다).
 */
export async function resolveIssueRelated(
    issue: MarketIssueRecord
): Promise<IssueRelated> {
    const guideSlugs = relatedGuideSlugs(issue.topic, issue.titleKo);
    const [expectations, catalog] = await Promise.all([
        hasRelatedExpectations(issue.topic)
            ? loadMarketExpectationsStatic()
            : null,
        guideSlugs.length > 0 ? loadGuideCatalog(DEFAULT_LOCALE) : null,
    ]);
    const expectation =
        expectations?.status === 'found'
            ? pickRelatedExpectationRow(issue.topic, expectations.value)
            : null;
    const guideEntry = guideSlugs
        .map(slug =>
            catalog?.entries.find(
                entry => entry.slug === slug && entry.category === 'macro'
            )
        )
        .find(entry => entry !== undefined);
    return {
        expectation,
        guide:
            guideEntry === undefined
                ? null
                : { slug: guideEntry.slug, title: guideEntry.title },
    };
}
