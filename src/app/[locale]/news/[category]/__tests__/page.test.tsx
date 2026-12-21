vi.mock('next/navigation', () => ({
    notFound: vi.fn(() => {
        throw new Error('NEXT_NOT_FOUND');
    }),
}));

// Mock staticSymbolCache to return a non-empty snapshot for valid categories.
// Factory is fully self-contained — cannot reference outer-scope consts because
// vi.mock factories are hoisted before variable initialization.
vi.mock('@/shared/cache/staticSymbolCache', () => ({
    staticSymbolCache: vi.fn().mockResolvedValue([
        {
            id: 'r1',
            symbol: '__NEWS_CRYPTO__',
            source: 'CoinWire',
            url: 'https://example.com/btc?utm_source=feed&id=7&utm_medium=rss',
            publishedAt: '2026-06-15T10:00:00.000Z',
            titleEn: 'BTC up',
            titleKo: '비트코인 상승',
            bodyEn: null,
            bodyKo: null,
            summaryKo: null,
            sentiment: null,
            category: null,
            priceImpact: null,
            tickers: ['BTCUSD'],
            analyzedAt: null,
        },
    ]),
}));

// Mock getMarketNewsCards to avoid DB in tests
vi.mock('@/entities/market-news/api/marketNewsRepository', () => ({
    getMarketNewsCards: vi.fn().mockResolvedValue([]),
}));

// 상수(`@/widgets/market-news/constants`)는 목하지 않는다 — 숫자를 하드코딩하면
// **실제 값이 무엇이든 테스트가 통과해** 상한 검증이 무의미해진다.
// Mock MarketNewsDigest and MarketNewsList — they are client components with
// their own polling logic; RSC test should not drive them.
vi.mock('@/widgets/market-news/MarketNewsDigest', () => ({
    MarketNewsDigest: () => <div data-testid="digest-stub" />,
}));
vi.mock('@/widgets/market-news/MarketNewsList', () => ({
    // data-count: 서버가 클라이언트로 몇 행을 넘겼는지 관찰한다(직렬화 상한 검증).
    MarketNewsList: ({ initialItems }: { initialItems: unknown[] }) => (
        <div data-testid="list-stub" data-count={initialItems.length} />
    ),
}));

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

// 활성 이슈 띠(한국 증시 화면만)는 데이터 캐시 읽기라 목으로 갈아 끼운다.
const mockLoadActiveIssueSummaries = vi.hoisted(() => vi.fn());
vi.mock('@/entities/market-issue/api/marketIssueStaticCache', () => ({
    loadActiveIssueSummaries: mockLoadActiveIssueSummaries,
}));

// 로더 실패(null) 렌더가 revalidate를 300초로 낮추는 헬퍼 — 실제 `unstable_cache`는 렌더 스토어가 필요하다.
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade: vi.fn(async () => undefined),
}));

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { staticSymbolCache } from '@/shared/cache/staticSymbolCache';
import { INDEXABLE_PAGE_ROBOTS } from '@/shared/test-utils/indexablePageRobots';
import { koMessage } from '@/shared/test-utils/koMessage';
import CategoryNewsPage, { generateMetadata } from '../page';

describe('/news/[category] generateMetadata는', () => {
    it('유효하지 않은 slug이면 notFound()를 던진다 — 404 응답에 홈 상속 메타가 얹히지 않는다', async () => {
        await expect(
            generateMetadata({
                params: Promise.resolve({ locale: 'ko', category: 'bogus' }),
            })
        ).rejects.toThrow('NEXT_NOT_FOUND');
    });

    it('유효 카테고리면 canonical /news/<slug>를 설정한다', async () => {
        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', category: 'crypto' }),
        });
        // 자기참조 canonical은 로케일별 **절대 URL**이다 — 상대 경로면 로케일
        // 정보가 없어 `/en/news/crypto`도 ko와 같은 값을 갖는다.
        expect(meta.alternates?.canonical).toBe(
            'https://siglens.io/news/crypto'
        );
        expect(String(meta.title)).toContain('암호화폐');
    });

    it('ko에는 RSS 발견 링크를 걸고 비-ko에는 걸지 않는다(피드가 한국어 전용)', async () => {
        const ko = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', category: 'crypto' }),
        });
        const en = await generateMetadata({
            params: Promise.resolve({ locale: 'en', category: 'crypto' }),
        });

        expect(ko.alternates?.types).toEqual({
            'application/rss+xml': 'https://siglens.io/rss.xml',
        });
        expect(en.alternates?.types).toBeUndefined();
    });

    it('건강한 빈 상태(기사 0건)는 noindex·follow + self-canonical + 자기 og/twitter이고 revalidate는 낮추지 않는다', async () => {
        vi.mocked(staticSymbolCache).mockResolvedValueOnce([]);
        vi.mocked(shortenRevalidateForRuntimeDegrade).mockClear();

        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', category: 'crypto' }),
        });
        expect(meta.robots).toEqual({ index: false, follow: true });
        // canonical:null이면 신호가 비고, 비운 og/twitter는 루트의 홈 값을 상속한다.
        expect(meta.alternates).toEqual({
            canonical: 'https://siglens.io/news/crypto',
        });
        expect(meta.openGraph).toMatchObject({
            url: 'https://siglens.io/news/crypto',
            title: meta.title,
            description: meta.description,
        });
        expect(meta.twitter).toMatchObject({
            title: meta.title,
            description: meta.description,
        });
        // 장애가 아니므로 만성 빈 카테고리가 5분마다 DB를 다시 읽지 않는다.
        expect(shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });

    it('읽기 실패는 같은 noindex 메타데이터를 내되 revalidate를 300초로 낮춘다', async () => {
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);
        vi.mocked(staticSymbolCache).mockRejectedValueOnce(
            new Error('DB connection refused')
        );
        vi.mocked(shortenRevalidateForRuntimeDegrade).mockClear();

        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', category: 'crypto' }),
        });

        expect(meta.robots).toEqual({ index: false, follow: true });
        expect(meta.alternates).toEqual({
            canonical: 'https://siglens.io/news/crypto',
        });
        expect(shortenRevalidateForRuntimeDegrade).toHaveBeenCalled();
        errorSpy.mockRestore();
    });

    it('데이터가 있으면 revalidate를 낮추지 않는다', async () => {
        vi.mocked(shortenRevalidateForRuntimeDegrade).mockClear();

        await generateMetadata({
            params: Promise.resolve({ locale: 'ko', category: 'crypto' }),
        });

        expect(shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });
});

describe('/news/[category] 활성 이슈 띠', () => {
    beforeEach(() => {
        mockLoadActiveIssueSummaries.mockReset().mockResolvedValue([]);
    });

    it('한국 증시 화면은 한국 시장 이슈만 읽어 띠로 그린다', async () => {
        mockLoadActiveIssueSummaries.mockResolvedValue([
            {
                slug: 'kr-bok-20261210',
                titleKo: '한국은행 기준금리 동결',
                summaryKo: '기준금리를 동결했어요.',
                lastSeen: '2026-12-10T05:00:00.000Z',
                indexable: true,
            },
        ]);

        render(
            await CategoryNewsPage({
                params: Promise.resolve({ locale: 'ko', category: 'kr' }),
            })
        );

        expect(mockLoadActiveIssueSummaries).toHaveBeenCalledTimes(1);
        expect(mockLoadActiveIssueSummaries).toHaveBeenCalledWith('kr');
        expect(
            screen.getByRole('link', { name: /한국은행 기준금리 동결/ })
        ).toHaveAttribute('href', '/market/issues/kr-bok-20261210');
    });

    it('한국 이슈가 없으면 띠 자리도 없다', async () => {
        const { container } = render(
            await CategoryNewsPage({
                params: Promise.resolve({ locale: 'ko', category: 'kr' }),
            })
        );

        expect(
            container.querySelector('#news-category-active-issues')
        ).toBeNull();
    });

    it('다른 카테고리(미국·암호화폐) 화면은 이슈를 읽지도 띠를 두지도 않는다', async () => {
        render(
            await CategoryNewsPage({
                params: Promise.resolve({ locale: 'ko', category: 'general' }),
            })
        );

        expect(mockLoadActiveIssueSummaries).not.toHaveBeenCalled();
    });
});

describe('/news/[category] CategoryNewsPage default export는', () => {
    it('유효하지 않은 카테고리 slug이면 notFound()를 호출한다', async () => {
        await expect(
            CategoryNewsPage({
                params: Promise.resolve({ locale: 'ko', category: 'bogus' }),
            })
        ).rejects.toThrow('NEXT_NOT_FOUND');
    });

    it('유효 카테고리이면 h1에 카테고리 라벨을 렌더한다', async () => {
        render(
            await CategoryNewsPage({
                params: Promise.resolve({ locale: 'ko', category: 'crypto' }),
            })
        );
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
            koMessage('shared.config.nav.full.news.crypto')
        );
    });

    it('유효 카테고리이면 h1 아래 카테고리 설명 문단을 렌더한다 (D2)', async () => {
        render(
            await CategoryNewsPage({
                params: Promise.resolve({ locale: 'ko', category: 'crypto' }),
            })
        );
        expect(
            screen.getByText(koMessage('app.news.regionDescription.crypto'))
        ).toBeInTheDocument();
    });

    it('유효 카테고리이면 JSON-LD ItemList 스크립트를 렌더한다', async () => {
        const { container } = render(
            await CategoryNewsPage({
                params: Promise.resolve({ locale: 'ko', category: 'crypto' }),
            })
        );
        const scripts = Array.from(
            container.querySelectorAll('script[type="application/ld+json"]')
        );
        const itemListScript = scripts.find(s => {
            try {
                const parsed = JSON.parse(s.textContent ?? '');
                return parsed['@type'] === 'ItemList';
            } catch {
                return false;
            }
        });
        expect(itemListScript).toBeDefined();

        // 제3자 기사를 `Article`로 선언하지 않는다(2026-10-05) — 이 페이지가 호스팅하지 않는
        // 콘텐츠의 저작(`datePublished`·`author`·`publisher`)을 주장하게 된다. ListItem은
        // 위치·URL·이름까지만 말한다.
        const itemListData = JSON.parse(itemListScript!.textContent ?? '');
        const first = itemListData.itemListElement?.[0];
        expect(first).toEqual({
            '@type': 'ListItem',
            position: 1,
            // `utm_*` 추적 파라미터는 떼고, 다른 쿼리는 그대로 둔다.
            url: 'https://example.com/btc?id=7',
            name: '비트코인 상승',
        });
        expect(JSON.stringify(itemListData)).not.toContain('"Article"');
        expect(JSON.stringify(itemListData)).not.toContain('CoinWire');
    });

    // audit fix item 2: JSON-LD headline이 `item.titleKo ?? item.titleEn`을
    // 직접 써서 resolveNewsTitle을 우회했다 — `/en/news/crypto`의 카드는
    // titleEn을 보여주면서 구조화 데이터만 titleKo를 실었다.
    it('locale=en이면 JSON-LD ListItem name이 titleEn을 쓴다(resolveNewsTitle 회귀 가드)', async () => {
        const { container } = render(
            await CategoryNewsPage({
                params: Promise.resolve({ locale: 'en', category: 'crypto' }),
            })
        );
        const scripts = Array.from(
            container.querySelectorAll('script[type="application/ld+json"]')
        );
        const itemListScript = scripts.find(s => {
            try {
                const parsed = JSON.parse(s.textContent ?? '');
                return parsed['@type'] === 'ItemList';
            } catch {
                return false;
            }
        });
        const itemListData = JSON.parse(itemListScript!.textContent ?? '');
        const name = itemListData.itemListElement?.[0]?.name;
        expect(name).toBe('BTC up');
        expect(name).not.toMatch(/[가-힣]/);
    });

    it('스냅샷이 비어 있으면(빈 DB) graceful empty state를 렌더한다', async () => {
        vi.mocked(staticSymbolCache).mockResolvedValueOnce([]);

        render(
            await CategoryNewsPage({
                params: Promise.resolve({ locale: 'ko', category: 'crypto' }),
            })
        );
        // Empty state renders in MarketNewsDegraded (no news copy)
        expect(
            screen.getByText(/최근 뉴스를 불러오지 못했어요/)
        ).toBeInTheDocument();
    });

    it('스냅샷이 비어 있으면(degrade) JSON-LD 스크립트를 하나도 렌더하지 않는다', async () => {
        vi.mocked(staticSymbolCache).mockResolvedValueOnce([]);

        const { container } = render(
            await CategoryNewsPage({
                params: Promise.resolve({ locale: 'ko', category: 'crypto' }),
            })
        );
        const scripts = container.querySelectorAll(
            'script[type="application/ld+json"]'
        );
        // noindex degrade pages must not emit any JSON-LD (WebPage, BreadcrumbList, ItemList)
        expect(scripts).toHaveLength(0);
    });
});

/**
 * `/news/kr`은 같은 동적 라우트를 타지만 소스가 네이버라 배선이 다르다 —
 * 카테고리 슬러그가 라우트에 실제로 등록돼 있는지, 그리고 지역 탭이 한국으로
 * 활성화되는지는 미국 카테고리 테스트가 잡아 주지 않는다.
 */
describe('/news/kr 카테고리 페이지는', () => {
    it('유효한 슬러그로 인식돼 자기 canonical을 설정한다', async () => {
        const meta = await generateMetadata({
            params: Promise.resolve({ locale: 'ko', category: 'kr' }),
        });

        expect(meta.alternates?.canonical).toBe('https://siglens.io/news/kr');
        // 루트 레이아웃 상속에 기대지 않고 색인 지시를 명시한다(AP-3).
        expect(meta.robots).toMatchObject(INDEXABLE_PAGE_ROBOTS);
    });

    it('h1에 한국 증시 라벨을 렌더한다', async () => {
        const { container } = render(
            await CategoryNewsPage({
                params: Promise.resolve({ locale: 'ko', category: 'kr' }),
            })
        );

        expect(container.querySelector('h1')?.textContent).toContain(
            '한국 증시'
        );
    });

    it('지역 탭에서 한국만 현재 페이지로 표시한다', async () => {
        render(
            await CategoryNewsPage({
                params: Promise.resolve({ locale: 'ko', category: 'kr' }),
            })
        );

        // 지역 탭 안으로 좁힌다 — 브레드크럼의 마지막 마디도 `aria-current="page"`를
        // 달고(둘 다 정당한 용법), 문서 전체로 긁으면 두 컴포넌트가 섞인다.
        const tabs = screen.getByRole('navigation', {
            name: koMessage('shared.ui.MarketSectionNav.regionLabel'),
        });
        const current = Array.from(
            tabs.querySelectorAll('[aria-current="page"]')
        ).map(el => el.textContent?.trim());

        expect(current).toEqual(['한국']);
    });
});

/**
 * 가시 브레드크럼과 `BreadcrumbList` 마크업은 **같은 문자열**이어야 한다 —
 * 구글은 둘이 다르면 마크업을 무시하고, 그 어긋남은 화면에 표시가 나지 않는다.
 */
describe('/news/[category] 가시 브레드크럼', () => {
    it('BreadcrumbList와 같은 마디를 그린다', async () => {
        const { expectVisibleBreadcrumbMatchesJsonLdDom } =
            await import('@/__tests__/utils/expectVisibleBreadcrumb');
        const { koMessage } = await import('@/shared/test-utils/koMessage');

        const { container } = render(
            await CategoryNewsPage({
                params: Promise.resolve({ locale: 'ko', category: 'stock' }),
            })
        );

        expectVisibleBreadcrumbMatchesJsonLdDom(
            container,
            koMessage('shared.ui.Breadcrumb.46c31f')
        );
    });
});
