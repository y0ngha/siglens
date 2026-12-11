import { describe, expect, it } from 'vitest';
import { MS_PER_DAY } from '@/shared/config/time';
import {
    ISSUE_INDEX_RECENT_DAYS,
    buildIssueIndexSections,
    groupIssuesByMarket,
    issueMonthCounts,
    latestIndexableIssueChange,
    parseIssueArchiveMonthParams,
} from '../lib/issueArchive';
import type { IssueListItem } from '../lib/issueSummaries';

function item(
    slug: string,
    firstSeen: string,
    overrides: Partial<IssueListItem> = {}
): IssueListItem {
    return {
        market: 'us',
        slug,
        titleKo: `${slug} 제목`,
        summaryKo: '요약이에요.',
        firstSeen,
        lastSeen: firstSeen,
        modifiedAt: overrides.lastSeen ?? firstSeen,
        publishedAt: firstSeen,
        indexable: true,
        ...overrides,
    };
}

describe('parseIssueArchiveMonthParams', () => {
    const NOW = new Date('2027-02-15T12:00:00Z');

    it('가장 이른 달부터 이번 달까지는 받는다', () => {
        expect(parseIssueArchiveMonthParams('2026', '12', NOW)).toEqual({
            year: 2026,
            month: 12,
        });
        expect(parseIssueArchiveMonthParams('2027', '02', NOW)).toEqual({
            year: 2027,
            month: 2,
        });
    });

    it('미래의 달과 가장 이른 달보다 앞선 달은 거절한다', () => {
        expect(parseIssueArchiveMonthParams('2027', '03', NOW)).toBeNull();
        expect(parseIssueArchiveMonthParams('2026', '11', NOW)).toBeNull();
    });

    it('모양이 틀리면 거절한다', () => {
        expect(parseIssueArchiveMonthParams('2026', '1', NOW)).toBeNull();
        expect(parseIssueArchiveMonthParams('2026', '13', NOW)).toBeNull();
        expect(parseIssueArchiveMonthParams('2026', '00', NOW)).toBeNull();
        expect(parseIssueArchiveMonthParams('26', '12', NOW)).toBeNull();
        expect(
            parseIssueArchiveMonthParams('us-ppi-2026', '12', NOW)
        ).toBeNull();
    });
});

describe('groupIssuesByMarket', () => {
    const ITEMS = [
        item('kr-a', '2026-12-04T00:00:00Z', { market: 'kr' }),
        item('us-a', '2026-12-03T00:00:00Z'),
        item('kr-b', '2026-12-02T00:00:00Z', { market: 'kr' }),
        item('us-b', '2026-12-01T00:00:00Z'),
    ];

    it('미국, 한국 순으로 묶고 시장 안의 순서는 입력 그대로다', () => {
        expect(
            groupIssuesByMarket(ITEMS).map(group => [
                group.market,
                group.items.map(i => i.slug),
            ])
        ).toEqual([
            ['us', ['us-a', 'us-b']],
            ['kr', ['kr-a', 'kr-b']],
        ]);
    });

    it('이슈가 없는 시장은 묶음을 만들지 않는다', () => {
        expect(
            groupIssuesByMarket([item('us-a', '2026-12-03T00:00:00Z')]).map(
                group => group.market
            )
        ).toEqual(['us']);
        expect(groupIssuesByMarket([])).toEqual([]);
    });
});

describe('issueMonthCounts', () => {
    it('이슈가 있는 달을 최근 달부터, 색인 대상 수와 가장 늦은 마지막 기사 시각과 함께 돌려준다', () => {
        const counts = issueMonthCounts([
            item('a', '2026-12-02T00:00:00Z', {
                lastSeen: '2026-12-05T00:00:00Z',
            }),
            item('b', '2026-12-03T00:00:00Z', {
                indexable: false,
                lastSeen: '2026-12-20T00:00:00Z',
            }),
            item('c', '2026-12-04T00:00:00Z', {
                lastSeen: '2026-12-08T00:00:00Z',
            }),
            item('d', '2027-01-05T00:00:00Z', { indexable: false }),
        ]);

        expect(counts).toEqual([
            {
                archive: { year: 2027, month: 1 },
                total: 1,
                indexable: 0,
                lastChangedAt: null,
            },
            {
                archive: { year: 2026, month: 12 },
                total: 3,
                indexable: 2,
                // 색인 대상이 아닌 b(12-20)는 세지 않는다.
                lastChangedAt: '2026-12-08T00:00:00Z',
            },
        ]);
    });

    it('달별 변경 시각은 마지막 기사가 아니라 modifiedAt이다(해설만 붙어도 앞선다)', () => {
        const counts = issueMonthCounts([
            item('a', '2026-12-02T00:00:00Z', {
                lastSeen: '2026-12-05T00:00:00Z',
                modifiedAt: '2026-12-09T00:00:00Z',
            }),
        ]);

        expect(counts[0]?.lastChangedAt).toBe('2026-12-09T00:00:00Z');
    });

    it('달의 변경 시각은 입력 순서와 상관없이 가장 늦은 값이다(늦은 이슈가 앞에 와도 덮이지 않는다)', () => {
        const counts = issueMonthCounts([
            item('late', '2026-12-02T00:00:00Z', {
                modifiedAt: '2026-12-09T00:00:00Z',
            }),
            item('early', '2026-12-03T00:00:00Z', {
                modifiedAt: '2026-12-04T00:00:00Z',
            }),
        ]);

        expect(counts[0]?.lastChangedAt).toBe('2026-12-09T00:00:00Z');
    });

    it('처음 보도된 시각의 달이 읽히지 않는 이슈는 어느 달에도 세지 않는다', () => {
        const counts = issueMonthCounts([
            item('ok', '2026-12-02T00:00:00Z'),
            item('broken-month', '2026-13-02T00:00:00Z'),
        ]);

        expect(counts).toEqual([
            {
                archive: { year: 2026, month: 12 },
                total: 1,
                indexable: 1,
                lastChangedAt: '2026-12-02T00:00:00Z',
            },
        ]);
    });

    it('이슈가 없으면 빈 배열이다', () => {
        expect(issueMonthCounts([])).toEqual([]);
    });
});

describe('buildIssueIndexSections', () => {
    const NOW = new Date('2027-01-31T00:00:00Z');
    const daysAgo = (days: number) =>
        new Date(NOW.getTime() - days * MS_PER_DAY).toISOString();

    it('활성 구역은 활성 목록의 순서를 따르고 최근 구역은 활성이 아닌 최근 이슈를 최근 순으로 둔다', () => {
        const items = [
            item('old', daysAgo(40), { lastSeen: daysAgo(35) }),
            item('live-1', daysAgo(3), { lastSeen: daysAgo(0) }),
            item('mid', daysAgo(20), { lastSeen: daysAgo(18) }),
            item('live-2', daysAgo(5), { lastSeen: daysAgo(1) }),
        ];

        const sections = buildIssueIndexSections(
            items,
            ['live-2', 'live-1'],
            NOW
        );

        expect(sections.active.map(i => i.slug)).toEqual(['live-2', 'live-1']);
        expect(sections.recent.map(i => i.slug)).toEqual(['mid', 'old']);
    });

    it('최근 구역은 마지막 기사가 60일을 넘긴 이슈를 뺀다(경계 바로 안과 밖)', () => {
        const items = [
            item('inside', daysAgo(90), {
                lastSeen: daysAgo(ISSUE_INDEX_RECENT_DAYS - 1),
            }),
            item('outside', daysAgo(90), {
                lastSeen: daysAgo(ISSUE_INDEX_RECENT_DAYS + 1),
            }),
        ];

        expect(
            buildIssueIndexSections(items, [], NOW).recent.map(i => i.slug)
        ).toEqual(['inside']);
    });

    it('마지막 기사가 정확히 60일 전이면 최근 구역에 들고 1ms 앞서면 뺀다', () => {
        const items = [
            item('edge', daysAgo(90), {
                lastSeen: daysAgo(ISSUE_INDEX_RECENT_DAYS),
            }),
            item('just-outside', daysAgo(90), {
                lastSeen: new Date(
                    NOW.getTime() - ISSUE_INDEX_RECENT_DAYS * MS_PER_DAY - 1
                ).toISOString(),
            }),
        ];

        expect(
            buildIssueIndexSections(items, [], NOW).recent.map(i => i.slug)
        ).toEqual(['edge']);
    });

    it('전체 목록에 없는 활성 슬러그는 빠지고 같은 이슈가 두 구역에 나오지 않는다', () => {
        const items = [item('live', daysAgo(2), { lastSeen: daysAgo(0) })];

        const sections = buildIssueIndexSections(items, ['ghost', 'live'], NOW);

        expect(sections.active.map(i => i.slug)).toEqual(['live']);
        expect(sections.recent).toEqual([]);
    });
});

describe('latestIndexableIssueChange', () => {
    const NOW = new Date('2027-01-31T00:00:00Z');
    const daysAgo = (days: number) =>
        new Date(NOW.getTime() - days * MS_PER_DAY).toISOString();

    it('창 안의 색인 대상 이슈 중 가장 늦은 마지막 기사 시각이다', () => {
        const items = [
            item('a', daysAgo(30), { lastSeen: daysAgo(10) }),
            item('b', daysAgo(5), { lastSeen: daysAgo(2) }),
            // 더 늦지만 색인 대상이 아니다.
            item('c', daysAgo(2), { lastSeen: daysAgo(0), indexable: false }),
        ];

        expect(latestIndexableIssueChange(items, NOW)).toBe(daysAgo(2));
    });

    it('입력 순서와 상관없이 가장 늦은 값이다(늦은 이슈가 앞에 와도 덮이지 않는다)', () => {
        const items = [
            item('late', daysAgo(5), { lastSeen: daysAgo(2) }),
            item('early', daysAgo(30), { lastSeen: daysAgo(10) }),
        ];

        expect(latestIndexableIssueChange(items, NOW)).toBe(daysAgo(2));
    });

    it('마지막 기사가 정확히 60일 전인 이슈는 창 안이고 1ms 앞서면 창 밖이다', () => {
        const edge = daysAgo(ISSUE_INDEX_RECENT_DAYS);
        const outside = new Date(
            NOW.getTime() - ISSUE_INDEX_RECENT_DAYS * MS_PER_DAY - 1
        ).toISOString();

        expect(
            latestIndexableIssueChange(
                [item('edge', daysAgo(90), { lastSeen: edge })],
                NOW
            )
        ).toBe(edge);
        expect(
            latestIndexableIssueChange(
                [item('outside', daysAgo(90), { lastSeen: outside })],
                NOW
            )
        ).toBeNull();
    });

    it('값은 modifiedAt이고 창은 lastSeen으로 가른다', () => {
        const items = [
            item('a', daysAgo(30), {
                lastSeen: daysAgo(10),
                modifiedAt: daysAgo(1),
            }),
            // 변경 시각은 최근이지만 마지막 기사가 60일을 넘겨 창 밖이다.
            item('old', daysAgo(90), {
                lastSeen: daysAgo(61),
                modifiedAt: daysAgo(0),
            }),
        ];

        expect(latestIndexableIssueChange(items, NOW)).toBe(daysAgo(1));
    });

    it('색인 대상이 없거나 창 밖이면 null이다(인덱스는 noindex)', () => {
        expect(latestIndexableIssueChange([], NOW)).toBeNull();
        expect(
            latestIndexableIssueChange(
                [item('x', daysAgo(1), { indexable: false })],
                NOW
            )
        ).toBeNull();
        expect(
            latestIndexableIssueChange(
                [item('old', daysAgo(90), { lastSeen: daysAgo(61) })],
                NOW
            )
        ).toBeNull();
    });
});
