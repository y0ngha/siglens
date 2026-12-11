import type { Metadata } from 'next';
import { describe, expect, it } from 'vitest';
import {
    ARTICLE_TITLE,
    dataOnlyArticleRecord,
    marketArticleRecord,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { RSS_FEED_URL } from '@/shared/config/rssFeed';
import { SITE_URL } from '@/shared/lib/seo';
import {
    articleSeoDescription,
    buildDailyMetadata,
} from '../_lib/dailyMetadata';

const PATH = '/market/daily/us/2026-12-09';
const KO_URL = `${SITE_URL}${PATH}`;

function robotsOf(metadata: Metadata): {
    index: boolean;
    follow: boolean;
    googleBot: { index: boolean };
} {
    return metadata.robots as {
        index: boolean;
        follow: boolean;
        googleBot: { index: boolean };
    };
}

function build(
    overrides: Partial<Parameters<typeof buildDailyMetadata>[0]> = {}
): Metadata {
    return buildDailyMetadata({
        locale: 'ko',
        path: PATH,
        title: ARTICLE_TITLE,
        description: '설명이에요.',
        index: true,
        type: 'article',
        ...overrides,
    });
}

describe('buildDailyMetadata', () => {
    it('한국어 색인 대상: index, follow와 구글 미리보기 지시, 자기 주소 canonical, hreflang 없음', () => {
        const metadata = build();

        expect(robotsOf(metadata)).toMatchObject({
            index: true,
            follow: true,
            googleBot: { index: true, 'max-image-preview': 'large' },
        });
        expect(metadata.alternates).toEqual({ canonical: KO_URL });
        expect(metadata.alternates).not.toHaveProperty('languages');
    });

    it('글이면 og:type article에 발행·수정 시각을 싣는다', () => {
        const metadata = build({
            articleTimes: {
                publishedAt: '2026-12-09T21:41:07.123Z',
                updatedAt: '2026-12-09T21:41:07.500Z',
            },
        });

        expect(metadata.openGraph).toMatchObject({
            type: 'article',
            publishedTime: '2026-12-09T21:41:07.123Z',
            modifiedTime: '2026-12-09T21:41:07.500Z',
        });
    });

    it('발행 시각을 모르면 수정 시각만 싣는다', () => {
        const metadata = build({
            articleTimes: {
                publishedAt: null,
                updatedAt: '2026-12-09T21:41:07.500Z',
            },
        });

        expect(metadata.openGraph).toMatchObject({
            modifiedTime: '2026-12-09T21:41:07.500Z',
        });
        expect(metadata.openGraph).not.toHaveProperty('publishedTime');
    });

    it('허브(website)는 글 시각을 넘겨도 싣지 않는다', () => {
        const metadata = build({
            type: 'website',
            articleTimes: {
                publishedAt: '2026-12-09T21:41:07.123Z',
                updatedAt: '2026-12-09T21:41:07.500Z',
            },
        });

        expect(metadata.openGraph).not.toHaveProperty('publishedTime');
        expect(metadata.openGraph).not.toHaveProperty('modifiedTime');
    });

    it('한국어라도 색인 대상이 아니면(표만 있는 글, 점검에 걸린 글) noindex이고 canonical은 그대로 자기 주소다', () => {
        const metadata = build({ index: false });

        expect(robotsOf(metadata)).toMatchObject({
            index: false,
            follow: true,
            googleBot: { index: false },
        });
        expect(metadata.alternates).toEqual({ canonical: KO_URL });
    });

    it.each(['en', 'ja', 'zh'] as const)(
        '%s 주소는 색인 대상 글이어도 noindex이고 canonical은 한국어 주소다',
        locale => {
            const metadata = build({ locale, index: true });

            expect(robotsOf(metadata)).toMatchObject({
                index: false,
                follow: true,
                googleBot: { index: false },
            });
            expect(metadata.alternates).toEqual({ canonical: KO_URL });
        }
    );

    it('제목은 절대 제목(브랜드 접미사 없음)이고 소셜 카드에는 브랜드가 붙는다', () => {
        const metadata = build();

        expect(metadata.title).toEqual({ absolute: ARTICLE_TITLE });
        expect(metadata.openGraph).toMatchObject({
            type: 'article',
            title: `${ARTICLE_TITLE} | 시그렌즈`,
            description: '설명이에요.',
            url: KO_URL,
            locale: 'ko_KR',
        });
        expect(metadata.twitter).toMatchObject({
            title: `${ARTICLE_TITLE} | 시그렌즈`,
        });
    });

    it('absoluteTitle: false면 제목을 문자열로 넘겨 레이아웃 접미사를 받는다', () => {
        const metadata = build({ absoluteTitle: false });

        expect(metadata.title).toBe(ARTICLE_TITLE);
    });

    it('다른 로케일 주소의 소셜 카드도 한국어 주소와 한국어 로케일을 가리킨다(본문이 한국어다)', () => {
        const metadata = build({ locale: 'en' });

        expect(metadata.openGraph).toMatchObject({
            url: KO_URL,
            locale: 'ko_KR',
        });
    });

    it('설명은 항상 명시한다(루트 설명을 상속하지 않는다)', () => {
        expect(build({ description: '이 글의 설명이에요.' }).description).toBe(
            '이 글의 설명이에요.'
        );
    });

    it('허브의 RSS 발견 링크는 한국어 색인 대상일 때만 붙는다', () => {
        const rss = { 'application/rss+xml': RSS_FEED_URL };

        expect(
            build({ path: '/market/daily', withRssLink: true }).alternates
        ).toEqual({
            canonical: `${SITE_URL}/market/daily`,
            types: expect.objectContaining(rss),
        });
        expect(
            build({ path: '/market/daily', withRssLink: true, index: false })
                .alternates
        ).not.toHaveProperty('types');
        expect(
            build({ path: '/market/daily', withRssLink: true, locale: 'en' })
                .alternates
        ).not.toHaveProperty('types');
        // 글 페이지에는 RSS 링크를 붙이지 않는다.
        expect(build().alternates).not.toHaveProperty('types');
    });
});

describe('buildDailyMetadata — 공유 이미지', () => {
    const OWN = `${SITE_URL}/ko${PATH}/opengraph-image`;

    it('자기 opengraph-image 라우트가 있는 글은 그 주소를 og와 twitter에 싣는다', () => {
        const metadata = build({ ownImage: true });

        expect(metadata.openGraph?.images).toEqual([
            expect.objectContaining({ url: OWN }),
        ]);
        expect(metadata.twitter?.images).toEqual([OWN]);
    });

    it('라우트가 없는 화면은 공용 이미지를 쓴다', () => {
        expect(build().openGraph?.images).toEqual([
            expect.objectContaining({ url: '/og-image.png' }),
        ]);
    });
});

describe('articleSeoDescription', () => {
    const fallback = (date: string) => `${date} 표만 있는 글의 설명이에요.`;

    it('요약이 있으면 요약의 문장이다', () => {
        const article = marketArticleRecord();

        expect(articleSeoDescription(article, fallback)).toBe(article.summary);
    });

    it('표만 있는 글은 날짜가 든 고정 문구다', () => {
        expect(articleSeoDescription(dataOnlyArticleRecord(), fallback)).toBe(
            '2026년 12월 9일 표만 있는 글의 설명이에요.'
        );
    });
});
