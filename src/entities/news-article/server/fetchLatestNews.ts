import 'server-only';
import type { NewsItem } from '@y0ngha/siglens-core';
import { getCryptoAsset } from '@/entities/ticker/server/cryptoAssetStore';
import {
    hasNaverCredentials,
    searchNaverNewsOrThrow,
} from '@/shared/api/naver/naverSearch';
import { searchYahooNews } from '@/shared/api/yahoo/yahooSearch';
import { getOrSetCache } from '@/shared/cache/getOrSetCache';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import type {
    MarketProfileId,
    NewsSource,
} from '@/shared/config/marketProfile/types';
import { MS_PER_SECOND, SECONDS_PER_MINUTE } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { hashUrlToId } from '@/shared/lib/news/hashUrlToId';
import { withTimeout } from '@/shared/lib/withTimeout';
import { toYahooSymbol } from '@/shared/lib/yahooSymbol';
import { koreanNewsNames, titleMentions } from '../lib/koreanNewsNames';
import { dropSeenArticles, mergeLatestNews } from '../lib/mergeLatestNews';
import {
    LATEST_NEWS_CACHE_MINUTES,
    NEWS_ANALYSIS_LOOKBACK_MS,
} from '../lib/newsLookback';
import { toNaverNewsItem } from '../lib/toNaverNewsItem';
import type { LatestNews, LatestNewsSource } from '../model';
import { getNewsClient, resolveKoreanQuery } from './getNewsClient';

const LOG_TAG = '[fetchLatestNews]';

/** 출처 하나를 기다리는 시간. 도구 전체의 제한(30초) 안에서 나머지 출처로 답할 수 있어야 한다. */
const SOURCE_TIMEOUT_MS = 10 * MS_PER_SECOND;

const YAHOO_NEWS_COUNT = 20;
const NAVER_NEWS_COUNT = 50;

/** 어느 종목의 기사를 어느 범위의 출처에서 찾을지. */
export interface LatestNewsRequest {
    readonly symbol: string;
    readonly profile: MarketProfileId;
    /** FMP 표기가 심볼과 다른 종목(지수 `^GSPC`)의 그 표기. Yahoo도 같은 표기를 쓴다. */
    readonly fmpSymbol: string | undefined;
    /** 비공식 출처(Yahoo Finance)도 쓸지. 결과를 제3자에게 재배포하지 않을 때만 켠다. */
    readonly includeUnofficial: boolean;
}

/** 분석 창(약 30일) 밖의 기사를 버린다. */
const isRecent = ({ publishedAt }: NewsItem): boolean =>
    Date.parse(publishedAt) >= Date.now() - NEWS_ANALYSIS_LOOKBACK_MS;

/**
 * 한국어 종목명으로 찾은 기사. 이름을 모르면 `null`이다. 최신순과 정확도순을 함께 찾는다: 최신순만으로는 이름이 본문에 스친
 * 기사가 대부분이고, 정확도순만으로는 방금 나온 기사가 빠진다. 어느 쪽이든 제목에 이름이 있는 기사만 남긴다.
 * 미국 주식은 이름이 일상어와 겹쳐("애플", "메타") 검색어에 "주가"를 붙인다.
 */
async function fetchFromNaver(
    symbol: string,
    newsSource: NewsSource
): Promise<NewsItem[] | null> {
    const name =
        newsSource === 'crypto'
            ? ((await getCryptoAsset(symbol))?.koreanName ?? null)
            : await resolveKoreanQuery(symbol);
    if (name === null) return null;
    const names = koreanNewsNames(symbol, name);
    const query = newsSource === 'stock' ? `${names.query} 주가` : names.query;
    const [newest, relevant] = await Promise.all([
        searchNaverNewsOrThrow(query, NAVER_NEWS_COUNT, 'date'),
        searchNaverNewsOrThrow(query, NAVER_NEWS_COUNT, 'sim'),
    ]);
    return [...newest, ...relevant].flatMap(entry => {
        const item = toNaverNewsItem(entry, symbol);
        return item !== null && titleMentions(item.titleEn, names)
            ? [item]
            : [];
    });
}

/** Yahoo 표기의 심볼과 검색어. 코인은 `ETH-USD`로 찾으면 기사가 나오지 않아 이름(`Ethereum`)으로 찾는다. */
async function yahooQueryOf(
    { symbol, fmpSymbol }: LatestNewsRequest,
    newsSource: NewsSource
): Promise<{ yahooSymbol: string; query: string }> {
    if (newsSource !== 'crypto') {
        const yahooSymbol = fmpSymbol?.startsWith('^')
            ? fmpSymbol
            : toYahooSymbol(symbol);
        return { yahooSymbol, query: yahooSymbol };
    }
    const yahooSymbol = symbol.replace(/USD$/, '-USD');
    const name = (await getCryptoAsset(symbol))?.name.replace(/ USD$/, '');
    return { yahooSymbol, query: name ?? yahooSymbol };
}

async function fetchFromYahoo(
    request: LatestNewsRequest,
    newsSource: NewsSource
): Promise<NewsItem[]> {
    const { yahooSymbol, query } = await yahooQueryOf(request, newsSource);
    const articles = await searchYahooNews(
        yahooSymbol,
        query,
        YAHOO_NEWS_COUNT
    );
    return articles.map(article => ({
        id: hashUrlToId(article.link),
        symbol: request.symbol,
        source: article.publisher,
        url: article.link,
        publishedAt: article.providerPublishTime.toISOString(),
        titleEn: article.title,
        bodyEn: null,
    }));
}

/** `fetchArticles`의 `null`은 찾지 않았다는 뜻이다(한국어 이름 없음). 실패는 던진다. */
type NewsFetcher = readonly [
    name: LatestNewsSource['name'],
    fetchArticles: () => Promise<NewsItem[] | null>,
];

/** 이 종목에 쓸 출처. 본문을 주는 출처가 앞이다(같은 기사는 앞의 것을 남긴다). */
function sourcesFor(
    request: LatestNewsRequest,
    newsSource: NewsSource
): NewsFetcher[] {
    const { symbol, includeUnofficial } = request;
    const naver: NewsFetcher[] = hasNaverCredentials()
        ? [['Naver', () => fetchFromNaver(symbol, newsSource)]]
        : [];
    // FMP는 KRX를 다루지 않고, Yahoo가 한국 종목에 주는 기사는 무관한 미국 기사뿐이다.
    if (newsSource === 'naver') return naver;
    const yahoo: NewsFetcher[] = includeUnofficial
        ? [['Yahoo Finance', () => fetchFromYahoo(request, newsSource)]]
        : [];
    return [
        [
            'FMP',
            () =>
                getNewsClient(newsSource).fetchNewsForPeriod(
                    symbol,
                    NEWS_ANALYSIS_LOOKBACK_MS
                ),
        ],
        ...naver,
        ...yahoo,
    ];
}

interface SourceResult {
    readonly source: LatestNewsSource;
    readonly items: readonly NewsItem[];
}

async function readSource([
    name,
    fetchArticles,
]: NewsFetcher): Promise<SourceResult> {
    const without = (status: 'failed' | 'skipped'): SourceResult => ({
        source: { name, status, count: 0 },
        items: [],
    });
    const items = await withTimeout<NewsItem[] | null | 'failed'>(
        fetchArticles().catch((error: unknown) => {
            console.warn(LOG_TAG, name, 'failed', redactDbErrorForLog(error));
            return 'failed' as const;
        }),
        SOURCE_TIMEOUT_MS,
        'failed'
    );
    if (items === 'failed') return without('failed');
    if (items === null) return without('skipped');
    const recent = dropSeenArticles(items.filter(isRecent), []);
    return {
        source: { name, status: 'ok', count: recent.length },
        items: recent,
    };
}

async function load(request: LatestNewsRequest): Promise<LatestNews> {
    const { newsSource } = getDescriptor(request.profile);
    const results = await Promise.all(
        sourcesFor(request, newsSource).map(readSource)
    );
    return {
        articles: mergeLatestNews(results.map(({ items }) => items)),
        sources: results.map(({ source }) => source),
    };
}

/**
 * 종목의 최근 기사를 출처(FMP, Naver, Yahoo Finance)에서 지금 가져온다. 사이트의 적재(`ingestNewsForSymbol`)와 달리 DB에
 * 쓰지 않고 카드 분석(사이트의 LLM 비용)도 하지 않는다. 원문을 읽고 판단하는 일은 결과를 받는 모델이 한다.
 *
 * 출처의 실패로 던지지 않는다. 실패한 출처는 `sources`에 `failed`로 남고 나머지 기사로 답한다.
 */
export function fetchLatestNews(
    request: LatestNewsRequest
): Promise<LatestNews> {
    const { symbol, includeUnofficial } = request;
    return getOrSetCache(
        `news:latest:v1:${symbol}:${includeUnofficial ? 'all' : 'official'}`,
        LATEST_NEWS_CACHE_MINUTES * SECONDS_PER_MINUTE,
        () => load(request),
        // 실패한 출처가 있거나 빈손이면 다음 호출이 다시 시도하게 둔다.
        ({ articles, sources }) =>
            articles.length > 0 &&
            sources.every(({ status }) => status !== 'failed')
    );
}
