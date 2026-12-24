import { US_EQUITY_SESSION, type MarketQuote } from '@y0ngha/siglens-core';
import { etDateOf } from '@/entities/economy/lib/calendarWindow';
import { marketDailyArticlePath } from '@/entities/market-article/lib/articlePaths';
import type {
    MarketArticleRecord,
    QuoteRow,
    SnapshotRate,
    SnapshotTreasury,
    SnapshotUsOvernight,
} from '@/entities/market-article/model';
import {
    MARKET_INDICES,
    US_OVERNIGHT_KR_RELATED,
} from '@/shared/config/dashboard-tickers';
import { GOLD_SYMBOL, articleIndexLabel } from '@/shared/config/marketArticle';
import { MS_PER_SECOND } from '@/shared/config/time';
import { previousSessionDate } from '@/shared/lib/marketSessionDate';

/** 간밤 미국 장 맥락에 싣는 지수. 순서가 표 순서다. 심볼은 스냅샷의 캐럿 없는 표기다. */
const OVERNIGHT_INDEX_SYMBOLS = ['GSPC', 'IXIC', 'DJI'] as const;

/**
 * 미국 글 표의 자산 중 한국 글이 간밤 맥락으로 싣는 것: 유가(WTI)와 금. 순서가 표 순서다. 심볼은 미국 스냅샷 `assets`의 심볼이다
 * (WTI는 `macro_snapshots`의 `CL=F`, 금은 `GOLD_SYMBOL`).
 */
const OVERNIGHT_ASSET_SYMBOLS = ['CL=F', GOLD_SYMBOL] as const;

/**
 * 한국 세션 날짜 `krSessionDate`(KST)의 "간밤" 미국 장 = 그 날짜 **이전의 가장 최근 미국 거래일**(ET). 주말과 미국 휴장일(추수감사절·
 * 성금요일 등)은 core의 NYSE 달력이 건너뛴다. 한국 세션 날짜가 월요일이면 지난 금요일이고, 미국이 하루 쉰 다음 날이면 그 전 거래일이다.
 */
export function expectedUsSessionDate(krSessionDate: string): string {
    return previousSessionDate(US_EQUITY_SESSION, krSessionDate);
}

/** 지수 다음 시세를 읽을 때 부를 공급자 심볼. */
export const OVERNIGHT_RELATED_PROVIDER_SYMBOLS: readonly string[] =
    US_OVERNIGHT_KR_RELATED.map(item => item.fmpSymbol);

/** 시세가 그 미국 거래일(ET) 값일 때만 행으로 만든다. 시각이 없거나 다른 날이면 "간밤"이라 부를 수 없다. */
function quoteRowOn(
    quote: MarketQuote | null,
    symbol: string,
    nameKo: string,
    expected: string
): QuoteRow[] {
    if (quote === null || quote.price <= 0 || quote.timestamp === undefined)
        return [];
    const quotedAt = new Date(quote.timestamp * MS_PER_SECOND);
    if (etDateOf(quotedAt) !== expected) return [];
    return [
        {
            symbol,
            nameKo,
            price: quote.price,
            changePct: quote.changesPercentage,
            asOf: quotedAt.toISOString(),
        },
    ];
}

function relatedRows(
    quotes: ReadonlyMap<string, MarketQuote | null>,
    expected: string
): QuoteRow[] {
    return US_OVERNIGHT_KR_RELATED.flatMap(item =>
        quoteRowOn(
            quotes.get(item.fmpSymbol) ?? null,
            item.symbol,
            item.koreanName,
            expected
        )
    );
}

function indexKey(symbol: string): string {
    return symbol.replace(/^\^/, '');
}

/**
 * 간밤 미국 장 맥락을 직전 미국 장 마감 글(`published`)에서 뽑는다. 숫자는 그 글의 표 스냅샷 값이라 미국 글과 어긋나지 않는다.
 * 글의 세션 날짜가 **기대하는 직전 미국 거래일**(`expectedUsSessionDate`)과 정확히 같을 때만 쓴다 — 그 거래일 글이 없어 더 오래된
 * 글이 걸려 오면 "간밤"이 아닌 며칠 전 장을 간밤이라 쓰게 되므로 `null`이다(호출부가 `missing`에 적고 입력에서 뺀다). 글이 없거나 지수
 * 행이 하나도 없어도 `null`이다. 지수 행 뒤에 `quotes`의 반도체 지수·한국 ETF·반도체 종목 시세를 그 거래일 값일 때만 붙인다
 * (`US_OVERNIGHT_KR_RELATED`). 순수 함수다.
 */
export function toSnapshotUsOvernight(
    article: MarketArticleRecord | null,
    krSessionDate: string,
    quotes: ReadonlyMap<string, MarketQuote | null>
): SnapshotUsOvernight | null {
    if (article === null) return null;
    if (article.sessionDate !== expectedUsSessionDate(krSessionDate))
        return null;
    const rows: QuoteRow[] = OVERNIGHT_INDEX_SYMBOLS.flatMap(symbol => {
        const row = article.data.indices.find(
            index => indexKey(index.symbol) === symbol
        );
        // 전 거래일 같은 시각 대비(`vsPrevSameTimePct`)는 미국 글의 표 값이라 한국 글에는 싣지 않는다.
        return row === undefined
            ? []
            : [
                  {
                      symbol: row.symbol,
                      nameKo: row.nameKo,
                      price: row.price,
                      changePct: row.changePct,
                      asOf: row.asOf,
                  },
              ];
    });
    if (rows.length === 0) return null;
    const assets = overnightAssets(article.data.assets);
    const treasury10y = overnightTreasury10y(article.data.treasury);
    return {
        sessionDate: article.sessionDate,
        title: article.title,
        path: marketDailyArticlePath(article.slug),
        rows: [...rows, ...relatedRows(quotes, article.sessionDate)],
        ...(assets.length === 0 ? {} : { assets }),
        ...(treasury10y === null ? {} : { treasury10y }),
    };
}

/** 미국 글 표의 유가·금 행. 같은 시각 대비(`vsPrevSameTimePct`)는 미국 글 표의 값이라 옮기지 않는다. */
function overnightAssets(assets: readonly QuoteRow[]): QuoteRow[] {
    return OVERNIGHT_ASSET_SYMBOLS.flatMap(symbol => {
        const row = assets.find(asset => asset.symbol === symbol);
        return row === undefined
            ? []
            : [
                  {
                      symbol: row.symbol,
                      nameKo: row.nameKo,
                      price: row.price,
                      changePct: row.changePct,
                      asOf: row.asOf,
                  },
              ];
    });
}

/** 미국 글 표의 국채 10년물. 표에 없었으면(`treasury`가 `null`이거나 값이 비었으면) `null`이다. */
function overnightTreasury10y(
    treasury: SnapshotTreasury | null
): SnapshotRate | null {
    if (treasury === null || treasury.year10 === null) return null;
    return {
        asOf: treasury.asOf,
        value: treasury.year10,
        previous: treasury.prevYear10,
    };
}

/** 시세에서 바로 읽을 때 부를 공급자 심볼(`^GSPC` 등). 순서가 표 순서다. */
export const OVERNIGHT_INDEX_PROVIDER_SYMBOLS: readonly string[] =
    OVERNIGHT_INDEX_SYMBOLS.map(symbol => `^${symbol}`);

function directionWord(changePct: number): string {
    if (changePct > 0) return '상승';
    if (changePct < 0) return '하락';
    return '보합';
}

/** 시세에서 만든 한 줄 요약: `S&P 500 0.48% 상승, 나스닥 1.20% 하락, 다우 보합`. 미국 글 제목 대신 쓰므로 지수 이름도 그 제목과 같다. */
function recapFromRows(rows: readonly QuoteRow[]): string {
    return rows
        .map(row => {
            const name = articleIndexLabel(row.symbol, row.nameKo);
            const word = directionWord(row.changePct);
            return word === '보합'
                ? `${name} 보합`
                : `${name} ${Math.abs(row.changePct).toFixed(2)}% ${word}`;
        })
        .join(', ');
}

/**
 * 직전 미국 장 마감 글이 없을 때(첫 글 이전, 크론 실패, 휴장 다음 날 글 누락) 간밤 미국 지수를 **시세에서 바로** 만든다. 미국 글이
 * 없다고 한국 글에서 미국 지수가 통째로 빠지면 간밤 미국 장이 어땠는지 알 길이 없다.
 *
 * 시세 시각(`timestamp`)의 ET 날짜가 기대하는 직전 미국 거래일과 같은 지수만 싣는다 — 시각이 없거나 다른 날이면 "간밤"이라
 * 부를 수 없다. 링크할 미국 글이 없으므로 `path`는 `null`이고, `title`은 지수 등락으로 만든 한 줄이다. 지수 행 뒤에 같은 규칙으로
 * 반도체 지수·한국 ETF·반도체 종목 행을 붙인다. 순수 함수다.
 */
export function toSnapshotUsOvernightFromQuotes(
    quotes: ReadonlyMap<string, MarketQuote | null>,
    krSessionDate: string
): SnapshotUsOvernight | null {
    const expected = expectedUsSessionDate(krSessionDate);
    const rows: QuoteRow[] = OVERNIGHT_INDEX_SYMBOLS.flatMap(symbol => {
        const ticker = MARKET_INDICES.find(index => index.symbol === symbol);
        if (ticker === undefined) return [];
        return quoteRowOn(
            quotes.get(`^${symbol}`) ?? null,
            symbol,
            ticker.koreanName,
            expected
        );
    });
    if (rows.length === 0) return null;
    return {
        sessionDate: expected,
        title: recapFromRows(rows),
        path: null,
        rows: [...rows, ...relatedRows(quotes, expected)],
    };
}
