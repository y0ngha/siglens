import { describe, expect, it } from 'vitest';
import type { IssueListItem } from '@/entities/market-issue/lib/issueSummaries';
import { SITE_URL } from '@/shared/lib/seo';
import { buildMarketIssueIndexSitemapEntries } from '../buildMarketIssueIndexSitemapEntries';

const NOW = new Date('2026-12-20T00:00:00Z');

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

describe('buildMarketIssueIndexSitemapEntries', () => {
    it('한국 이슈도 같은 목록의 항목이라 인덱스 판정과 보관함 줄에 들어간다', () => {
        const entries = buildMarketIssueIndexSitemapEntries(
            [
                item('kr-a', '2026-12-10T00:00:00Z', {
                    market: 'kr',
                    lastSeen: '2026-12-12T00:00:00Z',
                }),
            ],
            NOW
        );

        // 한국 이슈만 있으면 한국 탭만 색인 대상이다(미국 탭은 빈 화면이라 싣지 않는다).
        expect(entries.map(entry => entry.url)).toEqual([
            `${SITE_URL}/market/issues/kr`,
            `${SITE_URL}/market/issues/2026/12`,
        ]);
        expect(entries[0]?.lastModified).toEqual(
            new Date('2026-12-12T00:00:00Z')
        );
    });

    it('시장 탭마다 자기 이슈로 한 줄이다: 미국 `/market/issues`, 한국 `/market/issues/kr`', () => {
        const entries = buildMarketIssueIndexSitemapEntries(
            [
                item('us-a', '2026-12-10T00:00:00Z', {
                    lastSeen: '2026-12-11T00:00:00Z',
                }),
                item('kr-a', '2026-12-10T00:00:00Z', {
                    market: 'kr',
                    lastSeen: '2026-12-13T00:00:00Z',
                }),
            ],
            NOW
        );

        expect(
            entries
                .filter(entry => !/\/\d{4}\/\d{2}$/.test(entry.url))
                .map(entry => [entry.url, entry.lastModified])
        ).toEqual([
            [`${SITE_URL}/market/issues`, new Date('2026-12-11T00:00:00Z')],
            [`${SITE_URL}/market/issues/kr`, new Date('2026-12-13T00:00:00Z')],
        ]);
    });

    it('한 시장의 최근 이슈가 오래됐으면 그 탭만 빠진다', () => {
        const entries = buildMarketIssueIndexSitemapEntries(
            [
                item('us-old', '2026-09-10T00:00:00Z'),
                item('kr-new', '2026-12-10T00:00:00Z', { market: 'kr' }),
            ],
            NOW
        );

        expect(entries.map(entry => entry.url)).toContain(
            `${SITE_URL}/market/issues/kr`
        );
        expect(entries.map(entry => entry.url)).not.toContain(
            `${SITE_URL}/market/issues`
        );
    });

    it('최근 색인 대상 이슈가 있으면 인덱스 한 줄이고 lastmod는 그 이슈의 마지막 기사 시각이다', () => {
        const entries = buildMarketIssueIndexSitemapEntries(
            [
                item('a', '2026-12-10T00:00:00Z', {
                    lastSeen: '2026-12-12T00:00:00Z',
                }),
            ],
            NOW
        );

        expect(entries[0]).toMatchObject({
            url: `${SITE_URL}/market/issues`,
            lastModified: new Date('2026-12-12T00:00:00Z'),
        });
    });

    it('달마다 한 줄이고 색인 대상 이슈가 없는 달은 싣지 않는다', () => {
        const entries = buildMarketIssueIndexSitemapEntries(
            [
                item('dec', '2026-12-10T00:00:00Z'),
                item('nov', '2026-11-10T00:00:00Z'),
                item('oct-thin', '2026-10-10T00:00:00Z', { indexable: false }),
            ],
            NOW
        );

        expect(entries.map(entry => entry.url)).toEqual([
            `${SITE_URL}/market/issues`,
            `${SITE_URL}/market/issues/2026/12`,
            `${SITE_URL}/market/issues/2026/11`,
        ]);
    });

    it('최근 60일에 색인 대상이 없으면 인덱스는 빠지고 보관함 달만 남는다', () => {
        const entries = buildMarketIssueIndexSitemapEntries(
            [item('old', '2026-09-10T00:00:00Z')],
            NOW
        );

        expect(entries.map(entry => entry.url)).toEqual([
            `${SITE_URL}/market/issues/2026/09`,
        ]);
    });

    it('변경 시각을 읽을 수 없는 이슈는 인덱스도 보관함 줄도 싣지 않는다(요청 시각으로 채우지 않는다)', () => {
        expect(
            buildMarketIssueIndexSitemapEntries(
                [
                    item('broken', '2026-12-10T00:00:00Z', {
                        modifiedAt: 'not-a-date',
                    }),
                ],
                NOW
            )
        ).toEqual([]);
    });

    it('이슈가 없으면 비어 있다', () => {
        expect(buildMarketIssueIndexSitemapEntries([], NOW)).toEqual([]);
    });
});
