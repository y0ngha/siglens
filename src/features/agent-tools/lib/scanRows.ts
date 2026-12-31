import {
    classifyTrend,
    detectSignals,
    type Bar,
    type IndicatorResult,
    type Timeframe,
    type TrendState,
} from '@y0ngha/siglens-core';
import { pctVs, roundPct2 } from '@/entities/bars/lib/percent';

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

/** 거래량 배수의 분모가 되는 평균 기간(직전 봉 수). */
export const SCAN_VOLUME_AVG_PERIOD = 20;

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
 * 거래량 배수: 기준 봉의 거래량 ÷ 그 앞 20개 봉의 평균 거래량. 기준 봉은 마지막 봉이고, 그 봉이 아직 진행 중
 * (`lastBarForming`)이면 거래량이 덜 쌓인 값이라 직전 완결 봉으로 한 칸 물린다. 앞 봉이 20개에 못 미치거나
 * 평균이 0이면 `null`.
 */
export function volumeRatio(
    bars: readonly Bar[],
    lastBarForming: boolean
): number | null {
    const end = lastBarForming ? bars.length - 1 : bars.length;
    const target = bars[end - 1];
    const window = bars.slice(
        Math.max(end - 1 - SCAN_VOLUME_AVG_PERIOD, 0),
        end - 1
    );
    if (target === undefined || window.length < SCAN_VOLUME_AVG_PERIOD)
        return null;
    const average =
        window.reduce((sum, bar) => sum + bar.volume, 0) / window.length;
    if (!Number.isFinite(average) || average <= 0) return null;
    const ratio = target.volume / average;
    return Number.isFinite(ratio)
        ? Math.round(ratio * RATIO_DECIMALS) / RATIO_DECIMALS
        : null;
}

/**
 * 한 종목의 봉·지표에서 스캔 한 줄의 값을 만든다. `get_bars_indicators`가 보여 주는 같은 봉의 추세·RSI·신호를
 * core 함수로 그대로 다시 읽는다(새 계산식이 없다). 변화율은 마지막 두 봉의 종가 차이다.
 */
export function computeScanMetrics(
    bars: Bar[],
    indicators: IndicatorResult,
    timeframe: Timeframe,
    lastBarForming: boolean
): ScanMetrics {
    const signals = detectSignals(bars, indicators, { timeframe });
    const rsi = lastFinite(indicators.rsi);
    const last = bars.at(-1);
    const previous = bars.at(-2);
    return {
        trend: classifyTrend(bars, indicators),
        rsi:
            rsi === null ? null : Math.round(rsi * RSI_DECIMALS) / RSI_DECIMALS,
        bullishSignals: signals.filter(s => s.direction === 'bullish').length,
        bearishSignals: signals.filter(s => s.direction === 'bearish').length,
        volumeRatio: volumeRatio(bars, lastBarForming),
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
