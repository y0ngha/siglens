const mocks = vi.hoisted(() => ({
    loadAllPublicIssueListStatic: vi.fn(),
    loadActiveIssueSummaries: vi.fn(),
    shortenRevalidateForRuntimeDegrade: vi.fn(),
    isMarketIssuesKrEnabled: vi.fn(),
}));

vi.mock('@/shared/api/marketIssuesEnabled', () => ({
    isMarketIssuesKrEnabled: mocks.isMarketIssuesKrEnabled,
}));

vi.mock('@/entities/market-issue/api/marketIssueStaticCache', () => ({
    loadAllPublicIssueListStatic: mocks.loadAllPublicIssueListStatic,
    loadActiveIssueSummaries: mocks.loadActiveIssueSummaries,
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade:
        mocks.shortenRevalidateForRuntimeDegrade,
}));
/** 뷰는 `views/market-issues` 스위트가 검사한다. 여기서는 라우트가 넘기는 props와 구조화 데이터만 본다. */
vi.mock('@/views/market-issues/MarketIssuesIndexPage', () => ({
    MarketIssuesIndexPage: () => null,
}));
vi.mock('@/views/market-issues/MarketIssueUnavailablePage', () => ({
    MarketIssueUnavailablePage: () => null,
}));

import type { Metadata } from 'next';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { collectJsonLdData } from '@/__tests__/utils/collectJsonLdData';
import { ISSUE_INDEX_RECENT_DAYS } from '@/entities/market-issue/lib/issueArchive';
import type { IssueListItem } from '@/entities/market-issue/lib/issueSummaries';
import { MARKET_RSS_FEED_URL } from '@/shared/config/rssFeed';
import { SITE_URL } from '@/shared/lib/seo';
import { MarketIssuesIndexPage } from '@/views/market-issues/MarketIssuesIndexPage';
import { MarketIssueUnavailablePage } from '@/views/market-issues/MarketIssueUnavailablePage';
import MarketIssuesKrIndexRoute, * as krPageModule from '../kr/page';
import MarketIssuesIndexRoute, * as pageModule from '../page';

const NOW = new Date('2026-12-20T00:00:00Z');
const INDEX_URL = `${SITE_URL}/market/issues`;
const KR_INDEX_URL = `${SITE_URL}/market/issues/kr`;
const params = (locale = 'ko') => ({ params: Promise.resolve({ locale }) });
const robotsOf = (metadata: Metadata) =>
    metadata.robots as { index: boolean; follow: boolean };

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

function issue(
    slug: string,
    overrides: Partial<IssueListItem> = {}
): IssueListItem {
    return {
        market: 'us',
        slug,
        titleKo: `${slug} 제목`,
        summaryKo: '요약이에요.',
        firstSeen: '2026-12-10T13:20:00.000Z',
        lastSeen: '2026-12-15T15:40:00.000Z',
        modifiedAt: overrides.lastSeen ?? '2026-12-15T15:40:00.000Z',
        publishedAt: '2026-12-10T14:00:00.000Z',
        indexable: true,
        ...overrides,
    };
}

function list(items: IssueListItem[]) {
    mocks.loadAllPublicIssueListStatic.mockResolvedValue({
        status: 'found',
        value: items,
    });
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    mocks.loadActiveIssueSummaries.mockResolvedValue([]);
    mocks.isMarketIssuesKrEnabled.mockReturnValue(true);
    list([issue('live-20261210'), issue('recent-20261201')]);
});

afterEach(() => {
    vi.useRealTimers();
});

describe('이슈 인덱스 라우트: 재검증', () => {
    it('재검증 주기는 1시간 리터럴이다(이슈 목록 데이터 캐시 수명과 같다)', async () => {
        const { ISSUE_LIST_CACHE_SECONDS } = await vi.importActual<
            typeof import('@/entities/market-issue/api/marketIssueStaticCache')
        >('@/entities/market-issue/api/marketIssueStaticCache');

        expect(pageModule.revalidate).toBe(3600);
        expect(pageModule.revalidate).toBe(ISSUE_LIST_CACHE_SECONDS);
    });
});

describe('이슈 인덱스 라우트: 메타데이터', () => {
    it('최근 색인 대상 이슈가 있으면 index이고 자기 주소 canonical, 시장 RSS 발견 링크가 있다', async () => {
        const metadata = await pageModule.generateMetadata(params());

        expect(robotsOf(metadata)).toMatchObject({ index: true, follow: true });
        expect(metadata.alternates?.canonical).toBe(INDEX_URL);
        expect(metadata.alternates?.types).toEqual({
            'application/rss+xml': MARKET_RSS_FEED_URL,
        });
        expect(metadata.title).toBe('시장을 움직인 주요 이슈');
        expect(metadata.description).toContain('미국 시장에 영향을 준 이슈');
        expect(metadata.openGraph).toMatchObject({ url: INDEX_URL });
    });

    it('공유 카드는 공용 이미지가 아니라 허브 자기 opengraph-image다', async () => {
        const metadata = await pageModule.generateMetadata(params());

        expect(metadata.twitter?.images).toEqual([
            `${SITE_URL}/ko/market/issues/opengraph-image`,
        ]);
    });

    it.each([
        ['이슈가 하나도 없다', () => list([])],
        [
            '색인 대상 이슈가 없다',
            () => list([issue('thin-20261210', { indexable: false })]),
        ],
        [
            `마지막 기사가 ${ISSUE_INDEX_RECENT_DAYS}일을 넘긴 이슈뿐이다`,
            () =>
                list([
                    issue('old-20260901', {
                        lastSeen: '2026-09-01T00:00:00.000Z',
                    }),
                ]),
        ],
        [
            '읽지 못했다',
            () =>
                mocks.loadAllPublicIssueListStatic.mockResolvedValue({
                    status: 'degraded',
                }),
        ],
    ])('%s: noindex이고 RSS 링크도 없다', async (_label, arrange) => {
        arrange();

        const metadata = await pageModule.generateMetadata(params());

        expect(robotsOf(metadata)).toMatchObject({
            index: false,
            follow: true,
        });
        expect(metadata.alternates).not.toHaveProperty('types');
        expect(metadata.alternates?.canonical).toBe(INDEX_URL);
    });

    it.each(['en', 'ja', 'zh'])(
        '%s 주소: noindex이고 canonical은 한국어 주소다',
        async locale => {
            const metadata = await pageModule.generateMetadata(params(locale));

            expect(robotsOf(metadata)).toMatchObject({ index: false });
            expect(metadata.alternates?.canonical).toBe(INDEX_URL);
            expect(metadata.alternates).not.toHaveProperty('types');
        }
    );
});

describe('이슈 인덱스 라우트: 본문', () => {
    it('뷰에 활성 구역(활성 목록 순서), 최근 구역, 이슈가 있는 달을 넘긴다', async () => {
        list([
            issue('recent-20261201', {
                firstSeen: '2026-12-01T00:00:00.000Z',
                lastSeen: '2026-12-02T00:00:00.000Z',
            }),
            issue('live-20261210'),
            issue('nov-20261101', {
                firstSeen: '2026-11-01T00:00:00.000Z',
                lastSeen: '2026-11-02T00:00:00.000Z',
            }),
        ]);
        mocks.loadActiveIssueSummaries.mockResolvedValue([
            { slug: 'live-20261210' },
        ]);

        const tree = await MarketIssuesIndexRoute(params());

        const props = find(tree, MarketIssuesIndexPage)?.props as {
            market: string;
            active: IssueListItem[];
            recent: IssueListItem[];
            months: { archive: { year: number; month: number } }[];
        };
        expect(props.market).toBe('us');
        expect(props.active.map(item => item.slug)).toEqual(['live-20261210']);
        // 활성이 아닌 이슈는 마지막 기사가 최근 순이다(11월 초 이슈도 60일 안이다).
        expect(props.recent.map(item => item.slug)).toEqual([
            'recent-20261201',
            'nov-20261101',
        ]);
        expect(props.months.map(month => month.archive)).toEqual([
            { year: 2026, month: 12 },
            { year: 2026, month: 11 },
        ]);
        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });

    it('활성 목록을 못 읽어도(빈 배열) 이슈는 최근 구역에 선다', async () => {
        const tree = await MarketIssuesIndexRoute(params());

        const props = find(tree, MarketIssuesIndexPage)?.props as {
            active: IssueListItem[];
            recent: IssueListItem[];
        };
        expect(props.active).toEqual([]);
        expect(props.recent).toHaveLength(2);
    });

    it('활성도 최근도 아닌 이슈만 있으면 두 구역이 비고 그 시장의 달 링크만 남는다', async () => {
        list([
            issue('kr-old-20260801', {
                market: 'kr',
                firstSeen: '2026-08-01T00:00:00.000Z',
                lastSeen: '2026-08-02T00:00:00.000Z',
            }),
        ]);

        const props = find(
            await MarketIssuesKrIndexRoute(params()),
            MarketIssuesIndexPage
        )?.props as {
            active: unknown[];
            recent: unknown[];
            months: unknown[];
        };

        expect([props.active, props.recent]).toEqual([[], []]);
        expect(props.months).toHaveLength(1);
    });

    it('색인 대상이면 CollectionPage(색인 대상 이슈만)와 BreadcrumbList를 낸다', async () => {
        list([
            issue('live-20261210'),
            issue('thin-20261211', { indexable: false }),
        ]);
        mocks.loadActiveIssueSummaries.mockResolvedValue([
            { slug: 'live-20261210' },
        ]);

        const data = collectJsonLdData(await MarketIssuesIndexRoute(params()));

        expect(data.map(item => item['@type'])).toEqual([
            'CollectionPage',
            'BreadcrumbList',
        ]);
        expect(data[0]).toMatchObject({
            url: INDEX_URL,
            name: '시장을 움직인 주요 이슈',
        });
        expect(data[0]?.mainEntity).toMatchObject({
            numberOfItems: 1,
            itemListElement: [
                {
                    position: 1,
                    name: 'live-20261210 제목',
                    url: `${SITE_URL}/market/issues/live-20261210`,
                },
            ],
        });
        expect(
            (data[1]?.itemListElement as { name: string; item: string }[]).map(
                crumb => [crumb.name, crumb.item]
            )
        ).toEqual([
            ['시그렌즈', SITE_URL],
            ['시장 분석', `${SITE_URL}/market`],
            ['시장을 움직인 주요 이슈', INDEX_URL],
        ]);
    });

    it('noindex 인덱스와 다른 로케일 화면은 구조화 데이터를 내지 않는다', async () => {
        list([issue('thin-20261210', { indexable: false })]);
        expect(
            collectJsonLdData(await MarketIssuesIndexRoute(params()))
        ).toEqual([]);

        list([issue('live-20261210')]);
        expect(
            collectJsonLdData(await MarketIssuesIndexRoute(params('en')))
        ).toEqual([]);
    });

    it('읽지 못했으면 안내 화면으로 내리고 이 렌더의 재생성 주기를 짧게 건다(빈 화면이 굳지 않게)', async () => {
        mocks.loadAllPublicIssueListStatic.mockResolvedValue({
            status: 'degraded',
        });

        const tree = await MarketIssuesIndexRoute(params());

        expect((tree as ReactElement).type).toBe(MarketIssueUnavailablePage);
        expect(mocks.shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(
            1
        );
    });
});

describe('이슈 인덱스 라우트: 시장 탭', () => {
    const MIXED = () => {
        list([
            issue('us-live-20261210'),
            issue('kr-live-20261212', { market: 'kr' }),
            issue('kr-old-20261101', {
                market: 'kr',
                firstSeen: '2026-11-01T00:00:00.000Z',
                lastSeen: '2026-12-01T00:00:00.000Z',
            }),
        ]);
        mocks.loadActiveIssueSummaries.mockImplementation(
            async (market: string) =>
                market === 'kr' ? [{ slug: 'kr-live-20261212' }] : []
        );
    };

    it('미국 탭은 미국 이슈만, 그 시장의 활성 목록으로만 가른다', async () => {
        MIXED();

        const props = find(
            await MarketIssuesIndexRoute(params()),
            MarketIssuesIndexPage
        )?.props as {
            market: string;
            active: IssueListItem[];
            recent: IssueListItem[];
        };

        expect(props.market).toBe('us');
        expect([
            props.active.map(item => item.slug),
            props.recent.map(item => item.slug),
        ]).toEqual([[], ['us-live-20261210']]);
        expect(mocks.loadActiveIssueSummaries).toHaveBeenCalledWith('us');
        expect(mocks.loadActiveIssueSummaries).not.toHaveBeenCalledWith('kr');
    });

    it('한국 탭은 한국 이슈만 넘긴다(미국 이슈는 섞이지 않는다)', async () => {
        MIXED();

        const props = find(
            await MarketIssuesKrIndexRoute(params()),
            MarketIssuesIndexPage
        )?.props as {
            market: string;
            active: IssueListItem[];
            recent: IssueListItem[];
            months: { archive: { year: number; month: number } }[];
        };

        expect(props.market).toBe('kr');
        expect([
            props.active.map(item => item.slug),
            props.recent.map(item => item.slug),
        ]).toEqual([['kr-live-20261212'], ['kr-old-20261101']]);
        expect(mocks.loadActiveIssueSummaries).toHaveBeenCalledWith('kr');
        expect(mocks.loadActiveIssueSummaries).not.toHaveBeenCalledWith('us');
        expect(props.months.map(month => month.archive)).toEqual([
            { year: 2026, month: 12 },
            { year: 2026, month: 11 },
        ]);
    });

    it('달 링크는 그 시장에 이슈가 있는 달만이다', async () => {
        list([
            issue('us-live-20261210'),
            issue('kr-old-20261101', {
                market: 'kr',
                firstSeen: '2026-11-01T00:00:00.000Z',
                lastSeen: '2026-12-01T00:00:00.000Z',
            }),
        ]);

        const props = find(
            await MarketIssuesKrIndexRoute(params()),
            MarketIssuesIndexPage
        )?.props as { months: { archive: unknown }[] };

        expect(props.months.map(month => month.archive)).toEqual([
            { year: 2026, month: 11 },
        ]);
    });

    it('한국 탭의 메타데이터: 자기 주소 canonical, 한국 제목·설명, 자기 opengraph-image', async () => {
        list([issue('kr-live-20261212', { market: 'kr' })]);

        const metadata = await krPageModule.generateMetadata(params());

        expect(robotsOf(metadata)).toMatchObject({ index: true, follow: true });
        expect(metadata.alternates?.canonical).toBe(KR_INDEX_URL);
        expect(metadata.title).toBe('한국 시장을 움직인 주요 이슈');
        expect(metadata.description).toContain('한국 시장에 영향을 준 이슈');
        expect(metadata.openGraph).toMatchObject({ url: KR_INDEX_URL });
        expect(metadata.twitter?.images).toEqual([
            `${SITE_URL}/ko/market/issues/kr/opengraph-image`,
        ]);
    });

    it('색인은 탭마다 따로 판정한다: 한국 이슈만 있으면 한국 탭만 index다', async () => {
        list([issue('kr-live-20261212', { market: 'kr' })]);

        const us = await pageModule.generateMetadata(params());
        const kr = await krPageModule.generateMetadata(params());

        expect(robotsOf(us)).toMatchObject({ index: false });
        expect(robotsOf(kr)).toMatchObject({ index: true });
        expect(us.alternates?.canonical).toBe(INDEX_URL);
    });

    it('미국 이슈만 있으면 한국 탭은 noindex이고 RSS 링크가 없다', async () => {
        const metadata = await krPageModule.generateMetadata(params());

        expect(robotsOf(metadata)).toMatchObject({ index: false });
        expect(metadata.alternates).not.toHaveProperty('types');
        expect(metadata.alternates?.canonical).toBe(KR_INDEX_URL);
    });

    it('한국 탭의 구조화 데이터는 한국 주소와 한국 이슈만 싣는다', async () => {
        list([
            issue('us-live-20261210'),
            issue('kr-live-20261212', { market: 'kr' }),
        ]);

        const data = collectJsonLdData(
            await MarketIssuesKrIndexRoute(params())
        );

        expect(data[0]).toMatchObject({
            url: KR_INDEX_URL,
            name: '한국 시장을 움직인 주요 이슈',
        });
        expect(data[0]?.mainEntity).toMatchObject({
            numberOfItems: 1,
            itemListElement: [
                { url: `${SITE_URL}/market/issues/kr-live-20261212` },
            ],
        });
        expect(
            (data[1]?.itemListElement as { item: string }[]).map(
                crumb => crumb.item
            )
        ).toEqual([SITE_URL, `${SITE_URL}/market`, KR_INDEX_URL]);
    });

    it('한국 탭도 1시간 리터럴로 재검증하고 읽지 못하면 안내로 내린다', async () => {
        expect(krPageModule.revalidate).toBe(3600);
        mocks.loadAllPublicIssueListStatic.mockResolvedValue({
            status: 'degraded',
        });

        const tree = await MarketIssuesKrIndexRoute(params());

        expect((tree as ReactElement).type).toBe(MarketIssueUnavailablePage);
        expect(mocks.shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(
            1
        );
    });
});

describe('이슈 인덱스 라우트: 한국 이슈 단계 스위치', () => {
    it('한국 단계가 켜져 있으면 뷰에 krEnabled를 true로 넘긴다', async () => {
        const props = find(
            await MarketIssuesIndexRoute(params()),
            MarketIssuesIndexPage
        )?.props as { krEnabled: boolean };

        expect(props.krEnabled).toBe(true);
    });

    it('한국 단계가 꺼져 있으면 미국 탭은 그대로 서고 한국 탭 링크만 숨긴다', async () => {
        mocks.isMarketIssuesKrEnabled.mockReturnValue(false);

        const props = find(
            await MarketIssuesIndexRoute(params()),
            MarketIssuesIndexPage
        )?.props as { krEnabled: boolean; market: string };
        const metadata = await pageModule.generateMetadata(params());

        expect(props).toMatchObject({ krEnabled: false, market: 'us' });
        expect(robotsOf(metadata)).toMatchObject({ index: true });
    });

    it('한국 단계가 꺼져 있으면 한국 탭은 본문도 메타데이터도 404다', async () => {
        mocks.isMarketIssuesKrEnabled.mockReturnValue(false);
        list([issue('kr-live-20261212', { market: 'kr' })]);

        await expect(MarketIssuesKrIndexRoute(params())).rejects.toMatchObject({
            digest: expect.stringContaining('404'),
        });
        await expect(
            krPageModule.generateMetadata(params())
        ).rejects.toMatchObject({ digest: expect.stringContaining('404') });
        expect(mocks.loadAllPublicIssueListStatic).not.toHaveBeenCalled();
    });
});
