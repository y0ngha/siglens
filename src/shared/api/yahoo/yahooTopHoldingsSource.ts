import 'server-only';
import { isE2EFakeMode } from '@/shared/api/e2eEnv';
import { sym } from '@/shared/api/fmp/symKey';
import { getOrSetCache } from '@/shared/cache/getOrSetCache';
import { SECONDS_PER_DAY } from '@/shared/config/time';
import { isRecord } from '@/shared/lib/isRecord';
import { toYahooSymbol } from '@/shared/lib/yahooSymbol';
import { getYahooClient } from './createYahooClient';
import { fractionToPct, nonEmptyStringOrNull } from './yahooValues';

const yahooFinance = getYahooClient();

const TOP_HOLDINGS_TTL_SECONDS = SECONDS_PER_DAY;

/** ETF가 직접 담은 종목 하나. */
interface YahooFundHolding {
    /** Yahoo 표기. 채권이나 스왑처럼 티커가 없는 보유분은 `null`이다. */
    symbol: string | null;
    name: string | null;
    /** 순자산 대비 비중(%). */
    weightPct: number;
}

/** 순자산의 자산별 비중(%). 공매도나 스왑으로 하락에 건 몫은 음수다. */
export interface YahooAssetMix {
    stockPct: number;
    bondPct: number;
    cashPct: number;
    /** 원자재, 코인, 선물과 우선주·전환사채. */
    otherPct: number;
}

/** 펀드의 상위 보유 종목과 자산 구성. */
export interface YahooFundHoldings {
    /** 큰 순서. 금이나 채권처럼 주식을 담지 않는 펀드는 빈 목록이다. */
    holdings: YahooFundHolding[];
    /** 자산별 비중이 하나도 없으면 `null`. */
    assetMix: YahooAssetMix | null;
}

function mapAssetMix(raw: Record<string, unknown>): YahooAssetMix | null {
    const pct = (key: string): number | null => fractionToPct(raw[key]);
    const other = [
        pct('otherPosition'),
        pct('preferredPosition'),
        pct('convertiblePosition'),
    ];
    const main = [
        pct('stockPosition'),
        pct('bondPosition'),
        pct('cashPosition'),
    ];
    if ([...main, ...other].every(value => value === null)) return null;
    const [stockPct, bondPct, cashPct] = main.map(value => value ?? 0);
    const otherPct = other.reduce<number>(
        (sum, value) => sum + (value ?? 0),
        0
    );
    return {
        stockPct,
        bondPct,
        cashPct,
        otherPct: Math.round(otherPct * 100) / 100,
    };
}

/**
 * `quoteSummary`의 `topHoldings`. 정상적인 빈 목록은 "주식을 담지 않는다"는 답이라 `[]`로 둔다. 모듈이나 목록이 없거나(한국
 * 상장 펀드) `null`이고, 행이 있는데 하나도 읽지 못하면 던진다(SERVER.md#SA-18).
 */
function mapTopHoldings(raw: unknown): YahooFundHoldings | null {
    const topHoldings = isRecord(raw) ? raw.topHoldings : undefined;
    if (!isRecord(topHoldings) || !Array.isArray(topHoldings.holdings))
        return null;
    const items: unknown[] = topHoldings.holdings;
    const holdings = items.flatMap(item => {
        if (!isRecord(item)) return [];
        const symbol = nonEmptyStringOrNull(item.symbol);
        const name = nonEmptyStringOrNull(item.holdingName);
        const weightPct = fractionToPct(item.holdingPercent);
        return weightPct === null || (symbol === null && name === null)
            ? []
            : [{ symbol, name, weightPct }];
    });
    if (items.length > 0 && holdings.length === 0)
        throw new Error('yahoo topHoldings: every row is malformed');
    return {
        holdings: holdings.toSorted((a, b) => b.weightPct - a.weightPct),
        assetMix: mapAssetMix(topHoldings),
    };
}

/**
 * ETF의 상위 보유 종목(보통 10개)과 자산 구성(Yahoo Finance). FMP의 보유 종목 엔드포인트를 지금 요금제에서 쓸 수 없어 여기서
 * 읽는다. 비중은 순자산 대비 소수(0.08 = 8%)로 온다. 비공식 출처라 공개 API 경로에서는 부르지 않는다(호출부의
 * `allowUnofficialSources` 게이트).
 *
 * 목록이 없는 응답은 `null`(캐시하지 않는다)이고 실패는 던진다. 화면은 둘을 다르게 그린다. E2E fake 모드에서는 네트워크에
 * 나가지 않고 `null`이다.
 */
export async function getYahooTopHoldingsOrThrow(
    symbol: string
): Promise<YahooFundHoldings | null> {
    if (isE2EFakeMode()) return null;
    const yahooSymbol = toYahooSymbol(sym(symbol));
    return getOrSetCache<YahooFundHoldings | null>(
        `yahoo:top-holdings:v1:${sym(symbol)}`,
        TOP_HOLDINGS_TTL_SECONDS,
        async () =>
            mapTopHoldings(
                await yahooFinance.quoteSummary(
                    yahooSymbol,
                    { modules: ['topHoldings'] },
                    { validateResult: false }
                )
            ),
        value => value !== null
    );
}

/** {@link getYahooTopHoldingsOrThrow}과 같되 던지지 않는다. 실패는 경고를 남기고 `null`이다. */
export async function getYahooTopHoldings(
    symbol: string
): Promise<YahooFundHoldings | null> {
    try {
        return await getYahooTopHoldingsOrThrow(symbol);
    } catch (error) {
        console.warn(
            '[yahooTopHoldings] lookup failed',
            toYahooSymbol(sym(symbol)),
            { errorName: error instanceof Error ? error.name : 'unknown' }
        );
        return null;
    }
}
