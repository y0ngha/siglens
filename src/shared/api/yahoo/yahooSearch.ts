import 'server-only';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { getYahooClient } from './createYahooClient';

const yahooFinance = getYahooClient();

/** yahoo `search`가 돌려주는 quote 항목 중 이 앱이 소비하는 부분집합. */
export interface YahooSearchQuote {
    symbol: string;
    shortname?: string;
    longname?: string;
    exchange?: string;
    quoteType?: string;
}

const SEARCH_QUOTES_COUNT = 10;

/** yahoo `search`가 돌려주는 기사 중 이 앱이 소비하는 부분집합. 본문은 오지 않는다. */
export interface YahooNewsArticle {
    title: string;
    publisher: string;
    link: string;
    providerPublishTime: Date;
    relatedTickers?: string[];
}

/**
 * yahoo 심볼 검색. 뉴스는 요청하지 않는다 — 한국 종목을 조회해도 무관한 미국 뉴스가
 * 돌아오는 것이 실측으로 확인됐고(2026-08-16), 응답만 무거워진다.
 *
 * 실패 시 빈 배열로 degrade한다. 검색은 보조 경로이므로 한 소스의 장애가 다른 소스의
 * 결과까지 없애면 안 된다(`searchTicker`가 여러 소스를 병렬로 합친다).
 */
export async function searchYahooQuotes(
    query: string
): Promise<YahooSearchQuote[]> {
    try {
        const result = await yahooFinance.search(query, {
            quotesCount: SEARCH_QUOTES_COUNT,
            newsCount: 0,
        });
        // Safe cast: `search`의 quotes는 자산군별(주식/ETF/크립토/펀드) 유니온이라
        // 공통 부분집합만 쓰는 우리 타입과 구조적으로 대응하지 않는다.
        // `YahooSearchQuote`는 `symbol`을 제외한 모든 필드를 optional로 두고,
        // 호출부가 `isKrEquitySymbol`로 형상을 다시 검증한 뒤에만 사용한다.
        return result.quotes as unknown as YahooSearchQuote[];
    } catch (e) {
        console.warn(
            '[yahooSearch] search failed',
            query,
            redactDbErrorForLog(e)
        );
        return [];
    }
}

/** Yahoo가 기사에 다는 태그가 심볼과 다른 종목. 알파벳 기사는 상장되지 않은 `GOOGN`으로 달린다(2026-12-23 실측). */
const NEWS_TAG_ALIASES: Readonly<Record<string, readonly string[]>> = {
    GOOGL: ['GOOG', 'GOOGN'],
    GOOG: ['GOOGL', 'GOOGN'],
};

/** 종류주는 회사가 같으므로 기사도 함께 쓴다(`BRK-A`와 `BRK-B`). 코인의 `-USD`는 종류가 아니다. */
function isSameCompany(tag: string, yahooSymbol: string): boolean {
    if (tag === yahooSymbol) return true;
    if (NEWS_TAG_ALIASES[yahooSymbol]?.includes(tag)) return true;
    const [base, shareClass] = yahooSymbol.split('-');
    return shareClass?.length === 1 && tag.split('-')[0] === base;
}

/**
 * 한 종목이 관련 종목으로 달린 Yahoo Finance 기사. 관련 종목에 없는 기사는 버린다. 검색이 심볼 문자열에 걸린 무관한 기사도
 * 돌려주기 때문이다(한국 종목은 전부 그런 기사였다).
 *
 * 실패하면 던진다. 호출부가 "기사 없음"과 "가져오지 못함"을 구분해 알려야 한다.
 *
 * @param yahooSymbol - Yahoo 표기의 심볼(`BRK-B`, `BTC-USD`, `^GSPC`). 기사를 거르는 기준이다.
 * @param query - 검색어. 코인은 심볼로 찾으면 기사가 나오지 않아 이름을 쓴다.
 */
export async function searchYahooNews(
    yahooSymbol: string,
    query: string,
    count: number
): Promise<YahooNewsArticle[]> {
    const { news } = await yahooFinance.search(query, {
        quotesCount: 0,
        newsCount: count,
    });
    return news.filter(({ relatedTickers }) =>
        relatedTickers?.some(tag => isSameCompany(tag, yahooSymbol))
    );
}
