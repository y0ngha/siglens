const mocks = vi.hoisted(() => ({
    loadMarketExpectationsStatic: vi.fn(),
    shortenRevalidateForRuntimeDegrade: vi.fn(),
    resolveEventIssueLinks: vi.fn(),
}));

vi.mock('@/entities/market-expectations/api/loadMarketExpectations', () => ({
    loadMarketExpectationsStatic: mocks.loadMarketExpectationsStatic,
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade:
        mocks.shortenRevalidateForRuntimeDegrade,
}));
vi.mock(
    '@/app/[locale]/market/expectations/_lib/resolveEventIssueLinks',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/app/[locale]/market/expectations/_lib/resolveEventIssueLinks')
        >()),
        resolveEventIssueLinks: mocks.resolveEventIssueLinks,
    })
);
vi.mock('@/views/market-expectations/MarketExpectationsPage', () => ({
    MarketExpectationsPage: () => null,
}));

import type { Metadata } from 'next';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { collectJsonLdData } from '@/__tests__/utils/collectJsonLdData';
import {
    fullInput,
    FIXTURE_AS_OF,
} from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import { buildExpectationsDisplay } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import { MARKET_RSS_FEED_URL } from '@/shared/config/rssFeed';
import { SITE_URL } from '@/shared/lib/seo';
import { INDEXABLE_PAGE_ROBOTS } from '@/shared/test-utils/indexablePageRobots';
import { MarketExpectationsPage } from '@/views/market-expectations/MarketExpectationsPage';
import ko from '../../../../../../messages/ko.json';
import MarketExpectationsRoute, { generateMetadata } from '../page';

const URL = `${SITE_URL}/market/expectations`;
const params = (locale = 'ko') => ({ params: Promise.resolve({ locale }) });
const robotsOf = (metadata: Metadata) =>
    metadata.robots as { index: boolean; follow: boolean };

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

const FULL = buildExpectationsDisplay(fullInput());
const THIN_PAGE = buildExpectationsDisplay(
    fullInput({
        latest: {
            ...fullInput().latest,
            bond_implied: null,
            positioning: null,
        },
    })
);
const copy = ko.app.market.expectations;

function load(status: 'found' | 'missing' | 'degraded', value?: unknown) {
    mocks.loadMarketExpectationsStatic.mockResolvedValue(
        status === 'found' ? { status, value } : { status }
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    load('found', FULL);
    mocks.resolveEventIssueLinks.mockResolvedValue({});
});

describe('시장 기대 라우트 - 메타데이터', () => {
    it('색인 대상이면 index이고 제목에 가장 가까운 회의의 가장 높은 결과와 기준일이 든다', async () => {
        const metadata = await generateMetadata(params());

        expect(robotsOf(metadata)).toMatchObject(INDEXABLE_PAGE_ROBOTS);
        expect(metadata.title).toEqual({
            absolute: '시장 기대: 1월 FOMC 금리 인상 확률 75% (12월 10일 기준)',
        });
        // 선물 줄은 있고 1주 전 값은 없는 화면이라 "1주 전과 비교"는 말하지 않는다.
        expect(metadata.description).toBe(copy.descriptionFutures);
        expect(metadata.alternates?.canonical).toBe(URL);
        expect(metadata.alternates).not.toHaveProperty('languages');
    });

    it('공유 카드는 공용 이미지가 아니라 자기 opengraph-image다', async () => {
        const metadata = await generateMetadata(params());

        expect(metadata.twitter?.images).toEqual([
            `${SITE_URL}/ko/market/expectations/opengraph-image`,
        ]);
    });

    it.each([
        ['구역이 3개 미만', () => load('found', THIN_PAGE)],
        ['값이 없다', () => load('missing')],
        ['읽지 못했다', () => load('degraded')],
    ])('%s: noindex이고 canonical은 그대로다', async (_label, arrange) => {
        arrange();

        const metadata = await generateMetadata(params());

        expect(robotsOf(metadata)).toMatchObject({
            index: false,
            follow: true,
        });
        expect(metadata.alternates?.canonical).toBe(URL);
    });

    it('값이 없으면 제목은 이름만이고 설명은 그대로다(모든 필드를 명시한다)', async () => {
        load('missing');

        const metadata = await generateMetadata(params());

        expect(metadata.title).toEqual({ absolute: copy.titleEmpty });
        expect(metadata.description).toBe(copy.description);
        expect(metadata.openGraph).toBeDefined();
    });

    it('다른 로케일은 noindex이고 canonical은 한국어 주소다', async () => {
        const metadata = await generateMetadata(params('en'));

        expect(robotsOf(metadata)).toMatchObject({ index: false });
        expect(metadata.alternates?.canonical).toBe(URL);
    });
});

describe('시장 기대 라우트 - RSS 발견 링크', () => {
    it('색인 대상 한국어 화면에는 시장 전용 피드 링크를 걸고 canonical은 그대로다', async () => {
        const metadata = await generateMetadata(params());

        expect(metadata.alternates?.types).toEqual({
            'application/rss+xml': MARKET_RSS_FEED_URL,
        });
        expect(metadata.alternates?.canonical).toBe(URL);
    });

    it.each([
        ['구역이 3개 미만', () => load('found', THIN_PAGE)],
        ['값이 없다', () => load('missing')],
    ])('%s(noindex): 걸지 않는다', async (_label, arrange) => {
        arrange();

        expect(
            (await generateMetadata(params())).alternates
        ).not.toHaveProperty('types');
    });

    it('다른 로케일에는 걸지 않는다', async () => {
        expect(
            (await generateMetadata(params('en'))).alternates
        ).not.toHaveProperty('types');
    });
});

describe('시장 기대 라우트 - 본문', () => {
    it('색인 대상이면 WebPage와 BreadcrumbList를 낸다(dateModified는 값의 기준 시각)', async () => {
        const tree = await MarketExpectationsRoute(params());

        const data = collectJsonLdData(tree);
        expect(data.map(entry => entry['@type'])).toEqual([
            'WebPage',
            'BreadcrumbList',
        ]);
        expect(data[0]).toMatchObject({
            url: URL,
            dateModified: FIXTURE_AS_OF,
            name: '시장 기대: 1월 FOMC 금리 인상 확률 75% (12월 10일 기준)',
        });
        expect(JSON.stringify(data)).not.toContain('FAQPage');
        expect(
            (data[1]?.itemListElement as { name: string }[]).at(-1)?.name
        ).toBe(ko.views['market-expectations'].title);
    });

    it.each([
        ['noindex 화면(구역 부족)', () => load('found', THIN_PAGE), 'ko'],
        ['값이 없다', () => load('missing'), 'ko'],
        ['다른 로케일', () => load('found', FULL), 'en'],
    ])('%s: 구조화 데이터를 내지 않는다', async (_label, arrange, locale) => {
        arrange();

        const tree = await MarketExpectationsRoute(params(locale));

        expect(collectJsonLdData(tree)).toEqual([]);
    });

    it('값을 뷰에 넘기고 재생성 주기는 그대로 둔다', async () => {
        const tree = await MarketExpectationsRoute(params());

        expect(
            find(tree, MarketExpectationsPage)?.props as {
                display: unknown;
                locale: string;
            }
        ).toMatchObject({ display: FULL, locale: 'ko' });
        expect(mocks.shortenRevalidateForRuntimeDegrade).not.toHaveBeenCalled();
    });

    it('사건 구역 줄의 관련 이슈 링크를 화면 값과 함께 뷰에 넘긴다', async () => {
        const links = {
            'kalshi:event-shutdown:2026-12-12': {
                slug: 'us-shutdown',
                title: '셧다운 위기',
            },
        };
        mocks.resolveEventIssueLinks.mockResolvedValue(links);

        const tree = await MarketExpectationsRoute(params());

        expect(mocks.resolveEventIssueLinks).toHaveBeenCalledWith(FULL);
        expect(
            (
                find(tree, MarketExpectationsPage)?.props as {
                    issueLinks: unknown;
                }
            ).issueLinks
        ).toBe(links);
    });

    it.each(['missing', 'degraded'] as const)(
        '%s이면 빈 화면(display=null)을 그리고 빈 화면이 1시간 굳지 않게 재생성 주기를 낮춘다',
        async status => {
            load(status);

            const tree = await MarketExpectationsRoute(params());

            expect(
                (
                    find(tree, MarketExpectationsPage)?.props as {
                        display: unknown;
                    }
                ).display
            ).toBeNull();
            expect(
                mocks.shortenRevalidateForRuntimeDegrade
            ).toHaveBeenCalledTimes(1);
        }
    );
});
