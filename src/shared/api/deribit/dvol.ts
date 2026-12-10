import 'server-only';
import { fetchExternalJson } from '@/shared/api/externalFetch';
import {
    externalFail,
    externalOk,
    type ExternalResult,
} from '@/shared/api/externalResult';
import { parseNumeric } from '@/shared/api/externalValues';
import { OFFLINE_BUILD_SERVICE } from '@/shared/api/offlineBuild';
import { MS_PER_DAY, SECONDS_PER_HOUR } from '@/shared/config/time';
import { isRecord } from '@/shared/lib/isRecord';

const DERIBIT_URL =
    'https://www.deribit.com/api/v2/public/get_volatility_index_data';

export const DVOL_CURRENCIES = ['BTC', 'ETH'] as const;
export type DvolCurrency = (typeof DVOL_CURRENCIES)[number];

/** 1주일치 1시간봉이면 변화 비교(1일 전·1주 전)에 충분하고 응답은 168행이다. */
const WINDOW_DAYS = 7;

export interface DvolCandle {
    /** epoch ms. */
    readonly timestamp: number;
    readonly open: number;
    readonly high: number;
    readonly low: number;
    /** DVOL(연율 내재 변동성, %). */
    readonly close: number;
}

export interface DvolSeries {
    readonly currency: DvolCurrency;
    /** 오래된 순. */
    readonly candles: readonly DvolCandle[];
    readonly latest: DvolCandle;
}

function mapCandle(raw: unknown): DvolCandle | null {
    if (!Array.isArray(raw)) return null;
    // 해석이 안 되는 칸이 있으면 길이가 모자라 아래에서 걸러진다.
    const cells = raw.slice(0, 5).flatMap((cell: unknown): number[] => {
        const value = parseNumeric(cell);
        return value === null ? [] : [value];
    });
    const [timestamp, open, high, low, close] = cells;
    if (
        cells.length !== 5 ||
        timestamp === undefined ||
        open === undefined ||
        high === undefined ||
        low === undefined ||
        close === undefined
    ) {
        return null;
    }
    return { timestamp, open, high, low, close };
}

/** `{ result: { data: [[ts, o, h, l, c], ...] } }` → 시리즈. JSON-RPC 오류(`error`)는 `parse`. */
export function mapDvol(
    currency: DvolCurrency,
    body: unknown
): ExternalResult<DvolSeries> {
    if (!isRecord(body) || !isRecord(body.result)) return externalFail('parse');
    const data: unknown = body.result.data;
    if (!Array.isArray(data)) return externalFail('parse');
    if (data.length === 0) return externalFail('empty');
    const candles = data
        .flatMap((row: unknown): DvolCandle[] => {
            const mapped = mapCandle(row);
            return mapped === null ? [] : [mapped];
        })
        .toSorted((a, b) => a.timestamp - b.timestamp);
    const latest = candles.at(-1);
    return latest === undefined
        ? externalFail('parse')
        : externalOk({ currency, candles, latest });
}

/** DVOL(Deribit 내재 변동성 지수) 1시간봉 7일치. `nowMs`는 테스트용이다. */
export async function fetchDvol(
    currency: DvolCurrency,
    nowMs: number = Date.now()
): Promise<ExternalResult<DvolSeries>> {
    const start = nowMs - WINDOW_DAYS * MS_PER_DAY;
    const body = await fetchExternalJson({
        service: OFFLINE_BUILD_SERVICE.DERIBIT,
        url: `${DERIBIT_URL}?currency=${currency}&start_timestamp=${start}&end_timestamp=${nowMs}&resolution=${SECONDS_PER_HOUR}`,
    });
    return body.ok ? mapDvol(currency, body.data) : body;
}
