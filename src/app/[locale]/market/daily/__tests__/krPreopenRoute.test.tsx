const mocks = vi.hoisted(() => ({
    loadAdjacentArticlesStatic: vi.fn(),
    loadKrMarketPreopenArticleStatic: vi.fn(),
    loadMarketPreopenArticleStatic: vi.fn(),
    resolveRelatedGuides: vi.fn(),
    shortenRevalidateForRuntimeDegrade: vi.fn(),
    shortenRevalidateForMissingPage: vi.fn(),
}));

vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    loadAdjacentArticlesStatic: mocks.loadAdjacentArticlesStatic,
    loadKrMarketPreopenArticleStatic: mocks.loadKrMarketPreopenArticleStatic,
    loadMarketPreopenArticleStatic: mocks.loadMarketPreopenArticleStatic,
}));
vi.mock('@/app/[locale]/market/daily/_lib/resolveRelatedGuides', () => ({
    resolveRelatedGuides: mocks.resolveRelatedGuides,
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade:
        mocks.shortenRevalidateForRuntimeDegrade,
    shortenRevalidateForMissingPage: mocks.shortenRevalidateForMissingPage,
}));
vi.mock('next/navigation', () => ({
    notFound: vi.fn(() => {
        throw new Error('NEXT_NOT_FOUND');
    }),
}));
/** 뷰는 `views/market-daily` 스위트가 검사한다. 여기서는 라우트가 넘기는 props와 구조화 데이터만 본다. */
vi.mock('@/views/market-daily/MarketKrPreopenArticlePage', () => ({
    MarketKrPreopenArticlePage: () => null,
}));
vi.mock('@/views/market-daily/MarketArticleUnavailablePage', () => ({
    MarketArticleUnavailablePage: () => null,
}));

import type { Metadata } from 'next';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import {
    KR_PREOPEN_ARTICLE_TITLE,
    dataOnlyKrPreopenRecord,
    krPreopenArticleRecord,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { collectJsonLdData } from '@/__tests__/utils/collectJsonLdData';
import { KR_LONG_NARRATIVE } from '@/entities/market-article/__tests__/fixtures/krSnapshots';
import { MARKET_RSS_FEED_URL } from '@/shared/config/rssFeed';
import { SITE_URL } from '@/shared/lib/seo';
import { MarketArticleUnavailablePage } from '@/views/market-daily/MarketArticleUnavailablePage';
import { MarketKrPreopenArticlePage } from '@/views/market-daily/MarketKrPreopenArticlePage';
import MarketDailyKrPreopenRoute, {
    generateMetadata,
    generateStaticParams,
} from '../kr/[date]/preopen/page';

const KO_URL = `${SITE_URL}/market/daily/kr/2026-12-11/preopen`;

const params = (date: string, locale = 'ko') => ({
    params: Promise.resolve({ locale, date }),
});

function robotsOf(metadata: Metadata) {
    return metadata.robots as { index: boolean; follow: boolean };
}

function find(node: ReactNode, type: unknown): ReactElement | undefined {
    if (Array.isArray(node)) {
        for (const child of node) {
            const hit = find(child, type);
            if (hit !== undefined) return hit;
        }
        return undefined;
    }
    if (!isValidElement(node)) return undefined;
    if (node.type === type) return node;
    return find((node.props as { children?: ReactNode }).children, type);
}

function found(article = krPreopenArticleRecord()) {
    mocks.loadKrMarketPreopenArticleStatic.mockResolvedValue({
        status: 'found',
        value: article,
    });
}

beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadAdjacentArticlesStatic.mockResolvedValue({
        status: 'found',
        value: { previous: null, next: null },
    });
    // 한국 날짜 12월 11일 정오 KST. 주소 검증이 "오늘" 날짜를 본다.
    vi.useFakeTimers({
        toFake: ['Date'],
        now: new Date('2026-12-11T03:00:00Z'),
    });
    mocks.resolveRelatedGuides.mockResolvedValue([]);
    found();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('한국 장 시작 전 글 라우트: ISR 설정', () => {
    it('정적 파라미터는 비어 있다(온디맨드 ISR)', async () => {
        await expect(generateStaticParams()).resolves.toEqual([]);
    });
});

describe('한국 장 시작 전 글 라우트: 주소 검증은 DB를 읽기 전에 한다', () => {
    it.each([
        ['형식이 틀린 값', 'abc'],
        ['없는 달력 날짜', '2026-02-30'],
        ['가장 이른 날짜보다 앞', '2026-11-30'],
        ['미래 날짜', '2026-12-12'],
    ])('%s(%s)은 404이고 글을 읽지 않는다', async (_label, date) => {
        await expect(generateMetadata(params(date))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        await expect(MarketDailyKrPreopenRoute(params(date))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        // 한국 글 로더는 날짜 검증을 통과해야만 호출된다(로더 자체의 검증과 별개로 라우트가 먼저 거른다).
        expect(mocks.loadKrMarketPreopenArticleStatic).not.toHaveBeenCalled();
    });

    it('한국 날짜 오전(UTC로는 전날)에도 그날 글은 미래가 아니다', async () => {
        vi.setSystemTime(new Date('2026-12-10T23:30:00Z'));

        const metadata = await generateMetadata(params('2026-12-11'));

        expect(robotsOf(metadata)).toMatchObject({ index: true });
    });

    it('글이 없으면 404다 — 메타데이터도 페이지도', async () => {
        mocks.loadKrMarketPreopenArticleStatic.mockResolvedValue({
            status: 'missing',
        });

        await expect(generateMetadata(params('2026-12-11'))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        await expect(
            MarketDailyKrPreopenRoute(params('2026-12-11'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
    });

    it('발행에 실패한 글(failed)도 404다', async () => {
        found(krPreopenArticleRecord({ status: 'failed', indexable: false }));

        await expect(
            MarketDailyKrPreopenRoute(params('2026-12-11'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
    });

    it('마감 글 읽기 경로는 쓰지 않는다(같은 날짜의 마감 글이 있어도 장 시작 전 글이 아니다)', async () => {
        await MarketDailyKrPreopenRoute(params('2026-12-11'));

        expect(mocks.loadMarketPreopenArticleStatic).not.toHaveBeenCalled();
    });
});

describe('한국 장 시작 전 글 라우트: 메타데이터', () => {
    it('색인 대상 글: index, /kr/…/preopen 자기 주소 canonical, 날짜가 든 제목, 요약 설명', async () => {
        const metadata = await generateMetadata(params('2026-12-11'));

        expect(robotsOf(metadata)).toMatchObject({ index: true, follow: true });
        expect(metadata.alternates?.canonical).toBe(KO_URL);
        expect(metadata.title).toEqual({ absolute: KR_PREOPEN_ARTICLE_TITLE });
        expect(metadata.description).toBe(KR_LONG_NARRATIVE.summary);
        expect(metadata.openGraph).toMatchObject({
            type: 'article',
            url: KO_URL,
        });
    });

    it('표만 있는 글(data_only)은 noindex이고 설명은 날짜가 든 한국 증시 개장 전 고정 문구다', async () => {
        found(dataOnlyKrPreopenRecord());

        const metadata = await generateMetadata(params('2026-12-11'));

        expect(robotsOf(metadata)).toMatchObject({ index: false });
        expect(metadata.description).toContain('2026년 12월 11일');
        expect(metadata.description).toContain('개장 전');
    });

    it('발행됐어도 SEO 점검에 걸린 글(indexable=false)은 noindex다', async () => {
        found(krPreopenArticleRecord({ indexable: false }));

        expect(
            robotsOf(await generateMetadata(params('2026-12-11')))
        ).toMatchObject({ index: false });
    });

    it.each(['en', 'ja', 'zh'])(
        '%s 주소: noindex이고 canonical은 한국어 주소다',
        async locale => {
            const metadata = await generateMetadata(
                params('2026-12-11', locale)
            );

            expect({
                robots: robotsOf(metadata),
                canonical: metadata.alternates?.canonical,
            }).toEqual({
                robots: expect.objectContaining({ index: false }),
                canonical: KO_URL,
            });
        }
    );

    it('읽기에 실패하면(degraded) 404가 아니라 허브 제목의 noindex 메타다', async () => {
        mocks.loadKrMarketPreopenArticleStatic.mockResolvedValue({
            status: 'degraded',
        });

        const metadata = await generateMetadata(params('2026-12-11'));

        expect(robotsOf(metadata)).toMatchObject({ index: false });
        expect(metadata.alternates?.canonical).toBe(KO_URL);
    });
});

describe('한국 장 시작 전 글 라우트: 본문과 구조화 데이터', () => {
    it('색인 대상 한국어 글: Article과 BreadcrumbList를 /kr/…/preopen 주소로 내고 뷰에 글과 로케일을 넘긴다', async () => {
        const tree = await MarketDailyKrPreopenRoute(params('2026-12-11'));

        const data = collectJsonLdData(tree);
        expect(data.map(item => item['@type'])).toEqual([
            'NewsArticle',
            'BreadcrumbList',
        ]);
        expect(data[0]).toMatchObject({
            headline: KR_PREOPEN_ARTICLE_TITLE,
            url: KO_URL,
            datePublished: '2026-12-10T23:06:07.123Z',
        });
        const crumbs = data[1]?.itemListElement as { item: string }[];
        expect(crumbs.at(-1)?.item).toBe(KO_URL);
        const view = find(tree, MarketKrPreopenArticlePage);
        expect(view?.props).toMatchObject({ locale: 'ko' });
        expect(
            (view?.props as { article: { slug: string; market: string } })
                .article
        ).toMatchObject({ slug: '2026-12-11', market: 'kr', kind: 'preopen' });
    });

    it('구조화 데이터의 설명은 메타 설명과 같은 문장이다', async () => {
        const metadata = await generateMetadata(params('2026-12-11'));
        const tree = await MarketDailyKrPreopenRoute(params('2026-12-11'));

        expect(collectJsonLdData(tree)[0]?.description).toBe(
            metadata.description
        );
    });

    it('표만 있는 글은 구조화 데이터를 내지 않는다(noindex와 같은 술어)', async () => {
        found(dataOnlyKrPreopenRecord());

        const tree = await MarketDailyKrPreopenRoute(params('2026-12-11'));

        expect(collectJsonLdData(tree)).toEqual([]);
        expect(find(tree, MarketKrPreopenArticlePage)).toBeDefined();
    });

    it('다른 로케일 주소는 구조화 데이터를 내지 않는다', async () => {
        const tree = await MarketDailyKrPreopenRoute(
            params('2026-12-11', 'en')
        );

        expect(collectJsonLdData(tree)).toEqual([]);
        expect(
            (
                find(tree, MarketKrPreopenArticlePage)?.props as {
                    locale: string;
                }
            ).locale
        ).toBe('en');
    });

    it('용어 해설은 오늘 일정의 지표 행으로 찾아 뷰에 넘긴다', async () => {
        mocks.resolveRelatedGuides.mockResolvedValue([
            { slug: 'unemployment-rate', title: '실업률' },
        ]);

        const tree = await MarketDailyKrPreopenRoute(params('2026-12-11'));

        expect({
            asked: (
                mocks.resolveRelatedGuides.mock.calls.find(([rows]) =>
                    Array.isArray(rows)
                )?.[0] as { event: string }[]
            ).map(row => row.event),
            passed: (
                find(tree, MarketKrPreopenArticlePage)?.props as {
                    relatedGuides: unknown[];
                }
            ).relatedGuides,
        }).toEqual({
            asked: ['Unemployment Rate'],
            passed: [{ slug: 'unemployment-rate', title: '실업률' }],
        });
    });

    it('읽기에 실패하면 안내 화면을 그리고 이 렌더의 재생성 주기를 낮춘다', async () => {
        mocks.loadKrMarketPreopenArticleStatic.mockResolvedValue({
            status: 'degraded',
        });

        const tree = await MarketDailyKrPreopenRoute(params('2026-12-11'));

        expect(mocks.shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(
            1
        );
        expect(isValidElement(tree) && tree.type).toBe(
            MarketArticleUnavailablePage
        );
    });

    it('정상 렌더는 재생성 주기를 낮추지 않는다', async () => {
        await MarketDailyKrPreopenRoute(params('2026-12-11'));

        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });
});

describe('한국 개장 전 글 라우트: 이웃 글 링크와 RSS 발견 링크', () => {
    const ADJACENT = {
        previous: {
            kind: 'preopen' as const,
            market: 'kr' as const,
            slug: '2026-12-08',
            sessionDate: '2026-12-08',
        },
        next: null,
    };

    it('같은 시장·같은 종류 범위와 글의 세션 날짜로 이웃을 읽어 뷰에 넘긴다', async () => {
        mocks.loadAdjacentArticlesStatic.mockResolvedValue({
            status: 'found',
            value: ADJACENT,
        });

        const tree = await MarketDailyKrPreopenRoute(params('2026-12-11'));

        expect(mocks.loadAdjacentArticlesStatic).toHaveBeenCalledWith(
            { kind: 'preopen', market: 'kr', locale: 'ko' },
            '2026-12-11'
        );
        expect(find(tree, MarketKrPreopenArticlePage)?.props).toMatchObject({
            adjacent: ADJACENT,
        });
    });

    it('이웃을 읽지 못해도 글은 그리되 링크만 뺀다(재생성 주기는 낮추지 않는다)', async () => {
        mocks.loadAdjacentArticlesStatic.mockResolvedValue({
            status: 'degraded',
        });

        const tree = await MarketDailyKrPreopenRoute(params('2026-12-11'));

        expect(
            (
                find(tree, MarketKrPreopenArticlePage)?.props as {
                    adjacent?: unknown;
                }
            ).adjacent
        ).toBeUndefined();
        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });

    it('색인 대상 한국어 글에는 시장 RSS 발견 링크를 걸고 canonical은 그대로다', async () => {
        const metadata = await generateMetadata(params('2026-12-11'));

        expect(metadata.alternates?.types).toEqual({
            'application/rss+xml': MARKET_RSS_FEED_URL,
        });
        expect(metadata.alternates?.canonical).toBe(KO_URL);
    });

    it('표만 있는 글(noindex)과 다른 로케일에는 RSS 발견 링크가 없다', async () => {
        found(dataOnlyKrPreopenRecord());
        const dataOnly = await generateMetadata(params('2026-12-11'));
        found();
        const english = await generateMetadata(params('2026-12-11', 'en'));

        expect(dataOnly.alternates).not.toHaveProperty('types');
        expect(english.alternates).not.toHaveProperty('types');
    });
});
