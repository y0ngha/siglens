import { describe, expect, it } from 'vitest';
import type {
    MarketArticleIndexEntry,
    MarketArticleMonthCount,
} from '@/entities/market-article/model';
import { SITE_URL } from '@/shared/lib/seo';
import {
    buildMarketHubSitemapEntries,
    buildMarketMonthSitemapEntries,
} from '../buildMarketArchiveSitemapEntries';

function entry(
    overrides: Partial<MarketArticleIndexEntry> = {}
): MarketArticleIndexEntry {
    return {
        kind: 'close',
        market: 'us',
        slug: '2026-12-09',
        sessionDate: '2026-12-09',
        publishedAt: '2026-12-09T21:41:07.123Z',
        updatedAt: '2026-12-09T21:41:07.500Z',
        ...overrides,
    };
}

function count(
    overrides: Partial<MarketArticleMonthCount> = {}
): MarketArticleMonthCount {
    return {
        month: '2026-12',
        total: 4,
        indexable: 3,
        lastChangedAt: '2026-12-11T08:00:00.000Z',
        ...overrides,
    };
}

describe('buildMarketHubSitemapEntries', () => {
    it('글이 있는 시장마다 한 줄이고 lastmod는 그 시장 글의 가장 늦은 변경 시각이다', () => {
        const entries = buildMarketHubSitemapEntries([
            entry(),
            entry({
                market: 'kr',
                slug: '2026-12-11',
                sessionDate: '2026-12-11',
                publishedAt: '2026-12-11T06:56:00.000Z',
                updatedAt: '2026-12-11T06:56:00.000Z',
            }),
        ]);

        expect(
            entries.map(item => [item.url, item.lastModified?.toISOString()])
        ).toEqual([
            [`${SITE_URL}/market/daily/us`, '2026-12-09T21:41:07.500Z'],
            [`${SITE_URL}/market/daily/kr`, '2026-12-11T06:56:00.000Z'],
        ]);
    });

    it('글이 없는 시장의 허브는 싣지 않는다(허브가 noindex다)', () => {
        const entries = buildMarketHubSitemapEntries([entry({ market: 'kr' })]);

        expect(entries.map(item => item.url)).toEqual([
            `${SITE_URL}/market/daily/kr`,
        ]);
        expect(buildMarketHubSitemapEntries([])).toEqual([]);
    });

    it('market이 없는 옛 항목은 미국으로 센다', () => {
        const legacy = { ...entry() } as Partial<MarketArticleIndexEntry>;
        delete legacy.market;

        expect(
            buildMarketHubSitemapEntries([
                legacy as MarketArticleIndexEntry,
            ]).map(item => item.url)
        ).toEqual([`${SITE_URL}/market/daily/us`]);
    });
});

describe('buildMarketMonthSitemapEntries', () => {
    it('색인 대상 글이 있는 달만 싣고 lastmod는 그 달의 마지막 변경 시각이다', () => {
        const entries = buildMarketMonthSitemapEntries('us', [
            count(),
            count({ month: '2026-11', indexable: 0, lastChangedAt: null }),
            count({ month: '2026-10', indexable: 2 }),
        ]);

        expect(
            entries.map(item => [item.url, item.lastModified?.toISOString()])
        ).toEqual([
            [`${SITE_URL}/market/daily/us/2026/12`, '2026-12-11T08:00:00.000Z'],
            [`${SITE_URL}/market/daily/us/2026/10`, '2026-12-11T08:00:00.000Z'],
        ]);
    });

    it('색인 대상 글이 0편인 달은 변경 시각이 남아 있어도 싣지 않는다', () => {
        expect(
            buildMarketMonthSitemapEntries('us', [count({ indexable: 0 })])
        ).toEqual([]);
    });

    it('시장이 주소에 들어간다', () => {
        expect(
            buildMarketMonthSitemapEntries('kr', [count()]).map(
                item => item.url
            )
        ).toEqual([`${SITE_URL}/market/daily/kr/2026/12`]);
    });

    it('시각이 없거나 읽히지 않는 달과 모양이 틀린 달 키는 싣지 않는다', () => {
        expect(
            buildMarketMonthSitemapEntries('us', [
                count({ lastChangedAt: null }),
                count({ lastChangedAt: 'not-a-date' }),
                count({ month: '2026-13' }),
            ])
        ).toEqual([]);
    });
});
