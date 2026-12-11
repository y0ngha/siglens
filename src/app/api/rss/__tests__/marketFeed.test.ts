const mocks = vi.hoisted(() => ({
    loadDeclaredUrls: vi.fn(),
    loadMarketArticleRssItems: vi.fn(),
    loadMarketIssueRssItems: vi.fn(),
    loadMacroExplainerRssItems: vi.fn(),
}));

vi.mock('@/app/api/rss/_lib/loadDeclaredUrls', () => ({
    loadDeclaredUrls: mocks.loadDeclaredUrls,
}));
vi.mock('@/app/api/rss/_lib/loadMarketArticleRssItems', () => ({
    loadMarketArticleRssItems: mocks.loadMarketArticleRssItems,
}));
vi.mock('@/app/api/rss/_lib/loadMarketIssueRssItems', () => ({
    loadMarketIssueRssItems: mocks.loadMarketIssueRssItems,
}));
vi.mock('@/app/api/rss/_lib/loadMacroExplainerRssItems', () => ({
    loadMacroExplainerRssItems: mocks.loadMacroExplainerRssItems,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RETRY_AFTER_SECONDS } from '@/app/api/_shared/constants';
import {
    MARKET_FEED_ARTICLE_LIMIT,
    MARKET_FEED_CACHE_CONTROL,
    MARKET_FEED_TTL_MINUTES,
} from '@/app/api/rss/_lib/marketFeedResponse';
import { GET as getMarketFeedOf } from '@/app/api/rss/market/[market]/route';
import { GET as getMarketFeed } from '@/app/api/rss/market/route';
import { MARKET_FEED_COPY } from '@/app/api/rss/marketFeedLabels';
import { SITEMAP_UNAVAILABLE_BODY } from '@/app/api/sitemap/_shared/constants';
import type { RssItem } from '@/entities/rss-feed/model';
import { SITE_URL } from '@/shared/lib/seo';
import nextConfig from '../../../../../next.config';

function request(path: string, host = 'siglens.io'): Request {
    return new Request(`https://${host}${path}`, { headers: { host } });
}

function item(overrides: Partial<RssItem> = {}): RssItem {
    return {
        title: '12월 9일 미국 증시 마감',
        link: `${SITE_URL}/market/daily/us/2026-12-09`,
        guid: `${SITE_URL}/market/daily/us/2026-12-09#abc123abc123`,
        pubDate: new Date('2026-12-09T21:41:07.123Z'),
        description: '요약이에요.',
        categories: ['미국 증시', '마감'],
        creator: '시그렌즈',
        ...overrides,
    };
}

/** 여는 태그와 닫는 태그가 짝을 이루는지 본다(CDATA와 선언은 건너뛴다). 정규식으로 충분한 단순한 구조다. */
function isBalancedXml(xml: string): boolean {
    const body = xml
        .replace(/<\?xml[^>]*\?>/g, '')
        .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
    const stack: string[] = [];
    for (const [, closing, name, selfClosing] of body.matchAll(
        /<(\/?)([A-Za-z][\w:.-]*)[^>]*?(\/?)>/g
    )) {
        if (selfClosing === '/') continue;
        if (closing === '') {
            stack.push(name ?? '');
        } else if (stack.pop() !== name) {
            return false;
        }
    }
    return stack.length === 0;
}

beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadDeclaredUrls.mockResolvedValue(new Set<string>(['declared']));
    mocks.loadMarketArticleRssItems.mockResolvedValue([item()]);
    mocks.loadMarketIssueRssItems.mockResolvedValue([
        item({
            title: '미국 도매물가 급등',
            link: `${SITE_URL}/market/issues/us-ppi-20261210`,
            guid: `${SITE_URL}/market/issues/us-ppi-20261210`,
            pubDate: new Date('2026-12-10T14:00:00.000Z'),
            categories: ['미국 증시', '주요 이슈'],
        }),
    ]);
    mocks.loadMacroExplainerRssItems.mockResolvedValue([
        item({
            title: 'CPI 해설',
            link: `${SITE_URL}/guide/macro/cpi`,
            guid: `${SITE_URL}/guide/macro/cpi`,
            pubDate: new Date('2026-12-05T00:00:00.000Z'),
            categories: ['시장 용어'],
        }),
    ]);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('GET /api/rss/market (/rss/market.xml)', () => {
    it('RSS 콘텐츠 타입과 10분 신선 + 10분 stale 캐시 헤더로 답한다', async () => {
        const res = await getMarketFeed(request('/api/rss/market'));

        expect(res.status).toBe(200);
        expect(res.headers.get('Content-Type')).toBe(
            'application/rss+xml; charset=utf-8'
        );
        expect(res.headers.get('Cache-Control')).toBe(
            'public, max-age=600, stale-while-revalidate=600'
        );
        expect(MARKET_FEED_CACHE_CONTROL).toBe(
            res.headers.get('Cache-Control')
        );
    });

    it('시장 글, 주요 이슈, 시장 용어 해설을 한 피드에 싣고 최신순으로 정렬한다', async () => {
        const xml = await (
            await getMarketFeed(request('/api/rss/market'))
        ).text();

        const titles = [
            ...xml.matchAll(/<item>\s*<title>([^<]*)<\/title>/g),
        ].map(match => match[1]);
        expect(titles).toEqual([
            '미국 도매물가 급등',
            '12월 9일 미국 증시 마감',
            'CPI 해설',
        ]);
    });

    it('전체 피드는 시장을 정하지 않고 글과 이슈를 읽는다(시장 키 자체가 없다)', async () => {
        await getMarketFeed(request('/api/rss/market'));

        expect(mocks.loadMarketArticleRssItems.mock.lastCall?.[1]).toEqual({
            limit: MARKET_FEED_ARTICLE_LIMIT,
            withMeta: true,
        });
        expect(
            mocks.loadMarketArticleRssItems.mock.lastCall?.[1]
        ).not.toHaveProperty('market');
        expect(mocks.loadMarketIssueRssItems).toHaveBeenCalledWith(
            new Set(['declared']),
            undefined
        );
        expect(mocks.loadMacroExplainerRssItems).toHaveBeenCalledTimes(1);
    });

    it('항목마다 분류와 dc:creator를 싣고 채널에 ttl 30과 자기 주소를 싣는다', async () => {
        const xml = await (
            await getMarketFeed(request('/api/rss/market'))
        ).text();

        expect(xml).toContain('<category>미국 증시</category>');
        expect(xml).toContain('<category>마감</category>');
        expect(xml).toContain('<category>주요 이슈</category>');
        expect(xml).toContain('<category>시장 용어</category>');
        expect(xml).toContain('<dc:creator>시그렌즈</dc:creator>');
        expect(xml).toContain(`<ttl>${MARKET_FEED_TTL_MINUTES}</ttl>`);
        expect(MARKET_FEED_TTL_MINUTES).toBe(30);
        expect(xml).toContain(
            `<atom:link href="${SITE_URL}/rss/market.xml" rel="self" type="application/rss+xml"/>`
        );
        expect(xml).toContain('<language>ko</language>');
    });

    it('이슈 항목의 guid는 이슈 주소 그대로다', async () => {
        const xml = await (
            await getMarketFeed(request('/api/rss/market'))
        ).text();

        expect(xml).toContain(
            `<guid isPermaLink="false">${SITE_URL}/market/issues/us-ppi-20261210</guid>`
        );
    });

    it('만들어진 문서는 태그가 짝을 이루는 유효한 XML이다', async () => {
        const xml = await (
            await getMarketFeed(request('/api/rss/market'))
        ).text();

        expect(isBalancedXml(xml)).toBe(true);
        expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(
            true
        );
    });

    it('세 갈래 로더에 사이트맵이 선언한 주소 집합을 그대로 넘긴다(선언 밖 주소는 로더가 거른다)', async () => {
        await getMarketFeed(request('/api/rss/market'));

        expect(mocks.loadMarketArticleRssItems).toHaveBeenCalledWith(
            new Set(['declared']),
            expect.objectContaining({ limit: 60, withMeta: true })
        );
        expect(mocks.loadMarketIssueRssItems).toHaveBeenCalledWith(
            new Set(['declared']),
            undefined
        );
        expect(mocks.loadMacroExplainerRssItems).toHaveBeenCalledWith(
            new Set(['declared'])
        );
    });

    it('항목이 하나도 없어도 유효한 빈 채널이고 lastBuildDate를 지어내지 않는다', async () => {
        mocks.loadMarketArticleRssItems.mockResolvedValue([]);
        mocks.loadMarketIssueRssItems.mockResolvedValue([]);
        mocks.loadMacroExplainerRssItems.mockResolvedValue([]);

        const res = await getMarketFeed(request('/api/rss/market'));
        const xml = await res.text();

        expect(res.status).toBe(200);
        expect(xml).not.toContain('<item>');
        expect(xml).not.toContain('lastBuildDate');
        expect(isBalancedXml(xml)).toBe(true);
    });

    it('사이트맵 선언 목록을 못 읽으면 503 + Retry-After이고 캐시 헤더를 두지 않는다', async () => {
        mocks.loadDeclaredUrls.mockResolvedValue(null);

        const res = await getMarketFeed(request('/api/rss/market'));

        expect(res.status).toBe(503);
        expect(await res.text()).toBe(SITEMAP_UNAVAILABLE_BODY);
        expect(res.headers.get('Retry-After')).toBe(RETRY_AFTER_SECONDS);
        expect(res.headers.get('Cache-Control')).toBeNull();
        expect(mocks.loadMarketArticleRssItems).not.toHaveBeenCalled();
    });

    it('ai 호스트에는 답하지 않는다', async () => {
        const res = await getMarketFeed(
            request('/api/rss/market', 'ai.siglens.io')
        );

        expect(res.status).toBe(404);
        expect(mocks.loadDeclaredUrls).not.toHaveBeenCalled();
    });
});

describe('GET /api/rss/market/[market] (/rss/market-us.xml, /rss/market-kr.xml)', () => {
    const params = (market: string) => ({
        params: Promise.resolve({ market }),
    });

    it.each(['us', 'kr'] as const)(
        '%s 피드는 그 시장의 글과 이슈만 읽고 용어 해설은 읽지 않는다',
        async market => {
            const res = await getMarketFeedOf(
                request(`/api/rss/market/${market}`),
                params(market)
            );

            expect(res.status).toBe(200);
            expect(mocks.loadMarketArticleRssItems).toHaveBeenCalledWith(
                new Set(['declared']),
                expect.objectContaining({ market, withMeta: true })
            );
            expect(mocks.loadMarketIssueRssItems).toHaveBeenCalledWith(
                new Set(['declared']),
                market
            );
            expect(mocks.loadMacroExplainerRssItems).not.toHaveBeenCalled();
            const xml = await res.text();
            expect(xml).toContain(
                `<atom:link href="${SITE_URL}/rss/market-${market}.xml" rel="self" type="application/rss+xml"/>`
            );
            expect(res.headers.get('Cache-Control')).toBe(
                MARKET_FEED_CACHE_CONTROL
            );
            expect(isBalancedXml(xml)).toBe(true);
        }
    );

    it('모르는 시장은 404다', async () => {
        const res = await getMarketFeedOf(
            request('/api/rss/market/jp'),
            params('jp')
        );

        expect(res.status).toBe(404);
        expect(mocks.loadDeclaredUrls).not.toHaveBeenCalled();
    });

    it('선언 목록을 못 읽으면 503이다', async () => {
        mocks.loadDeclaredUrls.mockResolvedValue(null);

        const res = await getMarketFeedOf(
            request('/api/rss/market/us'),
            params('us')
        );

        expect(res.status).toBe(503);
    });

    it('ai 호스트에는 답하지 않는다', async () => {
        const res = await getMarketFeedOf(
            request('/api/rss/market/us', 'ai.siglens.io'),
            params('us')
        );

        expect(res.status).toBe(404);
    });
});

describe('시장 피드의 제목과 설명', () => {
    const channelOf = (xml: string) => ({
        title: /<channel>\s*<title>([^<]*)<\/title>/.exec(xml)?.[1],
        description:
            /<channel>[\s\S]*?<description>([^<]*)<\/description>/.exec(
                xml
            )?.[1],
    });

    it('전체 피드와 시장별 피드가 한 곳(MARKET_FEED_COPY)의 문구를 쓰고 브랜드 표기가 앞에 붙는다', async () => {
        const all = channelOf(
            await (await getMarketFeed(request('/api/rss/market'))).text()
        );
        expect(all.title).toContain(MARKET_FEED_COPY.all.title);
        expect(all.description).toContain(
            MARKET_FEED_COPY.all.description.slice(0, 20)
        );

        for (const market of ['us', 'kr'] as const) {
            const xml = await (
                await getMarketFeedOf(request(`/api/rss/market/${market}`), {
                    params: Promise.resolve({ market }),
                })
            ).text();
            expect(channelOf(xml).title).toContain(
                MARKET_FEED_COPY[market].title
            );
        }
    });

    it('시장별 피드의 설명은 그 시장의 이슈를 싣는다고 말하고, 용어 해설은 전체 피드만 말한다', () => {
        expect(MARKET_FEED_COPY.us.description).toContain('미국 시장');
        expect(MARKET_FEED_COPY.kr.description).toContain('한국 시장');
        expect(MARKET_FEED_COPY.all.description).toContain('시장 용어 해설');
        expect(MARKET_FEED_COPY.us.description).not.toContain('용어');
        expect(MARKET_FEED_COPY.kr.description).not.toContain('용어');
    });
});

describe('nextConfig 시장 RSS rewrite', () => {
    it('전체 피드와 시장별 피드를 라우트로 보낸다', async () => {
        const rewrites = await nextConfig.rewrites?.();

        expect(rewrites).toContainEqual({
            source: '/rss/market.xml',
            destination: '/api/rss/market',
        });
        expect(rewrites).toContainEqual({
            source: '/rss/market-:market.xml',
            destination: '/api/rss/market/:market',
        });
    });
});
