// @vitest-environment node
const { mockImageResponse } = vi.hoisted(() => ({
    mockImageResponse: vi.fn(),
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

import KrHubImage from '@/app/[locale]/market/daily/kr/opengraph-image';
import DailyHubImage from '@/app/[locale]/market/daily/opengraph-image';
import UsHubImage from '@/app/[locale]/market/daily/us/opengraph-image';
import ExpectationsImage from '@/app/[locale]/market/expectations/opengraph-image';
import IssuesKrImage from '@/app/[locale]/market/issues/kr/opengraph-image';
import IssuesImage from '@/app/[locale]/market/issues/opengraph-image';
import MarketKrImage from '@/app/[locale]/market/kr/opengraph-image';
import MarketImage from '@/app/[locale]/market/opengraph-image';
import ko from '../../../../../messages/ko.json';

function rendered(): string {
    return JSON.stringify(mockImageResponse.mock.lastCall?.[0]);
}

const localeParams = (locale: string) => ({
    params: Promise.resolve({ locale }),
});

describe('시장 허브 opengraph-image', () => {
    beforeEach(() => mockImageResponse.mockClear());

    it.each([
        ['/market/daily', DailyHubImage, '미국 증시 마감 시황 모음'],
        ['/market/daily/us', UsHubImage, '미국 증시 마감 시황 모음'],
        ['/market/daily/kr', KrHubImage, '코스피 마감 시황 모음'],
        ['/market/issues', IssuesImage, '시장을 움직인 주요 이슈'],
        ['/market/issues/kr', IssuesKrImage, '한국 시장을 움직인 주요 이슈'],
        ['/market/expectations', ExpectationsImage, '시장 기대'],
    ] as const)('%s: 페이지 제목을 그린다', async (_path, Image, title) => {
        await Image();

        expect(rendered()).toContain(title);
        const [, opts] = mockImageResponse.mock.lastCall as [
            unknown,
            { width: number; height: number; headers: Record<string, string> },
        ];
        expect([opts.width, opts.height]).toEqual([1200, 630]);
        expect(opts.headers['cache-control']).toMatch(/s-maxage=\d+/);
    });

    it('/market과 /market/kr는 로케일별 제목을 그린다', async () => {
        await MarketImage(localeParams('ko'));
        const usKo = rendered();
        await MarketKrImage(localeParams('ko'));
        const krKo = rendered();
        await MarketImage(localeParams('en'));
        const usEn = rendered();

        expect(usKo).toContain(ko.shared.seo.market.us.title);
        expect(krKo).toContain(ko.shared.seo.market.kr.title);
        expect(usEn).not.toContain(ko.shared.seo.market.us.title);
    });
});
