import type { GuideEntry, GuideEntrySummary } from '@/entities/guide/types';
import { SITE_URL } from '@/shared/lib/seo';
import { splitGuideSitemapEntries } from '../lib/splitGuideSitemapEntries';

const NOW = new Date('2026-12-11T00:00:00.000Z');

function entry(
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

const macro = (slug: string, updatedAt = '2026-12-05T00:00:00.000Z') =>
    entry({ slug, category: 'macro', updatedAt });

const urls = (entries: readonly { url: string }[]) =>
    entries.map(item => item.url);

describe('splitGuideSitemapEntries', () => {
    it('시장 용어 해설은 시장 쪽으로, 차트 가이드는 정적 쪽으로 간다', () => {
        const { staticEntries, macroEntries } = splitGuideSitemapEntries(
            [entry(), macro('cpi'), macro('ppi'), macro('fomc')],
            NOW
        );

        expect(urls(staticEntries)).toEqual([
            `${SITE_URL}/guide`,
            `${SITE_URL}/guide/indicators`,
            `${SITE_URL}/guide/indicators/rsi`,
        ]);
        expect(urls(macroEntries)).toEqual([
            `${SITE_URL}/guide/macro`,
            `${SITE_URL}/guide/macro/cpi`,
            `${SITE_URL}/guide/macro/ppi`,
            `${SITE_URL}/guide/macro/fomc`,
        ]);
    });

    it('정적 쪽 허브 lastmod는 생성 해설이 새로 나와도 움직이지 않는다', () => {
        const base = [entry()];
        const before = splitGuideSitemapEntries(
            [...base, macro('cpi', '2026-12-01T00:00:00.000Z')],
            NOW
        ).staticEntries[0]?.lastModified;
        const after = splitGuideSitemapEntries(
            [...base, macro('cpi', '2026-12-10T00:00:00.000Z')],
            NOW
        ).staticEntries[0]?.lastModified;

        expect(after).toEqual(before);
        expect(before).toEqual(new Date('2026-10-01T00:00:00.000Z'));
    });

    it('시장 용어 해설이 3개 미만이면 분류 허브는 싣지 않고 항목만 싣는다', () => {
        const { macroEntries } = splitGuideSitemapEntries(
            [entry(), macro('cpi'), macro('ppi')],
            NOW
        );

        expect(urls(macroEntries)).toEqual([
            `${SITE_URL}/guide/macro/cpi`,
            `${SITE_URL}/guide/macro/ppi`,
        ]);
    });

    it('색인 대상이 아닌 생성 해설은 어느 쪽에도 싣지 않는다', () => {
        const { staticEntries, macroEntries } = splitGuideSitemapEntries(
            [entry(), { ...macro('thin'), indexable: false }],
            NOW
        );

        expect(macroEntries).toEqual([]);
        expect(urls(staticEntries)).not.toContain(
            `${SITE_URL}/guide/macro/thin`
        );
    });

    it('시장 용어 해설이 없으면 시장 쪽은 비어 있다', () => {
        expect(splitGuideSitemapEntries([entry()], NOW).macroEntries).toEqual(
            []
        );
    });
});
