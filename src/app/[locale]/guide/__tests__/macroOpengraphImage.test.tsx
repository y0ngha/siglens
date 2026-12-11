// @vitest-environment node
const { mockImageResponse, mockLoadGuideCatalog } = vi.hoisted(() => ({
    mockImageResponse: vi.fn(),
    mockLoadGuideCatalog: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/og', () => ({
    ImageResponse: vi.fn().mockImplementation(function (
        jsx: unknown,
        opts: unknown
    ) {
        mockImageResponse(jsx, opts);
        return {};
    }),
}));
vi.mock('@/entities/og-image/server/loadOgFont', () => ({
    loadOgFont: vi.fn().mockResolvedValue(null),
}));
vi.mock('@/entities/guide/api', () => ({
    loadGuideCatalog: mockLoadGuideCatalog,
}));

import EntryImage, {
    generateStaticParams as entryStaticParams,
} from '@/app/[locale]/guide/[category]/[slug]/opengraph-image';
import CategoryImage, {
    generateStaticParams as categoryStaticParams,
} from '@/app/[locale]/guide/[category]/opengraph-image';
import { guideEntryMetadata } from '@/app/[locale]/guide/_lib/guideRoute';
import type { GuideEntry } from '@/entities/guide/types';
import { SITE_URL } from '@/shared/lib/seo';

const entry = (patch: Partial<GuideEntry>): GuideEntry =>
    ({
        slug: 'fomc',
        category: 'macro',
        seoTitle: 'FOMC란? 뜻과 보는 법',
        seoDescription: '설명',
        indexable: true,
        ...patch,
    }) as GuideEntry;

function rendered(): string {
    return JSON.stringify(mockImageResponse.mock.lastCall?.[0]);
}

describe('시장 용어 해설 opengraph-image', () => {
    beforeEach(() => {
        mockImageResponse.mockClear();
        mockLoadGuideCatalog.mockReset();
    });

    it('항목: 페이지 SEO 제목을 그린다', async () => {
        mockLoadGuideCatalog.mockResolvedValue({ entries: [entry({})] });

        await EntryImage({
            params: Promise.resolve({
                locale: 'ko',
                category: 'macro',
                slug: 'fomc',
            }),
        });

        expect(rendered()).toContain('FOMC란? 뜻과 보는 법');
    });

    it('항목: 카탈로그를 못 읽으면 503 no-store이고 이미지를 그리지 않는다', async () => {
        mockLoadGuideCatalog.mockResolvedValue(null);

        const response = (await EntryImage({
            params: Promise.resolve({
                locale: 'ko',
                category: 'macro',
                slug: 'fomc',
            }),
        })) as Response;

        expect(response.status).toBe(503);
        expect(response.headers.get('cache-control')).toBe('no-store');
        expect(mockImageResponse).not.toHaveBeenCalled();
    });

    it('항목: macro가 아닌 분류나 없는 항목은 404다', async () => {
        mockLoadGuideCatalog.mockResolvedValue({
            entries: [
                entry({}),
                entry({ category: 'indicators', slug: 'rsi' }),
            ],
        });
        const params = (category: string, slug: string) => ({
            params: Promise.resolve({ locale: 'ko', category, slug }),
        });

        await expect(EntryImage(params('indicators', 'rsi'))).rejects.toThrow();
        await expect(EntryImage(params('macro', 'nope'))).rejects.toThrow();
    });

    it('분류: macro는 분류 제목을 그리고 다른 분류는 404다', async () => {
        await CategoryImage({
            params: Promise.resolve({ locale: 'ko', category: 'macro' }),
        });
        expect(rendered()).toMatch(/[가-힣]/);

        await expect(
            CategoryImage({
                params: Promise.resolve({
                    locale: 'ko',
                    category: 'indicators',
                }),
            })
        ).rejects.toThrow();
    });
});

describe('opengraph-image generateStaticParams', () => {
    it('빈 배열이라 on-demand ISR로 남는다', async () => {
        expect(await entryStaticParams()).toEqual([]);
        expect(await categoryStaticParams()).toEqual([]);
    });
});

describe('guideEntryMetadata의 공유 이미지', () => {
    const params = Promise.resolve({ locale: 'ko' });
    const imageOf = async (patch: Partial<GuideEntry>) => {
        const metadata = await guideEntryMetadata({
            params,
            locale: 'ko',
            entry: entry(patch),
        });
        return metadata.twitter?.images;
    };

    it('macro 항목은 자기 opengraph-image를, 다른 분류는 공용 이미지를 가리킨다', async () => {
        expect(await imageOf({})).toEqual([
            `${SITE_URL}/ko/guide/macro/fomc/opengraph-image`,
        ]);
        expect(await imageOf({ category: 'indicators', slug: 'rsi' })).toEqual([
            '/og-image.png',
        ]);
    });
});
