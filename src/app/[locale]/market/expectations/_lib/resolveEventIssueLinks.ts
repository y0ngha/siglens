import { loadIssueOddsLinksForExpectationsStatic } from '@/entities/market-expectations/api/issueOddsStaticCache';
import type {
    ExpectationRowModel,
    ExpectationsDisplay,
} from '@/entities/market-expectations/lib/displayModel';
import { loadActiveIssueSummaries } from '@/entities/market-issue/api/marketIssueStaticCache';

/** 사건 구역의 줄이 가리키는 이슈. 키는 줄 id(`출처:대상`)다. */
export type EventIssueLinks = Readonly<
    Record<string, { readonly slug: string; readonly title: string }>
>;

const NO_LINKS: EventIssueLinks = {};

/**
 * 사건 구역의 줄마다 "관련 이슈"로 이어 줄 이슈를 찾는다: 활성 이슈마다 이어진 사건 확률(`issue-odds`)을 읽어 줄 id에 맞춘다.
 * 한 줄에 이슈가 여럿 이어지면 먼저 나온(최근) 이슈 하나다. 사건 구역이 없으면 이슈를 읽지 않는다. 둘 다 데이터 캐시를 거치는
 * 읽기라 ISR 렌더를 동적으로 바꾸지 않는다. 이음은 이 페이지와 같은 3600초 수명의 읽기(`loadIssueOddsLinksForExpectationsStatic`)를
 * 쓴다 — 이슈 페이지용 1800초 항목을 읽으면 이 페이지의 재생성 주기가 1800초로 내려간다. 못 읽으면 빈 값이라 링크만 빠진다.
 */
export async function resolveEventIssueLinks(
    display: ExpectationsDisplay | null
): Promise<EventIssueLinks> {
    const hasEvents =
        display?.sections.some(section => section.id === 'events') ?? false;
    if (!hasEvents) return NO_LINKS;
    const issues = await loadActiveIssueSummaries();
    const perIssue = await Promise.all(
        issues.map(async issue => ({
            issue,
            links: await loadIssueOddsLinksForExpectationsStatic(issue.slug),
        }))
    );
    return perIssue
        .flatMap(({ issue, links }) =>
            links.map(link => ({
                id: `${link.source}:${link.subject}`,
                slug: issue.slug,
                title: issue.titleKo,
            }))
        )
        .reduce<Record<string, { slug: string; title: string }>>(
            (acc, { id, slug, title }) =>
                id in acc ? acc : { ...acc, [id]: { slug, title } },
            {}
        );
}

/** 줄이 Polymarket 지정학 사건인가: 이름을 모르는 사건이라 원래 질문이 곧 이름이다(`raw`). Kalshi 셧다운·관세 줄은 아니다. */
const isGeopoliticsRow = (row: ExpectationRowModel): boolean =>
    row.id.startsWith('polymarket:') && row.meaning.kind === 'raw';

/**
 * 사건 구역에서 활성 이슈에 이어지지 않은 지정학 줄(Polymarket)을 뺀다. 이어진 이슈가 없는 전쟁·분쟁 질문은 맥락 없이
 * 확률만 덩그러니 놓여 선정적으로 읽히기 때문이다(이슈 페이지는 이슈 안에서 그 질문을 보인다). Kalshi 셧다운·관세 줄은
 * 이슈 없이도 둔다. 빼고 나서 사건 구역이 비면 구역 자체를 내린다.
 */
export function hideUnlinkedGeopolitics(
    display: ExpectationsDisplay | null,
    links: EventIssueLinks
): ExpectationsDisplay | null {
    if (display === null) return null;
    return {
        ...display,
        sections: display.sections.flatMap(section => {
            if (section.id !== 'events') return [section];
            const rows = section.rows.filter(
                row => !isGeopoliticsRow(row) || row.id in links
            );
            return rows.length === 0 ? [] : [{ ...section, rows }];
        }),
    };
}
