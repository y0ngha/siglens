import 'server-only';
import type { MarketSummaryData } from '@y0ngha/siglens-core';
import { closedSessionDateAt } from '@/shared/api/market/usCloseWindow';
import {
    etDayWallMs,
    usSessionDayAt,
} from '@/shared/api/market/usSessionClock';
import { getYahooChartQuotes } from '@/shared/api/yahoo/yahooChartQuote';
import type { DashboardScopeId } from '@/shared/config/dashboardScope';
import {
    MINUTES_PER_HOUR,
    MS_PER_DAY,
    MS_PER_MINUTE,
    MS_PER_SECOND,
} from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { withTimeout } from '@/shared/lib/withTimeout';
import {
    applyOfficialCloses,
    OFFICIAL_CLOSE_DELAY_MINUTES,
} from '../lib/officialClose';

/**
 * Yahoo를 기다리는 상한. 심볼 15개를 3개씩 부르고 하나가 8초까지 걸릴 수 있어, 상한이 없으면 Yahoo가 멈춘 동안 이미 받아 둔
 * FMP 요약이 40초 붙잡힌다.
 */
export const OVERLAY_BUDGET_MS = 4 * MS_PER_SECOND;

/** 그 날의 마감 분을 물을 때 쓰는 ET 정오. */
const ET_NOON_MINUTE = 12 * MINUTES_PER_HOUR;

export interface ClosedUsSession {
    /** 마지막으로 끝난 세션의 마감 시각(epoch ms). 반장일은 13:00 ET다. */
    closeAtMs: number;
    /** 종가가 공식값이 되기까지 남은 초. 이미 공식값이면 없다. */
    secondsUntilOfficial?: number;
}

/**
 * 미국 대시보드이고 정규장이 열려 있지 않으면, 마지막으로 끝난 세션. 장중이거나 다른 시장이면 `null`이다(다른 시장은
 * 야후가 시세 출처거나 24시간 거래라 덮을 종가가 없다).
 */
export function closedUsSession(
    scope: DashboardScopeId,
    now: Date
): ClosedUsSession | null {
    if (scope !== 'us') return null;
    const sessionDate = closedSessionDateAt(now);
    if (sessionDate === null) return null;
    const etDay = Math.floor(
        Date.parse(`${sessionDate}T00:00:00Z`) / MS_PER_DAY
    );
    const { closeMinute } = usSessionDayAt(
        new Date(etDayWallMs(etDay, ET_NOON_MINUTE))
    );
    const closeAtMs = etDayWallMs(etDay, closeMinute);
    const remainingMs =
        closeAtMs +
        OFFICIAL_CLOSE_DELAY_MINUTES * MS_PER_MINUTE -
        now.getTime();
    return remainingMs > 0
        ? {
              closeAtMs,
              secondsUntilOfficial: Math.ceil(remainingMs / MS_PER_SECOND),
          }
        : { closeAtMs };
}

export interface SettledSummary {
    summary: MarketSummaryData;
    /** 지수 줄의 값이 확정됐는가(미국은 공식 종가, 한국은 서울 마감 기준 원/달러). 아니면 호출부가 잠시 뒤 다시 읽는다. */
    settled: boolean;
}

/**
 * 지수·섹터 행에 공식 종가를 덮는다. `/market`의 지수 패널은 마감 글 카드 바로 옆이라 같은 숫자여야 한다. 대시보드는 행을
 * 잃으면 안 되므로 확인 못 한 행과 어긋난 행은 FMP 값을 두고, Yahoo를 통째로 못 읽으면 FMP 요약을 그대로 쓴다.
 */
export async function overlayOfficialClose(
    summary: MarketSummaryData,
    closeAtMs: number,
    now: Date
): Promise<SettledSummary> {
    try {
        const quotes = await withTimeout(
            getYahooChartQuotes(
                [
                    ...summary.indices.map(row => row.fmpSymbol),
                    ...summary.sectors.map(row => row.symbol),
                ],
                now
            ),
            OVERLAY_BUDGET_MS,
            null
        );
        if (quotes === null)
            throw new Error(`no answer in ${OVERLAY_BUDGET_MS}ms`);
        const official = { quotes, closeAtMs, keepMismatched: true };
        const indices = applyOfficialCloses(summary.indices, {
            ...official,
            read: row => ({
                symbol: row.fmpSymbol,
                price: row.price,
                changePct: row.changesPercentage,
            }),
            write: (row, price, changePct) => ({
                ...row,
                price,
                changesPercentage: changePct,
            }),
            isIndex: true,
        });
        const sectors = applyOfficialCloses(summary.sectors, {
            ...official,
            read: row => ({
                symbol: row.symbol,
                price: row.price,
                changePct: row.changesPercentage,
            }),
            write: (row, price, changePct) => ({
                ...row,
                price,
                changesPercentage: changePct,
            }),
            isIndex: false,
        });
        const kept = [
            ...indices.unconfirmed,
            ...sectors.unconfirmed,
            ...[...indices.mismatched, ...sectors.mismatched].map(
                row => row.detail
            ),
        ];
        if (kept.length > 0)
            console.warn(
                `[market-summary] official close not applied, keeping FMP: ${kept.join(', ')}`
            );
        return {
            summary: { indices: indices.rows, sectors: sectors.rows },
            settled:
                indices.unconfirmed.length === 0 &&
                indices.mismatched.length === 0,
        };
    } catch (error) {
        console.error(
            '[market-summary] official close unavailable:',
            redactDbErrorForLog(error)
        );
        return { summary, settled: false };
    }
}
