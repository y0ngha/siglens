import 'server-only';
import { mapCftcPositions } from '@/entities/market-expectations/lib/mapCftcPositions';
import {
    dvolExpectation,
    fundingExpectation,
} from '@/entities/market-expectations/lib/mapCryptoDerivs';
import { mapFredSeries } from '@/entities/market-expectations/lib/mapFredSeries';
import { mapKalshiEvent } from '@/entities/market-expectations/lib/mapKalshiEvent';
import {
    mapPolymarketEvent,
    polymarketEventSubject,
    polymarketFedCutsSubject,
    polymarketFomcSubject,
} from '@/entities/market-expectations/lib/mapPolymarketEvent';
import { mapZqCurve } from '@/entities/market-expectations/lib/mapZqCurve';
import { selectPrimary } from '@/entities/market-expectations/lib/selectPrimary';
import type {
    ExpectationFamily,
    ExpectationSourceGroup,
    MarketExpectation,
    SourceStatus,
    ZqRaw,
} from '@/entities/market-expectations/model';
import type { CftcPositionRow } from '@/shared/api/cftc/cftc.types';
import { fetchDisaggregated, fetchTff } from '@/shared/api/cftc/cftcClient';
import {
    DVOL_CURRENCIES,
    fetchDvol,
    type DvolCurrency,
    type DvolSeries,
} from '@/shared/api/deribit/dvol';
import {
    describeExternalFailure,
    type ExternalResult,
} from '@/shared/api/externalResult';
import { fetchFredSeries } from '@/shared/api/fred/fredClient';
import type { FredSeries } from '@/shared/api/fred/fredCsv';
import type { KalshiEvent } from '@/shared/api/kalshi/kalshi.types';
import { fetchSeriesEvents } from '@/shared/api/kalshi/kalshiClient';
import { fetchFundingRates } from '@/shared/api/perpFunding/fundingRates';
import type { FundingRates } from '@/shared/api/perpFunding/fundingRates';
import { fetchEventsByTag } from '@/shared/api/polymarket/gammaClient';
import type { PolymarketEvent } from '@/shared/api/polymarket/polymarket.types';
import {
    getFedFundsFuturesCurve,
    type FedFundsFuturesCurve,
} from '@/shared/api/yahoo/yahooFedFundsFutures';
import {
    CFTC_CACHE_TTL_SECONDS,
    CFTC_DISAGGREGATED_CONTRACTS,
    CFTC_LOOKBACK_WEEKS,
    CFTC_TFF_CONTRACTS,
    CRYPTO_DERIVS_ASSETS,
    CRYPTO_DERIVS_ENABLED,
    EVENT_ODDS_MAX_EVENTS_PER_TAG,
    FRED_CACHE_TTL_SECONDS,
    FRED_FETCH_CONCURRENCY,
    FRED_LOOKBACK_DAYS,
    FRED_SERIES,
    type FredSeriesConfig,
    KALSHI_FETCH_CONCURRENCY,
    KALSHI_SERIES,
    POLYMARKET_TAGS,
    type PolymarketTagConfig,
} from '@/shared/config/marketExpectations';
import { MS_PER_DAY } from '@/shared/config/time';
import { redactedErrorMessage } from '@/shared/db/redactDbErrorForLog';
import { withConcurrencyLimit } from '@/shared/lib/withConcurrencyLimit';
import type { ExpectationCache } from './expectationCache';

/** 외부 어댑터 묶음. 테스트가 가짜를 끼운다 — 실물은 `liveAdapters`. */
export interface ExpectationAdapters {
    fedFundsCurve(now: Date): Promise<ExternalResult<FedFundsFuturesCurve>>;
    kalshiEvents(series: string): Promise<ExternalResult<KalshiEvent[]>>;
    polymarketEvents(tag: string): Promise<ExternalResult<PolymarketEvent[]>>;
    fredSeries(id: string, from: string): Promise<ExternalResult<FredSeries>>;
    cftcTff(
        codes: readonly string[],
        since: string
    ): Promise<ExternalResult<CftcPositionRow[]>>;
    cftcDisaggregated(
        codes: readonly string[],
        since: string
    ): Promise<ExternalResult<CftcPositionRow[]>>;
    dvol(
        currency: DvolCurrency,
        nowMs: number
    ): Promise<ExternalResult<DvolSeries>>;
    funding(assets: readonly string[]): Promise<ExternalResult<FundingRates>>;
}

export const liveAdapters: ExpectationAdapters = {
    fedFundsCurve: now => getFedFundsFuturesCurve(undefined, now),
    kalshiEvents: fetchSeriesEvents,
    polymarketEvents: fetchEventsByTag,
    fredSeries: fetchFredSeries,
    cftcTff: fetchTff,
    cftcDisaggregated: fetchDisaggregated,
    dvol: fetchDvol,
    funding: fetchFundingRates,
};

export interface LoadedExpectations {
    readonly items: readonly MarketExpectation[];
    readonly statuses: readonly SourceStatus[];
    /** 이번에 새로 받은 ZQ 원본(실패하면 `null`). 호출부가 마지막 정상본으로 저장한다. */
    readonly freshZqRaw: ZqRaw | null;
}

interface GroupLoad {
    readonly items: readonly MarketExpectation[];
    readonly status: SourceStatus;
    readonly zqRaw?: ZqRaw;
}

/** 어떤 항목이든 `rawSum`이 1에서 이만큼 벗어나면 호가가 넓다는 신호라 로그로 남긴다. */
const RAW_SUM_WARN_DEVIATION = 0.15;
const MAX_DETAIL_PARTS = 5;
const ISO_DATE_LENGTH = 10;
const DAYS_PER_WEEK = 7;

const ok = (group: ExpectationSourceGroup): SourceStatus => ({
    group,
    ok: true,
    detail: null,
});

const failed = (
    group: ExpectationSourceGroup,
    parts: readonly string[]
): SourceStatus => ({
    group,
    ok: false,
    detail: parts.slice(0, MAX_DETAIL_PARTS).join(', '),
});

const dateDaysAgo = (now: Date, days: number): string =>
    new Date(now.getTime() - days * MS_PER_DAY)
        .toISOString()
        .slice(0, ISO_DATE_LENGTH);

async function loadZq(
    adapters: ExpectationAdapters,
    cache: ExpectationCache,
    now: Date
): Promise<GroupLoad> {
    const result = await adapters.fedFundsCurve(now);
    if (result.ok) {
        const raw: ZqRaw = {
            asOf: now.toISOString(),
            contracts: result.data.contracts,
            missing: result.data.missing,
        };
        return {
            items: mapZqCurve(raw),
            status: ok('zq'),
            zqRaw: raw,
        };
    }
    // 마지막 정상 원본(26시간 이내)을 원래 `asOf`로 이어 쓴다. 건강 상태는 실패로 센다.
    const lastGood = await cache.readZqRaw(now);
    return {
        items: lastGood === null ? [] : mapZqCurve(lastGood),
        status: failed('zq', [result.reason]),
    };
}

async function loadKalshi(
    adapters: ExpectationAdapters,
    now: Date
): Promise<GroupLoad> {
    const asOf = now.toISOString();
    const settled = await withConcurrencyLimit(
        KALSHI_SERIES,
        KALSHI_FETCH_CONCURRENCY,
        series => adapters.kalshiEvents(series.ticker)
    );
    const perSeries = KALSHI_SERIES.map(
        (series, index): { items: MarketExpectation[]; failures: string[] } => {
            const result = settled[index];
            if (result?.status !== 'fulfilled') {
                return { items: [], failures: [`${series.ticker}:throw`] };
            }
            if (!result.value.ok) {
                // 열린 이벤트가 없는 시리즈는 정상이다(주간·월간 시리즈).
                return {
                    items: [],
                    failures:
                        result.value.reason === 'empty'
                            ? []
                            : [`${series.ticker}:${result.value.reason}`],
                };
            }
            return {
                items: result.value.data.flatMap(
                    (event): MarketExpectation[] => {
                        const mapping = mapKalshiEvent(event, series, asOf);
                        if (mapping === null) return [];
                        if (
                            mapping.rawSum !== null &&
                            // Stryker disable next-line EqualityOperator: 결과가 같음 — rawSum은 소수 호가의 합이라 부동소수점상 편차가 정확히 0.15가 되는 입력이 없어 `>`와 `>=`가 갈리지 않는다
                            Math.abs(mapping.rawSum - 1) >
                                RAW_SUM_WARN_DEVIATION
                        ) {
                            console.warn(
                                `[market-expectations] kalshi ${event.ticker} raw prob sum ${mapping.rawSum.toFixed(3)}`
                            );
                        }
                        return [mapping.expectation];
                    }
                ),
                failures: [],
            };
        }
    );
    const items = perSeries.flatMap(entry => entry.items);
    const failures = perSeries.flatMap(entry => entry.failures);
    return {
        items,
        status:
            failures.length === 0 ? ok('kalshi') : failed('kalshi', failures),
    };
}

/**
 * 태그가 맡는 가족에 따라 이벤트의 `subject`를 정한다. 금리 태그는 회의별 결정(`fomc:`)과 연간 인하 횟수(`fed-cuts:`)만
 * 받고, 사건 태그는 분포로 읽을 수 있는 이벤트(`event:`)만 받는다. 읽을 수 없으면 `null`이라 그 이벤트는 건너뛴다.
 */
function polymarketSubject(
    tag: PolymarketTagConfig,
    event: PolymarketEvent
): string | null {
    if (tag.family === 'event_odds') return polymarketEventSubject(event);
    return polymarketFomcSubject(event) ?? polymarketFedCutsSubject(event);
}

async function loadPolymarket(
    adapters: ExpectationAdapters,
    now: Date
): Promise<GroupLoad> {
    const asOf = now.toISOString();
    const results = await Promise.all(
        POLYMARKET_TAGS.map(async tag => ({
            tag,
            result: await adapters.polymarketEvents(tag.tag),
        }))
    );
    const items = results.flatMap(({ tag, result }): MarketExpectation[] =>
        result.ok
            ? result.data
                  .flatMap((event): MarketExpectation[] => {
                      const subject = polymarketSubject(tag, event);
                      if (subject === null) return [];
                      const mapping = mapPolymarketEvent(
                          event,
                          { family: tag.family, market: tag.market, subject },
                          asOf
                      );
                      return mapping === null ? [] : [mapping.expectation];
                  })
                  // 사건은 받은 순서(24시간 거래액 순)대로 상위만 남긴다.
                  .slice(
                      0,
                      tag.family === 'event_odds'
                          ? EVENT_ODDS_MAX_EVENTS_PER_TAG
                          : undefined
                  )
            : []
    );
    const failures = results.flatMap(({ tag, result }): string[] =>
        result.ok ? [] : [`${tag.tag}:${result.reason}`]
    );
    return {
        items,
        status:
            failures.length === 0
                ? ok('polymarket')
                : failed('polymarket', failures),
    };
}

/** FRED 시리즈 하나의 사본 이름. 시리즈마다 따로 둬 일부만 받아진 tick에도 받은 값이 남는다. */
const fredSourceName = (id: string): string => `fred:${id}`;

interface FredFetch {
    readonly items: readonly MarketExpectation[];
    /** 받지 못했을 때 그 시리즈와 `EFFR:http:429`처럼 로그에 남길 사유. 받았으면 `null`. */
    readonly failure: { readonly id: string; readonly reason: string } | null;
}

/** 시리즈 하나를 받아 매핑하고, 받았으면 그 자리에서 사본으로 둔다. */
async function fetchFredItem(
    adapters: ExpectationAdapters,
    cache: ExpectationCache,
    config: FredSeriesConfig,
    from: string
): Promise<FredFetch> {
    const result = await adapters.fredSeries(config.id, from);
    if (!result.ok) {
        return {
            items: [],
            failure: { id: config.id, reason: describeExternalFailure(result) },
        };
    }
    const items = [mapFredSeries(result.data, config)];
    await cache.writeSource(
        fredSourceName(config.id),
        items,
        FRED_CACHE_TTL_SECONDS
    );
    return { items, failure: null };
}

/**
 * FRED 시리즈를 사본이 없는 것만 `FRED_FETCH_CONCURRENCY`개씩 받는다. 받은 시리즈는 바로 사본으로 둔다 — 7개를 한
 * 묶음으로만 저장하면 하나만 떨어져도 매시간 7개를 다시 부르고, 그 반복이 요청 제한을 더 부른다. 상태는 시리즈가 하나라도
 * 없으면 실패고, 빠진 시리즈를 `failedParts`로 실어 건강·알림이 시리즈마다 센다. 빠진 시리즈의 직전 값은 호출부
 * (`market-pulse` 수집 단계)가 이어 붙인다.
 */
async function loadFred(
    adapters: ExpectationAdapters,
    cache: ExpectationCache,
    now: Date
): Promise<GroupLoad> {
    const cached = await Promise.all(
        FRED_SERIES.map(config => cache.readSource(fredSourceName(config.id)))
    );
    const missing = FRED_SERIES.filter((_, index) => cached[index] === null);
    const from = dateDaysAgo(now, FRED_LOOKBACK_DAYS);
    const settled = await withConcurrencyLimit(
        missing,
        FRED_FETCH_CONCURRENCY,
        config => fetchFredItem(adapters, cache, config, from)
    );
    const fetched = settled.map((outcome, index): FredFetch =>
        outcome.status === 'fulfilled'
            ? outcome.value
            : {
                  items: [],
                  failure: {
                      id: missing[index]?.id ?? '?',
                      reason: `throw:${redactedErrorMessage(outcome.reason)}`,
                  },
              }
    );
    const fetchedById = new Map(
        missing.map((config, index) => [config.id, fetched[index]?.items ?? []])
    );
    const failures = fetched.flatMap(({ failure }) =>
        failure === null ? [] : [failure]
    );
    return {
        // 설정 순서를 지킨다(사본·새로 받은 값이 섞여도 결과 순서가 tick마다 같다).
        items: FRED_SERIES.flatMap(
            (config, index) => cached[index] ?? fetchedById.get(config.id) ?? []
        ),
        status:
            failures.length === 0
                ? ok('fred')
                : {
                      ...failed(
                          'fred',
                          failures.map(({ id, reason }) => `${id}:${reason}`)
                      ),
                      failedParts: failures.map(({ id }) => id),
                  },
    };
}

async function loadCftc(
    adapters: ExpectationAdapters,
    now: Date
): Promise<GroupLoad> {
    const since = dateDaysAgo(now, (CFTC_LOOKBACK_WEEKS + 1) * DAYS_PER_WEEK);
    const [tff, disaggregated] = await Promise.all([
        adapters.cftcTff(
            CFTC_TFF_CONTRACTS.map(contract => contract.code),
            since
        ),
        adapters.cftcDisaggregated(
            CFTC_DISAGGREGATED_CONTRACTS.map(contract => contract.code),
            since
        ),
    ]);
    const datasets = [
        { name: 'tff', result: tff, contracts: CFTC_TFF_CONTRACTS },
        {
            name: 'disaggregated',
            result: disaggregated,
            contracts: CFTC_DISAGGREGATED_CONTRACTS,
        },
    ];
    const items = datasets.flatMap(({ result, contracts }) =>
        result.ok
            ? contracts.flatMap((contract): MarketExpectation[] => {
                  const item = mapCftcPositions(result.data, contract);
                  return item === null ? [] : [item];
              })
            : []
    );
    const failures = datasets.flatMap(({ name, result }): string[] =>
        result.ok ? [] : [`${name}:${result.reason}`]
    );
    return {
        items,
        status: failures.length === 0 ? ok('cftc') : failed('cftc', failures),
    };
}

async function loadDeribit(
    adapters: ExpectationAdapters,
    now: Date
): Promise<GroupLoad> {
    const results = await Promise.all(
        DVOL_CURRENCIES.map(async currency => ({
            currency,
            result: await adapters.dvol(currency, now.getTime()),
        }))
    );
    const items = results.flatMap(({ result }): MarketExpectation[] =>
        result.ok ? [dvolExpectation(result.data)] : []
    );
    const failures = results.flatMap(({ currency, result }): string[] =>
        result.ok ? [] : [`${currency}:${result.reason}`]
    );
    return {
        items,
        status:
            failures.length === 0 ? ok('deribit') : failed('deribit', failures),
    };
}

async function loadFunding(adapters: ExpectationAdapters): Promise<GroupLoad> {
    const result = await adapters.funding(CRYPTO_DERIVS_ASSETS);
    if (!result.ok) {
        return { items: [], status: failed('funding', [result.reason]) };
    }
    return {
        items: result.data.rates.map(fundingExpectation),
        status: ok('funding'),
    };
}

/** 느리게 바뀌는 출처는 매핑 결과 사본이 살아 있으면 요청 없이 그대로 쓴다. 성공한 결과만 사본으로 둔다. */
async function withSourceCache(
    cache: ExpectationCache,
    group: ExpectationSourceGroup,
    ttlSeconds: number,
    load: () => Promise<GroupLoad>
): Promise<GroupLoad> {
    const hit = await cache.readSource(group);
    if (hit !== null) return { items: hit, status: ok(group) };
    const fresh = await load();
    if (fresh.status.ok && fresh.items.length > 0) {
        await cache.writeSource(group, fresh.items, ttlSeconds);
    }
    return fresh;
}

/** 한 수집 단위의 어떤 예외도 그 단위의 실패로 가둔다 — 어댑터는 던지지 않지만 매핑이 예상 밖 값에 던질 수 있다. */
async function isolated(
    group: ExpectationSourceGroup,
    load: () => Promise<GroupLoad>
): Promise<GroupLoad> {
    try {
        return await load();
    } catch (error) {
        return {
            items: [],
            status: failed(group, [`throw:${redactedErrorMessage(error)}`]),
        };
    }
}

/**
 * `signal`이 먼저 중단되면 그 단위만 `timeout` 실패로 가둔다(항목 없음). 이미 끝난 단위는 그대로 둬 부분 결과가 남고,
 * 호출부가 실패 단위의 직전 항목을 이어 붙인다. 느린 요청 자체는 취소하지 못하고 결과만 버린다.
 */
function withAbort(
    group: ExpectationSourceGroup,
    signal: AbortSignal | undefined,
    load: () => Promise<GroupLoad>
): Promise<GroupLoad> {
    if (signal === undefined) return load();
    const timedOut: GroupLoad = {
        items: [],
        status: failed(group, ['timeout']),
    };
    if (signal.aborted) return Promise.resolve(timedOut);
    return new Promise<GroupLoad>((resolve, reject) => {
        const onAbort = () => resolve(timedOut);
        signal.addEventListener('abort', onAbort, { once: true });
        load().then(
            value => {
                signal.removeEventListener('abort', onAbort);
                resolve(value);
            },
            error => {
                signal.removeEventListener('abort', onAbort);
                reject(error);
            }
        );
    });
}

/**
 * 모든 출처를 한 번 모은다. 수집 단위마다 격리돼 하나가 실패해도 나머지는 그대로다. 같은 대상·종류에서는 거래액이 큰
 * 쪽이 `primary`다(`selectPrimary`). FRED(시리즈별 20시간)·CFTC(6시간)는 사본이 있으면 요청하지 않는다.
 */
export async function loadExpectations(
    adapters: ExpectationAdapters,
    cache: ExpectationCache,
    now: Date,
    signal?: AbortSignal
): Promise<LoadedExpectations> {
    const guarded = (
        group: ExpectationSourceGroup,
        load: () => Promise<GroupLoad>
    ): Promise<GroupLoad> =>
        isolated(group, () => withAbort(group, signal, load));
    /**
     * 코인 파생은 `CRYPTO_DERIVS_ENABLED`가 꺼져 있으면 거래소를 부르지 않고 상태도 만들지 않는다(약관상 게시 불가).
     * 상태가 없으면 알림·건강 점검도 이 출처를 실패로 세지 않는다.
     */
    const cryptoLoads = CRYPTO_DERIVS_ENABLED
        ? [
              guarded('deribit', () => loadDeribit(adapters, now)),
              guarded('funding', () => loadFunding(adapters)),
          ]
        : [];
    const loads = await Promise.all([
        guarded('zq', () => loadZq(adapters, cache, now)),
        guarded('kalshi', () => loadKalshi(adapters, now)),
        guarded('polymarket', () => loadPolymarket(adapters, now)),
        guarded('fred', () => loadFred(adapters, cache, now)),
        guarded('cftc', () =>
            withSourceCache(cache, 'cftc', CFTC_CACHE_TTL_SECONDS, () =>
                loadCftc(adapters, now)
            )
        ),
        ...cryptoLoads,
    ]);
    return {
        items: selectPrimary(loads.flatMap(load => [...load.items])),
        statuses: loads.map(load => load.status),
        freshZqRaw: loads.find(load => load.zqRaw !== undefined)?.zqRaw ?? null,
    };
}

/** 가족별로 묶는다(Redis 최신값은 가족마다 한 키다). 항목이 없는 가족은 키가 없다. */
export function groupByFamily(
    items: readonly MarketExpectation[]
): Map<ExpectationFamily, MarketExpectation[]> {
    return items.reduce((map, item) => {
        map.set(item.family, [...(map.get(item.family) ?? []), item]);
        return map;
    }, new Map<ExpectationFamily, MarketExpectation[]>());
}
