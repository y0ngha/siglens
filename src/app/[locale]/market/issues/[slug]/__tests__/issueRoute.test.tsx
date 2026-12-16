const mocks = vi.hoisted(() => ({
    loadIssuePageStatic: vi.fn(),
    shortenRevalidateForRuntimeDegrade: vi.fn(),
    shortenRevalidateForMissingPage: vi.fn(),
    resolveIssueRelated: vi.fn(),
    resolveIssueCloseArticlePath: vi.fn(),
}));

vi.mock('server-only', () => ({}));
// 로더만 갈아 끼우고 데이터 캐시 수명 상수는 실물을 쓴다(페이지의 `revalidate`와 같은지 아래에서 본다).
vi.mock(
    '@/entities/market-issue/api/marketIssueStaticCache',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/market-issue/api/marketIssueStaticCache')
        >()),
        loadIssuePageStatic: mocks.loadIssuePageStatic,
    })
);
/** 관련 시장 기대·용어 해설 읽기는 `resolveRelated.test.ts`가 본다. 여기서는 뷰로 넘기는 것만 본다. */
/** 마감 시황 글 찾기는 `resolveCloseArticle.test.ts`가 본다. */
vi.mock('@/app/[locale]/market/issues/[slug]/_lib/resolveCloseArticle', () => ({
    resolveIssueCloseArticlePath: mocks.resolveIssueCloseArticlePath,
}));
vi.mock('@/app/[locale]/market/issues/[slug]/_lib/resolveRelated', () => ({
    resolveIssueRelated: mocks.resolveIssueRelated,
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
/** 뷰는 `views/market-issues` 스위트가 검사한다. 여기서는 라우트가 넘기는 props와 구조화 데이터만 본다. */
vi.mock('@/views/market-issues/MarketIssuePage', () => ({
    MarketIssuePage: () => null,
}));
vi.mock('@/views/market-issues/MarketIssueUnavailablePage', () => ({
    MarketIssueUnavailablePage: () => null,
}));

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import {
    ISSUE_SLUG,
    ISSUE_SUMMARY,
    issueRecord,
    timelineArticles,
} from '@/__tests__/fixtures/marketIssueFixtures';
import { collectJsonLdData } from '@/__tests__/utils/collectJsonLdData';
import { MARKET_ISSUE_PAGE_CACHE_SECONDS } from '@/entities/market-issue/api/marketIssueStaticCache';
import { MARKET_RSS_FEED_URL } from '@/shared/config/rssFeed';
import { SITE_URL } from '@/shared/lib/seo';
import { MarketIssuePage } from '@/views/market-issues/MarketIssuePage';
import { MarketIssueUnavailablePage } from '@/views/market-issues/MarketIssueUnavailablePage';
import MarketIssueRoute, {
    generateMetadata,
    generateStaticParams,
} from '../page';
import * as pageModule from '../page';

const KO_URL = `${SITE_URL}/market/issues/${ISSUE_SLUG}`;

const params = (slug = ISSUE_SLUG, locale = 'ko') => ({
    params: Promise.resolve({ locale, slug }),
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

function found(issue = issueRecord()) {
    mocks.loadIssuePageStatic.mockResolvedValue({
        status: 'found',
        value: { issue, articles: timelineArticles(7) },
    });
}

beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolveIssueRelated.mockResolvedValue({
        expectation: null,
        guide: null,
    });
    mocks.resolveIssueCloseArticlePath.mockResolvedValue(null);
    found();
});

describe('이슈 라우트: ISR 설정', () => {
    // 재검증 주기(`revalidate`)가 리터럴이어야 한다는 규칙은 `codeRules` 가드가 소스에서 강제한다.
    it('정적 파라미터는 비어 있다(온디맨드 ISR: 이슈를 빌드에서 미리 굽지 않는다)', async () => {
        await expect(generateStaticParams()).resolves.toEqual([]);
    });
});

describe('이슈 라우트: 재검증 주기', () => {
    // 리터럴이어야 한다는 규칙(`AP-1`)은 `codeRules` 가드가 소스에서 강제한다. 여기서는 값이 데이터 캐시 수명과 같은지 본다 —
    // 다르면 더 짧은 쪽이 페이지 재생성 주기를 끌어내린다.
    it('route segment config의 revalidate는 데이터 캐시 수명과 같다(1800초)', () => {
        expect(pageModule.revalidate).toBe(MARKET_ISSUE_PAGE_CACHE_SECONDS);
        expect(pageModule.revalidate).toBe(1800);
    });
});

describe('이슈 라우트: 404', () => {
    it('이슈가 없거나 공개 전이면(missing) 메타데이터도 페이지도 404다', async () => {
        mocks.loadIssuePageStatic.mockResolvedValue({ status: 'missing' });

        await expect(generateMetadata(params())).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        await expect(MarketIssueRoute(params())).rejects.toThrow(
            'NEXT_NOT_FOUND'
        );
        expect(notFound).toHaveBeenCalled();
        // 발행 전에 열린 슬러그의 404가 엣지에 남지 않게 짧은 수명을 건다.
        expect(mocks.shortenRevalidateForMissingPage).toHaveBeenCalled();
    });

    it('missing이면 뷰도 구조화 데이터도 만들지 않는다(빈 화면 200이 아니다)', async () => {
        mocks.loadIssuePageStatic.mockResolvedValue({ status: 'missing' });

        const result = await MarketIssueRoute(params()).catch(
            (error: unknown) => error
        );

        expect(result).toBeInstanceOf(Error);
        expect(isValidElement(result)).toBe(false);
    });
});

describe('이슈 라우트: 메타데이터', () => {
    it('색인 대상 이슈: index, 자기 주소 canonical, 날짜가 든 제목, 요약 설명', async () => {
        const metadata = await generateMetadata(params());

        expect(robotsOf(metadata)).toMatchObject({ index: true, follow: true });
        expect(metadata.alternates?.canonical).toBe(KO_URL);
        // 마지막 기사 2026-12-10T15:40Z = 한국 12월 11일 00:40
        expect(metadata.title).toEqual({
            absolute: '미국 도매물가 급등: 시장 반응과 경과 (12월 11일 기준)',
        });
        expect(metadata.description).toBe(ISSUE_SUMMARY.replace(/\n/g, ' '));
        expect(metadata.openGraph).toMatchObject({
            type: 'article',
            url: KO_URL,
        });
    });

    it('og 글 시각은 JSON-LD와 같다: 발행은 브리프 검증 통과, 수정은 마지막 기사', async () => {
        const metadata = await generateMetadata(params());

        expect(metadata.openGraph).toMatchObject({
            type: 'article',
            publishedTime: '2026-12-10T14:00:00.000Z',
            modifiedTime: '2026-12-10T15:40:00.000Z',
        });
    });

    it('매체가 2곳뿐이면 noindex다(페이지는 열린다)', async () => {
        found(issueRecord({ outletCount: 2 }));

        expect(robotsOf(await generateMetadata(params()))).toMatchObject({
            index: false,
            follow: true,
        });
    });

    it('기사가 4건뿐이면 noindex다', async () => {
        found(issueRecord({ articleCount: 4 }));

        expect(robotsOf(await generateMetadata(params()))).toMatchObject({
            index: false,
        });
    });

    it('내려간(retired) 이슈도 조건을 채우면 계속 색인 대상이다', async () => {
        found(issueRecord({ status: 'retired' }));

        expect(robotsOf(await generateMetadata(params()))).toMatchObject({
            index: true,
        });
    });

    it.each(['en', 'ja', 'zh'])(
        '%s 주소: 같은 한국어 이슈지만 noindex이고 canonical은 한국어 주소다',
        async locale => {
            const metadata = await generateMetadata(params(ISSUE_SLUG, locale));

            expect(robotsOf(metadata)).toMatchObject({
                index: false,
                follow: true,
            });
            expect(metadata.alternates?.canonical).toBe(KO_URL);
            expect(metadata.alternates).not.toHaveProperty('languages');
        }
    );

    it('제목은 레이아웃 접미사 없는 절대 제목이다', async () => {
        const metadata = await generateMetadata(params());

        expect(metadata.title).toHaveProperty('absolute');
    });

    it('읽기에 실패하면(degraded) 404가 아니라 이름 없는 고정 제목의 noindex 메타다', async () => {
        mocks.loadIssuePageStatic.mockResolvedValue({ status: 'degraded' });

        const metadata = await generateMetadata(params());

        expect(robotsOf(metadata)).toMatchObject({ index: false });
        expect(metadata.title).toEqual({ absolute: '주요 이슈' });
        expect(metadata.alternates?.canonical).toBe(KO_URL);
        expect(metadata.description).toBeTruthy();
    });
});

describe('이슈 라우트: 본문과 구조화 데이터', () => {
    it('색인 대상 한국어 이슈: Article과 BreadcrumbList를 내고 뷰에 이슈·기사·로케일을 넘긴다', async () => {
        const tree = await MarketIssueRoute(params());

        expect(collectJsonLdData(tree).map(data => data['@type'])).toEqual([
            'Article',
            'BreadcrumbList',
        ]);
        const view = find(tree, MarketIssuePage);
        expect(view?.props).toMatchObject({ locale: 'ko' });
        const props = view?.props as {
            issue: { slug: string };
            articles: unknown[];
        };
        expect(props.issue.slug).toBe(ISSUE_SLUG);
        expect(props.articles).toHaveLength(7);
    });

    it('관련 시장 기대와 용어 해설을 뷰로 넘긴다', async () => {
        const related = {
            expectation: { id: 'row' },
            guide: { slug: 'fomc', title: 'FOMC와 기준금리' },
        };
        mocks.resolveIssueRelated.mockResolvedValue(related);

        const tree = await MarketIssueRoute(params());

        expect(find(tree, MarketIssuePage)?.props).toMatchObject(related);
    });

    it('이슈 날짜의 마감 시황 글 경로를 뷰로 넘긴다(없으면 null)', async () => {
        const none = await MarketIssueRoute(params());
        expect(find(none, MarketIssuePage)?.props).toMatchObject({
            closeArticlePath: null,
        });

        mocks.resolveIssueCloseArticlePath.mockResolvedValue(
            '/market/daily/us/2026-12-09'
        );
        const tree = await MarketIssueRoute(params());

        expect(find(tree, MarketIssuePage)?.props).toMatchObject({
            closeArticlePath: '/market/daily/us/2026-12-09',
        });
        expect(mocks.resolveIssueCloseArticlePath).toHaveBeenCalledWith(
            expect.objectContaining({ slug: ISSUE_SLUG })
        );
    });

    it('Article은 datePublished가 브리프 검증 시각, dateModified가 마지막 기사 시각이다', async () => {
        const tree = await MarketIssueRoute(params());

        expect(collectJsonLdData(tree)[0]).toMatchObject({
            '@type': 'Article',
            headline: '미국 도매물가 급등',
            url: KO_URL,
            datePublished: '2026-12-10T14:00:00.000Z',
            dateModified: '2026-12-10T15:40:00.000Z',
            inLanguage: 'ko',
        });
    });

    it('구조화 데이터의 설명은 메타 설명과 같은 문장이다', async () => {
        const metadata = await generateMetadata(params());
        const tree = await MarketIssueRoute(params());

        expect(collectJsonLdData(tree)[0]?.description).toBe(
            metadata.description
        );
    });

    it('noindex 이슈와 다른 로케일 주소는 구조화 데이터를 내지 않는다', async () => {
        found(issueRecord({ outletCount: 2 }));
        expect(collectJsonLdData(await MarketIssueRoute(params()))).toEqual([]);

        found();
        const english = await MarketIssueRoute(params(ISSUE_SLUG, 'en'));
        expect(collectJsonLdData(english)).toEqual([]);
        expect(
            (find(english, MarketIssuePage)?.props as { locale: string }).locale
        ).toBe('en');
    });

    it('읽기에 실패하면 안내 화면을 그리고 이 렌더의 재생성 주기를 낮춘다', async () => {
        mocks.loadIssuePageStatic.mockResolvedValue({ status: 'degraded' });

        const tree = await MarketIssueRoute(params());

        expect(mocks.shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(
            1
        );
        expect(isValidElement(tree) && tree.type).toBe(
            MarketIssueUnavailablePage
        );
        expect(collectJsonLdData(tree)).toEqual([]);
    });

    it('정상 렌더는 재생성 주기를 낮추지 않는다', async () => {
        await MarketIssueRoute(params());

        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });
});

describe('이슈 라우트: RSS 발견 링크', () => {
    it('색인 대상 한국어 이슈에는 시장 전용 피드 링크를 걸고 canonical은 그대로다', async () => {
        const metadata = await generateMetadata(params());

        expect(metadata.alternates?.types).toEqual({
            'application/rss+xml': MARKET_RSS_FEED_URL,
        });
        expect(metadata.alternates?.canonical).toBe(KO_URL);
    });

    it('noindex 이슈와 다른 로케일 주소에는 걸지 않는다', async () => {
        found(issueRecord({ outletCount: 2 }));
        const thin = await generateMetadata(params());
        found();
        const english = await generateMetadata(params(ISSUE_SLUG, 'en'));

        expect(thin.alternates).not.toHaveProperty('types');
        expect(english.alternates).not.toHaveProperty('types');
    });
});
