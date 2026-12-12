import { describe, expect, it } from 'vitest';
import {
    issueDbRow,
    issueRecord,
    timelineArticles,
} from '@/__tests__/fixtures/marketIssueFixtures';
import { buildIssueDetail } from '@/features/agent-tools/lib/marketIssueView';

const labels = (key: string) => key;
/** 결과 상한(6,000자)보다 낮게 둔 해설 포함 이슈 결과의 목표 크기. */
const RESULT_BUDGET_CHARS = 5_000;
const URL = 'https://example.com/issue';

function explainer(sectionCount: number, bodyChars: number) {
    return {
        titleKo: '해설',
        summaryKo: '요약',
        sections: Array.from({ length: sectionCount }, (_, i) => ({
            heading: `구역 ${i}`,
            body: '가'.repeat(bodyChars),
            sourceIds: ['s1'],
        })),
        sources: [
            {
                id: 's1',
                publisher: 'federalreserve.gov',
                url: 'https://www.federalreserve.gov/a',
                title: '문서',
            },
        ],
        generatedAt: '2026-12-10T10:00:00.000Z',
        model: 'm',
        promptVersions: '1/1',
    };
}

function sizedDetail(summaryChars: number) {
    const base = issueDbRow().verification as object;
    return buildIssueDetail({
        issue: issueRecord(
            issueDbRow({
                verification: {
                    ...base,
                    explainer: {
                        ...explainer(1, 700),
                        summaryKo: '요'.repeat(summaryChars),
                    },
                },
            })
        ),
        articles: [],
        url: URL,
        labels,
    });
}

function detailWith(sectionCount: number, bodyChars: number) {
    const base = issueDbRow().verification as object;
    return buildIssueDetail({
        issue: issueRecord(
            issueDbRow({
                verification: {
                    ...base,
                    explainer: explainer(sectionCount, bodyChars),
                },
            })
        ),
        articles: timelineArticles(7),
        url: URL,
        labels,
    });
}

describe('buildIssueDetail', () => {
    it('최근 기사는 새것부터 상한까지 싣고 해설이 없으면 hasExplainer가 거짓이다', () => {
        const detail = buildIssueDetail({
            issue: issueRecord(),
            articles: timelineArticles(7),
            url: URL,
            labels,
        });

        const articles = detail.issue.articles as { title: string }[];
        expect(articles).toHaveLength(5);
        expect(articles[0]?.title).toBe('도매 물가 관련 기사 제목 7번');
        expect(detail.hasExplainer).toBe(false);
        expect(detail.hasReaction).toBe(true);
    });

    it('기사가 없으면 articles 키를 싣지 않는다', () => {
        const detail = buildIssueDetail({
            issue: issueRecord(),
            articles: [],
            url: URL,
            labels,
        });

        expect(detail.issue).not.toHaveProperty('articles');
    });

    it('해설이 짧으면 구역 본문을 줄이지 않는다', () => {
        const { issue } = detailWith(2, 300);

        const sections = (issue.explainer as { sections: { body: string }[] })
            .sections;
        expect(sections.map(section => [...section.body].length)).toEqual([
            300, 300,
        ]);
    });

    it('구역 본문이 단계 한도와 정확히 같으면 줄이지 않고, 하나 넘으면 한도에서 말줄임표로 자른다', () => {
        const bodies = (chars: number) =>
            (
                detailWith(1, chars).issue.explainer as {
                    sections: { body: string }[];
                }
            ).sections.map(section => section.body);

        expect(bodies(700)).toEqual(['가'.repeat(700)]);
        expect(bodies(701)).toEqual([`${'가'.repeat(699)}…`]);
    });

    it('결과가 예산과 정확히 같으면 그 단계를 쓰고, 한 글자 넘으면 더 짧은 단계로 내려간다', () => {
        const bodyChars = (summaryChars: number) =>
            (
                sizedDetail(summaryChars).issue.explainer as {
                    sections: { body: string }[];
                }
            ).sections[0]?.body.length;
        // 요약은 한 글자 이상이어야 해설로 읽힌다: 한 글자 결과의 크기에서 남는 만큼 요약을 늘린다.
        const exact =
            RESULT_BUDGET_CHARS -
            JSON.stringify(sizedDetail(1).issue).length +
            1;
        expect(exact).toBeGreaterThan(0);

        expect(JSON.stringify(sizedDetail(exact).issue).length).toBe(
            RESULT_BUDGET_CHARS
        );
        expect(bodyChars(exact)).toBe(700);
        expect(bodyChars(exact + 1)).toBe(400);
    });

    it('해설이 예산을 넘으면 구역 본문을 줄여 결과가 예산 안에 든다', () => {
        const { issue } = detailWith(4, 2_000);

        const sections = (issue.explainer as { sections: { body: string }[] })
            .sections;
        expect(JSON.stringify(issue).length).toBeLessThanOrEqual(
            RESULT_BUDGET_CHARS
        );
        expect(sections.length).toBeGreaterThan(0);
        expect([...(sections[0]?.body ?? '')].length).toBeLessThan(2_000);
    });

    it('구역을 아무리 줄여도 넘으면 구역을 빼고 해설 제목·요약·근거만 남긴다', () => {
        const base = issueDbRow().verification as object;
        const huge = {
            ...explainer(4, 100),
            summaryKo: '요약'.repeat(2_500),
        };
        const { issue } = buildIssueDetail({
            issue: issueRecord(
                issueDbRow({ verification: { ...base, explainer: huge } })
            ),
            articles: timelineArticles(7),
            url: URL,
            labels,
        });

        expect(issue.explainer).not.toHaveProperty('sections');
        expect(issue.explainer).toMatchObject({ title: '해설' });
    });
});
