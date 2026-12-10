import { describe, expect, it } from 'vitest';
import type { MarketArticleIndexEntry } from '@/entities/market-article/model';
import { SITE_URL } from '@/shared/lib/seo';
import {
    buildMarketArticleSitemapEntries,
    buildMarketDailyHubEntries,
    latestMarketArticleChange,
} from '../buildMarketArticleSitemapEntries';

function entry(
    overrides: Partial<MarketArticleIndexEntry> = {}
): MarketArticleIndexEntry {
    return {
        kind: 'close',
        slug: '2026-12-09',
        sessionDate: '2026-12-09',
        publishedAt: '2026-12-09T21:41:07.123Z',
        updatedAt: '2026-12-09T21:41:07.500Z',
        ...overrides,
    };
}

describe('buildMarketArticleSitemapEntries', () => {
    it('글마다 한 줄이고 주소는 글 경로, lastmod는 마지막 변경 시각이다', () => {
        const [first, second] = buildMarketArticleSitemapEntries([
            entry(),
            entry({
                slug: '2026-12-08',
                sessionDate: '2026-12-08',
                publishedAt: '2026-12-08T21:40:00.000Z',
                // 발행 뒤 표 스냅샷을 한 번 갱신하면 updatedAt이 더 늦다.
                updatedAt: '2026-12-09T05:00:00.000Z',
            }),
        ]);
        expect(first?.url).toBe(`${SITE_URL}/market/daily/us/2026-12-09`);
        expect(first?.lastModified).toEqual(
            new Date('2026-12-09T21:41:07.500Z')
        );
        expect(second?.url).toBe(`${SITE_URL}/market/daily/us/2026-12-08`);
        expect(second?.lastModified).toEqual(
            new Date('2026-12-09T05:00:00.000Z')
        );
    });

    it('장 시작 전 글은 같은 날짜의 마감 글과 다른 주소(/preopen)로 싣는다', () => {
        const [close, preopen] = buildMarketArticleSitemapEntries([
            entry(),
            entry({ kind: 'preopen' }),
        ]);
        expect(close?.url).toBe(`${SITE_URL}/market/daily/us/2026-12-09`);
        expect(preopen?.url).toBe(
            `${SITE_URL}/market/daily/us/2026-12-09/preopen`
        );
    });

    it('한국어 하나뿐이라 hreflang 대체본을 싣지 않는다', () => {
        const [first] = buildMarketArticleSitemapEntries([entry()]);
        expect(first?.alternates).toBeUndefined();
    });

    it('시각을 읽을 수 없는 행은 요청 시각으로 채우지 않고 뺀다', () => {
        expect(
            buildMarketArticleSitemapEntries([
                entry({ publishedAt: null, updatedAt: 'not-a-date' }),
            ])
        ).toEqual([]);
    });

    it('발행 시각이 없어도 updatedAt이 있으면 싣는다', () => {
        const [first] = buildMarketArticleSitemapEntries([
            entry({ publishedAt: null }),
        ]);
        expect(first?.lastModified).toEqual(
            new Date('2026-12-09T21:41:07.500Z')
        );
    });

    it('글이 없으면 빈 목록이다', () => {
        expect(buildMarketArticleSitemapEntries([])).toEqual([]);
    });
});

describe('latestMarketArticleChange', () => {
    it('글이 없으면 undefined라 허브를 싣지 않는다', () => {
        expect(latestMarketArticleChange([])).toBeUndefined();
    });

    it('가장 늦게 바뀐 글의 시각이다(목록 순서와 무관하다)', () => {
        expect(
            latestMarketArticleChange([
                entry({
                    slug: '2026-12-08',
                    publishedAt: '2026-12-08T21:40:00.000Z',
                    updatedAt: '2026-12-08T21:41:00.000Z',
                }),
                entry(),
            ])
        ).toEqual(new Date('2026-12-09T21:41:07.500Z'));
    });

    it('읽을 수 없는 시각은 건너뛴다', () => {
        expect(
            latestMarketArticleChange([
                entry({ publishedAt: null, updatedAt: 'bad' }),
                entry({ slug: '2026-12-08', publishedAt: null }),
            ])
        ).toEqual(new Date('2026-12-09T21:41:07.500Z'));
    });
});

describe('buildMarketDailyHubEntries', () => {
    it('색인 대상 글이 없으면(lastmod 없음) 허브를 싣지 않는다 — 빈 허브는 noindex다', () => {
        expect(buildMarketDailyHubEntries(undefined)).toEqual([]);
    });

    it('글이 있으면 허브 한 줄이고 lastmod는 가장 최근 글의 변경 시각이다(요청 시각이 아니다)', () => {
        const latest = new Date('2026-12-09T21:41:07.500Z');

        const [hub, ...rest] = buildMarketDailyHubEntries(latest);

        expect(rest).toEqual([]);
        expect(hub).toMatchObject({
            url: `${SITE_URL}/market/daily`,
            lastModified: latest,
            changeFrequency: 'daily',
        });
    });
});
