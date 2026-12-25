import 'server-only';
import {
    isRegularSessionOpen,
    type MarketSummaryData,
} from '@y0ngha/siglens-core';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import { getYahooPriceAt } from '@/shared/api/yahoo/yahooPriceAt';
import { MS_PER_MINUTE } from '@/shared/config/time';
import { lastSessionCloseAtOrBefore } from '@/shared/lib/marketSessionDate';
import { withTimeout } from '@/shared/lib/withTimeout';
import { OVERLAY_BUDGET_MS, type SettledSummary } from './officialSummaryClose';

/** 한국 대시보드 지수 줄에 있는 원/달러의 공급자 심볼. */
const SEOUL_FX_SYMBOL = 'KRW=X';

/** `at`보다 앞서 끝난 한국 세션의 마감 순간. */
function previousSeoulClose(at: Date): Date | null {
    return lastSessionCloseAtOrBefore(
        KR_EQUITY_SESSION,
        new Date(at.getTime() - MS_PER_MINUTE)
    );
}

/** 그 시각의 원/달러. 시각을 모르면 `null`. */
async function fxAt(at: Date | null): Promise<number | null> {
    return at === null ? null : getYahooPriceAt(SEOUL_FX_SYMBOL, at);
}

/**
 * 한국 대시보드의 원/달러를 서울 장 마감(15:30 KST) 기준으로 맞춘다. Yahoo의 당일 등락률은 런던의 하루 기준이라, 그대로 두면
 * `/market/kr`에서 바로 옆 마감 글 카드(`krFxChange.ts`)와 다른 숫자가 나온다.
 *
 * - 장중: 지금 가격을 직전 거래일의 15:30 가격과 견준다.
 * - 장이 끝난 뒤(저녁·주말·개장 전): 코스피 줄처럼 마지막 세션 것이다. 그 15:30 가격을 그 전 거래일 15:30 가격과 견준다 — 마감
 *   글과 같은 값이다. 개장 전 글은 그때의 가격을 싣기 때문에 이 줄과 다르다.
 *
 * 가격을 못 읽으면 Yahoo 값을 그대로 두고 `settled: false`를 낸다(호출부가 잠시 뒤 다시 읽는다).
 */
export async function overlaySeoulFx(
    summary: MarketSummaryData,
    now: Date
): Promise<SettledSummary> {
    const isFx = (row: MarketSummaryData['indices'][number]): boolean =>
        row.fmpSymbol === SEOUL_FX_SYMBOL && row.price > 0;
    if (!summary.indices.some(isFx)) return { summary, settled: true };

    const lastClose = lastSessionCloseAtOrBefore(KR_EQUITY_SESSION, now);
    const open = isRegularSessionOpen(KR_EQUITY_SESSION, now);
    const reads = open
        ? [fxAt(lastClose)]
        : [
              fxAt(lastClose === null ? null : previousSeoulClose(lastClose)),
              fxAt(lastClose),
          ];
    const prices = await withTimeout(
        Promise.all(reads),
        OVERLAY_BUDGET_MS,
        null
    );
    const [previous = null, close = null] = prices ?? [];
    if (previous === null || (!open && close === null)) {
        console.warn(
            '[market-summary] won/dollar at the Seoul close unavailable, keeping the provider change'
        );
        return { summary, settled: false };
    }
    return {
        summary: {
            ...summary,
            indices: summary.indices.map(row => {
                if (!isFx(row)) return row;
                const price = close ?? row.price;
                return {
                    ...row,
                    price,
                    changesPercentage: (price / previous - 1) * 100,
                };
            }),
        },
        settled: true,
    };
}
