import { EXPLAINER_TOPICS } from '@/entities/macro-explainer/lib/explainerTopics';
import type {
    ExpectationRowModel,
    ExpectationsDisplay,
} from '@/entities/market-expectations/lib/displayModel';
import type { IssueOddsLink } from '@/entities/market-expectations/lib/issueOddsMatch';
import type { MarketIssueTopic } from '../model';

/**
 * 시장 기대 페이지(`/market/expectations`)가 같은 주제를 다루는 이슈 주제. 그 페이지의 주제는 정해져 있다(FOMC 금리,
 * CPI와 고용 발표 예상, 채권, 선물 포지션)라 이슈의 내용을 읽어 고르지 않고 주제 표로만 잇는다: 통화정책과 핵심 지표
 * 서프라이즈만 해당한다. 전쟁이나 관세 같은 주제에 엉뚱한 금리 확률을 붙이지 않는다.
 */
const TOPICS_WITH_EXPECTATIONS: ReadonlySet<MarketIssueTopic> = new Set([
    'monetary_policy',
    'macro_surprise',
]);

export function hasRelatedExpectations(topic: MarketIssueTopic): boolean {
    return TOPICS_WITH_EXPECTATIONS.has(topic);
}

/** 이슈 주제가 이어 주는 거시 용어 해설 후보(가이드 slug, `macro-explainer`의 주제 목록과 같은 slug). */
const GUIDE_SLUGS_BY_TOPIC: Readonly<
    Partial<Record<MarketIssueTopic, readonly string[]>>
> = {
    monetary_policy: ['fomc'],
    macro_surprise: [
        'cpi',
        'ppi',
        'pce',
        'nonfarm-payrolls',
        'unemployment-rate',
        'gdp',
        'jolts',
    ],
};

/**
 * 주제에 맞는 용어 해설의 slug 후보를 우선순위대로 돌려준다. 통화정책은 FOMC 하나다. 지표 서프라이즈는 이슈 제목에
 * 지표 이름(제목·별칭)이 나온 해설만 잇는다: CPI 해설을 고용지표 이슈에 붙이지 않는다. 맞는 것이 없으면 빈 배열이다.
 * 가이드에 글이 있는지는 호출부가 카탈로그로 확인한다(해설은 감사를 통과해야 공개된다).
 */
export function relatedGuideSlugs(
    topic: MarketIssueTopic,
    titleKo: string
): string[] {
    const candidates = GUIDE_SLUGS_BY_TOPIC[topic] ?? [];
    if (topic === 'monetary_policy') return [...candidates];
    const title = titleKo.toLowerCase();
    return candidates.filter(slug => {
        const explainer = EXPLAINER_TOPICS.find(entry => entry.slug === slug);
        if (explainer === undefined) return false;
        return [explainer.titleKo, ...explainer.aliases].some(name =>
            title.includes(name.toLowerCase())
        );
    });
}

/**
 * 이슈 페이지에 직접 보일 시장 기대 한 줄. 통화정책은 가장 가까운 FOMC 결정, 지표 서프라이즈는 가장 가까운 지표
 * 발표(CPI가 있으면 CPI)다. 거래가 적은 행과 확률이 없는 행은 고르지 않는다(결론처럼 읽히면 안 된다). 시장 기대 화면의
 * 행은 가까운 순이다. 맞는 행이 없으면 `null`이라 호출부는 구역을 그리지 않는다.
 */
export function pickRelatedExpectationRow(
    topic: MarketIssueTopic,
    display: ExpectationsDisplay
): ExpectationRowModel | null {
    const usable = (row: ExpectationRowModel) =>
        !row.thin && row.value.kind === 'outcomes';
    if (topic === 'monetary_policy') {
        const rates = display.sections.find(section => section.id === 'rates');
        return (
            rates?.rows.find(
                row => usable(row) && row.meaning.kind === 'fomc'
            ) ?? null
        );
    }
    if (topic === 'macro_surprise') {
        const macro = display.sections.find(section => section.id === 'macro');
        const rows = (macro?.rows ?? []).filter(
            row => usable(row) && row.meaning.kind === 'macro'
        );
        return (
            rows.find(
                row =>
                    row.meaning.kind === 'macro' &&
                    row.meaning.series.toLowerCase().includes('cpi')
            ) ??
            rows[0] ??
            null
        );
    }
    return null;
}

/**
 * 이슈에 이어진 사건 확률의 화면 줄. 이음은 원래 질문과 시장의 식별(`source`·`subject`)만 들고 있고 값은 시장 기대 화면에서
 * 읽는다 — 값이 두 곳에 갈라지지 않게 한다. 이은 시장이 화면 값에 없으면(사라졌거나 얇아졌다) 그 줄은 빠진다. 거래가
 * 적은 줄은 결론처럼 읽히면 안 되므로 싣지 않는다. 줄이 들고 있는 질문은 저장된 이음의 원래 질문으로 덮어, 이을 때 본
 * 문장을 그대로 보인다.
 */
export function pickLinkedEventRows(
    links: readonly IssueOddsLink[],
    display: ExpectationsDisplay
): ExpectationRowModel[] {
    const events =
        display.sections.find(section => section.id === 'events')?.rows ?? [];
    return links.flatMap((link): ExpectationRowModel[] => {
        const row = events.find(
            entry => entry.id === `${link.source}:${link.subject}`
        );
        return row === undefined || row.thin
            ? []
            : [{ ...row, question: link.question }];
    });
}
