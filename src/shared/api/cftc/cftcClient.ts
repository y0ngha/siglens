import 'server-only';
import type { CftcPositionRow } from '@/shared/api/cftc/cftc.types';
import { fetchExternalJson } from '@/shared/api/externalFetch';
import {
    externalFail,
    externalOk,
    type ExternalResult,
} from '@/shared/api/externalResult';
import { parseNumeric, parseText } from '@/shared/api/externalValues';
import { OFFLINE_BUILD_SERVICE } from '@/shared/api/offlineBuild';
import { isRecord } from '@/shared/lib/isRecord';

const CFTC_BASE_URL = 'https://publicreporting.cftc.gov/resource';

/** TFF(금융선물: ES·NQ·국채·달러). */
const TFF_DATASET = 'gpe5-46if';
/** Disaggregated(원자재: 금·WTI). */
const DISAGGREGATED_DATASET = '72hh-3qpy';

/** 52주 × 코드 수 행이 한 번에 온다. 코드 6개여도 상한 안이다. */
const ROW_LIMIT = 5_000;

const CODE_PATTERN = /^[0-9A-Z]{4,8}$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

interface DatasetColumns {
    readonly dataset: string;
    readonly long: string;
    readonly short: string;
    readonly changeLong: string;
    readonly changeShort: string;
}

const TFF_COLUMNS: DatasetColumns = {
    dataset: TFF_DATASET,
    long: 'lev_money_positions_long',
    short: 'lev_money_positions_short',
    changeLong: 'change_in_lev_money_long',
    changeShort: 'change_in_lev_money_short',
};

const DISAGGREGATED_COLUMNS: DatasetColumns = {
    dataset: DISAGGREGATED_DATASET,
    long: 'm_money_positions_long_all',
    short: 'm_money_positions_short_all',
    changeLong: 'change_in_m_money_long_all',
    changeShort: 'change_in_m_money_short_all',
};

function mapRow(raw: unknown, columns: DatasetColumns): CftcPositionRow | null {
    if (!isRecord(raw)) return null;
    const reportDate = parseText(raw.report_date_as_yyyy_mm_dd)?.slice(0, 10);
    const code = parseText(raw.cftc_contract_market_code);
    const openInterest = parseNumeric(raw.open_interest_all);
    const long = parseNumeric(raw[columns.long]);
    const short = parseNumeric(raw[columns.short]);
    if (
        reportDate === undefined ||
        !ISO_DATE_PATTERN.test(reportDate) ||
        code === null ||
        openInterest === null ||
        long === null ||
        short === null
    ) {
        return null;
    }
    return {
        reportDate,
        code,
        name: parseText(raw.contract_market_name) ?? '',
        openInterest,
        speculatorLong: long,
        speculatorShort: short,
        speculatorNet: long - short,
        changeLong: parseNumeric(raw[columns.changeLong]),
        changeShort: parseNumeric(raw[columns.changeShort]),
    };
}

function mapRows(
    body: unknown,
    columns: DatasetColumns
): ExternalResult<CftcPositionRow[]> {
    // Socrata 오류는 상태 코드와 함께 객체로 온다. 200인데 배열이 아니면 약속과 다른 응답이다.
    if (!Array.isArray(body)) return externalFail('parse');
    if (body.length === 0) return externalFail('empty');
    const rows = body.flatMap((row: unknown): CftcPositionRow[] => {
        const mapped = mapRow(row, columns);
        return mapped === null ? [] : [mapped];
    });
    return rows.length === 0 ? externalFail('parse') : externalOk(rows);
}

/** TFF 본문 → 행. 테스트가 실응답 픽스처를 직접 통과시킨다. */
export function mapTffRows(body: unknown): ExternalResult<CftcPositionRow[]> {
    return mapRows(body, TFF_COLUMNS);
}

/** Disaggregated 본문 → 행. */
export function mapDisaggregatedRows(
    body: unknown
): ExternalResult<CftcPositionRow[]> {
    return mapRows(body, DISAGGREGATED_COLUMNS);
}

async function fetchPositions(
    columns: DatasetColumns,
    codes: readonly string[],
    since: string
): Promise<ExternalResult<CftcPositionRow[]>> {
    if (
        codes.length === 0 ||
        !codes.every(code => CODE_PATTERN.test(code)) ||
        !ISO_DATE_PATTERN.test(since)
    ) {
        return externalFail('parse');
    }
    const select = [
        'report_date_as_yyyy_mm_dd',
        'cftc_contract_market_code',
        'contract_market_name',
        'open_interest_all',
        columns.long,
        columns.short,
        columns.changeLong,
        columns.changeShort,
    ].join(',');
    const where = `cftc_contract_market_code in(${codes.map(code => `'${code}'`).join(',')}) AND report_date_as_yyyy_mm_dd >= '${since}T00:00:00.000'`;
    const params = new URLSearchParams({
        $select: select,
        $where: where,
        $order: 'report_date_as_yyyy_mm_dd DESC,cftc_contract_market_code',
        $limit: String(ROW_LIMIT),
    });
    const body = await fetchExternalJson({
        service: OFFLINE_BUILD_SERVICE.CFTC,
        url: `${CFTC_BASE_URL}/${columns.dataset}.json?${params.toString()}`,
    });
    return body.ok ? mapRows(body.data, columns) : body;
}

/** 금융선물(ES 13874A, NQ 209742, 10년 국채 043602, 달러 098662) 레버리지 펀드 포지션. 최신 주가 먼저. */
export function fetchTff(
    codes: readonly string[],
    since: string
): Promise<ExternalResult<CftcPositionRow[]>> {
    return fetchPositions(TFF_COLUMNS, codes, since);
}

/** 원자재(금 088691, WTI 067651) 운용역 포지션. 최신 주가 먼저. */
export function fetchDisaggregated(
    codes: readonly string[],
    since: string
): Promise<ExternalResult<CftcPositionRow[]>> {
    return fetchPositions(DISAGGREGATED_COLUMNS, codes, since);
}
