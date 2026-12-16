const mocks = vi.hoisted(() => ({
    loadAdjacentArticlesStatic: vi.fn(),
    loadMarketPreopenArticleStatic: vi.fn(),
    loadMarketArticleStatic: vi.fn(),
    shortenRevalidateForRuntimeDegrade: vi.fn(),
    shortenRevalidateForMissingPage: vi.fn(),
}));

vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    loadAdjacentArticlesStatic: mocks.loadAdjacentArticlesStatic,
    loadMarketPreopenArticleStatic: mocks.loadMarketPreopenArticleStatic,
    loadMarketArticleStatic: mocks.loadMarketArticleStatic,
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
vi.mock('@/views/market-daily/MarketPreopenArticlePage', () => ({
    MarketPreopenArticlePage: () => null,
}));
vi.mock('@/views/market-daily/MarketArticleUnavailablePage', () => ({
    MarketArticleUnavailablePage: () => null,
}));

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import {
    PREOPEN_ARTICLE_TITLE,
    dataOnlyPreopenRecord,
    preopenArticleRecord,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { collectJsonLdData } from '@/__tests__/utils/collectJsonLdData';
import { FIXTURE_PREOPEN_NARRATIVE } from '@/entities/market-article/__tests__/fixtures/usPreopenSnapshot';
import { MARKET_RSS_FEED_URL } from '@/shared/config/rssFeed';
import { SITE_URL } from '@/shared/lib/seo';
import { MarketArticleUnavailablePage } from '@/views/market-daily/MarketArticleUnavailablePage';
import { MarketPreopenArticlePage } from '@/views/market-daily/MarketPreopenArticlePage';
import MarketDailyPreopenRoute, {
    generateMetadata,
    generateStaticParams,
} from '../us/[date]/preopen/page';

const KO_URL = `${SITE_URL}/market/daily/us/2026-12-10/preopen`;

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

function found(article = preopenArticleRecord()) {
    mocks.loadMarketPreopenArticleStatic.mockResolvedValue({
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
    found();
});

describe('장 시작 전 글 라우트: ISR 설정', () => {
    it('정적 파라미터는 비어 있다(온디맨드 ISR)', async () => {
        await expect(generateStaticParams()).resolves.toEqual([]);
    });
});

describe('장 시작 전 글 라우트: 주소 검증은 DB를 읽기 전에 한다', () => {
    it.each([
        ['형식이 틀린 값', 'abc'],
        ['없는 달력 날짜', '2026-02-30'],
        ['가장 이른 날짜보다 앞', '2026-11-30'],
        ['미래 날짜', '2999-01-01'],
    ])('%s(%s)은 404이고 글을 읽지 않는다', async (_label, date) => {
        await expect(generateMetadata(params(date))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        await expect(MarketDailyPreopenRoute(params(date))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        expect(mocks.loadMarketPreopenArticleStatic).not.toHaveBeenCalled();
        expect(notFound).toHaveBeenCalled();
    });

    it('글이 없으면 404다 — 메타데이터도 페이지도', async () => {
        mocks.loadMarketPreopenArticleStatic.mockResolvedValue({
            status: 'missing',
        });

        await expect(generateMetadata(params('2026-12-10'))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        await expect(
            MarketDailyPreopenRoute(params('2026-12-10'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
    });

    it('발행에 실패한 글(failed)도 404다', async () => {
        found(preopenArticleRecord({ status: 'failed', indexable: false }));

        await expect(generateMetadata(params('2026-12-10'))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        await expect(
            MarketDailyPreopenRoute(params('2026-12-10'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
    });

    // 404에 라우트 revalidate(24h)가 실리면 엣지가 하루 동안 404를 내준다. 핀은 notFound가 던지기 전에 걸려야 한다.
    function recordPinThenNotFound(): string[] {
        const order: string[] = [];
        mocks.shortenRevalidateForMissingPage.mockImplementation(async () => {
            order.push('pin');
        });
        vi.mocked(notFound).mockImplementationOnce(() => {
            order.push('notFound');
            throw new Error('NEXT_NOT_FOUND');
        });
        return order;
    }

    it('아직 발행 전인 미래 날짜의 404는 notFound 전에 짧은 수명을 건다', async () => {
        const order = recordPinThenNotFound();

        await expect(
            MarketDailyPreopenRoute(params('2999-01-01'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
        expect(order).toEqual(['pin', 'notFound']);
    });

    it('글이 없는 날짜의 404도 notFound 전에 짧은 수명을 건다', async () => {
        mocks.loadMarketPreopenArticleStatic.mockResolvedValue({
            status: 'missing',
        });
        const order = recordPinThenNotFound();

        await expect(
            MarketDailyPreopenRoute(params('2026-12-10'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
        expect(order).toEqual(['pin', 'notFound']);
    });

    it('발행에 실패한 글(failed)의 404도 notFound 전에 짧은 수명을 건다', async () => {
        found(preopenArticleRecord({ status: 'failed', indexable: false }));
        const order = recordPinThenNotFound();

        await expect(
            MarketDailyPreopenRoute(params('2026-12-10'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
        expect(order).toEqual(['pin', 'notFound']);
    });

    it('글이 있으면 404용 짧은 수명을 걸지 않는다', async () => {
        await MarketDailyPreopenRoute(params('2026-12-10'));

        expect(mocks.shortenRevalidateForMissingPage).not.toHaveBeenCalled();
    });

    it('마감 글 읽기 경로는 쓰지 않는다(같은 날짜의 마감 글이 있어도 장 시작 전 글이 아니다)', async () => {
        await MarketDailyPreopenRoute(params('2026-12-10'));

        expect(mocks.loadMarketArticleStatic).not.toHaveBeenCalled();
    });
});

describe('장 시작 전 글 라우트: 메타데이터', () => {
    it('색인 대상 글: index, /preopen 자기 주소 canonical, 날짜가 든 제목, 요약 설명', async () => {
        const metadata = await generateMetadata(params('2026-12-10'));

        expect(robotsOf(metadata)).toMatchObject({ index: true, follow: true });
        expect(metadata.alternates?.canonical).toBe(KO_URL);
        expect(metadata.title).toEqual({ absolute: PREOPEN_ARTICLE_TITLE });
        expect(metadata.description).toBe(FIXTURE_PREOPEN_NARRATIVE.summary);
        expect(metadata.openGraph).toMatchObject({
            type: 'article',
            url: KO_URL,
        });
    });

    it('표만 있는 글(data_only)은 noindex이고 설명은 날짜가 든 개장 전 고정 문구다', async () => {
        found(dataOnlyPreopenRecord());

        const metadata = await generateMetadata(params('2026-12-10'));

        expect(robotsOf(metadata)).toMatchObject({
            index: false,
            follow: true,
        });
        expect(metadata.description).toContain('2026년 12월 10일');
        expect(metadata.description).toContain('개장 전');
        expect(metadata.alternates?.canonical).toBe(KO_URL);
    });

    it('발행됐어도 SEO 점검에 걸린 글(indexable=false)은 noindex다', async () => {
        found(preopenArticleRecord({ indexable: false }));

        expect(
            robotsOf(await generateMetadata(params('2026-12-10')))
        ).toMatchObject({ index: false });
    });

    it.each(['en', 'ja', 'zh'])(
        '%s 주소: noindex이고 canonical은 한국어 주소다',
        async locale => {
            const metadata = await generateMetadata(
                params('2026-12-10', locale)
            );

            expect(robotsOf(metadata)).toMatchObject({
                index: false,
                follow: true,
            });
            expect(metadata.alternates?.canonical).toBe(KO_URL);
            expect(metadata.alternates).not.toHaveProperty('languages');
        }
    );

    it('읽기에 실패하면(degraded) 404가 아니라 허브 제목의 noindex 메타다', async () => {
        mocks.loadMarketPreopenArticleStatic.mockResolvedValue({
            status: 'degraded',
        });

        const metadata = await generateMetadata(params('2026-12-10'));

        expect(robotsOf(metadata)).toMatchObject({ index: false });
        expect(metadata.title).toEqual({ absolute: '증시 시황' });
        expect(metadata.alternates?.canonical).toBe(KO_URL);
    });
});

describe('장 시작 전 글 라우트: 본문과 구조화 데이터', () => {
    it('색인 대상 한국어 글: Article과 BreadcrumbList를 /preopen 주소로 내고 뷰에 글과 로케일을 넘긴다', async () => {
        const tree = await MarketDailyPreopenRoute(params('2026-12-10'));

        const data = collectJsonLdData(tree);
        expect(data.map(item => item['@type'])).toEqual([
            'NewsArticle',
            'BreadcrumbList',
        ]);
        expect(data[0]).toMatchObject({
            headline: PREOPEN_ARTICLE_TITLE,
            url: KO_URL,
            datePublished: '2026-12-10T13:21:07.123Z',
        });
        const crumbs = data[1]?.itemListElement as { item: string }[];
        expect(crumbs.at(-1)?.item).toBe(KO_URL);
        const view = find(tree, MarketPreopenArticlePage);
        expect(view?.props).toMatchObject({ locale: 'ko' });
        expect(
            (view?.props as { article: { slug: string; kind: string } }).article
        ).toMatchObject({ slug: '2026-12-10', kind: 'preopen' });
    });

    it('구조화 데이터의 설명은 메타 설명과 같은 문장이다', async () => {
        const metadata = await generateMetadata(params('2026-12-10'));
        const tree = await MarketDailyPreopenRoute(params('2026-12-10'));

        expect(collectJsonLdData(tree)[0]?.description).toBe(
            metadata.description
        );
    });

    it('표만 있는 글은 구조화 데이터를 내지 않는다(noindex와 같은 술어)', async () => {
        found(dataOnlyPreopenRecord());

        const tree = await MarketDailyPreopenRoute(params('2026-12-10'));

        expect(collectJsonLdData(tree)).toEqual([]);
        expect(find(tree, MarketPreopenArticlePage)).toBeDefined();
    });

    it('점검에 걸린 글과 다른 로케일 주소도 구조화 데이터를 내지 않는다', async () => {
        found(preopenArticleRecord({ indexable: false }));
        expect(
            collectJsonLdData(
                await MarketDailyPreopenRoute(params('2026-12-10'))
            )
        ).toEqual([]);

        found();
        const english = await MarketDailyPreopenRoute(
            params('2026-12-10', 'en')
        );
        expect(collectJsonLdData(english)).toEqual([]);
        expect(
            (
                find(english, MarketPreopenArticlePage)?.props as {
                    locale: string;
                }
            ).locale
        ).toBe('en');
    });

    it('읽기에 실패하면 안내 화면을 그리고 이 렌더의 재생성 주기를 낮춘다', async () => {
        mocks.loadMarketPreopenArticleStatic.mockResolvedValue({
            status: 'degraded',
        });

        const tree = await MarketDailyPreopenRoute(params('2026-12-10'));

        expect(mocks.shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(
            1
        );
        expect(isValidElement(tree) && tree.type).toBe(
            MarketArticleUnavailablePage
        );
        expect(collectJsonLdData(tree)).toEqual([]);
    });

    it('정상 렌더는 재생성 주기를 낮추지 않는다', async () => {
        await MarketDailyPreopenRoute(params('2026-12-10'));

        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });
});

describe('미국 개장 전 글 라우트: 이웃 글 링크와 RSS 발견 링크', () => {
    const ADJACENT = {
        previous: {
            kind: 'preopen' as const,
            market: 'us' as const,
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

        const tree = await MarketDailyPreopenRoute(params('2026-12-10'));

        expect(mocks.loadAdjacentArticlesStatic).toHaveBeenCalledWith(
            { kind: 'preopen', market: 'us', locale: 'ko' },
            '2026-12-10'
        );
        expect(find(tree, MarketPreopenArticlePage)?.props).toMatchObject({
            adjacent: ADJACENT,
        });
    });

    it('이웃을 읽지 못해도 글은 그리되 링크만 뺀다(재생성 주기는 낮추지 않는다)', async () => {
        mocks.loadAdjacentArticlesStatic.mockResolvedValue({
            status: 'degraded',
        });

        const tree = await MarketDailyPreopenRoute(params('2026-12-10'));

        expect(
            (
                find(tree, MarketPreopenArticlePage)?.props as {
                    adjacent?: unknown;
                }
            ).adjacent
        ).toBeUndefined();
        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });

    it('색인 대상 한국어 글에는 시장 RSS 발견 링크를 걸고 canonical은 그대로다', async () => {
        const metadata = await generateMetadata(params('2026-12-10'));

        expect(metadata.alternates?.types).toEqual({
            'application/rss+xml': MARKET_RSS_FEED_URL,
        });
        expect(metadata.alternates?.canonical).toBe(KO_URL);
    });

    it('표만 있는 글(noindex)과 다른 로케일에는 RSS 발견 링크가 없다', async () => {
        found(dataOnlyPreopenRecord());
        const dataOnly = await generateMetadata(params('2026-12-10'));
        found();
        const english = await generateMetadata(params('2026-12-10', 'en'));

        expect(dataOnly.alternates).not.toHaveProperty('types');
        expect(english.alternates).not.toHaveProperty('types');
    });
});
