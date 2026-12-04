import 'server-only';
import {
    AGENT_X_POSTS_MAX,
    AGENT_X_POSTS_PAGE_SIZE,
} from '@/entities/x-posts/lib/xPostsConstants';
import { fetchStockXAccounts } from '@/shared/api/wikidata/stockXAccounts';
import {
    fetchXTimelinePage,
    fetchXUsersByUsernames,
    xBearerToken,
    XApiError,
} from '@/shared/api/x/xClient';
import { getOrSetCache } from '@/shared/cache/getOrSetCache';
import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';
import {
    SECONDS_PER_DAY,
    SECONDS_PER_HOUR,
    SECONDS_PER_MINUTE,
} from '@/shared/config/time';
import { readErrorCode } from '@/shared/lib/readErrorCode';
import { CURATED_X_ACCOUNTS } from '../lib/curatedXAccounts';
import { mergeXPosts } from '../lib/mergeXPosts';
import {
    pickSearchedXAccount,
    X_SEARCH_CANDIDATES_MAX,
} from '../lib/pickSearchedXAccount';
import {
    isFullyCurated,
    pickXAccounts,
    xAccountCandidates,
} from '../lib/pickXAccounts';
import { toXPostItems, xPostsWindowStart } from '../lib/toXPostItems';
import { xAccountSymbol } from '../lib/xAccountSymbol';
import type {
    PlanXCompanySearch,
    ResolvedXAccount,
    XAccountTimeline,
    XCompanyLead,
    XPostItem,
    XPostsAccount,
} from '../model';
import { refundXReads, reserveXReads } from './xDailyBudget';
import {
    clearXSearchDeferrals,
    countXSearchDeferral,
    X_SEARCH_DEFERRALS_MAX,
} from './xSearchDeferrals';

/**
 * 시간 예산(SERVER.md#CC-7): 위키데이터 3초 + 회사 계정 검색 2초(`PlanXCompanySearch`가 준비와 검색을 합쳐 지키는
 * 상한 — 계정 표와 위키데이터에 회사 계정이 없을 때만 든다) + X 사용자 조회 4초 + 타임라인 5초(계정들은 동시에 읽는다)
 * = 최악 14초. 검색 후보의 X 조회와 CEO 후보의 X 조회는 동시에 돌아 4초를 한 번만 쓴다.
 * core의 `TOOL_TIMEOUT_MS.external`(15초) 안이다. Redis 왕복은 그 여유(1초)에 든다. 같은 키를 먼저 읽기 시작한 요청을
 * 기다리는 경우(`getOrSetCache`의 in-flight 공유)도 그 요청이 같은 타임아웃에 묶여 있으므로 더 늦어지지 않는다.
 * 시장 프로필은 조회하지 않는다(캐시 미스 때 DB·FMP를 타 예산 밖으로 샌다): 위키데이터 질의가 미국 거래소 상장만 보고
 * 큐레이션 표에는 회사만 있어, 크립토·ETF 같은 심볼은 후보가 없어 `no_known_account`로 끝난다. 한국 종목은 심볼 모양으로
 * 가려 위키데이터를 묻지 않고 큐레이션 표만 본다.
 */

/**
 * 종목의 계정 묶음. 키는 `xAccountSymbol`을 거친 심볼이라 같은 회사의 주식 종류가 한 항목을 나눠 쓴다. 접두사의
 * 버전은 저장하는 값의 모양이나 키의 뜻이 바뀔 때, 그리고 큐레이션 표를 고쳐 이미 저장된 묶음(최대 7일)을 바로 버려야
 * 할 때 올린다.
 */
const X_ACCOUNTS_CACHE_KEY_PREFIX = 'x:accounts:v2';
/** 계정 하나의 읽은 타임라인(`XAccountTimeline`). 사용자 ID로 키를 잡아 여러 종목이 같은 계정을 나눠 쓴다. */
const X_TIMELINE_CACHE_KEY_PREFIX = 'x:timeline:v1';
/** 계정이 바뀌는 일은 드물다. 팔로워 수도 이 주기로만 갱신된다. */
const X_ACCOUNTS_CACHE_TTL_SECONDS = 7 * SECONDS_PER_DAY;
/** 계정을 못 찾은 결과는 하루 뒤 다시 찾는다(위키데이터에 새로 실릴 수 있다). */
const X_ACCOUNTS_NONE_TTL_SECONDS = SECONDS_PER_DAY;
/**
 * 위키데이터가 실패해 큐레이션 표만으로 채운 결과(`partial`)는 짧게 둔다. 그동안 위키데이터로 찾아야 할 역할(보통 CEO)이
 * 빠진 채 답한다 — 출력에는 "찾지 못함"을 나타낼 칸이 없으므로 그 구간을 줄이는 것이 할 수 있는 전부다.
 */
const X_ACCOUNTS_PARTIAL_TTL_SECONDS = 10 * SECONDS_PER_MINUTE;
/**
 * 회사 계정 검색의 결론(`CachedCompanySearch`). 계정 묶음과 따로 둔다 — 묶음은 위키데이터 쪽 사정(CEO 교체, 새로 실린
 * 계정)에 맞춰 더 자주 다시 만들지만, 그때마다 검색을 다시 하면 안 된다.
 */
const X_COMPANY_SEARCH_CACHE_KEY_PREFIX = 'x:company-search:v1';
/**
 * 결론이 난 검색(계정을 받아들였거나, 받아들일 계정이 없음을 확인했다)은 한 달 둔다 — 한 회사에 드는 비용이 한 달에
 * 검색 한 번과 X 사용자 조회 한 번을 넘지 않는다. 저장하는 것은 X에서 확인한 계정(또는 "없음")이지 검색 결과가 아니다.
 */
const X_COMPANY_SEARCH_SETTLED_TTL_SECONDS = 30 * SECONDS_PER_DAY;
/**
 * 결론을 미룬 검색(회사 홈페이지를 읽지 못했다)과 검색 대상이 아니라는 판단은 하루 뒤 다시 본다. 미루는 것은 종목당
 * `X_SEARCH_DEFERRALS_MAX`번까지다(`searchStateAfter`).
 */
const X_COMPANY_SEARCH_RETRY_TTL_SECONDS = SECONDS_PER_DAY;
/** 같은 계정을 한 시간에 한 번만 읽는다 — 같은 질문이 반복돼도 과금은 한 번이다. 답은 최대 한 시간 늦다. */
const X_TIMELINE_CACHE_TTL_SECONDS = SECONDS_PER_HOUR;

/**
 * 회사 계정 검색이 이 묶음에 남긴 상태.
 * - `none`: 검색하지 않았다(회사 계정 후보가 이미 있거나 검색기가 없다).
 * - `settled`: 결론이 났다(계정을 받아들였거나, 받아들일 계정이 없다).
 * - `deferred`: 회사 홈페이지를 읽지 못해 결론을 미뤘다.
 * - `not_searchable`: 검색 대상이 아니다(사업을 하는 회사가 아니거나 견줄 도메인·이름이 없다).
 * - `unavailable`: 지금은 검색하지 못했다(예산, 검색 실패, 시간 초과). 계정이 없다는 뜻이 아니다.
 */
type XCompanySearchState =
    | 'none'
    | 'settled'
    | 'deferred'
    | 'not_searchable'
    | 'unavailable';

/** 캐시에 저장하는 계정 묶음. `partial`은 위키데이터 조회가 실패해 큐레이션 표만으로 채웠다는 뜻이다. */
interface CachedXAccounts {
    accounts: ResolvedXAccount[];
    partial: boolean;
    search: XCompanySearchState;
}

/**
 * 검색 한 번의 결론 상태. 계정을 받아들였거나 홈페이지를 읽었으면 결론이고, 홈페이지를 읽지 못한 채 받아들일 계정이
 * 없었으면 미룬다 — 다만 같은 종목이 {@link X_SEARCH_DEFERRALS_MAX}번째 미루는 차례면 "받아들일 계정이 없다"로 결론을
 * 낸다(홈페이지를 끝내 읽을 수 없는 종목이 매일 검색 단위와 X 조회를 쓰지 않게).
 */
async function searchStateAfter(
    symbol: string,
    account: ResolvedXAccount | null,
    siteRead: boolean
): Promise<'settled' | 'deferred'> {
    if (account === null && !siteRead) {
        const deferrals = await countXSearchDeferral(symbol);
        if (deferrals < X_SEARCH_DEFERRALS_MAX) return 'deferred';
    }
    await clearXSearchDeferrals(symbol);
    return 'settled';
}

/** 캐시에 저장하는 회사 계정 검색의 결론. `unavailable`은 저장하지 않는다(던진다). */
interface CachedCompanySearch {
    state: 'settled' | 'deferred' | 'not_searchable';
    account: ResolvedXAccount | null;
}

/**
 * 계정 묶음을 얼마나 둘지: 묶음에 든 사정 가운데 가장 빨리 다시 봐야 하는 것에 맞춘다. 검색으로 찾은 회사 계정이
 * 있어도 묶음을 한 달 두지 않는다 — 한 달 두는 것은 검색의 결론(따로 캐시)이고, 묶음은 위키데이터의 CEO를 7일마다
 * 다시 본다.
 */
function accountsTtlSeconds(value: CachedXAccounts): number {
    if (value.partial || value.search === 'unavailable')
        return X_ACCOUNTS_PARTIAL_TTL_SECONDS;
    if (value.accounts.length === 0 || value.search === 'deferred')
        return X_ACCOUNTS_NONE_TTL_SECONDS;
    return X_ACCOUNTS_CACHE_TTL_SECONDS;
}

type XPostsResult =
    | {
          status: 'ok';
          /** 실린 타임라인 중 가장 먼저 읽은 것의 시각 — 캐시된 글이 얼마나 묵었는지 그대로 드러낸다. */
          asOf: string;
          accounts: XPostsAccount[];
          posts: XPostItem[];
      }
    | { status: 'no_known_account' }
    | { status: 'provider_failed' }
    | { status: 'quota' };

/** 하루 예산이 다 찼다. */
class XBudgetExhaustedError extends Error {
    constructor() {
        super('x daily read budget exhausted');
        this.name = 'XBudgetExhaustedError';
    }
}

/** 예산 저장소(Redis)를 쓸 수 없다 — 세지 못하므로 X를 부르지 않는다. */
class XBudgetUnavailableError extends Error {
    constructor() {
        super('x budget store unavailable');
        this.name = 'XBudgetUnavailableError';
    }
}

/** 회사 계정을 지금은 검색하지 못했다(판단 실패, 예산 거절, 검색 실패, 시간 초과) — X에는 아무 요청도 보내지 않았다. */
class XCompanySearchUnavailableError extends Error {
    constructor() {
        super('x company search unavailable');
        this.name = 'XCompanySearchUnavailableError';
    }
}

/** 오류 객체·메시지는 남기지 않는다(메시지에 URL이 들어갈 수 있다). 이름·상태·짧은 코드만. */
function logDegrade(step: string, error: unknown): void {
    console.error('[xPosts]', `${step} failed`, {
        errorName: error instanceof Error ? error.name : 'unknown',
        status: error instanceof XApiError ? error.status : undefined,
        code: readErrorCode(error),
    });
}

/**
 * X 요청 하나를 하루 예산 아래에서 실행한다. 요청이 읽을 수 있는 최대 수(`worstCase`)를 먼저 예약하고, X가 돌려준
 * 항목 수(`billed`, 최소 1 — 빈 응답도 한 건으로 센다)와의 차이를 돌려준다.
 *
 * `billed`가 `null`이면 X에 요청을 보내지 않은 것이다 — 예약 전부를 돌려준다.
 *
 * 실패는 `XApiError.billing`으로 정한다: `none`(보내지 않았거나 HTTP 오류)은 전부 돌려주고, `unknown`(타임아웃·
 * 연결 실패·쓸 수 없는 200 본문)과 그 밖의 예외는 돌려주지 않는다 — X가 처리했는지 모를 때는 덜 쓰는 쪽으로 틀린다.
 * `XCompanySearchUnavailableError`는 X 요청 앞 단계(검색)에서 멈춘 것이라 전부 돌려준다.
 */
async function withReservedReads<T>(
    worstCase: number,
    guest: boolean,
    run: () => Promise<{ value: T; billed: number | null }>
): Promise<T> {
    const options = { guest, now: new Date() };
    const reservation = await reserveXReads(worstCase, options);
    if (reservation === 'exhausted') throw new XBudgetExhaustedError();
    if (reservation === 'unavailable') throw new XBudgetUnavailableError();
    try {
        const { value, billed } = await run();
        await refundXReads(
            billed === null ? worstCase : worstCase - Math.max(1, billed),
            options
        );
        return value;
    } catch (error) {
        if (
            (error instanceof XApiError && error.billing === 'none') ||
            error instanceof XCompanySearchUnavailableError
        )
            await refundXReads(worstCase, options);
        throw error;
    }
}

/**
 * 검색이 준 실마리에서 X에 물어볼 핸들: 회사 홈페이지가 건 핸들이 먼저(검색에 나오지 않았어도 확인한다), 그다음 검색
 * 결과의 핸들. 이미 다른 역할의 후보인 핸들(`known`)을 빼고, 대소문자 무시하고 한 번씩, 상한까지.
 */
function searchCandidates(
    lead: XCompanyLead,
    known: readonly string[]
): string[] {
    const taken = new Set(known.map(handle => handle.toLowerCase()));
    return [...lead.siteLinkedHandles, ...lead.handles]
        .filter(handle => {
            const key = handle.toLowerCase();
            if (taken.has(key)) return false;
            taken.add(key);
            return true;
        })
        .slice(0, X_SEARCH_CANDIDATES_MAX);
}

/**
 * 종목의 회사 계정을 웹 검색으로 찾아 X에서 확인한 결론. 순서가 계약이다:
 *
 * 1. 검색할 수 있는 종목인지 먼저 본다(`plan` — 예산을 쓰지 않는다). 검색 대상이 아니면 X 예산을 예약하지 않고
 *    끝난다 — 하루 예산이 찬 날에도 ETF·크립토 같은 심볼은 "계정 없음"으로 답한다.
 * 2. X 조회 예산을 예약한다. 찼으면 검색하지 않는다(호출마다 검색 단위만 쓰는 일이 없다).
 * 3. 검색하고, 후보를 X에 물어 `pickSearchedXAccount`가 그 회사의 계정임이 확인된 것만 받는다.
 *
 * 지금은 판단·검색하지 못한 경우는 `XCompanySearchUnavailableError`를 던져 캐시에 남기지 않는다 — "계정 없음"으로
 * 굳지 않는다. `known`은 이미 다른 역할(CEO)의 후보인 핸들이다.
 */
function loadCompanySearch(
    symbol: string,
    guest: boolean,
    plan: PlanXCompanySearch,
    known: readonly string[]
): Promise<CachedCompanySearch> {
    return getOrSetCache<CachedCompanySearch>(
        `${X_COMPANY_SEARCH_CACHE_KEY_PREFIX}:${symbol}`,
        value =>
            value.state === 'settled'
                ? X_COMPANY_SEARCH_SETTLED_TTL_SECONDS
                : X_COMPANY_SEARCH_RETRY_TTL_SECONDS,
        async () => {
            const planned = await plan(symbol).catch((error: unknown) => {
                logDegrade('company search plan', error);
                return { status: 'unavailable' as const };
            });
            if (planned.status === 'not_searchable')
                return { state: 'not_searchable', account: null };
            if (planned.status === 'unavailable')
                throw new XCompanySearchUnavailableError();
            return withReservedReads(
                X_SEARCH_CANDIDATES_MAX,
                guest,
                async () => {
                    const lead = await planned
                        .search()
                        .catch((error: unknown) => {
                            logDegrade('company search', error);
                            return null;
                        });
                    if (lead === null)
                        throw new XCompanySearchUnavailableError();
                    const handles = searchCandidates(lead, known);
                    // 물어볼 후보가 없다. 홈페이지를 읽었으면 결론이고, 못 읽었으면 거기 걸린 계정을 놓쳤을 수 있다.
                    if (handles.length === 0)
                        return {
                            value: {
                                state: await searchStateAfter(
                                    symbol,
                                    null,
                                    lead.siteRead
                                ),
                                account: null,
                            },
                            billed: null,
                        };
                    const found = await fetchXUsersByUsernames(handles);
                    const account = pickSearchedXAccount(
                        { ...lead, handles },
                        found.users,
                        known
                    );
                    return {
                        value: {
                            // 홈페이지를 읽지 못한 채 후보를 물리쳤으면 결론을 미룬다(세 번까지).
                            state: await searchStateAfter(
                                symbol,
                                account,
                                lead.siteRead
                            ),
                            account,
                        },
                        billed: found.billedItems,
                    };
                }
            );
        }
    );
}

/**
 * 종목의 회사·CEO 계정. 큐레이션 표 → 위키데이터 순으로 후보를 모아 X에서 확인한다(존재 여부·팔로워 수).
 * 위키데이터가 실패해도 큐레이션 표에 이 종목이 있으면 그것만으로 진행하고(`partial`), 없으면 던진다 —
 * "계정이 없다"와 "찾지 못했다"를 섞지 않는다. 한국 종목은 위키데이터를 묻지 않는다: 질의가 미국 거래소만 보고,
 * 한국 상장 항목은 계정이 비었거나 그룹·지역·제품 계정이 섞여 있어(실측 2026-12-03: 삼성전자 19개, 현대차 41개)
 * 팔로워 수로는 대표 계정이 골라지지 않는다. `symbol`은 `xAccountSymbol`을 거친 값이다.
 *
 * 표와 위키데이터에 회사 계정 후보가 하나도 없으면 회사 계정을 웹 검색으로 찾는다(`loadCompanySearch`). 그 조회와
 * 위키데이터 후보(CEO)의 X 조회는 동시에 돈다. 위키데이터가 실패한 묶음에서는 검색하지 않는다 — 10분 뒤
 * 위키데이터부터 다시 묻는다.
 */
function loadXAccounts(
    symbol: string,
    guest: boolean,
    planCompanySearch: PlanXCompanySearch | undefined
): Promise<CachedXAccounts> {
    return getOrSetCache<CachedXAccounts>(
        `${X_ACCOUNTS_CACHE_KEY_PREFIX}:${symbol}`,
        accountsTtlSeconds,
        async () => {
            const curated = CURATED_X_ACCOUNTS[symbol] !== undefined;
            const asksWikidata =
                !isFullyCurated(symbol) && !isKrEquitySymbol(symbol);
            const wikidata = asksWikidata
                ? await fetchStockXAccounts(symbol).catch((error: unknown) => {
                      if (!curated) throw error;
                      logDegrade('wikidata lookup', error);
                      return null;
                  })
                : null;
            const partial = asksWikidata && wikidata === null;
            const candidates = xAccountCandidates(symbol, wikidata);
            const known = candidates.map(candidate => candidate.handle);
            const searches =
                planCompanySearch !== undefined &&
                !partial &&
                !candidates.some(candidate => candidate.role === 'company');
            const [search, picked] = await Promise.all([
                searches
                    ? loadCompanySearch(
                          symbol,
                          guest,
                          planCompanySearch,
                          known
                      ).catch((error: unknown) => {
                          if (error instanceof XCompanySearchUnavailableError)
                              return 'unavailable' as const;
                          throw error;
                      })
                    : null,
                candidates.length === 0
                    ? []
                    : withReservedReads(candidates.length, guest, async () => {
                          const found = await fetchXUsersByUsernames(known);
                          return {
                              value: pickXAccounts(candidates, found.users),
                              billed: found.billedItems,
                          };
                      }),
            ]);
            const company =
                search === null || search === 'unavailable'
                    ? null
                    : search.account;
            return {
                accounts: [...(company === null ? [] : [company]), ...picked],
                partial,
                search: searchStateOf(search),
            };
        }
    );
}

function searchStateOf(
    search: CachedCompanySearch | 'unavailable' | null
): XCompanySearchState {
    if (search === null) return 'none';
    return search === 'unavailable' ? 'unavailable' : search.state;
}

/** 계정 하나의 최신 한 페이지(원글 그대로). 실패와 예산 초과는 던져서 캐시에 남지 않는다. */
function loadXTimeline(
    account: ResolvedXAccount,
    guest: boolean
): Promise<XAccountTimeline> {
    return getOrSetCache<XAccountTimeline>(
        `${X_TIMELINE_CACHE_KEY_PREFIX}:${account.userId}`,
        X_TIMELINE_CACHE_TTL_SECONDS,
        () =>
            withReservedReads(AGENT_X_POSTS_PAGE_SIZE, guest, async () => {
                const now = new Date();
                const page = await fetchXTimelinePage(account.userId, {
                    startTime: xPostsWindowStart(now),
                    pageSize: AGENT_X_POSTS_PAGE_SIZE,
                });
                return {
                    value: {
                        fetchedAt: now.toISOString(),
                        posts: page.posts,
                        moreInWindow: page.hasMore,
                    },
                    billed: page.billedItems,
                };
            })
    );
}

/** 한 턴에 같은 사유를 계정마다 찍지 않도록, 예산 사유는 표식 로그(`xDailyBudget`)에 맡기고 그 밖의 실패만 남긴다. */
function isBudgetError(error: unknown): boolean {
    return (
        error instanceof XBudgetExhaustedError ||
        error instanceof XBudgetUnavailableError
    );
}

/**
 * 종목의 회사 공식 계정과 CEO 계정이 최근에 올린 원글. 미국 상장 주식은 큐레이션 표와 위키데이터로, 한국 주식은
 * 큐레이션 표로 계정을 찾고, 거기에 회사 계정이 없으면 `planCompanySearch`(웹 검색)가 준 후보를 X에서 확인해 쓴다.
 * 같은 회사의 다른 주식 종류(GOOG, 한국 우선주, `BRK-B` 표기)는 한 계정 묶음을 쓴다.
 *
 * - 계정을 모르면 `no_known_account`, 계정 찾기나 모든 계정 읽기가 실패하면 `provider_failed`.
 * - 계정이 하나도 없는데 회사 계정을 지금은 검색하지 못한 경우(예산, 검색 실패, 시간 초과)도 `provider_failed`다 —
 *   "등록된 공식 계정이 없다"는 확인한 뒤에만 하는 말이다.
 * - 하루 예산이 차서 아무 계정도 읽지 못했으면 `quota`. 일부만 읽었으면 `ok`이고 못 읽은 계정은 `loaded: false`다.
 * - 캐시에 있는 계정·타임라인은 예산을 쓰지 않는다. 게스트 요청은 전체 예산과 별도의 게스트 몫을 함께 쓴다.
 *
 * 절대 던지지 않는다.
 */
export async function getXPosts(
    symbol: string,
    {
        guest,
        planCompanySearch,
    }: { guest: boolean; planCompanySearch?: PlanXCompanySearch }
): Promise<XPostsResult> {
    if (xBearerToken() === null) return { status: 'provider_failed' };
    const accountSymbol = xAccountSymbol(symbol);
    // 표에 없는 한국 종목은 검색 말고는 찾을 곳이 없다 — 검색이 없으면 캐시·예산을 건드리지 않고 끝낸다.
    if (
        planCompanySearch === undefined &&
        isKrEquitySymbol(accountSymbol) &&
        CURATED_X_ACCOUNTS[accountSymbol] === undefined
    )
        return { status: 'no_known_account' };
    const bundle = await loadXAccounts(
        accountSymbol,
        guest,
        planCompanySearch
    ).then(
        value => ({ ok: true as const, value }),
        (error: unknown) => ({ ok: false as const, error })
    );
    if (!bundle.ok) {
        if (bundle.error instanceof XBudgetExhaustedError)
            return { status: 'quota' };
        if (!isBudgetError(bundle.error))
            logDegrade('account lookup', bundle.error);
        return { status: 'provider_failed' };
    }
    const { accounts, search } = bundle.value;
    // 회사 계정을 검색하지 못한 것은 "계정 없음"이 아니다 — 확인하지 못했다고 답한다.
    if (accounts.length === 0)
        return {
            status:
                search === 'unavailable'
                    ? 'provider_failed'
                    : 'no_known_account',
        };

    const settled = await Promise.allSettled(
        accounts.map(account => loadXTimeline(account, guest))
    );
    const now = new Date();
    const timelines = settled.map((result, index) =>
        result.status === 'fulfilled'
            ? {
                  fetchedAt: result.value.fetchedAt,
                  moreInWindow: result.value.moreInWindow,
                  posts: toXPostItems(accounts[index], result.value.posts, now),
              }
            : null
    );
    const failures = settled.flatMap((result): unknown[] =>
        result.status === 'rejected' ? [result.reason] : []
    );
    for (const failure of failures)
        if (!isBudgetError(failure)) logDegrade('timeline', failure);

    const loaded = timelines.filter(timeline => timeline !== null);
    if (loaded.length === 0)
        return failures.some(
            failure => failure instanceof XBudgetExhaustedError
        )
            ? { status: 'quota' }
            : { status: 'provider_failed' };

    return {
        status: 'ok',
        asOf: loaded
            .map(timeline => timeline.fetchedAt)
            .toSorted((a, b) => a.localeCompare(b))[0],
        accounts: accounts.map((account, index): XPostsAccount => {
            const timeline = timelines[index];
            return {
                handle: account.handle,
                name: account.name,
                role: account.role,
                followers: account.followers,
                source: account.source,
                ...(account.acceptedBy === undefined
                    ? {}
                    : { acceptedBy: account.acceptedBy }),
                loaded: timeline !== null,
                postsInWindow: timeline?.posts.length ?? null,
                moreInWindow: timeline?.moreInWindow ?? null,
            };
        }),
        posts: mergeXPosts(
            loaded.map(timeline => timeline.posts),
            AGENT_X_POSTS_MAX
        ),
    };
}
