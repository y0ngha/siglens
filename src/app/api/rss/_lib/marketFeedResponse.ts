import { NextResponse } from 'next/server';
import { constants } from 'node:http2';
import { RETRY_AFTER_SECONDS } from '@/app/api/_shared/constants';
import { loadDeclaredUrls } from '@/app/api/rss/_lib/loadDeclaredUrls';
import { loadMacroExplainerRssItems } from '@/app/api/rss/_lib/loadMacroExplainerRssItems';
import {
    loadMarketArticleRssItems,
    type MarketArticleRssOptions,
} from '@/app/api/rss/_lib/loadMarketArticleRssItems';
import { loadMarketIssueRssItems } from '@/app/api/rss/_lib/loadMarketIssueRssItems';
import { SITEMAP_UNAVAILABLE_BODY } from '@/app/api/sitemap/_shared/constants';
import { buildRssXml } from '@/entities/rss-feed/lib/buildRssXml';
import type { RssItem } from '@/entities/rss-feed/model';
import type { MarketArticleMarketValue } from '@/shared/db/constants';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { brandIntroName, SITE_URL } from '@/shared/lib/seo';

const { HTTP_STATUS_SERVICE_UNAVAILABLE } = constants;

/**
 * 시장 피드의 공개 캐시 — 10분 신선 + 10분 stale 허용. 글이 하루 몇 편 나오는 피드라 sitemap(1시간)보다 짧게 두어 구독자가 새 글을
 * 빨리 받게 한다. 항목은 DB 목록의 데이터 캐시(1시간, 발행 태그로 바로 무효화)에서 읽으므로 이 값을 줄여도 DB를 더 치지 않는다.
 */
export const MARKET_FEED_CACHE_CONTROL =
    'public, max-age=600, stale-while-revalidate=600';

/** 리더가 피드를 다시 받아도 되는 간격(분). */
export const MARKET_FEED_TTL_MINUTES = 30;

/** 전체 피드의 시장 글 수. 두 시장 × 마감·개장 전 약 두 주 분량이다. */
export const MARKET_FEED_ARTICLE_LIMIT = 60;

interface MarketFeedSpec {
    /** 피드 자신의 절대 URL(`atom:link rel="self"`). */
    readonly selfUrl: string;
    readonly title: string;
    readonly description: string;
    /** 시장별 피드면 그 시장. 생략하면 전체 피드(두 시장 글과 이슈, 시장 용어 해설)다. */
    readonly market?: MarketArticleMarketValue;
}

async function loadFeedItems(
    declaredUrls: ReadonlySet<string>,
    market: MarketArticleMarketValue | undefined
): Promise<RssItem[]> {
    const articleOptions: MarketArticleRssOptions = {
        limit: MARKET_FEED_ARTICLE_LIMIT,
        withMeta: true,
        ...(market === undefined ? {} : { market }),
    };
    // 시장별 피드는 그 시장의 글과 이슈만이다. 용어 해설에는 시장 구분이 없어 전체 피드만 싣는다.
    const [articles, issues, explainers] = await Promise.all([
        loadMarketArticleRssItems(declaredUrls, articleOptions),
        loadMarketIssueRssItems(declaredUrls, market),
        market === undefined
            ? loadMacroExplainerRssItems(declaredUrls)
            : Promise.resolve([]),
    ]);
    return [...articles, ...issues, ...explainers];
}

/**
 * 시장 전용 RSS 응답(`/rss/market.xml`, `/rss/market-us.xml`, `/rss/market-kr.xml`). `/rss.xml`과 같은 규칙이다: 사이트맵이
 * 선언한 주소만 싣고(`loadDeclaredUrls`), 선언 목록을 못 읽으면 빈 피드를 200으로 캐시하지 않고 503 + Retry-After로 답한다.
 * 항목 로더는 못 읽어도 빈 배열이라 한 갈래가 빠진 피드가 나간다.
 */
export async function buildMarketFeedResponse(
    spec: MarketFeedSpec
): Promise<Response> {
    const declaredUrls = await loadDeclaredUrls(new Date());
    if (declaredUrls === null) {
        return new NextResponse(SITEMAP_UNAVAILABLE_BODY, {
            status: HTTP_STATUS_SERVICE_UNAVAILABLE,
            headers: { 'Retry-After': RETRY_AFTER_SECONDS },
        });
    }
    const items = await loadFeedItems(declaredUrls, spec.market);
    const xml = buildRssXml({
        title: spec.title,
        description: spec.description,
        link: SITE_URL,
        language: 'ko',
        selfUrl: spec.selfUrl,
        ttl: MARKET_FEED_TTL_MINUTES,
        items,
    });
    return new NextResponse(xml, {
        headers: {
            'Content-Type': 'application/rss+xml; charset=utf-8',
            'Cache-Control': MARKET_FEED_CACHE_CONTROL,
        },
    });
}

/** 피드 제목 앞에 붙는 브랜드 표기(한글과 영문 함께 — 구독 목록·검색에서 "시그렌즈"로도 찾힌다). */
export const MARKET_FEED_BRAND = brandIntroName(DEFAULT_LOCALE);
