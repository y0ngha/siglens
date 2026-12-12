import { describe, expect, it } from 'vitest';
import {
    ARTICLE_TITLE,
    KR_ARTICLE_TITLE,
    PREOPEN_ARTICLE_TITLE,
    krCloseArticleRecord,
    krPreopenArticleRecord,
    marketArticleListItem,
    marketArticleRecord,
    preopenArticleRecord,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { seoSelfCheck } from '@/entities/market-article/lib/seoSelfCheck';
import { SITE_NAME } from '@/shared/config/brand';
import { ORGANIZATION_JSON_LD_ID, SITE_URL } from '@/shared/lib/seo';
import {
    buildMarketArticleJsonLd,
    buildMarketDailyBreadcrumbJsonLd,
    buildMarketDailyHubJsonLd,
} from '../lib/articleJsonLd';

const ARTICLE_URL = `${SITE_URL}/market/daily/us/2026-12-09`;

describe('buildMarketArticleJsonLd', () => {
    const article = marketArticleRecord();
    const jsonLd = buildMarketArticleJsonLd(article, '설명이에요.');

    it('NewsArticle이고 필수 필드(제목, 발행 시각, 주소)가 채워진다', () => {
        expect(jsonLd).toMatchObject({
            '@context': 'https://schema.org',
            '@type': 'NewsArticle',
            headline: ARTICLE_TITLE,
            description: '설명이에요.',
            url: ARTICLE_URL,
            datePublished: '2026-12-09T21:41:07.123Z',
            dateModified: '2026-12-09T21:41:07.500Z',
            inLanguage: 'ko',
        });
        expect(jsonLd.mainEntityOfPage).toEqual({
            '@type': 'WebPage',
            '@id': ARTICLE_URL,
        });
        expect(jsonLd.author).toMatchObject({ '@type': 'Organization' });
        expect(jsonLd.publisher).toEqual({
            '@type': 'Organization',
            '@id': ORGANIZATION_JSON_LD_ID,
            name: SITE_NAME,
            url: SITE_URL,
            logo: { '@type': 'ImageObject', url: `${SITE_URL}/icon512.png` },
        });
        expect(jsonLd.image).toBe(`${ARTICLE_URL}/opengraph-image`);
        expect(String(jsonLd.image)).toMatch(/^https:\/\//);
    });

    it('발행 전 SEO 자가 점검의 JSON-LD 필수 칸(headline, datePublished, url)을 모두 채운다', () => {
        const result = seoSelfCheck({
            title: ARTICLE_TITLE,
            description: article.summary,
            narrative: article.narrative,
            snapshot: article.data,
            internalLinkCount: 3,
            jsonLd: {
                headline: String(jsonLd.headline),
                datePublished: String(jsonLd.datePublished),
                url: String(jsonLd.url),
            },
            duplicateSession: false,
            similarity: null,
        });
        expect(result.reasons).not.toContain('jsonld_missing_field');
    });

    it('발행 시각을 모르면 요청 시각으로 채우지 않고 빈 값이라 자가 점검이 잡는다', () => {
        const noDate = buildMarketArticleJsonLd(
            marketArticleRecord({ publishedAt: null }),
            '설명이에요.'
        );
        expect(noDate.datePublished).toBe('');
    });
});

describe('buildMarketArticleJsonLd: 종류와 시장', () => {
    it.each([
        ['미국 장 시작 전', preopenArticleRecord()],
        ['한국 장 마감', krCloseArticleRecord()],
        ['한국 장 시작 전', krPreopenArticleRecord()],
    ])(
        '%s 글도 NewsArticle이고 게시자 이름·로고가 인라인이다',
        (_label, record) => {
            const jsonLd = buildMarketArticleJsonLd(record, '설명');

            expect(jsonLd['@type']).toBe('NewsArticle');
            expect(jsonLd.publisher).toMatchObject({
                '@id': ORGANIZATION_JSON_LD_ID,
                name: SITE_NAME,
                logo: { '@type': 'ImageObject' },
            });
        }
    );
});

describe('buildMarketDailyBreadcrumbJsonLd', () => {
    it('허브만이면 홈, 허브 두 칸이다', () => {
        const jsonLd = buildMarketDailyBreadcrumbJsonLd('미국 증시 마감 시황');
        expect(jsonLd.itemListElement).toEqual([
            expect.objectContaining({ position: 1, item: SITE_URL }),
            expect.objectContaining({
                position: 2,
                name: '미국 증시 마감 시황',
                item: `${SITE_URL}/market/daily/us`,
            }),
        ]);
    });

    it('글이면 홈, 허브, 글 세 칸이고 이름은 화면 브레드크럼과 같다(허브 제목, 글 제목)', () => {
        const jsonLd = buildMarketDailyBreadcrumbJsonLd(
            '미국 증시 마감 시황',
            marketArticleRecord()
        );
        expect(jsonLd.itemListElement).toEqual([
            expect.objectContaining({ position: 1 }),
            expect.objectContaining({ position: 2 }),
            expect.objectContaining({
                position: 3,
                name: ARTICLE_TITLE,
                item: ARTICLE_URL,
            }),
        ]);
    });
});

describe('buildMarketDailyHubJsonLd', () => {
    it('색인 대상 글만 ItemList에 싣는다(표만 있는 글, 점검에 걸린 글은 뺀다)', () => {
        const jsonLd = buildMarketDailyHubJsonLd({
            name: '미국 증시 마감 시황',
            description: '설명입니다.',
            items: [
                marketArticleListItem(),
                marketArticleListItem({
                    slug: '2026-12-08',
                    sessionDate: '2026-12-08',
                    indexable: false,
                }),
                marketArticleListItem({
                    slug: '2026-12-07',
                    sessionDate: '2026-12-07',
                    status: 'data_only',
                    indexable: false,
                }),
            ],
        });
        const list = jsonLd.mainEntity as {
            numberOfItems: number;
            itemListElement: { position: number; url: string }[];
        };
        expect(jsonLd['@type']).toBe('CollectionPage');
        expect(list.numberOfItems).toBe(1);
        expect(list.itemListElement).toEqual([
            expect.objectContaining({ position: 1, url: ARTICLE_URL }),
        ]);
    });
});

describe('장 시작 전 글의 구조화 데이터', () => {
    const PREOPEN_URL = `${SITE_URL}/market/daily/us/2026-12-10/preopen`;

    it('Article의 주소·id·mainEntityOfPage가 /preopen 주소다(같은 날짜 마감 글과 겹치지 않는다)', () => {
        const jsonLd = buildMarketArticleJsonLd(
            preopenArticleRecord(),
            '설명이에요.'
        );

        expect(jsonLd).toMatchObject({
            headline: PREOPEN_ARTICLE_TITLE,
            url: PREOPEN_URL,
            '@id': `${PREOPEN_URL}#article`,
            datePublished: '2026-12-10T13:21:07.123Z',
        });
        expect(jsonLd.mainEntityOfPage).toEqual({
            '@type': 'WebPage',
            '@id': PREOPEN_URL,
        });
    });

    it('브레드크럼의 마지막 항목이 /preopen 주소다', () => {
        const breadcrumb = buildMarketDailyBreadcrumbJsonLd(
            '미국 증시 마감 시황',
            preopenArticleRecord()
        );

        const items = breadcrumb.itemListElement as { item: string }[];
        expect(items.at(-1)?.item).toBe(PREOPEN_URL);
    });

    it('허브 목록은 종류에 맞는 주소로 싣는다', () => {
        const hub = buildMarketDailyHubJsonLd({
            name: '허브',
            description: '설명',
            items: [
                marketArticleListItem(),
                marketArticleListItem({
                    kind: 'preopen',
                    slug: '2026-12-10',
                }),
            ],
        });

        const list = hub.mainEntity as {
            itemListElement: { url: string }[];
        };
        expect(list.itemListElement.map(item => item.url)).toEqual([
            ARTICLE_URL,
            PREOPEN_URL,
        ]);
    });
});

describe('한국 글의 구조화 데이터', () => {
    const KR_URL = `${SITE_URL}/market/daily/kr/2026-12-11`;
    const KR_PREOPEN_URL = `${KR_URL}/preopen`;

    it('Article의 주소·id·mainEntityOfPage가 /kr/ 주소다(미국 글과 겹치지 않는다)', () => {
        const jsonLd = buildMarketArticleJsonLd(
            krCloseArticleRecord(),
            '설명이에요.'
        );

        expect(jsonLd).toMatchObject({
            headline: KR_ARTICLE_TITLE,
            url: KR_URL,
            '@id': `${KR_URL}#article`,
            datePublished: '2026-12-11T06:56:07.123Z',
        });
        expect(jsonLd.mainEntityOfPage).toEqual({
            '@type': 'WebPage',
            '@id': KR_URL,
        });
    });

    it('한국 개장 전 글 주소는 /kr/…/preopen이다', () => {
        const jsonLd = buildMarketArticleJsonLd(
            krPreopenArticleRecord(),
            '설명이에요.'
        );

        expect(jsonLd).toMatchObject({ url: KR_PREOPEN_URL });
    });

    it('브레드크럼의 마지막 항목이 한국 글 주소다', () => {
        const breadcrumb = buildMarketDailyBreadcrumbJsonLd(
            '증시 시황',
            krCloseArticleRecord()
        );

        const items = breadcrumb.itemListElement as { item: string }[];
        expect(items.at(-1)?.item).toBe(KR_URL);
    });

    it('허브 칸은 별칭(/market/daily)이 아니라 글의 시장 허브 canonical 주소다', () => {
        const hubOf = (jsonLd: Record<string, unknown>) =>
            (jsonLd.itemListElement as { item: string }[])[1]?.item;

        expect(
            hubOf(
                buildMarketDailyBreadcrumbJsonLd(
                    '증시 시황',
                    krCloseArticleRecord()
                )
            )
        ).toBe(`${SITE_URL}/market/daily/kr`);
        expect(
            hubOf(
                buildMarketDailyBreadcrumbJsonLd(
                    '증시 시황',
                    marketArticleRecord()
                )
            )
        ).toBe(`${SITE_URL}/market/daily/us`);
    });

    it('허브 목록은 시장에 맞는 주소로 싣는다', () => {
        const hub = buildMarketDailyHubJsonLd({
            name: '허브',
            description: '설명',
            items: [
                marketArticleListItem(),
                krCloseArticleRecord(),
                krPreopenArticleRecord(),
            ],
        });

        const list = hub.mainEntity as {
            itemListElement: { url: string }[];
        };
        expect(list.itemListElement.map(item => item.url)).toEqual([
            ARTICLE_URL,
            KR_URL,
            KR_PREOPEN_URL,
        ]);
    });

    it('한국 글도 발행 전 SEO 자가 점검의 JSON-LD 필수 칸을 모두 채운다', () => {
        const jsonLd = buildMarketArticleJsonLd(
            krCloseArticleRecord(),
            '설명이에요.'
        );

        expect(jsonLd).toMatchObject({
            headline: expect.any(String),
            datePublished: expect.any(String),
            url: expect.any(String),
        });
    });
});
