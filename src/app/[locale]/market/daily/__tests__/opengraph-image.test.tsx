// @vitest-environment node
const { mockImageResponse, mocks } = vi.hoisted(() => ({
    mockImageResponse: vi.fn(),
    mocks: {
        resolveArticle: vi.fn(),
        resolvePreopenArticle: vi.fn(),
        resolveKrArticle: vi.fn(),
        resolveKrPreopenArticle: vi.fn(),
    },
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
vi.mock('@/app/[locale]/market/daily/_lib/resolveArticle', () => mocks);

import {
    krCloseArticleRecord,
    krPreopenArticleRecord,
    marketArticleRecord,
    preopenArticleRecord,
} from '@/__tests__/fixtures/marketArticleFixtures';
import KrImage from '../kr/[date]/opengraph-image';
import KrPreopenImage from '../kr/[date]/preopen/opengraph-image';
import UsImage from '../us/[date]/opengraph-image';
import UsPreopenImage from '../us/[date]/preopen/opengraph-image';

const params = (date: string) => ({
    params: Promise.resolve({ locale: 'ko', date }),
});

const found = (article: unknown) => ({ kind: 'found' as const, article });

function rendered(): string {
    return JSON.stringify(mockImageResponse.mock.lastCall?.[0]);
}

describe('시장 글 opengraph-image', () => {
    beforeEach(() => {
        mockImageResponse.mockClear();
        Object.values(mocks).forEach(mock => mock.mockReset());
    });

    it.each([
        ['미국 마감', UsImage, 'resolveArticle', marketArticleRecord()],
        [
            '미국 개장 전',
            UsPreopenImage,
            'resolvePreopenArticle',
            preopenArticleRecord(),
        ],
        ['한국 마감', KrImage, 'resolveKrArticle', krCloseArticleRecord()],
        [
            '한국 개장 전',
            KrPreopenImage,
            'resolveKrPreopenArticle',
            krPreopenArticleRecord(),
        ],
    ] as const)(
        '%s: 날짜와 제목과 핵심 움직임을 그린다',
        async (_label, Image, resolver, article) => {
            mocks[resolver].mockResolvedValue(found(article));

            await Image(params(article.slug));

            expect(mocks[resolver]).toHaveBeenCalledWith(article.slug);
            const out = rendered();
            expect(out).toContain(article.title);
            expect(out).toContain('2026년 12월');
            expect(out).toMatch(/[+-]?\d+\.\d{2}%/);
        }
    );

    it.each([
        ['미국 마감', UsImage, 'resolveArticle'],
        ['미국 개장 전', UsPreopenImage, 'resolvePreopenArticle'],
        ['한국 마감', KrImage, 'resolveKrArticle'],
        ['한국 개장 전', KrPreopenImage, 'resolveKrPreopenArticle'],
    ] as const)(
        '%s: 읽기에 실패하면 503과 Retry-After 300, no-store를 낸다(대체 이미지가 굳지 않게)',
        async (_label, Image, resolver) => {
            mocks[resolver].mockResolvedValue({
                kind: 'degraded',
                sessionDate: '2026-12-09',
            });

            const response = await Image(params('2026-12-09'));

            expect(response).toBeInstanceOf(Response);
            expect((response as Response).status).toBe(503);
            expect((response as Response).headers.get('retry-after')).toBe(
                '300'
            );
            expect((response as Response).headers.get('cache-control')).toBe(
                'no-store'
            );
            expect(mockImageResponse).not.toHaveBeenCalled();
        }
    );

    it('날짜가 틀렸거나 글이 없으면 resolver가 던진 404를 그대로 낸다', async () => {
        mocks.resolveKrArticle.mockRejectedValue(new Error('NEXT_NOT_FOUND'));

        await expect(KrImage(params('nope'))).rejects.toThrow('NEXT_NOT_FOUND');
    });

    it('1200x630으로 그리고 CDN이 캐시할 수 있는 헤더를 붙인다', async () => {
        mocks.resolveArticle.mockResolvedValue(found(marketArticleRecord()));

        await UsImage(params('2026-12-09'));

        const [, opts] = mockImageResponse.mock.lastCall as [
            unknown,
            { width: number; height: number; headers: Record<string, string> },
        ];
        expect([opts.width, opts.height]).toEqual([1200, 630]);
        expect(opts.headers['cache-control']).toMatch(/s-maxage=\d+/);
    });
});
