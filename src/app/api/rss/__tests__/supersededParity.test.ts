const mocks = vi.hoisted(() => ({
    loadDeclaredUrls: vi.fn(),
    buildRssItem: vi.fn(),
    loadRecentMarketArticlesStatic: vi.fn(),
    loadRecentPreopenArticlesStatic: vi.fn(),
    loadRecentKrArticlesStatic: vi.fn(),
    loadRecentKrPreopenArticlesStatic: vi.fn(),
    loadMarketIssueRssItems: vi.fn(),
    loadMacroExplainerRssItems: vi.fn(),
}));

vi.mock('@/app/api/rss/_lib/loadDeclaredUrls', () => ({
    loadDeclaredUrls: mocks.loadDeclaredUrls,
}));
// 허브 브리핑 읽기는 이 테스트의 관심이 아니다 — 어느 허브가 `/rss.xml`에 남느냐만 본다. 대상 판정(`isEligibleRssSource`)은 실물이다.
vi.mock('@/app/api/rss/_lib/buildRssItem', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/app/api/rss/_lib/buildRssItem')
    >()),
    buildRssItem: mocks.buildRssItem,
}));
// 시장 글 로더(`loadMarketArticleRssItems`)는 실물이고, 그 아래 DB 읽기만 목이다. 두 피드가 같은 로더를 부르는지가 이 테스트의 핵심이다.
vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    MARKET_ARTICLE_LIST_LIMIT: 60,
    loadRecentMarketArticlesStatic: mocks.loadRecentMarketArticlesStatic,
    loadRecentPreopenArticlesStatic: mocks.loadRecentPreopenArticlesStatic,
    loadRecentKrArticlesStatic: mocks.loadRecentKrArticlesStatic,
    loadRecentKrPreopenArticlesStatic: mocks.loadRecentKrPreopenArticlesStatic,
}));
vi.mock('@/app/api/rss/_lib/loadMarketIssueRssItems', () => ({
    loadMarketIssueRssItems: mocks.loadMarketIssueRssItems,
}));
vi.mock('@/app/api/rss/_lib/loadMacroExplainerRssItems', () => ({
    loadMacroExplainerRssItems: mocks.loadMacroExplainerRssItems,
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    ARTICLE_TITLE,
    marketArticleListItem,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { GET as getMarketFeedOf } from '@/app/api/rss/market/[market]/route';
import { GET as getMarketFeed } from '@/app/api/rss/market/route';
import { GET as getFeed } from '@/app/api/rss/route';
import { rssSources } from '@/app/api/rss/sources';
import { rssMarketSurface } from '@/entities/rss-feed/model';
import type { RssItem } from '@/entities/rss-feed/model';
import { SITE_URL } from '@/shared/lib/seo';

const ARTICLE_LINK = `${SITE_URL}/market/daily/us/2026-12-09`;
const US_HUB_LINK = `${SITE_URL}/market`;
const HUB_TITLE = '미국 시장 브리핑';
const KR_HUB_TITLE = '한국 시장 브리핑';

const request = (path: string) =>
    new Request(`https://siglens.io${path}`, {
        headers: { host: 'siglens.io' },
    });

const titlesOf = (xml: string): string[] =>
    [...xml.matchAll(/<item>\s*<title>([^<]*)<\/title>/g)].map(match =>
        (match[1] ?? '').replaceAll('&amp;', '&')
    );

/** 허브 소스마다 항목을 만든 것처럼 돌려준다(선언된 주소의 소스만 이 함수까지 온다). */
function hubItemFor(surface: string, path: string | null): RssItem | null {
    if (path === null) return null;
    return {
        title: surface === rssMarketSurface('us') ? HUB_TITLE : KR_HUB_TITLE,
        link: `${SITE_URL}${path}`,
        guid: `${SITE_URL}${path}#hub`,
        pubDate: new Date('2026-12-09T09:00:00.000Z'),
        description: '허브 요약이에요.',
    };
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubEnv('MARKET_REPORT_ENABLED', 'true');
    vi.stubEnv('MARKET_REPORT_KR_ENABLED', 'false');
    mocks.loadDeclaredUrls.mockResolvedValue(
        new Set([ARTICLE_LINK, US_HUB_LINK])
    );
    mocks.buildRssItem.mockImplementation(
        async (source: { surface: string; path: string | null }) =>
            hubItemFor(source.surface, source.path)
    );
    mocks.loadRecentMarketArticlesStatic.mockResolvedValue({
        status: 'found',
        value: [marketArticleListItem()],
    });
    for (const loader of [
        mocks.loadRecentPreopenArticlesStatic,
        mocks.loadRecentKrArticlesStatic,
        mocks.loadRecentKrPreopenArticlesStatic,
    ]) {
        loader.mockResolvedValue({ status: 'missing' });
    }
    mocks.loadMarketIssueRssItems.mockResolvedValue([]);
    mocks.loadMacroExplainerRssItems.mockResolvedValue([]);
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('/rss.xml이 허브 브리핑을 빼는 시장과 시장 피드의 글 집합', () => {
    it('시장 글이 켜진 시장: 허브 브리핑은 /rss.xml에서 빠지고, 오늘 글은 시장 피드에 실린다(같은 글 로더를 쓴다)', async () => {
        const [feed, market, us] = await Promise.all([
            getFeed(request('/api/rss')).then(res => res.text()),
            getMarketFeed(request('/api/rss/market')).then(res => res.text()),
            getMarketFeedOf(request('/api/rss/market/us'), {
                params: Promise.resolve({ market: 'us' }),
            }).then(res => res.text()),
        ]);

        // 허브 브리핑이 빠졌고(시장 피드로 구독 경로가 넘어갔다) 그 자리를 글이 채운다.
        expect(titlesOf(feed)).not.toContain(HUB_TITLE);
        expect(titlesOf(feed)).toContain(ARTICLE_TITLE);
        // 시장 피드(전체, 미국)에도 같은 글이 실린다 — 허브만 빼고 글이 어느 피드에도 없는 상태가 되지 않는다.
        expect(titlesOf(market)).toContain(ARTICLE_TITLE);
        expect(titlesOf(us)).toContain(ARTICLE_TITLE);
        expect(titlesOf(market)).not.toContain(HUB_TITLE);
    });

    it('빠지는 허브는 시장 글이 켜진 시장의 것뿐이다: 한국 글이 꺼져 있으면 한국 허브는 남는다', async () => {
        mocks.loadDeclaredUrls.mockResolvedValue(
            new Set([ARTICLE_LINK, US_HUB_LINK, `${SITE_URL}/market/kr`])
        );

        const feed = await (await getFeed(request('/api/rss'))).text();

        expect(titlesOf(feed)).not.toContain(HUB_TITLE);
        expect(titlesOf(feed)).toContain(KR_HUB_TITLE);
    });

    it('시장 글이 꺼진 시장은 허브 브리핑이 /rss.xml에 남는다', async () => {
        vi.stubEnv('MARKET_REPORT_ENABLED', 'false');

        const feed = await (await getFeed(request('/api/rss'))).text();

        expect(titlesOf(feed)).toContain(HUB_TITLE);
    });

    it('소스 목록에는 허브 브리핑 표면이 실제로 있다(빠지는 대상이 허공이 아니다)', () => {
        expect(rssSources().map(source => source.surface)).toContain(
            rssMarketSurface('us')
        );
    });
});
