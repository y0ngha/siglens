import { classifyAssetStrict } from '@/entities/ticker/lib/assetClassification';
import type {
    FmpDividendsCalendarRow,
    FmpEarningsCalendarRow,
} from '@/shared/api/fmp/marketCalendarClient';
import { SECTOR_ETFS, SECTOR_STOCKS } from '@/shared/config/dashboard-tickers';
import { POPULAR_TICKERS } from '@/shared/config/popular-tickers';

/** 목록 하나에 싣는 최대 종목 수. 글에 일정 표가 한 화면을 넘지 않게 한다. */
export const NOTABLE_LIMIT = 15;

/**
 * 장전·장후 구분을 Yahoo에서 보충하는 종목 수 상한. 종목마다 Yahoo 한 번이라(12h 캐시) 한 글에서 부르는 수를
 * 묶어 둔다. 상한을 넘는 종목은 구분 없이 싣는다.
 */
export const EARNINGS_TIMING_LOOKUP_LIMIT = 10;

/** 한국 거래소 접미사. 이 일정은 미국 세션의 것이라 한국 종목은 싣지 않는다. */
const KR_SYMBOL_SUFFIX = /\.(KS|KQ)$/;

/**
 * 일정에서 뺄 펀드. 실적이 없고, 배당락 캘린더에는 분기마다 올라와 "주요 종목 배당락" 목록을 채워 버린다.
 * 넓은 지수 ETF와 `POPULAR_TICKERS`에 든 레버리지·테마·원자재 ETF다. 섹터 SPDR ETF는 `SECTOR_ETFS`에서 가져온다.
 */
const FUND_SYMBOLS: readonly string[] = [
    // 넓은 지수 ETF
    'SPY',
    'QQQ',
    'IWM',
    'VTI',
    'DIA',
    'QQQM',
    'SPYG',
    // 레버리지
    'TQQQ',
    'SQQQ',
    'SOXL',
    'SOXS',
    'TSLL',
    'NVDL',
    'LABU',
    'QLD',
    'ROM',
    'AGQ',
    'UCO',
    // 테마·채권·원자재·국가·배당 ETF와 펀드
    'SOXX',
    'SOXQ',
    'FTEC',
    'TLT',
    'SGOL',
    'SLV',
    'NLR',
    'EWY',
    'SCHD',
    'BCAT',
];

/**
 * 손으로 적은 위 목록은 `POPULAR_TICKERS`가 늘 때마다 빠진다(`SCHE`가 배당락 주요 종목에 새어 나온 이유).
 * 앱이 이미 ETF로 아는 심볼(`classifyAssetStrict`, 큐레이션 allowlist)을 인기 목록에서 모두 더해 빠진 것을 막는다.
 */
const CLASSIFIED_ETF_SYMBOLS: readonly string[] = POPULAR_TICKERS.filter(
    symbol => classifyAssetStrict(symbol) === 'etf'
);

export const EXCLUDED_FUND_SYMBOLS: ReadonlySet<string> = new Set([
    ...FUND_SYMBOLS,
    ...CLASSIFIED_ETF_SYMBOLS,
    ...SECTOR_ETFS.map(etf => etf.symbol),
]);

/**
 * 주요 종목 우선순위: `POPULAR_TICKERS` 순서(메가캡 먼저) 다음에 `SECTOR_STOCKS`에만 있는 종목. 값이 작을수록
 * 앞이다. 한국 종목과 펀드는 처음부터 넣지 않는다.
 */
const NOTABLE_RANK: ReadonlyMap<string, number> = new Map(
    [...POPULAR_TICKERS, ...SECTOR_STOCKS.map(stock => stock.symbol)]
        .filter(
            symbol =>
                !KR_SYMBOL_SUFFIX.test(symbol) &&
                !EXCLUDED_FUND_SYMBOLS.has(symbol)
        )
        .filter((symbol, index, all) => all.indexOf(symbol) === index)
        .map((symbol, rank) => [symbol, rank] as const)
);

export function isNotableSymbol(symbol: string): boolean {
    return NOTABLE_RANK.has(symbol);
}

/** 주요 종목 우선순위(작을수록 앞). 목록 밖 심볼은 맨 뒤다. */
export function rankOf(symbol: string): number {
    return NOTABLE_RANK.get(symbol) ?? Number.MAX_SAFE_INTEGER;
}

/**
 * 주요 종목만 남기고 우선순위(같으면 심볼) 순으로 `limit`개까지 자른다. 같은 심볼이 여러 행이면 처음 것만 쓴다.
 */
function selectByRank<T extends { symbol: string }>(
    rows: readonly T[],
    limit: number
): T[] {
    const notable = rows.filter(row => isNotableSymbol(row.symbol));
    return notable
        .filter(
            (row, index) =>
                notable.findIndex(other => other.symbol === row.symbol) ===
                index
        )
        .toSorted(
            (a, b) =>
                rankOf(a.symbol) - rankOf(b.symbol) ||
                a.symbol.localeCompare(b.symbol)
        )
        .slice(0, limit);
}

/** `date`에 발표하는 실적 중 주요 종목(≤`limit`). */
export function selectNotableEarnings(
    rows: readonly FmpEarningsCalendarRow[],
    date: string,
    limit: number = NOTABLE_LIMIT
): FmpEarningsCalendarRow[] {
    return selectByRank(
        rows.filter(row => row.date === date),
        limit
    );
}

/** `date`에 배당락인 종목 중 주요 종목(≤`limit`). */
export function selectNotableDividends(
    rows: readonly FmpDividendsCalendarRow[],
    date: string,
    limit: number = NOTABLE_LIMIT
): FmpDividendsCalendarRow[] {
    return selectByRank(
        rows.filter(row => row.exDate === date),
        limit
    );
}
