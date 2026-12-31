import {
    classifyTrend,
    computeRelativeVolume,
    detectSignals,
    type Bar,
    type IndicatorResult,
    type Timeframe,
    type TrendState,
} from '@y0ngha/siglens-core';
import { pctVs, roundPct2 } from '@/entities/bars/lib/percent';
import type { BarClock } from './barRelations';
import { rankEntries, tiedField, type RankedEntry } from './ranking';

/** `scan_symbols`의 `sortBy` 값. 순서가 곧 스펙 열거 순서다. */
export const SCAN_SORT_KEYS = [
    'rsi',
    'volume_ratio',
    'signals',
    'change',
] as const;
export type ScanSortKey = (typeof SCAN_SORT_KEYS)[number];

/** `sortBy`를 생략했을 때의 기준. */
export const SCAN_DEFAULT_SORT: ScanSortKey = 'change';

/** 한 종목의 스캔 지표. 계산할 수 없는 값은 `null`이다(0으로 채우지 않는다). */
export interface ScanMetrics {
    trend: TrendState;
    rsi: number | null;
    bullishSignals: number;
    bearishSignals: number;
    volumeRatio: number | null;
    changePct: number | null;
}

/** 순위에 올리는 한 줄: 종목과 이름, 지표. */
export interface ScanRow extends ScanMetrics {
    symbol: string;
    name: string | null;
}

/** 순위 기준 문구 — 결과 헤더에 그대로 실린다. 정렬 방향과 같은 곳에서 정의해 둘이 어긋나지 않게 한다. */
export const SCAN_SORT_BASIS: Readonly<Record<ScanSortKey, string>> = {
    rsi: 'RSI(14), highest first',
    volume_ratio: 'volume multiple vs the prior 20-bar average, highest first',
    signals: 'net signals (bullish minus bearish count), highest first',
    change: 'change vs the previous bar, highest first',
};

const RSI_DECIMALS = 10;
const RATIO_DECIMALS = 100;

function lastFinite(values: readonly (number | null)[]): number | null {
    const last = values.at(-1);
    return last !== undefined && last !== null && Number.isFinite(last)
        ? last
        : null;
}

/**
 * 한 종목의 봉·지표에서 스캔 한 줄의 값을 만든다. `get_bars_indicators`가 보여 주는 같은 봉의 추세·RSI·신호를
 * core 함수로 그대로 다시 읽는다(새 계산식이 없다). 거래량 배수도 그 도구처럼 마지막으로 **끝난** 봉의 것이다
 * (core `computeRelativeVolume`). 변화율은 마지막 두 봉의 종가 차이다.
 */
export function computeScanMetrics(
    bars: Bar[],
    indicators: IndicatorResult,
    timeframe: Timeframe,
    clock: BarClock
): ScanMetrics {
    const signals = detectSignals(bars, indicators, { timeframe });
    const rsi = lastFinite(indicators.rsi);
    const last = bars.at(-1);
    const previous = bars.at(-2);
    const ratio = computeRelativeVolume(bars, timeframe, clock);
    return {
        trend: classifyTrend(bars, indicators),
        rsi:
            rsi === null ? null : Math.round(rsi * RSI_DECIMALS) / RSI_DECIMALS,
        bullishSignals: signals.filter(s => s.direction === 'bullish').length,
        bearishSignals: signals.filter(s => s.direction === 'bearish').length,
        volumeRatio:
            ratio === null
                ? null
                : Math.round(ratio * RATIO_DECIMALS) / RATIO_DECIMALS,
        changePct: roundPct2(pctVs(last?.close, previous?.close)),
    };
}

function sortValue(row: ScanRow, key: ScanSortKey): number | null {
    switch (key) {
        case 'rsi':
            return row.rsi;
        case 'volume_ratio':
            return row.volumeRatio;
        case 'signals':
            return row.bullishSignals - row.bearishSignals;
        case 'change':
            return row.changePct;
        default: {
            const exhausted: never = key;
            return exhausted;
        }
    }
}

/**
 * 순위 기준({@link SCAN_SORT_BASIS})대로 큰 값이 먼저. 값이 없는 줄(`null`)은 맨 뒤로 보내고, 같은 값은 입력
 * 순서를 지킨다(안정 정렬) — 같은 질의가 늘 같은 순서를 내게 한다. 입력 배열은 바꾸지 않는다.
 */
export function rankScanRows(
    rows: readonly ScanRow[],
    key: ScanSortKey
): ScanRow[] {
    return rows
        .map((row, index) => ({ row, index, value: sortValue(row, key) }))
        .toSorted((a, b) => {
            if (a.value === null && b.value === null) return a.index - b.index;
            if (a.value === null) return 1;
            if (b.value === null) return -1;
            return b.value - a.value || a.index - b.index;
        })
        .map(entry => entry.row);
}

const SCAN_RANKING_KEY = {
    rsi: 'byRsi',
    volume_ratio: 'byVolumeRatio',
    signals: 'byNetSignals',
    change: 'byChangePct',
} as const satisfies Record<ScanSortKey, string>;

/** 순위의 양 끝에서 싣는 종목 수. 줄이 이미 순위대로라 전체를 되풀이하지 않는다. */
const SCAN_RANKING_ENDS = 3;

/**
 * 마지막으로 실은 종목과 값이 같은 종목까지 이어 실을 때의 한 끝 상한. 정수인 신호 수는 수십 종목이 같을 수 있어, 상한이 없으면 이름
 * 목록이 줄 전체만큼 길어진다. 넘는 종목은 `tiedMore`에 수로 싣는다. 50종목이 모두 같은 값일 때의 크기는 `scanSymbols.test.ts`가 잰다.
 */
const SCAN_RANKING_LISTED_MAX = 6;

/** 순위의 한 끝. 같은 값인 종목들 사이에서 조용히 자르지 않는다. */
function rankingEnd(ranked: readonly RankedEntry[]): {
    listed: readonly RankedEntry[];
    tiedMore: number;
} {
    const last = ranked[SCAN_RANKING_ENDS - 1];
    const throughTie = ranked.filter(
        ({ value }, i) => i < SCAN_RANKING_ENDS || value === last?.value
    );
    const listed = throughTie.slice(0, SCAN_RANKING_LISTED_MAX);
    return { listed, tiedMore: throughTie.length - listed.length };
}

/**
 * 순위의 양 끝과, 값이 없어 순위 밖인 종목. "가장 많이 오른 종목"을 줄에서 다시 고르지 않게 한다. `highest`는 큰 값부터,
 * `lowest`는 작은 값부터다. `tied`는 실은 이름 가운데 값이 같은 묶음, `tiedMore`는 마지막으로 실은 값과 같지만 싣지 못한 종목 수다.
 * 값이 있는 종목이 둘이 안 되면 `null`이다.
 */
export function scanRanking(rows: readonly ScanRow[], key: ScanSortKey) {
    const { ranked, unranked } = rankEntries(
        rows.map(row => ({ name: row.symbol, value: sortValue(row, key) }))
    );
    if (ranked.length < 2) return null;
    const inputOrder = new Map(rows.map((row, i) => [row.symbol, i]));
    // 뒤집기만 하면 같은 값의 순서도 뒤집힌다.
    const ascending = ranked.toSorted(
        (a, b) =>
            a.value - b.value ||
            (inputOrder.get(a.name) ?? 0) - (inputOrder.get(b.name) ?? 0)
    );
    const high = rankingEnd(ranked);
    const low = rankingEnd(ascending);
    const listedNames = new Set(
        [...high.listed, ...low.listed].map(({ name }) => name)
    );
    return {
        [SCAN_RANKING_KEY[key]]: {
            highest: high.listed.map(({ name }) => name),
            lowest: low.listed.map(({ name }) => name),
        },
        ...tiedField(ranked.filter(({ name }) => listedNames.has(name))),
        ...((high.tiedMore > 0 || low.tiedMore > 0) && {
            tiedMore: { highest: high.tiedMore, lowest: low.tiedMore },
        }),
        unranked,
    };
}

/** 숫자 칸 하나: 값이 없으면 `-`. */
const cell = (value: number | null, suffix = ''): string =>
    value === null ? '-' : `${value}${suffix}`;

const NAME_MAX_CHARS = 16;

function shortName(name: string | null): string {
    if (name === null || name === '') return '';
    const chars = Array.from(name);
    return chars.length > NAME_MAX_CHARS
        ? ` ${chars.slice(0, NAME_MAX_CHARS - 1).join('')}…`
        : ` ${name}`;
}

/** 스캔 결과의 한 줄. 열 순서는 {@link SCAN_COLUMNS_NOTE}와 같다. */
export function formatScanLine(row: ScanRow): string {
    const change =
        row.changePct === null
            ? '-'
            : `${row.changePct > 0 ? '+' : ''}${row.changePct}%`;
    return [
        `${row.symbol}${shortName(row.name)}`,
        row.trend,
        `RSI ${cell(row.rsi)}`,
        `sig +${row.bullishSignals}/-${row.bearishSignals}`,
        `vol ${cell(row.volumeRatio, 'x')}`,
        `chg ${change}`,
    ].join(' | ');
}

/** 한 줄의 열 설명. 결과에 한 번만 싣는다. */
export const SCAN_COLUMNS_NOTE =
    'symbol name | trend | RSI(14) | sig +bullish/-bearish signal count | vol = last bar volume vs the prior 20-bar average (the last completed bar while the latest bar is still forming) | chg = change vs the previous bar';
