import 'server-only';
import { fetchExternalJson } from '@/shared/api/externalFetch';
import {
    externalFail,
    externalOk,
    type ExternalResult,
} from '@/shared/api/externalResult';
import { OFFLINE_BUILD_SERVICE } from '@/shared/api/offlineBuild';

/**
 * 한국은행 경제통계시스템(ECOS) Open API 중 일별 시장금리 표(`817Y002`)만 읽는 어댑터.
 *
 * - **키**: `ECOS_API_KEY`(서버 전용, URL 경로에 들어간다). 비어 있으면 `isEcosEnabled()`가 거짓이고 호출부는 이 모듈의
 *   요청 함수를 부르지 않는다 — 불러도 HTTP 없이 `http` 실패다. 키 없음은 프로세스당 한 번만 남긴다.
 * - **키를 로그에 남기지 않는다**: 요청 URL에 키가 들어가므로 이 모듈은 URL을 어디에도 적지 않는다(`fetchExternalJson`도
 *   실패 사유만 돌려준다).
 * - **코드**: 통계표 `817Y002`(시장금리, 일별 `D`), 항목 `010200000`(국고채 3년)·`010210000`(국고채 10년). 2026-11-13 기준으로
 *   실제 API 값과 맞춰 본 코드표(https://www.baseload.co.kr/blog/2026-11-13-bok-ecos-api-guide-code-table/)와 같다. 바뀌면
 *   `StatisticItemList`로 다시 확인한다.
 * - **응답**: 성공은 `{ StatisticSearch: { row: [{ TIME: 'YYYYMMDD', DATA_VALUE: '3.729', ... }] } }`, 실패는
 *   `{ RESULT: { CODE, MESSAGE } }`다. `INFO-200`(해당 데이터 없음)은 `empty`, 그 밖의 `RESULT`는 `http`로 본다.
 */

const ECOS_API_BASE = 'https://ecos.bok.or.kr/api/StatisticSearch';
const MARKET_RATE_STAT_CODE = '817Y002';
const DAILY_CYCLE = 'D';
/** 한 번에 받는 행 수. 창이 2주 남짓이라 넉넉하다. */
const ROW_LIMIT = 100;
const NO_DATA_CODE = 'INFO-200';

/** ECOS 시장금리(일별) 항목 코드. */
export const ECOS_KR_TREASURY_ITEM = {
    year3: '010200000',
    year10: '010210000',
} as const;

export type EcosKrTreasuryItem =
    (typeof ECOS_KR_TREASURY_ITEM)[keyof typeof ECOS_KR_TREASURY_ITEM];

export interface EcosObservation {
    /** `YYYY-MM-DD`. */
    readonly date: string;
    readonly value: number;
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ECOS_DATE_PATTERN = /^(\d{4})(\d{2})(\d{2})$/;

let warnedMissingKey = false;

function ecosApiKey(): string | null {
    const key = process.env.ECOS_API_KEY?.trim();
    return key ? key : null;
}

/** 키가 설정돼 있는가. 없으면 프로세스당 한 번 경고한다. */
export function isEcosEnabled(): boolean {
    if (ecosApiKey() !== null) return true;
    if (!warnedMissingKey) {
        warnedMissingKey = true;
        console.warn(
            '[ecos] ECOS_API_KEY is not set — Korean treasury yields are skipped (no requests are made)'
        );
    }
    return false;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toObservation(row: unknown): EcosObservation | null {
    if (!isRecord(row)) return null;
    const time = typeof row.TIME === 'string' ? row.TIME : '';
    const match = ECOS_DATE_PATTERN.exec(time);
    const raw = typeof row.DATA_VALUE === 'string' ? row.DATA_VALUE.trim() : '';
    if (match === null || raw === '') return null;
    const value = Number(raw);
    if (!Number.isFinite(value)) return null;
    return { date: `${match[1]}-${match[2]}-${match[3]}`, value };
}

/**
 * `StatisticSearch` 응답 → 날짜 오름차순 관측. 행 하나라도 깨졌으면 `parse`(형식이 바뀐 것이라 일부만 믿지 않는다).
 * `INFO-200`은 `empty`, 그 밖의 `RESULT`(키 오류·호출 한도 등)는 `http`다. 순수 함수다.
 */
export function parseEcosStatisticSearch(
    body: unknown
): ExternalResult<readonly EcosObservation[]> {
    if (!isRecord(body)) return externalFail('parse');
    if (isRecord(body.RESULT)) {
        return body.RESULT.CODE === NO_DATA_CODE
            ? externalFail('empty')
            : externalFail('http');
    }
    const search = body.StatisticSearch;
    if (!isRecord(search) || !Array.isArray(search.row))
        return externalFail('parse');
    const parsed = search.row.map(toObservation);
    const observations = parsed.filter(
        (row): row is EcosObservation => row !== null
    );
    if (observations.length !== parsed.length) return externalFail('parse');
    if (observations.length === 0) return externalFail('empty');
    return externalOk(
        observations.toSorted((a, b) => (a.date < b.date ? -1 : 1))
    );
}

const compactDate = (isoDate: string): string => isoDate.replaceAll('-', '');

/**
 * 시장금리 한 항목의 `from`~`to`(`YYYY-MM-DD`, 양끝 포함) 일별 관측. 키가 없으면 요청 없이 `http`다(호출부는 먼저
 * `isEcosEnabled()`를 본다). 던지지 않는다.
 */
export async function fetchEcosMarketRate(
    item: EcosKrTreasuryItem,
    from: string,
    to: string
): Promise<ExternalResult<readonly EcosObservation[]>> {
    const key = ecosApiKey();
    if (key === null) return externalFail('http');
    if (!ISO_DATE_PATTERN.test(from) || !ISO_DATE_PATTERN.test(to))
        return externalFail('parse');
    const url = [
        ECOS_API_BASE,
        encodeURIComponent(key),
        'json',
        'kr',
        '1',
        String(ROW_LIMIT),
        MARKET_RATE_STAT_CODE,
        DAILY_CYCLE,
        compactDate(from),
        compactDate(to),
        item,
    ].join('/');
    const body = await fetchExternalJson({
        service: OFFLINE_BUILD_SERVICE.ECOS,
        url,
    });
    return body.ok ? parseEcosStatisticSearch(body.data) : body;
}
