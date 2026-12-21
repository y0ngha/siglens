import 'server-only';
import type { ExternalResult } from '@/shared/api/externalResult';
import { fetchFredApiSeries } from '@/shared/api/fred/fredApi';
import { fetchFredCsvSeries, type FredSeries } from '@/shared/api/fred/fredCsv';

/** FRED API 키 형식: 영문 소문자·숫자 32자(공식 문서). */
const FRED_API_KEY_PATTERN = /^[a-z0-9]{32}$/;

let warnedKeyState = false;

/**
 * `FRED_API_KEY`(서버 전용). 비었거나 형식이 틀리면 `null`이고, 그 사실을 프로세스당 한 번만 남긴다. 키 값은 적지 않는다.
 */
function fredApiKey(): string | null {
    const raw = process.env.FRED_API_KEY?.trim() ?? '';
    if (FRED_API_KEY_PATTERN.test(raw)) return raw;
    if (!warnedKeyState) {
        warnedKeyState = true;
        console.warn(
            raw === ''
                ? '[fred] FRED_API_KEY is not set — using keyless fredgraph.csv (may be 403 from server IPs)'
                : '[fred] FRED_API_KEY is malformed (expected 32 lowercase alphanumerics) — using keyless fredgraph.csv'
        );
    }
    return null;
}

/**
 * FRED 시리즈 하나를 `from`(`YYYY-MM-DD`) 이후로 받는다. 키가 있으면 공식 API, 없으면 키 없는 CSV다. 키 API가 실패해도
 * CSV로 다시 부르지 않는다 — CSV는 서버 IP에서 403으로 막혀 와 같은 실패를 한 번 더 부를 뿐이고, 사유는 키 API의 것이
 * 로그에 남아야 한다. 두 길 모두 같은 `FredSeries`를 낸다.
 */
export function fetchFredSeries(
    id: string,
    from: string
): Promise<ExternalResult<FredSeries>> {
    const apiKey = fredApiKey();
    return apiKey === null
        ? fetchFredCsvSeries(id, from)
        : fetchFredApiSeries(id, from, apiKey);
}

/** @internal 테스트 간 키 경고 메모를 초기화한다. */
export function __resetFredKeyWarningForTests(): void {
    warnedKeyState = false;
}
