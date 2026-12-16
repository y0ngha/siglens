const mocks = vi.hoisted(() => ({
    loadAdjacentArticlesStatic: vi.fn(),
    loadMarketArticleStatic: vi.fn(),
    loadPublicIssueSlugSet: vi.fn(),
    shortenRevalidateForRuntimeDegrade: vi.fn(),
    shortenRevalidateForMissingPage: vi.fn(),
}));

vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    loadAdjacentArticlesStatic: mocks.loadAdjacentArticlesStatic,
    loadMarketArticleStatic: mocks.loadMarketArticleStatic,
}));
vi.mock('@/entities/market-issue/api/marketIssueStaticCache', () => ({
    loadPublicIssueSlugSet: mocks.loadPublicIssueSlugSet,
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
vi.mock('@/views/market-daily/MarketArticlePage', () => ({
    MarketArticlePage: () => null,
}));
vi.mock('@/views/market-daily/MarketArticleUnavailablePage', () => ({
    MarketArticleUnavailablePage: () => null,
}));

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import {
    ARTICLE_TITLE,
    dataOnlyArticleRecord,
    marketArticleRecord,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { collectJsonLdData } from '@/__tests__/utils/collectJsonLdData';
import { FIXTURE_NARRATIVE } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { MARKET_RSS_FEED_URL } from '@/shared/config/rssFeed';
import { SITE_URL } from '@/shared/lib/seo';
import { MarketArticlePage } from '@/views/market-daily/MarketArticlePage';
import { MarketArticleUnavailablePage } from '@/views/market-daily/MarketArticleUnavailablePage';
import MarketDailyArticleRoute, {
    generateMetadata,
    generateStaticParams,
} from '../us/[date]/page';

const KO_URL = `${SITE_URL}/market/daily/us/2026-12-09`;

const params = (date: string, locale = 'ko') => ({
    params: Promise.resolve({ locale, date }),
});

function robotsOf(metadata: Metadata) {
    return metadata.robots as { index: boolean; follow: boolean };
}

function find(node: ReactNode, type: unknown): ReactElement | undefined {
    if (Array.isArray(node)) {
        for (const child of node) {
            const found = find(child, type);
            if (found !== undefined) return found;
        }
        return undefined;
    }
    if (!isValidElement(node)) return undefined;
    if (node.type === type) return node;
    return find((node.props as { children?: ReactNode }).children, type);
}

function found(article = marketArticleRecord()) {
    mocks.loadMarketArticleStatic.mockResolvedValue({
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
    mocks.loadPublicIssueSlugSet.mockResolvedValue(new Set<string>());
    found();
});

describe('시장 글 라우트: ISR 설정', () => {
    // 재검증 주기(`revalidate`)가 리터럴이어야 한다는 규칙은 `codeRules` 가드가 소스에서 강제한다.
    it('정적 파라미터는 비어 있다(온디맨드 ISR: 글을 빌드에서 미리 굽지 않는다)', async () => {
        await expect(generateStaticParams()).resolves.toEqual([]);
    });
});

describe('시장 글 라우트: 주소 검증은 DB를 읽기 전에 한다', () => {
    it.each([
        ['형식이 틀린 값', 'abc'],
        ['없는 달력 날짜', '2026-02-30'],
        ['가장 이른 날짜보다 앞', '2026-11-30'],
        ['미래 날짜', '2999-01-01'],
        ['시각이 붙은 값', '2026-12-09T00:00:00'],
    ])('%s(%s)은 404이고 글을 읽지 않는다', async (_label, date) => {
        await expect(generateMetadata(params(date))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        await expect(MarketDailyArticleRoute(params(date))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        expect(mocks.loadMarketArticleStatic).not.toHaveBeenCalled();
        expect(notFound).toHaveBeenCalled();
    });

    it('글이 없으면 404다(빈 화면 200이 아니다) — 메타데이터도 페이지도', async () => {
        mocks.loadMarketArticleStatic.mockResolvedValue({ status: 'missing' });

        await expect(generateMetadata(params('2026-12-09'))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        await expect(
            MarketDailyArticleRoute(params('2026-12-09'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
        // 발행 전에 열린 주소의 404가 엣지에 하루 동안 남지 않게 짧은 수명을 건다.
        expect(mocks.shortenRevalidateForMissingPage).toHaveBeenCalled();
    });

    it('발행에 실패한 글(failed)도 404다', async () => {
        found(marketArticleRecord({ status: 'failed', indexable: false }));

        await expect(generateMetadata(params('2026-12-09'))).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        await expect(
            MarketDailyArticleRoute(params('2026-12-09'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
    });
});

describe('시장 글 라우트: 메타데이터', () => {
    it('색인 대상 글: index, 자기 주소 canonical, 날짜가 든 제목, 요약 설명', async () => {
        const metadata = await generateMetadata(params('2026-12-09'));

        expect(robotsOf(metadata)).toMatchObject({ index: true, follow: true });
        expect(metadata.alternates?.canonical).toBe(KO_URL);
        expect(metadata.title).toEqual({ absolute: ARTICLE_TITLE });
        expect(metadata.description).toBe(FIXTURE_NARRATIVE.summary);
        expect(metadata.openGraph).toMatchObject({
            type: 'article',
            url: KO_URL,
        });
    });

    it('표만 있는 글(data_only)은 noindex이고 설명은 날짜가 든 고정 문구다', async () => {
        found(dataOnlyArticleRecord());

        const metadata = await generateMetadata(params('2026-12-09'));

        expect(robotsOf(metadata)).toMatchObject({
            index: false,
            follow: true,
        });
        expect(metadata.description).toContain('2026년 12월 9일');
        expect(metadata.alternates?.canonical).toBe(KO_URL);
    });

    it('발행됐어도 SEO 점검에 걸린 글(indexable=false)은 noindex다', async () => {
        found(marketArticleRecord({ indexable: false }));

        expect(
            robotsOf(await generateMetadata(params('2026-12-09')))
        ).toMatchObject({ index: false });
    });

    it.each(['en', 'ja', 'zh'])(
        '%s 주소: 같은 한국어 글이지만 noindex이고 canonical은 한국어 주소다',
        async locale => {
            const metadata = await generateMetadata(
                params('2026-12-09', locale)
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
        mocks.loadMarketArticleStatic.mockResolvedValue({ status: 'degraded' });

        const metadata = await generateMetadata(params('2026-12-09'));

        expect(robotsOf(metadata)).toMatchObject({ index: false });
        expect(metadata.title).toBe('증시 시황');
        expect(metadata.alternates?.canonical).toBe(KO_URL);
        expect(metadata.description).toBeTruthy();
    });
});

describe('시장 글 라우트: 본문과 구조화 데이터', () => {
    it('색인 대상 한국어 글: Article과 BreadcrumbList를 내고 뷰에 글과 로케일을 넘긴다', async () => {
        const tree = await MarketDailyArticleRoute(params('2026-12-09'));

        const types = collectJsonLdData(tree).map(data => data['@type']);
        expect(types).toEqual(['NewsArticle', 'BreadcrumbList']);
        const article = collectJsonLdData(tree)[0];
        expect(article).toMatchObject({
            headline: ARTICLE_TITLE,
            url: KO_URL,
            datePublished: '2026-12-09T21:41:07.123Z',
        });
        const view = find(tree, MarketArticlePage);
        expect(view?.props).toMatchObject({ locale: 'ko' });
        expect(
            (view?.props as { article: { slug: string } }).article.slug
        ).toBe('2026-12-09');
    });

    it('현재 공개 중인 이슈 슬러그(캐시된 목록)를 뷰에 넘긴다', async () => {
        mocks.loadPublicIssueSlugSet.mockResolvedValue(new Set(['a-20261209']));

        const tree = await MarketDailyArticleRoute(params('2026-12-09'));

        expect(find(tree, MarketArticlePage)?.props).toMatchObject({
            publicIssueSlugs: new Set(['a-20261209']),
        });
    });

    it('구조화 데이터의 설명은 메타 설명과 같은 문장이다', async () => {
        const metadata = await generateMetadata(params('2026-12-09'));
        const tree = await MarketDailyArticleRoute(params('2026-12-09'));

        expect(collectJsonLdData(tree)[0]?.description).toBe(
            metadata.description
        );
    });

    it('표만 있는 글은 구조화 데이터를 내지 않는다(noindex와 같은 술어)', async () => {
        found(dataOnlyArticleRecord());

        const tree = await MarketDailyArticleRoute(params('2026-12-09'));

        expect(collectJsonLdData(tree)).toEqual([]);
        expect(find(tree, MarketArticlePage)).toBeDefined();
    });

    it('점검에 걸린 글과 다른 로케일 주소도 구조화 데이터를 내지 않는다', async () => {
        found(marketArticleRecord({ indexable: false }));
        expect(
            collectJsonLdData(
                await MarketDailyArticleRoute(params('2026-12-09'))
            )
        ).toEqual([]);

        found();
        const english = await MarketDailyArticleRoute(
            params('2026-12-09', 'en')
        );
        expect(collectJsonLdData(english)).toEqual([]);
        expect(
            (find(english, MarketArticlePage)?.props as { locale: string })
                .locale
        ).toBe('en');
    });

    it('읽기에 실패하면 안내 화면을 그리고 이 렌더의 재생성 주기를 낮춘다', async () => {
        mocks.loadMarketArticleStatic.mockResolvedValue({ status: 'degraded' });

        const tree = await MarketDailyArticleRoute(params('2026-12-09'));

        expect(mocks.shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(
            1
        );
        expect(isValidElement(tree) && tree.type).toBe(
            MarketArticleUnavailablePage
        );
        expect(collectJsonLdData(tree)).toEqual([]);
    });

    it('이슈 공개 목록을 못 읽으면(null) 글은 그리되 재생성 주기를 낮춘다', async () => {
        mocks.loadPublicIssueSlugSet.mockResolvedValue(null);

        const tree = await MarketDailyArticleRoute(params('2026-12-09'));

        expect(mocks.shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(
            1
        );
        expect(find(tree, MarketArticlePage)?.props).toMatchObject({
            publicIssueSlugs: null,
        });
    });

    it('정상 렌더는 재생성 주기를 낮추지 않는다', async () => {
        await MarketDailyArticleRoute(params('2026-12-09'));

        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });
});

describe('미국 마감 글 라우트: 이웃 글 링크와 RSS 발견 링크', () => {
    const ADJACENT = {
        previous: {
            kind: 'close' as const,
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

        const tree = await MarketDailyArticleRoute(params('2026-12-09'));

        expect(mocks.loadAdjacentArticlesStatic).toHaveBeenCalledWith(
            { kind: 'close', market: 'us', locale: 'ko' },
            '2026-12-09'
        );
        expect(find(tree, MarketArticlePage)?.props).toMatchObject({
            adjacent: ADJACENT,
        });
    });

    it('이웃을 읽지 못해도 글은 그리되 링크만 뺀다(재생성 주기는 낮추지 않는다)', async () => {
        mocks.loadAdjacentArticlesStatic.mockResolvedValue({
            status: 'degraded',
        });

        const tree = await MarketDailyArticleRoute(params('2026-12-09'));

        expect(
            (find(tree, MarketArticlePage)?.props as { adjacent?: unknown })
                .adjacent
        ).toBeUndefined();
        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });

    it('색인 대상 한국어 글에는 시장 RSS 발견 링크를 걸고 canonical은 그대로다', async () => {
        const metadata = await generateMetadata(params('2026-12-09'));

        expect(metadata.alternates?.types).toEqual({
            'application/rss+xml': MARKET_RSS_FEED_URL,
        });
        expect(metadata.alternates?.canonical).toBe(KO_URL);
    });

    it('표만 있는 글(noindex)과 다른 로케일에는 RSS 발견 링크가 없다', async () => {
        found(dataOnlyArticleRecord());
        const dataOnly = await generateMetadata(params('2026-12-09'));
        found();
        const english = await generateMetadata(params('2026-12-09', 'en'));

        expect(dataOnly.alternates).not.toHaveProperty('types');
        expect(english.alternates).not.toHaveProperty('types');
    });
});
