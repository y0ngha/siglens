import 'server-only';
import { fetchExternalText } from '@/shared/api/externalFetch';
import {
    externalFail,
    externalOk,
    type ExternalResult,
} from '@/shared/api/externalResult';
import { parseNumeric } from '@/shared/api/externalValues';
import { OFFLINE_BUILD_SERVICE } from '@/shared/api/offlineBuild';
import { FRED_RETRY_BACKOFF_MS } from '@/shared/config/marketExpectations';

const FRED_CSV_URL = 'https://fred.stlouisfed.org/graph/fredgraph.csv';

const SERIES_ID_PATTERN = /^[A-Z0-9]{1,25}$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DATE_COLUMN = 'observation_date';

export interface FredObservation {
    /** `YYYY-MM-DD`. */
    readonly date: string;
    /** 결측(휴장일의 빈 칸 또는 `.`)은 `null`. */
    readonly value: number | null;
}

export interface FredSeries {
    readonly id: string;
    /** 오래된 순. */
    readonly observations: readonly FredObservation[];
    /** 값이 있는 가장 최근 관측. */
    readonly latest: { readonly date: string; readonly value: number };
}

/** 한 줄을 관측으로 읽는다. 날짜가 깨졌거나 칸이 남으면 `null`. */
function parseRow(line: string): FredObservation | null {
    const [date, cell, ...extra] = line.split(',');
    if (
        date === undefined ||
        !ISO_DATE_PATTERN.test(date) ||
        extra.length > 0
    ) {
        return null;
    }
    return { date, value: parseNumeric(cell) };
}

/**
 * `fredgraph.csv` 본문 → 시리즈. 헤더는 `observation_date,<ID>`다. 한 요청에 한 시리즈만 받는다 —
 * 주기가 다른 시리즈를 한 번에 요청하면 CSV가 아니라 zip이 온다(2026-12-10 실측).
 * 휴장일은 `.`이 아니라 빈 칸으로 오며(실측), 두 표기 모두 결측으로 읽는다.
 */
export function parseFredCsv(
    id: string,
    csv: string
): ExternalResult<FredSeries> {
    const [header, ...lines] = csv.trim().split(/\r?\n/);
    if (header === undefined || header !== `${DATE_COLUMN},${id}`) {
        return externalFail('parse');
    }
    const parsed = lines.map(parseRow);
    const observations = parsed.filter(
        (row): row is FredObservation => row !== null
    );
    if (observations.length !== parsed.length) return externalFail('parse');
    const latest = observations
        .toReversed()
        .find(observation => observation.value !== null);
    if (latest === undefined || latest.value === null) {
        return externalFail('empty');
    }
    return externalOk({
        id,
        observations,
        latest: { date: latest.date, value: latest.value },
    });
}

/** `from`(`YYYY-MM-DD`) 이후 관측. */
export async function fetchFredSeries(
    id: string,
    from: string
): Promise<ExternalResult<FredSeries>> {
    if (!SERIES_ID_PATTERN.test(id) || !ISO_DATE_PATTERN.test(from)) {
        return externalFail('parse');
    }
    const csv = await fetchExternalText({
        service: OFFLINE_BUILD_SERVICE.FRED,
        url: `${FRED_CSV_URL}?id=${id}&cosd=${from}`,
        accept: 'text/csv',
        retryOnceAfterMs: FRED_RETRY_BACKOFF_MS,
    });
    return csv.ok ? parseFredCsv(id, csv.data) : csv;
}
