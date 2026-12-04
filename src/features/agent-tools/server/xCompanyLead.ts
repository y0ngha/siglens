import 'server-only';
import type {
    FundamentalProfile,
    ToolExecutionContext,
} from '@y0ngha/siglens-core';
import { classifyAsset } from '@/entities/ticker/lib/assetClassification';
import { resolveAssetLookup } from '@/entities/ticker/server/resolveAssetInfo';
import {
    companyDomainOf,
    isSameRegistrableDomain,
} from '@/entities/x-posts/lib/companyDomain';
import { brandNameOf } from '@/entities/x-posts/lib/companyName';
import { X_SEARCH_CANDIDATES_MAX } from '@/entities/x-posts/lib/pickSearchedXAccount';
import {
    xProfileHandlesInHtml,
    xProfileHandlesOfUrls,
} from '@/entities/x-posts/lib/xProfileLinks';
import type {
    PlanXCompanySearch,
    XCompanyLead,
    XCompanySearchPlan,
} from '@/entities/x-posts/model';
import {
    refundXDiscoverySearch,
    reserveXDiscoverySearch,
} from '@/entities/x-posts/server/xDailyBudget';
import { xProfileSearchQuery } from '@/features/agent-tools/lib/xProfileSearchQuery';
import { fetchHtmlPage } from '@/features/agent-tools/server/fetchPageExcerpt';
import { searchBrave } from '@/features/agent-tools/server/tools/webSearch';
import { getFundamentalDataProvider } from '@/shared/api/fmp/getFundamentalDataProvider';
import { fetchFmpProfileIdentifiers } from '@/shared/api/fmp/profileIdentifiersClient';
import {
    getDescriptor,
    isKrEquitySymbol,
    marketProfileOf,
} from '@/shared/config/marketProfile/registry';
import { signalScanTargets } from '@/shared/config/signalScanUniverse/signalScanUniverse';
import { toFmpSymbol } from '@/shared/lib/fmpSymbol';
import type { AssetInfo } from '@/shared/lib/types';

/**
 * `get_x_posts`의 회사 계정 검색 단계: 계정 표와 위키데이터에 회사 계정이 없는 종목의 X 프로필 후보를 웹 검색으로
 * 찾는다. 후보를 받아들일지는 엔티티가 X 조회 결과로 정한다(`pickSearchedXAccount`) — 여기서 만드는 것은 그 판단의
 * 재료다: 검색에 나온 프로필 핸들, 회사 자신의 도메인과 이름, 회사 홈페이지가 링크를 건 핸들.
 *
 * 두 단계다. 준비(`plan`)는 검색할 수 있는 종목인지만 보고 어떤 예산도 쓰지 않는다 — 엔티티가 그 답을 보고 X 예산을
 * 예약한 뒤 검색(`search`)을 부른다.
 *
 * 검색하는 것은 사업을 하는 회사뿐이다. ETF·펀드, 지수, 크립토는 검색하지 않는다 — 도구가 약속하는 것은 회사의 계정이고,
 * 펀드를 검색하면 운용사의 계정이 그 펀드의 "공식 계정"으로 통과한다. 종류를 알 수 없는 심볼도 검색하지 않는다.
 *
 * 검색 횟수는 두 겹으로 센다: 계정 찾기 몫의 하루 상한(`reserveXDiscoverySearch`)을 먼저, 그다음 `web_search`와 함께
 * 쓰는 공용 검색 예산(`claimWebSearchUnit`)이다. 앞의 상한이 사용자의 웹 검색 몫을 지킨다.
 *
 * 시간 예산(SERVER.md#CC-7): 준비(자산 정보·회사 프로필 읽기, 종류 확인)와 검색(예산 차감, Brave 검색과 홈페이지
 * 읽기 — 둘은 동시에)을 합쳐 준비를 시작한 때부터 {@link LEAD_DEADLINE_MS} 안에 끝낸다. 넘으면 실패로 끝난다 —
 * 엔티티의 도구 전체 예산이 이 값을 전제로 한다.
 *
 * Brave 결과는 어디에도 저장하지 않는다(약관이 일시 저장만 허용한다). 엔티티가 오래 두는 것은 X에서 확인한 계정이다.
 */
const LEAD_DEADLINE_MS = 2_000;
/** 프로필이 아닌 결과(글 주소 등)가 섞여 나오므로 후보 상한보다 넉넉히 받는다. */
const BRAVE_RESULT_COUNT = 10;
const LOG_TAG = '[AgentTool] get_x_posts lead';
const SITE_FAILURE_LOG = '[AgentTool] get_x_posts site read failed';

/**
 * 한 단계가 끝난 이유. 다시 물어도 같은 답인 것(`not_company`·`unknown_asset`·`no_profile`·`no_domain`·`no_name`)과
 * 잠시 뒤 달라질 수 있는 것(그 밖의 실패)을 가른다.
 */
type LeadOutcome =
    | 'ok'
    | 'ready'
    | 'not_company'
    | 'unknown_asset'
    | 'no_profile'
    | 'no_domain'
    | 'no_name'
    | 'lookup_failed'
    | 'discovery_cap'
    | 'budget_refused'
    | 'search_failed'
    | 'deadline';

/** 한 줄 JSON(여러 줄 객체는 Logs Insights에서 깨진다). 검색어·URL은 싣지 않는다. */
function logLead(
    symbol: string,
    outcome: LeadOutcome,
    started: number,
    lead: XCompanyLead | null
): void {
    console.info(
        JSON.stringify({
            tag: LOG_TAG,
            symbol,
            outcome,
            candidates: lead?.handles.length ?? 0,
            siteRead: lead?.siteRead ?? false,
            ms: Date.now() - started,
        })
    );
}

/** 한글 종목명(코스피 200·코스닥 150과 대시보드 종목). DB를 읽지 않는 정적 목록이다. */
function koreanNameOf(symbol: string): string | null {
    return (
        signalScanTargets('kr').find(target => target.symbol === symbol)
            ?.koreanName ?? null
    );
}

/** 프로필의 웹사이트를 가져올 주소로. 스킴이 없으면 `https://`를 붙인다. */
function siteUrlOf(website: string): string {
    const trimmed = website.trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

type LeadContext = Pick<ToolExecutionContext, 'signal' | 'claimWebSearchUnit'>;
type ClaimUnit = NonNullable<LeadContext['claimWebSearchUnit']>;

/**
 * 앱이 아는 정보만으로 "사업을 하는 회사의 주식"인지 본다. 하나라도 아니면 거짓이다: 주식이 아닌 자산군(크립토),
 * 지수·ETF·펀드로 분류되는 심볼이나 이름(`classifyAsset` — 자산 이름과 프로필의 회사 이름 둘 다 본다), 업종이 비어
 * 있는 프로필(펀드의 프로필은 업종이 없다).
 */
function looksLikeOperatingCompany(
    symbol: string,
    asset: AssetInfo,
    profile: FundamentalProfile
): boolean {
    if (getDescriptor(marketProfileOf(asset)).assetClass !== 'equity')
        return false;
    if (classifyAsset(symbol, asset.fmpSymbol, asset.name) !== 'stock')
        return false;
    if (classifyAsset(symbol, undefined, profile.companyName) !== 'stock')
        return false;
    return profile.sector.trim() !== '';
}

/**
 * 미국 상장 심볼이 ETF나 펀드인가(FMP 프로필의 표시). 이름으로는 가릴 수 없는 펀드(`… Trust`, 폐쇄형 펀드)를 거른다.
 * `fund`·`company`는 확인한 답이고, `unknown`은 조회가 실패해 지금은 알 수 없다는 뜻이다. FMP에 프로필이 없는 심볼은
 * 종류를 모르는 것이므로 `fund`로 본다(검색하지 않는다). 한국 종목은 FMP가 다루지 않아 묻지 않는다(이름·업종 확인만
 * 거친다).
 */
async function fundCheckByFmp(
    symbol: string
): Promise<'company' | 'fund' | 'unknown'> {
    if (isKrEquitySymbol(symbol)) return 'company';
    try {
        const identifiers = await fetchFmpProfileIdentifiers(
            toFmpSymbol(symbol),
            { retryTransient: false }
        );
        return identifiers === null || identifiers.isEtf || identifiers.isFund
            ? 'fund'
            : 'company';
    } catch {
        return 'unknown';
    }
}

/** 검색에 필요한 것: 검색어, 견줄 도메인과 이름, 읽을 홈페이지. */
interface SearchInputs {
    query: string;
    domain: string;
    siteUrl: string;
    companyNames: string[];
    searchLang: 'ko' | 'en';
}

type Preparation =
    | { status: 'ready'; inputs: SearchInputs }
    | { status: 'not_searchable' | 'unavailable'; outcome: LeadOutcome };

const notSearchable = (outcome: LeadOutcome): Preparation => ({
    status: 'not_searchable',
    outcome,
});
const unavailable = (outcome: LeadOutcome): Preparation => ({
    status: 'unavailable',
    outcome,
});

/** 준비 단계: 검색할 수 있는 종목인지 본다. 예산을 쓰지 않는다. */
async function prepare(symbol: string): Promise<Preparation> {
    const [profileRead, lookup] = await Promise.all([
        getFundamentalDataProvider(symbol)
            .getProfile(symbol)
            .then(
                profile => ({ failed: false as const, profile }),
                () => ({ failed: true as const, profile: null })
            ),
        resolveAssetLookup(symbol, 'get_x_posts'),
    ]);
    // 조회가 실패한 것과 "없다"는 답을 가른다 — 앞쪽은 잠시 뒤 다시 물을 수 있다.
    if (lookup.lookupFailed || profileRead.failed)
        return unavailable('lookup_failed');
    if (lookup.asset === null) return notSearchable('unknown_asset');
    const { profile } = profileRead;
    if (profile === null) return notSearchable('no_profile');
    if (!looksLikeOperatingCompany(symbol, lookup.asset, profile))
        return notSearchable('not_company');
    const domain = companyDomainOf(profile.website);
    // 도메인을 모르면 찾은 계정을 확인할 길이 없다.
    if (domain === null || profile.website === null)
        return notSearchable('no_domain');
    const koreanName = isKrEquitySymbol(symbol) ? koreanNameOf(symbol) : null;
    const query = xProfileSearchQuery({
        companyName: profile.companyName,
        koreanName,
    });
    if (query === null) return notSearchable('no_name');
    const fund = await fundCheckByFmp(symbol);
    if (fund === 'unknown') return unavailable('lookup_failed');
    if (fund === 'fund') return notSearchable('not_company');
    return {
        status: 'ready',
        inputs: {
            query,
            domain,
            siteUrl: siteUrlOf(profile.website),
            companyNames: [
                brandNameOf(profile.companyName),
                ...(koreanName === null ? [] : [koreanName]),
            ],
            searchLang: isKrEquitySymbol(symbol) ? 'ko' : 'en',
        },
    };
}

/**
 * 검색 단계: 계정 찾기 몫의 하루 상한 → 공용 검색 예산 → Brave 검색과 홈페이지 읽기. 과금되는 요청을 보내기 전에
 * 멈추면 하루 상한의 예약을 돌려준다(같은 시각으로 — 자정을 넘겨도 예약한 날의 카운터에서 뺀다).
 */
async function runSearch(
    inputs: SearchInputs,
    braveKey: string,
    claimUnit: ClaimUnit,
    deadline: AbortSignal,
    started: number
): Promise<{ lead: XCompanyLead | null; outcome: LeadOutcome }> {
    if (deadline.aborted) return { lead: null, outcome: 'deadline' };
    const reservedAt = new Date();
    if ((await reserveXDiscoverySearch(reservedAt)) !== 'reserved')
        return { lead: null, outcome: 'discovery_cap' };
    const giveBack = async (
        outcome: LeadOutcome
    ): Promise<{ lead: null; outcome: LeadOutcome }> => {
        await refundXDiscoverySearch(reservedAt);
        return { lead: null, outcome };
    };
    // 예약하는 사이에 마감이 지났으면 결과를 쓸 수 없다 — 검색하지 않는다.
    if (deadline.aborted) return giveBack('deadline');
    // 공용 검색 예산은 과금되는 요청 바로 앞에서 차감한다. 거절이면 검색하지 않는다.
    const claim = await claimUnit();
    if (!claim.ok) return giveBack('budget_refused');
    // 차감하는 사이에 마감이 지났으면 Brave를 부르지 않는다(공용 단위는 돌려줄 수 없다).
    if (deadline.aborted) return giveBack('deadline');

    const remainingMs = Math.max(1, LEAD_DEADLINE_MS - (Date.now() - started));
    const [search, site] = await Promise.all([
        searchBrave(
            braveKey,
            inputs.query,
            inputs.searchLang,
            undefined,
            deadline,
            remainingMs,
            BRAVE_RESULT_COUNT
        ),
        fetchHtmlPage(inputs.siteUrl, deadline, remainingMs, SITE_FAILURE_LOG),
    ]);
    if (!search.ok)
        return {
            lead: null,
            outcome: search.error === 'timeout' ? 'deadline' : 'search_failed',
        };
    // 홈페이지 주소가 다른 사이트로 넘어갔으면(도메인 매각, 주차 페이지) 그 페이지의 링크는 회사의 말이 아니다.
    // 같은 등록 도메인 안의 이동(IR 하위 호스트 → 대표 주소)은 회사 안의 이동이라 읽은 것으로 친다.
    const siteRead =
        site.ok && isSameRegistrableDomain(site.finalUrl, inputs.siteUrl);
    return {
        lead: {
            handles: xProfileHandlesOfUrls(
                search.hits.map(hit => hit.url),
                X_SEARCH_CANDIDATES_MAX
            ),
            domain: inputs.domain,
            siteLinkedHandles:
                site.ok && siteRead ? xProfileHandlesInHtml(site.html) : [],
            siteRead,
            companyNames: inputs.companyNames,
        },
        outcome: 'ok',
    };
}

/** `work`를 마감과 겨룬다. 마감이 먼저면 `onDeadline`의 값으로 끝난다(`work`는 다음 확인 지점에서 스스로 멈춘다). */
function raceDeadline<T>(
    work: Promise<T>,
    deadline: AbortSignal,
    onDeadline: T
): Promise<T> {
    const timedOut = new Promise<T>(resolve => {
        const stop = (): void => resolve(onDeadline);
        if (deadline.aborted) stop();
        else deadline.addEventListener('abort', stop, { once: true });
    });
    return Promise.race([work, timedOut]);
}

/**
 * 이 도구 호출의 회사 계정 검색 준비기. 검색을 쓸 수 없는 호출이면 `undefined`다: Brave 키가 없거나, 실행 컨텍스트에
 * 공용 검색 예산을 차감할 길(`claimWebSearchUnit`)이 없다 — 예산 밖에서는 검색하지 않는다.
 *
 * 돌려주는 함수와 그 `search`는 절대 던지지 않고, 준비를 시작한 때부터 {@link LEAD_DEADLINE_MS}를 넘기거나 턴이
 * 중단되면 실패(`unavailable` / `null`)로 끝난다.
 */
export function createXCompanySearchPlanner(
    ctx: LeadContext
): PlanXCompanySearch | undefined {
    const braveKey = process.env.BRAVE_SEARCH_API_KEY || undefined;
    const claimUnit = ctx.claimWebSearchUnit;
    if (braveKey === undefined || claimUnit === undefined) return undefined;
    return async (symbol): Promise<XCompanySearchPlan> => {
        const started = Date.now();
        const deadline = AbortSignal.any([
            ctx.signal,
            AbortSignal.timeout(LEAD_DEADLINE_MS),
        ]);
        const prepared = await raceDeadline(
            prepare(symbol).catch(() => unavailable('lookup_failed')),
            deadline,
            unavailable('deadline')
        );
        if (prepared.status !== 'ready') {
            logLead(symbol, prepared.outcome, started, null);
            return { status: prepared.status };
        }
        return {
            status: 'ready',
            search: async () => {
                const { lead, outcome } = await raceDeadline(
                    runSearch(
                        prepared.inputs,
                        braveKey,
                        claimUnit,
                        deadline,
                        started
                    ).catch((): { lead: null; outcome: LeadOutcome } => ({
                        lead: null,
                        outcome: 'search_failed',
                    })),
                    deadline,
                    { lead: null, outcome: 'deadline' }
                );
                logLead(symbol, outcome, started, lead);
                return lead;
            },
        };
    };
}
