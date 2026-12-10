import { describe, expect, it } from 'vitest';
import { SITE_URL } from '@/shared/lib/seo';
import { buildMarketExpectationsEntries } from '../buildMarketExpectationsSitemapEntries';

describe('buildMarketExpectationsEntries', () => {
    it('색인 대상이면 lastmod가 값의 기준 시각인 정적 항목 한 줄이다', () => {
        const lastModified = new Date('2026-12-10T11:00:00.000Z');

        const [entry, ...rest] = buildMarketExpectationsEntries(lastModified);

        expect(rest).toEqual([]);
        expect(entry).toMatchObject({
            url: `${SITE_URL}/market/expectations`,
            lastModified,
            changeFrequency: 'hourly',
        });
    });

    it('색인 대상이 아니면(날짜 없음) 싣지 않는다', () => {
        expect(buildMarketExpectationsEntries(undefined)).toEqual([]);
    });
});
