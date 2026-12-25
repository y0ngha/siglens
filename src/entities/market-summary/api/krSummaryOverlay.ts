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
import {
    KR_INDEX_NAVER_MARKETS,
    krOfficialCloseOf,
} from '../lib/krOfficialIndex';
import { fetchKrOfficialIndexCloses } from './krOfficialIndexCloses';
import { OVERLAY_BUDGET_MS, type SettledSummary } from './officialSummaryClose';

/** 한국 대시보드 지수 줄에 있는 원/달러의 공급자 심볼. */
const SEOUL_FX_SYMBOL = 'KRW=X';

type IndexRow = MarketSummaryData['indices'][number];

/** 덮기 하나의 결과: 지수 줄의 행을 바꾸는 함수와, 바꿔야 할 값을 모두 확정했는가. */
interface RowOverlay {
    rewrite: (row: IndexRow) => IndexRow;
    settled: boolean;
}

/** 두 덮기가 함께 보는 한국 장의 상태. */
interface KrSession {
    open: boolean;
    /** 마지막으로 끝난 세션의 마감 순간. */
    lastClose: Date | null;
}

const UNCHANGED: RowOverlay = { rewrite: row => row, settled: true };
const UNSETTLED: RowOverlay = { rewrite: row => row, settled: false };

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
 * 원/달러를 서울 장 마감(15:30 KST) 기준으로 맞춘다. Yahoo의 당일 등락률은 런던의 하루 기준이라, 그대로 두면 `/market/kr`에서
 * 바로 옆 마감 글 카드(`krFxChange.ts`)와 다른 숫자가 나온다.
 *
 * - 장중: 지금 가격을 직전 거래일의 15:30 가격과 견준다.
 * - 장이 끝난 뒤(저녁·주말·개장 전): 코스피 줄처럼 마지막 세션 것이다. 그 15:30 가격을 그 전 거래일 15:30 가격과 견준다 — 마감
 *   글과 같은 값이다. 개장 전 글은 그때의 가격을 싣기 때문에 이 줄과 다르다.
 *
 * 가격을 못 읽으면 Yahoo 값을 그대로 둔다.
 */
async function seoulFxOverlay(
    summary: MarketSummaryData,
    { open, lastClose }: KrSession
): Promise<RowOverlay> {
    const isFx = (row: IndexRow): boolean =>
        row.fmpSymbol === SEOUL_FX_SYMBOL && row.price > 0;
    if (!summary.indices.some(isFx)) return UNCHANGED;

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
        return UNSETTLED;
    }
    return {
        rewrite: row => {
            if (!isFx(row)) return row;
            const price = close ?? row.price;
            return {
                ...row,
                price,
                changesPercentage: (price / previous - 1) * 100,
            };
        },
        settled: true,
    };
}

/**
 * 정규장이 닫혀 있으면 코스피·코스닥을 네이버의 공식 종가로 덮는다(야후는 20분 늦다). 장중에는 그대로 둔다. 확인하지 못했거나
 * 어긋난 행은 Yahoo 값을 두고 미확정이다. 가격이 0 이하인 행(공급자 실패)은 판정하지 않는다 — 호출부가 캐시하지 않는다.
 */
async function officialIndexOverlay(
    summary: MarketSummaryData,
    { open, lastClose }: KrSession
): Promise<RowOverlay> {
    const targets = summary.indices.filter(
        row =>
            Object.hasOwn(KR_INDEX_NAVER_MARKETS, row.symbol) && row.price > 0
    );
    if (targets.length === 0 || open) return UNCHANGED;
    if (lastClose === null) return UNSETTLED;

    const closes = await fetchKrOfficialIndexCloses(
        AbortSignal.timeout(OVERLAY_BUDGET_MS)
    );
    const judged = targets.map(row => {
        const naver = closes.get(row.symbol);
        const result = krOfficialCloseOf({
            provider: {
                price: row.price,
                changePct: row.changesPercentage,
            },
            naver,
            closeAtMs: lastClose.getTime(),
        });
        return { row, naver, result };
    });
    const kept = judged.flatMap(({ row, naver, result }) =>
        result.status === 'official'
            ? []
            : [
                  `${row.symbol} ${result.status} yahoo ${row.price} naver ${naver?.price ?? 'none'}`,
              ]
    );
    if (kept.length > 0)
        console.warn(
            `[market-summary] official close not applied, keeping Yahoo: ${kept.join(', ')}`
        );
    const official = new Map(
        judged.flatMap(({ row, result }) =>
            result.status === 'official' ? [[row.symbol, result] as const] : []
        )
    );
    return {
        rewrite: row => {
            const close = official.get(row.symbol);
            return close === undefined
                ? row
                : {
                      ...row,
                      price: close.price,
                      changesPercentage: close.changePct,
                  };
        },
        settled: kept.length === 0,
    };
}

/**
 * 한국 대시보드의 지수 줄을 시황 글과 같은 기준으로 맞춘다(원/달러, 마감 뒤의 코스피·코스닥). 두 덮기는 함께 돌아
 * `OVERLAY_BUDGET_MS`를 한 번만 쓰고, 한쪽이 못 읽어도 다른 쪽은 적용한다. 하나라도 못 맞췄으면 `settled: false`다(호출부가
 * 잠시 뒤 다시 읽는다).
 */
export async function overlayKrSummary(
    summary: MarketSummaryData,
    now: Date
): Promise<SettledSummary> {
    const session: KrSession = {
        open: isRegularSessionOpen(KR_EQUITY_SESSION, now),
        lastClose: lastSessionCloseAtOrBefore(KR_EQUITY_SESSION, now),
    };
    const [indices, fx] = await Promise.all([
        officialIndexOverlay(summary, session),
        seoulFxOverlay(summary, session),
    ]);
    return {
        summary: {
            ...summary,
            indices: summary.indices.map(row =>
                fx.rewrite(indices.rewrite(row))
            ),
        },
        settled: indices.settled && fx.settled,
    };
}
