import 'server-only';
import { parseText } from '@/shared/api/externalValues';
import { fmpGet } from '@/shared/api/fmp/httpClient';
import { sym } from '@/shared/api/fmp/symKey';
import { toFiniteNumber } from '@/shared/api/fmp/toFiniteNumber';
import { getOrSetCache } from '@/shared/cache/getOrSetCache';
import {
    FMP_FUNDAMENTAL_CACHE_TTL_SECONDS,
    SECONDS_PER_HOUR,
    SECONDS_PER_MINUTE,
} from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { isPlainRecord } from '@/shared/lib/isPlainRecord';

/**
 * FMP ETF 프로필(`etf/info`, `etf/sector-weightings`, `etf/country-weightings`) 클라이언트.
 *
 * **보유 종목(`etf/holdings`)은 지금 요금제에서 402라 부르지 않는다.** 상위 보유 종목은 Yahoo
 * (`shared/api/yahoo/yahooTopHoldingsSource.ts`)가 준다.
 *
 * 세 엔드포인트의 필드와 단위는 실제 응답으로 확인했다. `expenseRatio`는 퍼센트 숫자(0.09 = 0.09%)이고, 섹터 비중은 숫자,
 * 국가 비중은 `"99.48%"` 같은 문자열이다. ETF가 아닌 심볼에는 빈 배열이 온다. 필드가 비거나 바뀌어도 답이 끊기지 않게, 심볼
 * 말고는 없거나 모양이 달라도 던지지 않고 `null`로 둔다.
 */

/** 이름과 비중(%). 비중이 큰 순서다. */
export interface FmpWeight {
    name: string;
    weightPct: number;
}

/** 세 엔드포인트를 합친 ETF 프로필. */
export interface FmpEtfProfile {
    name: string | null;
    issuer: string | null;
    /** 연간 총보수(%). */
    expenseRatioPct: number | null;
    /** 순자산(`navCurrency` 기준). */
    aum: number | null;
    nav: number | null;
    navCurrency: string | null;
    /** 설정일(`YYYY-MM-DD`). */
    inceptionDate: string | null;
    assetClass: string | null;
    domicile: string | null;
    holdingsCount: number | null;
    /** 운용사의 상품 설명. */
    description: string | null;
    /** FMP가 이 프로필을 고친 시각(ISO). */
    updatedAt: string | null;
    /** 섹터 비중. `null`이면 읽지 못한 것이고, 빈 목록이면 공급자에 값이 없는 것이다(금 ETF 등). */
    sectorWeights: FmpWeight[] | null;
    /** 국가 비중. `null`과 빈 목록의 뜻은 섹터와 같다. */
    countryWeights: FmpWeight[] | null;
}

type EtfInfo = Omit<FmpEtfProfile, 'countryWeights'>;

/** "ETF가 아님"은 하루를 굳히지 않는다. 새로 상장한 상품이 뒤늦게 실리거나 순간적으로 빈 응답이 올 수 있다. */
const NOT_ETF_TTL_SECONDS = SECONDS_PER_HOUR;
/** 비중을 못 읽은 프로필은 곧 다시 읽는다. */
const PARTIAL_TTL_SECONDS = 10 * SECONDS_PER_MINUTE;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

const isoDateOrNull = (value: unknown): string | null =>
    typeof value === 'string' ? (ISO_DATE.exec(value)?.[0] ?? null) : null;

function isoInstantOrNull(value: unknown): string | null {
    // 시간대가 없는 시각은 서버의 시간대로 읽히므로 받지 않는다.
    const hasZone =
        typeof value === 'string' && /(?:Z|[+-]\d{2}:\d{2})$/.test(value);
    const ms = hasZone ? Date.parse(value) : Number.NaN;
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/** 1.97이나 `"97.29%"`를 퍼센트 숫자로. */
function percentOrNull(value: unknown): number | null {
    if (typeof value !== 'string') return toFiniteNumber(value);
    const text = value.trim().replace(/%$/, '').trim();
    return text === '' ? null : toFiniteNumber(Number(text));
}

/** 비중 행 목록. 이름이나 비중이 없는 행과 0% 행은 버리고 큰 순서로 정렬한다. */
function toWeights(
    items: readonly unknown[],
    nameKey: string,
    weightKey: string
): FmpWeight[] {
    return items
        .flatMap(item => {
            if (!isPlainRecord(item)) return [];
            const name = parseText(item[nameKey]);
            const weightPct = percentOrNull(item[weightKey]);
            return name === null || weightPct === null || weightPct === 0
                ? []
                : [{ name, weightPct }];
        })
        .toSorted((a, b) => b.weightPct - a.weightPct);
}

/**
 * `etf/info` 응답. 빈 배열은 "FMP가 ETF로 모르는 심볼"이라 `null`이다. 배열이 아닌 본문(200으로 오는
 * `{"Error Message": …}`)과 객체가 아닌 행은 장애라 던진다.
 */
export function normalizeEtfInfo(raw: unknown): EtfInfo | null {
    if (!Array.isArray(raw))
        throw new Error('FMP etf/info: response is not an array');
    if (raw.length === 0) return null;
    const row: unknown = raw[0];
    if (!isPlainRecord(row) || parseText(row.symbol) === null)
        throw new Error('FMP etf/info: row is malformed');
    return {
        name: parseText(row.name),
        issuer: parseText(row.etfCompany),
        expenseRatioPct: toFiniteNumber(row.expenseRatio),
        aum: toFiniteNumber(row.assetsUnderManagement),
        nav: toFiniteNumber(row.nav),
        navCurrency: parseText(row.navCurrency),
        inceptionDate: isoDateOrNull(row.inceptionDate),
        assetClass: parseText(row.assetClass),
        domicile: parseText(row.domicile),
        holdingsCount: toFiniteNumber(row.holdingsCount),
        description: parseText(row.description),
        updatedAt: isoInstantOrNull(row.updatedAt),
        sectorWeights: Array.isArray(row.sectorsList)
            ? toWeights(row.sectorsList, 'industry', 'exposure')
            : null,
    };
}

/** 비중 응답. 배열이 아니거나 행이 있는데 하나도 읽지 못하면 던진다(빈 비중으로 굳지 않게). */
function normalizeWeights(
    raw: unknown,
    label: string,
    nameKey: string
): FmpWeight[] {
    if (!Array.isArray(raw))
        throw new Error(`FMP ${label}: response is not an array`);
    const weights = toWeights(raw, nameKey, 'weightPercentage');
    const isMalformed = raw.some(
        item =>
            !isPlainRecord(item) ||
            parseText(item[nameKey]) === null ||
            percentOrNull(item.weightPercentage) === null
    );
    if (weights.length === 0 && isMalformed)
        throw new Error(`FMP ${label}: every row is malformed`);
    return weights;
}

/** `etf/sector-weightings` 응답 → 섹터 비중. */
export const normalizeSectorWeights = (raw: unknown): FmpWeight[] =>
    normalizeWeights(raw, 'etf/sector-weightings', 'sector');

/** `etf/country-weightings` 응답 → 국가 비중. */
export const normalizeCountryWeights = (raw: unknown): FmpWeight[] =>
    normalizeWeights(raw, 'etf/country-weightings', 'country');

/** 비중 하나가 실패해도 프로필은 낸다. 실패는 로그를 남기고 `null`이다. */
async function weightsOrNull(
    label: string,
    load: () => Promise<FmpWeight[]>
): Promise<FmpWeight[] | null> {
    try {
        return await load();
    } catch (error) {
        console.error(
            `[etfProfile] ${label} failed:`,
            redactDbErrorForLog(error)
        );
        return null;
    }
}

const hasRows = (weights: readonly FmpWeight[] | null): boolean =>
    weights !== null && weights.length > 0;

async function fetchEtfProfile(symbol: string): Promise<FmpEtfProfile | null> {
    const info = normalizeEtfInfo(
        await fmpGet<unknown>('etf/info', { symbol })
    );
    // ETF가 아니면 비중을 묻지 않는다.
    if (info === null) return null;
    const [sectors, countryWeights] = await Promise.all([
        weightsOrNull('sector weightings', async () =>
            normalizeSectorWeights(
                await fmpGet<unknown>('etf/sector-weightings', { symbol })
            )
        ),
        weightsOrNull('country weightings', async () =>
            normalizeCountryWeights(
                await fmpGet<unknown>('etf/country-weightings', { symbol })
            )
        ),
    ]);
    return {
        ...info,
        // 비중 엔드포인트가 비었거나 실패했으면 `etf/info`에 함께 온 섹터 목록을 쓴다. 그 목록에도 읽을 행이 없으면 엔드포인트의
        // 답(빈 목록은 "없음", `null`은 실패)을 그대로 둔다.
        sectorWeights:
            hasRows(sectors) || !hasRows(info.sectorWeights)
                ? sectors
                : info.sectorWeights,
        countryWeights,
    };
}

function profileTtlSeconds(profile: FmpEtfProfile | null): number {
    if (profile === null) return NOT_ETF_TTL_SECONDS;
    return profile.sectorWeights === null || profile.countryWeights === null
        ? PARTIAL_TTL_SECONDS
        : FMP_FUNDAMENTAL_CACHE_TTL_SECONDS;
}

/**
 * 미국 상장 ETF의 프로필. `null`은 FMP가 ETF로 모르는 심볼이고, `etf/info`가 실패하면 던진다(캐시하지 않는다).
 *
 * 키 `etf:profile:v1:<SYM>`. 온전한 프로필은 24시간, ETF가 아니라는 답은 1시간, 비중이 빠진 프로필은 10분이다. FMP 요청은
 * 캐시가 비었을 때 ETF면 3회, ETF가 아니면 1회다.
 */
export function getFmpEtfProfile(
    symbol: string
): Promise<FmpEtfProfile | null> {
    const upper = sym(symbol);
    return getOrSetCache(`etf:profile:v1:${upper}`, profileTtlSeconds, () =>
        fetchEtfProfile(upper)
    );
}
