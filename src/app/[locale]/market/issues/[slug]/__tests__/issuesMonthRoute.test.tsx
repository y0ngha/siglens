const mocks = vi.hoisted(() => ({
    loadAllIssueMonthStatic: vi.fn(),
    shortenRevalidateForRuntimeDegrade: vi.fn(),
    shortenRevalidateForMissingPage: vi.fn(),
}));

vi.mock('@/entities/market-issue/api/marketIssueStaticCache', () => ({
    loadAllIssueMonthStatic: mocks.loadAllIssueMonthStatic,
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
vi.mock('@/views/market-issues/MarketIssuesMonthPage', () => ({
    MarketIssuesMonthPage: () => null,
}));
vi.mock('@/views/market-issues/MarketIssueUnavailablePage', () => ({
    MarketIssueUnavailablePage: () => null,
}));

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { collectJsonLdData } from '@/__tests__/utils/collectJsonLdData';
import type { IssueListItem } from '@/entities/market-issue/lib/issueSummaries';
import { MARKET_RSS_FEED_URL } from '@/shared/config/rssFeed';
import { SITE_URL } from '@/shared/lib/seo';
import { MarketIssuesMonthPage } from '@/views/market-issues/MarketIssuesMonthPage';
import { MarketIssueUnavailablePage } from '@/views/market-issues/MarketIssueUnavailablePage';
import MarketIssuesMonthRoute, * as pageModule from '../[month]/page';

const MONTH_URL = `${SITE_URL}/market/issues/2026/12`;
const params = (year: string, month: string, locale = 'ko') => ({
    params: Promise.resolve({ locale, slug: year, month }),
});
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
    firstSeen: string,
    overrides: Partial<IssueListItem> = {}
): IssueListItem {
    return {
        market: 'us',
        slug,
        titleKo: `${slug} 제목`,
        summaryKo: '요약이에요.',
        firstSeen,
        lastSeen: firstSeen,
        modifiedAt: overrides.lastSeen ?? firstSeen,
        publishedAt: firstSeen,
        indexable: true,
        ...overrides,
    };
}

/**
 * 저장소가 달 범위(처음 보도된 시각, UTC)로 거른 결과를 흉내 낸다. 라우트는 전체 목록이 아니라 **그 달의 읽기**만 부르므로 목 역시
 * 요청한 연·월만 돌려줘야 한다(전체를 돌려주면 라우트가 거른다고 착각하는 테스트가 된다).
 */
function list(items: IssueListItem[]) {
    mocks.loadAllIssueMonthStatic.mockImplementation(
        async (year: number, month: number) => ({
            status: 'found',
            value: items.filter(item => {
                const first = new Date(item.firstSeen);
                return (
                    first.getUTCFullYear() === year &&
                    first.getUTCMonth() + 1 === month
                );
            }),
        })
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    // 2027년 2월 15일 정오(UTC).
    vi.useFakeTimers({
        toFake: ['Date'],
        now: new Date('2027-02-15T12:00:00Z'),
    });
    list([
        issue('dec-b-20261210', '2026-12-10T00:00:00Z'),
        issue('dec-a-20261203', '2026-12-03T00:00:00Z'),
        issue('nov-20261110', '2026-11-10T00:00:00Z'),
    ]);
});

afterEach(() => {
    vi.useRealTimers();
});

describe('이슈 월별 보관함 라우트: ISR 설정', () => {
    it('재검증 주기는 1시간 리터럴이고 정적 파라미터는 비어 있다(온디맨드 ISR)', async () => {
        expect(pageModule.revalidate).toBe(3600);
        await expect(pageModule.generateStaticParams()).resolves.toEqual([]);
    });
});

describe('이슈 월별 보관함 라우트: 404', () => {
    it.each([
        ['한 자리 월', '2026', '1'],
        ['범위 밖 월', '2026', '13'],
        ['두 자리 연', '26', '12'],
        ['숫자가 아닌 값', 'abcd', '12'],
        ['가장 이른 달보다 앞', '2026', '11'],
        ['미래의 달', '2027', '03'],
        ['이슈 슬러그를 연 자리에 넣은 값', 'us-ppi-2026-11-20261210', '12'],
    ])('%s는 404이고 목록을 읽지 않는다', async (_label, year, month) => {
        await expect(
            pageModule.generateMetadata(params(year, month))
        ).rejects.toThrow('NEXT_NOT_FOUND');
        await expect(
            MarketIssuesMonthRoute(params(year, month))
        ).rejects.toThrow('NEXT_NOT_FOUND');

        expect(notFound).toHaveBeenCalled();
        expect(mocks.loadAllIssueMonthStatic).not.toHaveBeenCalled();
    });

    it('이슈가 하나도 없는 달은 메타데이터도 페이지도 404다(빈 화면 200이 아니다)', async () => {
        await expect(
            pageModule.generateMetadata(params('2027', '01'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
        await expect(
            MarketIssuesMonthRoute(params('2027', '01'))
        ).rejects.toThrow('NEXT_NOT_FOUND');
        // 새 달의 첫 이슈가 나온 뒤에도 엣지에 404가 남지 않게 짧은 수명을 건다.
        expect(mocks.shortenRevalidateForMissingPage).toHaveBeenCalled();
    });
});

describe('이슈 월별 보관함 라우트: 메타데이터', () => {
    it('색인 대상 이슈가 있는 달은 index이고 자기 주소 canonical, 연월 제목, 시장 RSS 발견 링크가 있다', async () => {
        const metadata = await pageModule.generateMetadata(
            params('2026', '12')
        );

        expect(robotsOf(metadata)).toMatchObject({ index: true, follow: true });
        expect(metadata.alternates?.canonical).toBe(MONTH_URL);
        expect(metadata.alternates?.types).toEqual({
            'application/rss+xml': MARKET_RSS_FEED_URL,
        });
        expect(metadata.title).toBe('2026년 12월 시장을 움직인 주요 이슈');
        expect(metadata.description).toContain('2026년 12월');
        // 두 시장의 이슈를 함께 싣는 보관함이라 설명에도 두 시장이 다 있다.
        expect(metadata.description).toContain('미국과 한국');
    });

    it('색인 대상 이슈가 하나도 없는 달은 noindex이고 RSS 링크도 없다(페이지는 열린다)', async () => {
        list([
            issue('thin-20261203', '2026-12-03T00:00:00Z', {
                indexable: false,
            }),
        ]);

        const metadata = await pageModule.generateMetadata(
            params('2026', '12')
        );

        expect(robotsOf(metadata)).toMatchObject({
            index: false,
            follow: true,
        });
        expect(metadata.alternates).not.toHaveProperty('types');
    });

    it.each(['en', 'ja', 'zh'])(
        '%s 주소: noindex이고 canonical은 한국어 주소다',
        async locale => {
            const metadata = await pageModule.generateMetadata(
                params('2026', '12', locale)
            );

            expect(robotsOf(metadata)).toMatchObject({ index: false });
            expect(metadata.alternates?.canonical).toBe(MONTH_URL);
            expect(metadata.alternates).not.toHaveProperty('types');
        }
    );

    it('읽지 못했으면 noindex 메타데이터다', async () => {
        mocks.loadAllIssueMonthStatic.mockResolvedValue({
            status: 'degraded',
        });

        expect(
            robotsOf(await pageModule.generateMetadata(params('2026', '12')))
        ).toMatchObject({ index: false });
    });
});

describe('이슈 월별 보관함 라우트: 본문', () => {
    it('그 달의 읽기를 달 단위로 직접 부른다(전체 목록의 상한에 기대지 않는다)', async () => {
        await MarketIssuesMonthRoute(params('2026', '12'));

        expect(mocks.loadAllIssueMonthStatic).toHaveBeenCalledWith(2026, 12);
        expect(mocks.loadAllIssueMonthStatic).toHaveBeenCalledTimes(1);
    });

    it('두 시장의 이슈를 한 달 읽기로 받아 뷰에 넘긴다(시장 구역은 뷰가 나눈다)', async () => {
        list([
            issue('us-20261203', '2026-12-03T00:00:00Z'),
            issue('kr-20261205', '2026-12-05T00:00:00Z', { market: 'kr' }),
        ]);

        const tree = await MarketIssuesMonthRoute(params('2026', '12'));

        expect(
            (
                find(tree, MarketIssuesMonthPage)?.props as {
                    items: IssueListItem[];
                }
            ).items.map(item => [item.slug, item.market])
        ).toEqual([
            ['us-20261203', 'us'],
            ['kr-20261205', 'kr'],
        ]);
    });

    it('뷰에 달과 그 달에 처음 보도된 이슈(최근 순)만 넘긴다', async () => {
        const tree = await MarketIssuesMonthRoute(params('2026', '12'));

        expect(find(tree, MarketIssuesMonthPage)?.props).toMatchObject({
            archive: { year: 2026, month: 12 },
            items: [
                expect.objectContaining({ slug: 'dec-b-20261210' }),
                expect.objectContaining({ slug: 'dec-a-20261203' }),
            ],
        });
        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });

    it('색인 대상이면 CollectionPage(색인 대상 이슈만)와 BreadcrumbList(시장 분석, 인덱스, 이 달)를 낸다', async () => {
        list([
            issue('dec-a-20261203', '2026-12-03T00:00:00Z'),
            issue('thin-20261204', '2026-12-04T00:00:00Z', {
                indexable: false,
            }),
        ]);

        const data = collectJsonLdData(
            await MarketIssuesMonthRoute(params('2026', '12'))
        );

        expect(data.map(item => item['@type'])).toEqual([
            'CollectionPage',
            'BreadcrumbList',
        ]);
        expect(data[0]).toMatchObject({ url: MONTH_URL });
        expect(data[0]?.mainEntity).toMatchObject({
            numberOfItems: 1,
            itemListElement: [
                {
                    name: 'dec-a-20261203 제목',
                    url: `${SITE_URL}/market/issues/dec-a-20261203`,
                },
            ],
        });
        expect(
            (data[1]?.itemListElement as { item: string }[]).map(
                crumb => crumb.item
            )
        ).toEqual([
            SITE_URL,
            `${SITE_URL}/market`,
            `${SITE_URL}/market/issues`,
            MONTH_URL,
        ]);
    });

    it('noindex 달과 다른 로케일 화면은 구조화 데이터를 내지 않는다', async () => {
        list([
            issue('thin-20261203', '2026-12-03T00:00:00Z', {
                indexable: false,
            }),
        ]);
        expect(
            collectJsonLdData(
                await MarketIssuesMonthRoute(params('2026', '12'))
            )
        ).toEqual([]);

        list([issue('dec-a-20261203', '2026-12-03T00:00:00Z')]);
        expect(
            collectJsonLdData(
                await MarketIssuesMonthRoute(params('2026', '12', 'en'))
            )
        ).toEqual([]);
    });

    it('읽지 못했으면 안내 화면으로 내리고 이 렌더의 재생성 주기를 짧게 건다', async () => {
        mocks.loadAllIssueMonthStatic.mockResolvedValue({
            status: 'degraded',
        });

        const tree = await MarketIssuesMonthRoute(params('2026', '12'));

        expect((tree as ReactElement).type).toBe(MarketIssueUnavailablePage);
        expect(mocks.shortenRevalidateForRuntimeDegrade).toHaveBeenCalledTimes(
            1
        );
    });
});
