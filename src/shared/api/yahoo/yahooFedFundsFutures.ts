import 'server-only';
import { isE2EFakeMode } from '@/shared/api/e2eEnv';
import { classifyExternalError } from '@/shared/api/externalFetch';
import {
    externalFail,
    externalOk,
    type ExternalFailureReason,
    type ExternalResult,
} from '@/shared/api/externalResult';
import { toFiniteNumber } from '@/shared/api/fmp/toFiniteNumber';
import { getYahooClient } from '@/shared/api/yahoo/createYahooClient';
import { YAHOO_DAILY_WINDOW_DAYS } from '@/shared/api/yahoo/yahooDailyWindow';
import { toIsoOrNull } from '@/shared/api/yahoo/yahooValues';
import { MS_PER_DAY } from '@/shared/config/time';
import { isRecord } from '@/shared/lib/isRecord';

/** CME 월물 코드. 1월부터 `F G H J K M N Q U V X Z`. */
const MONTH_CODES = 'FGHJKMNQUVXZ';
const MONTHS_PER_YEAR = 12;

export const FED_FUNDS_FUTURES_MONTHS = 13;

/**
 * 이보다 오래된 가격은 지금 시세로 싣지 않는다. 거래소의 가장 긴 연휴도 이보다 짧아, 거래되는 월물이면 이 안에 가격이 있다.
 * 요청 창(`YAHOO_DAILY_WINDOW_DAYS`)이 이보다 길어 낡은 봉도 응답에 들어올 수 있다.
 */
const PRICE_MAX_AGE_MS = 7 * MS_PER_DAY;

/** 가격은 부동소수 잡음(`95.83000183105469`)을 걷어 낸다. 최소 호가 단위가 0.0025다. */
const PRICE_DECIMALS = 4;

/** yahoo-finance2가 빈 차트에 던지는 메시지의 앞부분(2026-12-10 `ZQZ99.CBT` 실측). */
const NO_DATA_MESSAGE = 'No data found';

export interface FedFundsFuturesContract {
    /** 야후 심볼(`ZQF27.CBT`). */
    readonly symbol: string;
    /** 만기 월 `YYYY-MM`. */
    readonly month: string;
    /** 종가가 있는 마지막 봉의 종가, 그런 봉이 없으면 응답의 시세. 월평균 연방기금 금리 = `100 - price`. */
    readonly price: number;
    /** 가격을 읽은 봉의 거래량. 봉 없이 시세를 썼으면 `null`. */
    readonly volume: number | null;
    /** 시세 시각 ISO(`meta.regularMarketTime`). 봉을 썼는데 이 값이 없으면 그 봉의 시각이다. */
    readonly asOf: string;
}

export interface FedFundsFuturesCurve {
    /** 월 오름차순. */
    readonly contracts: readonly FedFundsFuturesContract[];
    /** 받지 못한 월 `YYYY-MM`. 연쇄 계산(core)이 빈 월을 만나면 `null`을 돌려줘야 하므로 이름을 남긴다. */
    readonly missing: readonly string[];
}

interface ContractSpec {
    readonly symbol: string;
    readonly month: string;
}

/**
 * `now`가 속한 달부터 `months`개월의 명시 월물 심볼. 야후 `v7/quote`는 crumb 발급에 기대고 연속 월물
 * 심볼은 없어서 `ZQ{월코드}{YY}.CBT`를 직접 만든다.
 */
export function fedFundsContractSpecs(
    now: Date,
    months: number = FED_FUNDS_FUTURES_MONTHS
): ContractSpec[] {
    return Array.from({ length: months }, (_, offset): ContractSpec => {
        const index = now.getUTCMonth() + offset;
        const year = now.getUTCFullYear() + Math.floor(index / MONTHS_PER_YEAR);
        const monthIndex = index % MONTHS_PER_YEAR;
        const code = MONTH_CODES[monthIndex];
        const mm = String(monthIndex + 1).padStart(2, '0');
        return {
            symbol: `ZQ${code}${String(year % 100).padStart(2, '0')}.CBT`,
            month: `${year}-${mm}`,
        };
    });
}

interface ClosedBar {
    readonly close: number;
    readonly volume: number | null;
    readonly at: string | null;
}

/** 종가가 있는 마지막 봉. 없으면 `null`. */
function lastClosedBar(raw: unknown): ClosedBar | null {
    if (!isRecord(raw) || !Array.isArray(raw.quotes)) return null;
    const quotes: unknown[] = raw.quotes;
    const bars = quotes.flatMap((item): ClosedBar[] => {
        if (!isRecord(item)) return [];
        const close = toFiniteNumber(item.close);
        return close === null
            ? []
            : [
                  {
                      close,
                      volume: toFiniteNumber(item.volume),
                      at: toIsoOrNull(item.date),
                  },
              ];
    });
    return bars.at(-1) ?? null;
}

function roundPrice(price: number): number {
    const factor = 10 ** PRICE_DECIMALS;
    return Math.round(price * factor) / factor;
}

function isRecent(iso: string, now: Date): boolean {
    return now.getTime() - Date.parse(iso) <= PRICE_MAX_AGE_MS;
}

interface MappedFedFundsContract {
    readonly contract: FedFundsFuturesContract;
    /** 가격을 읽은 곳: 일봉(`bar`) 또는 봉이 없을 때의 응답 시세(`quote`). */
    readonly source: 'bar' | 'quote';
}

/**
 * `chart()` 결과 하나 → 월물. 종가가 있는 마지막 봉을 쓰고, 그런 봉이 없으면 같은 응답의 시세(`meta.regularMarketPrice`)를
 * 쓴다. 시세는 가격이 0보다 크고 시각이 있을 때만 쓴다. 봉이든 시세든 `now`보다 `PRICE_MAX_AGE_MS` 넘게 오래됐거나 날짜를
 * 모르면 `null`이다(마지막 봉이 낡았으면 시세로 대신하지 않는다).
 */
export function mapFedFundsChart(
    spec: ContractSpec,
    raw: unknown,
    now: Date
): MappedFedFundsContract | null {
    if (!isRecord(raw)) return null;
    const meta = isRecord(raw.meta) ? raw.meta : {};
    const metaTime = toIsoOrNull(meta.regularMarketTime);
    const last = lastClosedBar(raw);
    if (last === null) {
        const price = toFiniteNumber(meta.regularMarketPrice);
        if (price === null || price <= 0) return null;
        if (metaTime === null || !isRecent(metaTime, now)) return null;
        return {
            contract: {
                symbol: spec.symbol,
                month: spec.month,
                price: roundPrice(price),
                volume: null,
                asOf: metaTime,
            },
            source: 'quote',
        };
    }
    if (last.at === null || !isRecent(last.at, now)) return null;
    return {
        contract: {
            symbol: spec.symbol,
            month: spec.month,
            price: roundPrice(last.close),
            volume: last.volume,
            asOf: metaTime ?? last.at,
        },
        source: 'bar',
    };
}

async function fetchContract(
    spec: ContractSpec,
    now: Date
): Promise<ExternalResult<FedFundsFuturesContract>> {
    try {
        const raw: unknown = await getYahooClient().chart(
            spec.symbol,
            {
                period1: new Date(
                    now.getTime() - YAHOO_DAILY_WINDOW_DAYS * MS_PER_DAY
                ),
                period2: now,
                interval: '1d',
            },
            { validateResult: false }
        );
        const mapped = mapFedFundsChart(spec, raw, now);
        if (mapped === null) return externalFail('empty');
        // 창을 2주로 두면 봉이 온다. 그래도 없으면 Yahoo가 응답을 또 바꿨다는 신호라 로그로 남긴다.
        if (mapped.source === 'quote')
            console.warn(
                '[yahooFedFundsFutures] no daily bar, used the quote',
                spec.symbol
            );
        return externalOk(mapped.contract);
    } catch (error) {
        return externalFail(reasonOf(error));
    }
}

/**
 * 거래되지 않는 월물(상장 전)은 `No data found, symbol may be delisted`로 던진다 — 장애가 아니라 빈 월이다.
 * 그 밖의 오류는 공통 분류를 따른다.
 */
function reasonOf(error: unknown): ExternalFailureReason {
    return error instanceof Error && error.message.startsWith(NO_DATA_MESSAGE)
        ? 'empty'
        : classifyExternalError(error);
}

/**
 * 연방기금 선물(ZQ) 곡선. 월물마다 `chart()`만 쓴다 — `quote()`는 crumb을 먼저 받아야 해서 그 발급이 막히면 함께 실패한다.
 * 일부 월물만 받아도 성공이고 빠진 월은 `missing`에 남는다. 하나도 못 받으면 실패 사유를 돌려주되, `empty`가 아닌 사유(timeout/http/parse)를 먼저 고른다 —
 * 먼 월물의 "No data found"가 가까운 월물의 시간 초과를 가리지 않게 한다.
 *
 * offline 빌드는 `createYahooClient`의 메서드 가드가 막고(`chart`가 허용 목록에 있다), E2E 가짜 모드는 여기서
 * 막는다. 시도당 8초는 클라이언트의 fetch 래퍼(`YAHOO_FETCH_TIMEOUT_MS`)가 건다.
 */
export async function getFedFundsFuturesCurve(
    months: number = FED_FUNDS_FUTURES_MONTHS,
    now: Date = new Date()
): Promise<ExternalResult<FedFundsFuturesCurve>> {
    if (isE2EFakeMode()) return externalFail('http');
    const specs = fedFundsContractSpecs(now, months);
    const results = await Promise.all(
        specs.map(spec => fetchContract(spec, now))
    );
    const contracts = results.flatMap((result): FedFundsFuturesContract[] =>
        result.ok ? [result.data] : []
    );
    if (contracts.length === 0) {
        const reasons = results.flatMap((result): ExternalFailureReason[] =>
            result.ok ? [] : [result.reason]
        );
        return externalFail(
            reasons.find(reason => reason !== 'empty') ?? 'empty'
        );
    }
    const found = new Set(contracts.map(contract => contract.month));
    return externalOk({
        contracts,
        missing: specs
            .map(spec => spec.month)
            .filter(month => !found.has(month)),
    });
}
