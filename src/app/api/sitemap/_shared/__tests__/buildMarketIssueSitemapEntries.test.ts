import { describe, expect, it } from 'vitest';
import { buildMarketIssueSitemapEntries } from '../buildMarketIssueSitemapEntries';

describe('buildMarketIssueSitemapEntries', () => {
    it('이슈마다 한 줄: 절대 주소, lastmod는 페이지 변경 시각, 개별 글 우선순위', () => {
        const entries = buildMarketIssueSitemapEntries([
            {
                slug: 'us-ppi-2026-11-20261210',
                lastSeen: '2026-12-10T15:40:00.000Z',
                modifiedAt: '2026-12-10T15:40:00.000Z',
            },
        ]);

        expect(entries).toHaveLength(1);
        expect(entries[0]).toMatchObject({
            url: 'https://siglens.io/market/issues/us-ppi-2026-11-20261210',
            lastModified: new Date('2026-12-10T15:40:00.000Z'),
            changeFrequency: 'daily',
            priority: 0.5,
        });
    });

    it('시각을 읽을 수 없는 항목은 요청 시각으로 채우지 않고 뺀다', () => {
        expect(
            buildMarketIssueSitemapEntries([
                {
                    slug: 'bad-20261210',
                    lastSeen: 'not-a-date',
                    modifiedAt: 'not-a-date',
                },
                {
                    slug: 'ok-20261210',
                    lastSeen: '2026-12-10T15:40:00.000Z',
                    modifiedAt: '2026-12-10T15:40:00.000Z',
                },
            ]).map(entry => entry.url)
        ).toEqual(['https://siglens.io/market/issues/ok-20261210']);
    });

    it('해설만 더해져 기사 시각보다 변경 시각이 늦으면 lastmod는 변경 시각이다', () => {
        const entries = buildMarketIssueSitemapEntries([
            {
                slug: 'explained-20261210',
                lastSeen: '2026-12-10T15:40:00.000Z',
                modifiedAt: '2026-12-12T09:00:00.000Z',
            },
        ]);

        expect(entries[0]?.lastModified).toEqual(
            new Date('2026-12-12T09:00:00.000Z')
        );
    });

    it('입력이 비면 빈 목록이다', () => {
        expect(buildMarketIssueSitemapEntries([])).toEqual([]);
    });
});
