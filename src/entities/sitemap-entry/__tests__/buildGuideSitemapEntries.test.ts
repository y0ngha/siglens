import type { GuideEntry, GuideEntrySummary } from '@/entities/guide/types';
import { SITE_URL } from '@/shared/lib/seo';
import { buildGuideSitemapEntries } from '../lib/buildGuideSitemapEntries';

const NOW = new Date('2026-10-10T00:00:00.000Z');

function summary(
    overrides: Partial<GuideEntrySummary & Pick<GuideEntry, 'indexable'>> = {}
): GuideEntrySummary & Pick<GuideEntry, 'indexable'> {
    return {
        slug: 'rsi',
        category: 'indicators',
        order: 1,
        title: 'RSI',
        aliases: [],
        summary: '요약',
        updatedAt: '2026-10-01T00:00:00.000Z',
        about: [],
        signals: [],
        demoFrom: null,
        indexable: true,
        ...overrides,
    };
}

describe('buildGuideSitemapEntries: noindex 생성 해설', () => {
    it('indexable이 거짓인 항목은 싣지 않고, 그 항목만 있는 카테고리도 싣지 않는다', () => {
        const urls = buildGuideSitemapEntries(
            [
                summary({ slug: 'rsi' }),
                summary({
                    slug: 'thin',
                    category: 'macro',
                    indexable: false,
                }),
            ],
            NOW
        ).map(entry => entry.url);

        expect(urls).toEqual([
            `${SITE_URL}/guide`,
            `${SITE_URL}/guide/indicators`,
            `${SITE_URL}/guide/indicators/rsi`,
        ]);
    });

    it('모든 항목이 noindex면 아무것도 싣지 않는다', () => {
        expect(
            buildGuideSitemapEntries(
                [summary({ slug: 'thin', indexable: false })],
                NOW
            )
        ).toEqual([]);
    });
});

describe('buildGuideSitemapEntries', () => {
    it('카탈로그가 비면 아무것도 싣지 않는다', () => {
        expect(buildGuideSitemapEntries([], NOW)).toEqual([]);
    });

    it('허브, 항목이 있는 카테고리, 항목을 순서대로 싣는다', () => {
        const urls = buildGuideSitemapEntries(
            [
                summary(),
                summary({
                    slug: 'doji',
                    category: 'candlesticks',
                    updatedAt: '2026-10-05T00:00:00.000Z',
                }),
            ],
            NOW
        ).map(entry => entry.url);

        expect(urls).toEqual([
            `${SITE_URL}/guide`,
            `${SITE_URL}/guide/candlesticks`,
            `${SITE_URL}/guide/indicators`,
            `${SITE_URL}/guide/indicators/rsi`,
            `${SITE_URL}/guide/candlesticks/doji`,
        ]);
    });

    it('시장 용어 해설 허브는 항목이 3편 미만이면 싣지 않고 3편부터 싣는다(항목은 늘 싣는다)', () => {
        const macro = (slug: string) =>
            summary({ slug, category: 'macro' as const });
        const two = buildGuideSitemapEntries(
            [summary(), macro('fomc'), macro('cpi')],
            NOW
        ).map(entry => entry.url);
        expect(two).not.toContain(`${SITE_URL}/guide/macro`);
        expect(two).toContain(`${SITE_URL}/guide/macro/fomc`);

        const three = buildGuideSitemapEntries(
            [summary(), macro('fomc'), macro('cpi'), macro('pce')],
            NOW
        ).map(entry => entry.url);
        expect(three).toContain(`${SITE_URL}/guide/macro`);
    });

    it('카테고리와 허브 lastmod는 아래 항목의 최댓값이다', () => {
        const byUrl = new Map(
            buildGuideSitemapEntries(
                [
                    summary(),
                    summary({
                        slug: 'macd',
                        updatedAt: '2026-10-03T00:00:00.000Z',
                    }),
                    summary({
                        slug: 'doji',
                        category: 'candlesticks',
                        updatedAt: '2026-10-05T00:00:00.000Z',
                    }),
                ],
                NOW
            ).map(entry => [entry.url, entry.lastModified?.toISOString()])
        );

        expect(byUrl.get(`${SITE_URL}/guide/indicators`)).toBe(
            '2026-10-03T00:00:00.000Z'
        );
        expect(byUrl.get(`${SITE_URL}/guide`)).toBe('2026-10-05T00:00:00.000Z');
    });

    it('updatedAt이 파싱되지 않으면 now로 대신한다', () => {
        const [hub] = buildGuideSitemapEntries(
            [summary({ updatedAt: 'not-a-date' })],
            NOW
        );

        expect(hub?.lastModified).toEqual(NOW);
    });

    it('macro 항목(감사를 통과해 카탈로그에 든 생성 해설)이 있으면 그 분류 허브와 항목을 싣는다', () => {
        const urls = buildGuideSitemapEntries(
            ['cpi', 'pce', 'fomc'].map(slug =>
                summary({ slug, category: 'macro' })
            ),
            NOW
        ).map(entry => entry.url);

        expect(urls).toEqual([
            `${SITE_URL}/guide`,
            `${SITE_URL}/guide/macro`,
            `${SITE_URL}/guide/macro/cpi`,
            `${SITE_URL}/guide/macro/pce`,
            `${SITE_URL}/guide/macro/fomc`,
        ]);
    });

    it('macro 항목이 없으면 macro 분류 허브를 싣지 않는다(빈 분류는 404다)', () => {
        const urls = buildGuideSitemapEntries([summary()], NOW).map(
            entry => entry.url
        );

        expect(urls).not.toContain(`${SITE_URL}/guide/macro`);
    });
});
