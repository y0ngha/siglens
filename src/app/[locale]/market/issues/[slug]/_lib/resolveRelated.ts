import { loadGuideCatalog } from '@/entities/guide/api';
import { loadIssueOddsLinksStatic } from '@/entities/market-expectations/api/issueOddsStaticCache';
import { loadMarketExpectationsStatic } from '@/entities/market-expectations/api/loadMarketExpectations';
import type { ExpectationRowModel } from '@/entities/market-expectations/lib/displayModel';
import {
    hasRelatedExpectations,
    pickLinkedEventRows,
    pickRelatedExpectationRow,
    relatedGuideSlugs,
} from '@/entities/market-issue/lib/issueRelated';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';

/** 이슈 페이지가 본문에 덧붙이는 관련 자료. 둘 다 보강이라 없으면 그 구역을 그리지 않는다. */
export interface IssueRelated {
    readonly expectation: ExpectationRowModel | null;
    /**
     * 이슈에 이어진 사건 확률(예측시장). 이은 시장이 아직 화면 값에 있을 때만 줄이 있다. 원래 질문 문장은 줄이 함께 들고 있다.
     */
    readonly eventOdds: readonly ExpectationRowModel[];
    readonly guide: { readonly slug: string; readonly title: string } | null;
}

const NONE: IssueRelated = { expectation: null, eventOdds: [], guide: null };

/**
 * 이슈에 이어 줄 시장 기대 한 줄과 용어 해설 한 편. 둘 다 데이터 캐시를 거치는 읽기라 ISR 렌더를 동적으로 바꾸지 않는다.
 * 읽지 못해도(`degraded`·`missing`) 이슈 본문은 그대로 나가야 하므로 빈 값으로 두고 이 렌더의 재생성 주기도 낮추지 않는다
 * (`src/app/CLAUDE.md#AP-1`: 선택적 보강은 revalidate를 낮추지 않는다).
 */
export async function resolveIssueRelated(
    issue: MarketIssueRecord
): Promise<IssueRelated> {
    // 시장 기대(FOMC·CPI·사건 확률)와 거시 용어 해설은 모두 미국 자료다. 한국 금통위·지표 이슈에 FOMC 행이나 CPI 해설을 붙이지
    // 않는다. 한국 자료(기준금리 해설 등)가 생기면 시장별로 매핑해 이 자리에서 연결한다.
    if (issue.market !== 'us') return NONE;
    const guideSlugs = relatedGuideSlugs(issue.topic, issue.titleKo);
    const links = await loadIssueOddsLinksStatic(issue.slug);
    const [expectations, catalog] = await Promise.all([
        hasRelatedExpectations(issue.topic) || links.length > 0
            ? loadMarketExpectationsStatic()
            : null,
        guideSlugs.length > 0 ? loadGuideCatalog(DEFAULT_LOCALE) : null,
    ]);
    const expectation =
        expectations?.status === 'found' && hasRelatedExpectations(issue.topic)
            ? pickRelatedExpectationRow(issue.topic, expectations.value)
            : null;
    const eventOdds =
        expectations?.status === 'found'
            ? pickLinkedEventRows(links, expectations.value)
            : [];
    const guideEntry = guideSlugs
        .map(slug =>
            catalog?.entries.find(
                entry => entry.slug === slug && entry.category === 'macro'
            )
        )
        .find(entry => entry !== undefined);
    return {
        expectation,
        eventOdds,
        guide:
            guideEntry === undefined
                ? null
                : { slug: guideEntry.slug, title: guideEntry.title },
    };
}
