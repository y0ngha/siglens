import { describe, expect, it } from 'vitest';
import { SITE_URL } from '@/shared/lib/seo';
import {
    MARKET_RSS_ALTERNATE_TYPES,
    MARKET_RSS_FEED_PATH,
    MARKET_RSS_FEED_URL,
    RSS_ALTERNATE_TYPES,
    RSS_FEED_URL,
    marketRssAlternateTypes,
    marketRssFeedPath,
    rssAlternateTypes,
} from '../rssFeed';

describe('rssAlternateTypes', () => {
    it('ko에만 RSS 발견 링크를 낸다 — 피드가 한국어 전용이다', () => {
        expect(rssAlternateTypes('ko')).toBe(RSS_ALTERNATE_TYPES);
        expect(RSS_ALTERNATE_TYPES['application/rss+xml']).toBe(RSS_FEED_URL);
        for (const locale of ['en', 'ja', 'zh'] as const) {
            expect(rssAlternateTypes(locale)).toBeUndefined();
        }
    });
});

describe('시장 RSS 피드', () => {
    it('경로와 URL이 /rss/market.xml이고 시장별 피드는 -us, -kr이다', () => {
        expect(MARKET_RSS_FEED_PATH).toBe('/rss/market.xml');
        expect(MARKET_RSS_FEED_URL).toBe(`${SITE_URL}/rss/market.xml`);
        expect(marketRssFeedPath('us')).toBe('/rss/market-us.xml');
        expect(marketRssFeedPath('kr')).toBe('/rss/market-kr.xml');
    });

    it('ko에만 시장 피드 발견 링크를 낸다', () => {
        expect(marketRssAlternateTypes('ko')).toBe(MARKET_RSS_ALTERNATE_TYPES);
        expect(MARKET_RSS_ALTERNATE_TYPES['application/rss+xml']).toBe(
            MARKET_RSS_FEED_URL
        );
        for (const locale of ['en', 'ja', 'zh'] as const) {
            expect(marketRssAlternateTypes(locale)).toBeUndefined();
        }
    });
});
