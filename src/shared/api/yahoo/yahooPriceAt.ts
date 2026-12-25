import 'server-only';
import { isE2EFakeMode } from '@/shared/api/e2eEnv';
import { toFiniteNumber } from '@/shared/api/fmp/toFiniteNumber';
import { getYahooClient } from '@/shared/api/yahoo/createYahooClient';
import { toIsoOrNull } from '@/shared/api/yahoo/yahooValues';
import { MS_PER_MINUTE } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { isRecord } from '@/shared/lib/isRecord';

/** 봉 몇 개가 비어도 바로 뒤 봉이 잡히는 폭(분). */
const SEARCH_WINDOW_MINUTES = 30;

/** 원 `chart()` 응답(5분봉)에서 `at` 이후 첫 봉의 시가. 없으면 `null`. */
function firstOpenFrom(raw: unknown, at: Date): number | null {
    const quotes: unknown[] =
        isRecord(raw) && Array.isArray(raw.quotes) ? raw.quotes : [];
    const opens = quotes.flatMap(item => {
        if (!isRecord(item)) return [];
        const iso = toIsoOrNull(item.date);
        const open = toFiniteNumber(item.open);
        return iso !== null &&
            open !== null &&
            open > 0 &&
            Date.parse(iso) >= at.getTime()
            ? [open]
            : [];
    });
    return opens[0] ?? null;
}

/**
 * 지난 시각 `at`의 가격: 그 시각 이후 첫 5분봉의 시가다. Yahoo는 5분봉을 최근 60일만 준다. 봉이 없거나 읽기에 실패하면 로그 후
 * `null`이고 던지지 않는다.
 *
 * 원/달러(`KRW=X`)의 15:30 KST는 서울 외환시장 공표 종가와 0.04% 안에서 같았다(2026-12-11~24, 열 거래일). 15분마다 저장하는
 * `macro_snapshots`는 그 분 안의 움직임 때문에 0.14%까지 벌어져 쓰지 않는다.
 */
export async function getYahooPriceAt(
    symbol: string,
    at: Date
): Promise<number | null> {
    if (isE2EFakeMode()) return null;
    try {
        const raw: unknown = await getYahooClient().chart(
            symbol,
            {
                period1: at,
                period2: new Date(
                    at.getTime() + SEARCH_WINDOW_MINUTES * MS_PER_MINUTE
                ),
                interval: '5m',
            },
            { validateResult: false }
        );
        const price = firstOpenFrom(raw, at);
        if (price === null)
            console.warn(
                `[yahooPriceAt] no bar for ${symbol} at ${at.toISOString()}`
            );
        return price;
    } catch (error) {
        console.warn(
            `[yahooPriceAt] failed for ${symbol}:`,
            redactDbErrorForLog(error)
        );
        return null;
    }
}
