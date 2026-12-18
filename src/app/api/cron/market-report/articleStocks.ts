import type { MarketQuote, SectorStock } from '@y0ngha/siglens-core';
import type { QuoteRow } from '@/entities/market-article/model';
import { SECTOR_STOCKS } from '@/shared/config/dashboard-tickers';
import { KR_SECTOR_STOCKS } from '@/shared/config/dashboard-tickers-kr';
import { MS_PER_SECOND } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { roundTo2Decimals } from '@/shared/lib/roundTo2Decimals';

/** 글에 싣는 대형주 한 종목. 이름은 마켓 페이지 목록(`SECTOR_STOCKS`·`KR_SECTOR_STOCKS`)의 것을 그대로 쓴다. */
export interface ArticleStock {
    symbol: string;
    nameKo: string;
}

/**
 * 미국 마감 글이 싣는 대형주. 마켓 페이지 섹터 종목 중 시가총액이 큰 것만 골랐다 — 80종목을 다 읽으면 공급자 호출이 많고,
 * 글은 눈에 띄는 몇 개만 쓴다. 순서가 모델 입력의 순서다.
 */
const US_ARTICLE_STOCK_SYMBOLS = [
    'AAPL',
    'MSFT',
    'NVDA',
    'AMZN',
    'GOOGL',
    'META',
    'TSLA',
    'AVGO',
    'JPM',
    'LLY',
    'XOM',
    'WMT',
] as const;

/** 한국 마감 글이 싣는 대형주(마켓 페이지 섹터 종목 중 시가총액 상위). 순서가 모델 입력의 순서다. */
const KR_ARTICLE_STOCK_SYMBOLS = [
    '005930.KS',
    '000660.KS',
    '373220.KS',
    '207940.KS',
    '005380.KS',
    '000270.KS',
    '068270.KS',
    '105560.KS',
    '035420.KS',
    '028260.KS',
] as const;

/** 심볼 목록을 마켓 페이지 목록의 이름으로 푼다. 목록에 없는 심볼은 뺀다(목록과 어긋나면 테스트가 잡는다). */
export function resolveArticleStocks(
    symbols: readonly string[],
    list: readonly SectorStock[]
): ArticleStock[] {
    return symbols.flatMap(symbol => {
        const stock = list.find(item => item.symbol === symbol);
        return stock === undefined
            ? []
            : [{ symbol: stock.symbol, nameKo: stock.koreanName }];
    });
}

export const US_ARTICLE_STOCKS: readonly ArticleStock[] = resolveArticleStocks(
    US_ARTICLE_STOCK_SYMBOLS,
    SECTOR_STOCKS
);

export const KR_ARTICLE_STOCKS: readonly ArticleStock[] = resolveArticleStocks(
    KR_ARTICLE_STOCK_SYMBOLS,
    KR_SECTOR_STOCKS
);

/**
 * 시세를 그 세션 값인 것만 행으로 만든다. 시세가 없거나 가격이 0 이하이거나 `isSessionQuote`가 아니라고 하면 뺀다 —
 * 전 거래일 값을 그날 값이라 싣는 것이 빈 칸보다 나쁘다. 순서는 `stocks` 순서다. 순수 함수다.
 *
 * @param isSessionQuote - 체결 시각(epoch ms, 모르면 `null`)이 그 세션 값인지.
 */
export function toStockMoveRows(
    stocks: readonly ArticleStock[],
    quotes: ReadonlyMap<string, MarketQuote | null>,
    isSessionQuote: (quotedAtMs: number | null) => boolean
): QuoteRow[] {
    return stocks.flatMap(stock => {
        const quote = quotes.get(stock.symbol) ?? null;
        if (quote === null || !(quote.price > 0)) return [];
        const quotedAtMs =
            quote.timestamp === undefined
                ? null
                : quote.timestamp * MS_PER_SECOND;
        if (!isSessionQuote(quotedAtMs)) return [];
        return [
            {
                symbol: stock.symbol,
                nameKo: stock.nameKo,
                price: roundTo2Decimals(quote.price),
                changePct: roundTo2Decimals(quote.changesPercentage),
                asOf:
                    quotedAtMs === null
                        ? null
                        : new Date(quotedAtMs).toISOString(),
            },
        ];
    });
}

/** 한 종목 시세를 읽는다. 던지면 사유를 남기고 null로 둔다. */
async function readQuoteEntry(
    stock: ArticleStock,
    getQuote: (symbol: string) => Promise<MarketQuote | null>,
    logLabel: string
): Promise<[string, MarketQuote | null]> {
    const quote = await getQuote(stock.symbol).catch((error: unknown) => {
        console.warn(
            `[${logLabel}] stock quote ${stock.symbol} failed:`,
            redactDbErrorForLog(error)
        );
        return null;
    });
    return [stock.symbol, quote];
}

/**
 * 대형주 시세를 한꺼번에 읽어 행으로 만든다. 한 종목이 던지면 그 종목만 빠지고 사유를 남긴다(나머지는 싣는다).
 *
 * @param logLabel - 경고 로그 접두사(`market-report`, `market-report-kr`).
 */
export async function readStockMoves(
    stocks: readonly ArticleStock[],
    getQuote: (symbol: string) => Promise<MarketQuote | null>,
    isSessionQuote: (quotedAtMs: number | null) => boolean,
    logLabel: string
): Promise<QuoteRow[]> {
    const quotes = await Promise.all(
        stocks.map(stock => readQuoteEntry(stock, getQuote, logLabel))
    );
    return toStockMoveRows(stocks, new Map(quotes), isSessionQuote);
}
