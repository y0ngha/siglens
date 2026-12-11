const mocks = vi.hoisted(() => ({ loadGuideCatalog: vi.fn() }));

vi.mock('@/entities/guide/api', () => ({
    loadGuideCatalog: mocks.loadGuideCatalog,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    MACRO_EXPLAINER_RSS_LIMIT,
    loadMacroExplainerRssItems,
} from '@/app/api/rss/_lib/loadMacroExplainerRssItems';
import { SITE_URL } from '@/shared/lib/seo';

function entry(
    slug: string,
    overrides: Record<string, unknown> = {}
): Record<string, unknown> {
    return {
        slug,
        category: 'macro',
        order: 0,
        title: `${slug} 해설`,
        aliases: [],
        summary: '이 지표가 무엇인지 설명해요.',
        updatedAt: '2026-12-05T00:00:00.000Z',
        about: [],
        signals: [],
        demoFrom: null,
        indexable: true,
        ...overrides,
    };
}

const linkOf = (slug: string) => `${SITE_URL}/guide/macro/${slug}`;

function catalog(entries: Record<string, unknown>[]) {
    mocks.loadGuideCatalog.mockResolvedValue({ entries });
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('loadMacroExplainerRssItems', () => {
    it('색인 대상 시장 용어 해설마다 한 항목이고 guid는 해설 주소, 분류는 시장 용어다', async () => {
        catalog([entry('cpi')]);

        const [item] = await loadMacroExplainerRssItems(
            new Set([linkOf('cpi')])
        );

        expect(item).toMatchObject({
            title: 'cpi 해설',
            link: linkOf('cpi'),
            guid: linkOf('cpi'),
            pubDate: new Date('2026-12-05T00:00:00.000Z'),
            description: '이 지표가 무엇인지 설명해요.',
            categories: ['시장 용어'],
            creator: '시그렌즈',
        });
    });

    it('차트 가이드, 색인 대상이 아닌 해설, 사이트맵이 선언하지 않은 주소는 싣지 않는다', async () => {
        catalog([
            entry('rsi', { category: 'indicators' }),
            entry('thin', { indexable: false }),
            entry('undeclared'),
            entry('ok'),
        ]);

        const items = await loadMacroExplainerRssItems(
            new Set([
                linkOf('thin'),
                linkOf('ok'),
                // 차트 가이드 주소도 선언돼 있어도 분류가 달라 싣지 않는다.
                `${SITE_URL}/guide/indicators/rsi`,
            ])
        );

        expect(items.map(item => item.link)).toEqual([linkOf('ok')]);
    });

    it('요약이 비어 있는 해설은 설명 없는 항목을 만들지 않고 뺀다', async () => {
        catalog([entry('blank', { summary: '' }), entry('ok')]);

        const items = await loadMacroExplainerRssItems(
            new Set([linkOf('blank'), linkOf('ok')])
        );

        expect(items.map(item => item.link)).toEqual([linkOf('ok')]);
    });

    it('갱신 시각을 읽을 수 없는 해설은 뺀다', async () => {
        catalog([entry('bad-date', { updatedAt: 'not-a-date' }), entry('ok')]);

        const items = await loadMacroExplainerRssItems(
            new Set([linkOf('bad-date'), linkOf('ok')])
        );

        expect(items.map(item => item.link)).toEqual([linkOf('ok')]);
    });

    it('갱신 시각이 늦은 해설이 먼저이고 최대 30건이다', async () => {
        const rows = Array.from({ length: 35 }, (_, index) =>
            entry(`e${index}`, {
                updatedAt: new Date(Date.UTC(2026, 11, 1, index)).toISOString(),
            })
        );
        catalog(rows);

        const items = await loadMacroExplainerRssItems(
            new Set(rows.map(row => linkOf(String(row.slug))))
        );

        expect(items).toHaveLength(MACRO_EXPLAINER_RSS_LIMIT);
        expect(items[0]?.link).toBe(linkOf('e34'));
    });

    it('카탈로그가 없거나 읽다 던져도 빈 배열이다', async () => {
        mocks.loadGuideCatalog.mockResolvedValueOnce(null);
        await expect(loadMacroExplainerRssItems(new Set())).resolves.toEqual(
            []
        );
        // 카탈로그가 없는 것은 오류가 아니라 정상 분기라 오류 로그를 남기지 않는다.
        expect(console.error).not.toHaveBeenCalled();

        mocks.loadGuideCatalog.mockRejectedValueOnce(new Error('db down'));
        await expect(loadMacroExplainerRssItems(new Set())).resolves.toEqual(
            []
        );
    });
});
