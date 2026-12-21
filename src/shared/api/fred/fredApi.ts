import 'server-only';
import { fetchExternalJson } from '@/shared/api/externalFetch';
import { externalFail, type ExternalResult } from '@/shared/api/externalResult';
import { parseNumeric } from '@/shared/api/externalValues';
import {
    isFredRequestValid,
    seriesFromObservations,
    type FredObservation,
    type FredSeries,
} from '@/shared/api/fred/fredCsv';
import { OFFLINE_BUILD_SERVICE } from '@/shared/api/offlineBuild';
import { FRED_RETRY_BACKOFF_MS } from '@/shared/config/marketExpectations';

/**
 * FRED 공식 API(`series/observations`, 키 필요) 어댑터.
 *
 * - **키를 로그에 남기지 않는다**: 키가 쿼리 문자열에 들어가므로 이 모듈은 URL을 어디에도 적지 않는다
 *   (`fetchExternalJson`도 사유와 상태 코드만 돌려준다).
 * - **응답**: `{ observations: [{ date: 'YYYY-MM-DD', value: '2.14' }, ...] }`. 결측은 `"."`다. 공식 문서상 한도는 분당
 *   120회이고 넘으면 429다 — 시장 기대 수집은 시간당 7회 이하라 한참 아래다.
 */
const FRED_API_URL = 'https://api.stlouisfed.org/fred/series/observations';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toObservation(row: unknown): FredObservation | null {
    if (!isRecord(row) || typeof row.date !== 'string') return null;
    if (!ISO_DATE_PATTERN.test(row.date) || typeof row.value !== 'string') {
        return null;
    }
    return { date: row.date, value: parseNumeric(row.value) };
}

/** 키 API JSON 본문 → 시리즈. 행 하나라도 모양이 다르면 `parse`, 값이 하나도 없으면 `empty`다. */
export function parseFredApiJson(
    id: string,
    body: unknown
): ExternalResult<FredSeries> {
    if (!isRecord(body) || !Array.isArray(body.observations)) {
        return externalFail('parse');
    }
    const parsed = body.observations.map(toObservation);
    const observations = parsed.filter(
        (row): row is FredObservation => row !== null
    );
    if (observations.length !== parsed.length) return externalFail('parse');
    return seriesFromObservations(id, observations);
}

/** `from`(`YYYY-MM-DD`) 이후 관측을 키 API로 받는다(오래된 순). */
export async function fetchFredApiSeries(
    id: string,
    from: string,
    apiKey: string
): Promise<ExternalResult<FredSeries>> {
    if (!isFredRequestValid(id, from)) return externalFail('parse');
    const query = new URLSearchParams({
        series_id: id,
        api_key: apiKey,
        file_type: 'json',
        observation_start: from,
    });
    const json = await fetchExternalJson({
        service: OFFLINE_BUILD_SERVICE.FRED,
        url: `${FRED_API_URL}?${query.toString()}`,
        retryOnceAfterMs: FRED_RETRY_BACKOFF_MS,
    });
    return json.ok ? parseFredApiJson(id, json.data) : json;
}
