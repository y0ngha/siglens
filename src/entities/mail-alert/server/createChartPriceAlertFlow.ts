import 'server-only';
import {
    alertablePlanLevels,
    changeReferenceOf,
    clusterKeyLevels,
    validateKeyLevels,
    type ActionRecommendation,
    type KeyLevels,
    type Tier,
} from '@y0ngha/siglens-core';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { MS_PER_DAY } from '@/shared/config/time';
import type { AssetInfo } from '@/shared/lib/types';
import {
    alertMarketOf,
    CHART_PRICE_ALERT_ANALYSIS_MAX_AGE_DAYS,
    CHART_PRICE_ALERT_KINDS,
    type ChartAlertLevel,
    type ChartAlertOptionsResult,
    type ChartPriceAlertKind,
} from '../lib/chartPriceAlert';
import type {
    ChartPriceAlertOutcome,
    PriceAlertBasis,
    PriceAlertCreateResult,
    PriceAlertProposalState,
} from '../model';
import {
    bandedLevelTarget,
    composePriceAlertProposal,
    preparePriceAlert,
    type PriceAlertTargetOutcome,
} from './priceAlertProposalRules';
import {
    priceAlertSubject,
    signPriceAlertProposal,
} from './priceAlertProposalToken';

/** 이 흐름이 읽는 최신 분석 한 건. 저장된(등급 필터 전) 결과와 만든 시각이다. */
export interface ChartAlertAnalysis {
    readonly generatedAt: Date;
    readonly result: unknown;
}

export interface ChartPriceAlertDeps {
    /** 알림 서명 비밀. 없으면 아무것도 만들지 않는다. */
    readonly secret: string | null;
    readonly now: () => Date;
    /** 호출자 등급 — 보이지 않는 가격대는 알림 기준으로도 쓰지 않는다. */
    readonly tier: () => Promise<Tier>;
    /** 세션 회원의 id. 없으면 `null`. */
    readonly memberId: () => Promise<string | null>;
    /** `siglens_guest` 쿠키의 id. 없으면 `null`. */
    readonly readGuestId: () => Promise<string | null>;
    /** 쿠키가 없는 비회원에게 새 id를 발급한다(`shared/api/guestId`). 못 하면 `null`. */
    readonly mintGuestId: () => Promise<string | null>;
    /** 비회원 쿠키 id를 호출자 주체 문자열로(`guestSubject`). */
    readonly guestSubject: (guestId: string) => string;
    readonly resolveAsset: (symbol: string) => Promise<AssetInfo | null>;
    readonly profileOf: (asset: AssetInfo | null) => MarketProfileId;
    /** 가장 최근의 맞춤이 아닌 일봉 기술 분석(`notBefore` 이후). 없으면 `null`. */
    readonly latestAnalysis: (
        symbol: string,
        notBefore: Date
    ) => Promise<ChartAlertAnalysis | null>;
    /** 이 호출을 IP 한도 안에서 받을 수 있는가 — 제안을 만들기 전에 본다(시세·분석 읽기가 한도 없이 열리지 않게). */
    readonly withinRateLimit: () => Promise<boolean>;
    /** 기존 만들기 흐름(`createPriceAlertFlow`)에 토큰을 넘긴다. */
    readonly create: (token: string) => Promise<PriceAlertCreateResult>;
    /** 코드 확인이 필요할 때 이메일 인증 전 회원의 계정 주소를 읽는 상태 조회(`getPriceAlertProposalState`). */
    readonly stateOf: (token: string) => Promise<PriceAlertProposalState>;
}

const UNAVAILABLE: ChartPriceAlertOutcome = {
    result: { status: 'unavailable' },
    token: null,
    accountEmail: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 알림 기준(저장·메일·카드가 보는 값): 흐름이 깨지는 가격만 분석 기준이고 나머지는 가격 기준이다. */
const BASIS: Record<ChartPriceAlertKind, PriceAlertBasis> = {
    resistance: 'price_level',
    support: 'price_level',
    invalidation: 'analysis_invalidation',
};

/**
 * 카드가 세 줄에 보여 주는 가격을 서버가 같은 규칙으로 고른다 — 가격은 서버가 읽은 분석에서만 온다(클라이언트가 보낸 값은 없다).
 * - 저항선·지지선: 카드 행과 같이 `validateKeyLevels` → `clusterKeyLevels(지금 가격)`의 첫 값(`buildConclusionModel`).
 * - 흐름이 깨지는 가격: 카드 행과 같은 계획의 효과적 손절(`alertablePlanLevels`). 약세 판단에서는 카드가 그 행을 그리지 않는다
 *   (`showsLongPlanLevels`)이므로 같은 판정으로 고르지 않는다.
 * 호출자 등급이 못 보는 값(`changeReferenceOf`가 비운다)은 고르지 않는다. 고를 값이 없으면 `null`.
 */
function pickLevels(
    analysis: ChartAlertAnalysis,
    tier: Tier,
    currentPrice: number
): Record<ChartPriceAlertKind, number | null> {
    const none = { resistance: null, support: null, invalidation: null };
    const reference = changeReferenceOf(
        analysis.result,
        { tier },
        { analyzedAt: analysis.generatedAt.toISOString() }
    );
    if (reference === null || !isRecord(analysis.result)) return none;
    const { trend, keyLevels } = analysis.result;
    // 등급이 가격대를 가리면 지지·저항 배열이 비어 온다 — 그때는 저장된 값도 고르지 않는다.
    const levelsVisible =
        reference.supports.length > 0 || reference.resistances.length > 0;
    const clustered =
        levelsVisible && isRecord(keyLevels)
            ? clusterKeyLevels(
                  validateKeyLevels({
                      support: Array.isArray(keyLevels['support'])
                          ? keyLevels['support']
                          : [],
                      resistance: Array.isArray(keyLevels['resistance'])
                          ? keyLevels['resistance']
                          : [],
                  } as KeyLevels),
                  currentPrice
              )
            : null;
    const invalidation =
        trend === 'bearish' || reference.plan === null
            ? null
            : alertablePlanLevels(reference.plan as ActionRecommendation)
                  .invalidation;
    return {
        resistance: clustered?.resistance[0]?.price ?? null,
        support: clustered?.support[0]?.price ?? null,
        invalidation,
    };
}

function targetFor(
    kind: ChartPriceAlertKind,
    price: number,
    currentPrice: number,
    analysisAt: string
): PriceAlertTargetOutcome {
    return bandedLevelTarget(
        kind === 'resistance' ? 'above' : 'below',
        price,
        currentPrice,
        kind === 'invalidation' ? analysisAt : null
    );
}

type ChartAlertPrepared = Extract<
    Awaited<ReturnType<typeof preparePriceAlert>>,
    { ok: true }
>['prepared'];

/** 한 종류의 점검 결과 — 알림으로 만들 수 있으면 `prepared`, 아니면 이유(`already_met` 여부)만. */
type ChartAlertCandidate =
    | {
          readonly ok: true;
          readonly price: number;
          readonly prepared: ChartAlertPrepared;
      }
    | { readonly ok: false; readonly alreadyMet: boolean };

interface ChartAlertEvaluation {
    readonly market: 'us' | 'kr';
    readonly now: Date;
    readonly candidates: Record<ChartPriceAlertKind, ChartAlertCandidate>;
}

const NOT_OFFERED: ChartAlertCandidate = { ok: false, alreadyMet: false };

/** 옵션을 읽는 데 필요한 의존성(만들기 흐름의 부분집합). */
type ChartAlertReadDeps = Pick<
    ChartPriceAlertDeps,
    | 'now'
    | 'tier'
    | 'resolveAsset'
    | 'profileOf'
    | 'latestAnalysis'
    | 'withinRateLimit'
>;

/**
 * 옵션 읽기와 만들기가 **같은 코드**로 세 종류를 점검한다: 시장(us·kr), 최신 분석, 서버가 고른 가격(`pickLevels`), 그리고
 * `proposePriceAlert`와 같은 규칙(`preparePriceAlert`: 시세 읽기, ×0.5~×2 범위, 이미 충족 판정). 규칙을 통과한 종류만 알림이 될
 * 수 있다. 읽을 수 없으면(시장·분석 없음) `null`.
 */
async function evaluateChartAlert(
    deps: ChartAlertReadDeps,
    symbol: string
): Promise<ChartAlertEvaluation | null> {
    const asset = await deps.resolveAsset(symbol);
    const profile = deps.profileOf(asset);
    const market = alertMarketOf(profile);
    if (market === null) return null;
    const now = deps.now();
    const tier = await deps.tier();
    const notBefore = new Date(
        now.getTime() - CHART_PRICE_ALERT_ANALYSIS_MAX_AGE_DAYS * MS_PER_DAY
    );
    const analysis = await deps.latestAnalysis(symbol, notBefore);
    if (analysis === null) return null;
    const analysisAt = analysis.generatedAt.toISOString();
    const candidateOf = async (
        kind: ChartPriceAlertKind
    ): Promise<ChartAlertCandidate> => {
        let picked: number | null = null;
        const prepared = await preparePriceAlert({
            symbol,
            market,
            profile,
            quoteSymbol: asset?.fmpSymbol ?? symbol,
            now,
            resolveTarget: async currentPrice => {
                picked = pickLevels(analysis, tier, currentPrice)[kind];
                return picked === null
                    ? { ok: false, error: 'no_level' }
                    : targetFor(kind, picked, currentPrice, analysisAt);
            },
        });
        if (!prepared.ok || picked === null)
            return {
                ok: false,
                alreadyMet: !prepared.ok && prepared.error === 'already_met',
            };
        return { ok: true, price: picked, prepared: prepared.prepared };
    };
    const [resistance, support, invalidation] = await Promise.all(
        CHART_PRICE_ALERT_KINDS.map(candidateOf)
    );
    return {
        market,
        now,
        candidates: {
            resistance: resistance ?? NOT_OFFERED,
            support: support ?? NOT_OFFERED,
            invalidation: invalidation ?? NOT_OFFERED,
        },
    };
}

/**
 * 패널이 보여 줄 옵션 — 지금 알림으로 만들 수 있는 종류와 그 가격(서버가 고른 값). 화면은 이 가격만 약속한다.
 * 만들기(`createChartPriceAlertFlow`)가 같은 점검을 다시 해서 고른 종류의 가격을 그대로 쓴다. 한도 초과는 `rate_limited`, 읽을 수 없음은 빈 목록.
 * 던질 수 있다 — 액션이 로그와 폴백을 맡는다.
 */
export async function listChartPriceAlertOptions(
    deps: ChartAlertReadDeps,
    symbol: string
): Promise<ChartAlertOptionsResult> {
    if (!(await deps.withinRateLimit())) return { status: 'rate_limited' };
    const evaluation = await evaluateChartAlert(deps, symbol);
    if (evaluation === null) return { status: 'ready', options: [] };
    const options = CHART_PRICE_ALERT_KINDS.flatMap(
        (kind): ChartAlertLevel[] => {
            const candidate = evaluation.candidates[kind];
            return candidate.ok ? [{ kind, price: candidate.price }] : [];
        }
    );
    return { status: 'ready', options };
}

/**
 * 분석 카드의 "이 가격대 알림 받기". 종목과 고른 종류만 받아, 서버가 최신 분석·시세에서 가격을 다시 읽고
 * AI 대화 도구(`propose_price_alert`)와 같은 규칙(`priceAlertProposalRules`: 시장은 us·kr만, 가격 범위 검사, 이미 충족 판정)으로
 * 제안을 만든 뒤 기존 흐름(`createPriceAlertFlow`)에 넘긴다. 서명된 토큰은 코드 확인이 필요할 때만 클라이언트로 간다.
 *
 * 호출자: 세션 회원은 회원 id, 아니면 `siglens_guest` 쿠키의 id로 주체를 만든다. 쿠키가 없으면 먼저 발급한다 — 발급한
 * 직후에는 구독자 행이 있을 수 없으므로 기존 흐름을 부르지 않고 바로 코드 확인(`needs_code`)으로 넘긴다(같은 요청에서
 * 방금 심은 쿠키가 읽힌다는 가정에 기대지 않는다). 던질 수 있다 — 액션이 로그와 폴백을 맡는다.
 */
export async function createChartPriceAlertFlow(
    deps: ChartPriceAlertDeps,
    symbol: string,
    kind: ChartPriceAlertKind,
    shownPrice: number
): Promise<ChartPriceAlertOutcome> {
    const { secret } = deps;
    if (secret === null) return UNAVAILABLE;
    if (!(await deps.withinRateLimit()))
        return { ...UNAVAILABLE, result: { status: 'rate_limited' } };
    const evaluation = await evaluateChartAlert(deps, symbol);
    if (evaluation === null) return UNAVAILABLE;
    const candidate = evaluation.candidates[kind];
    if (!candidate.ok) {
        return candidate.alreadyMet
            ? { ...UNAVAILABLE, result: { status: 'already_met' } }
            : UNAVAILABLE;
    }
    // 패널이 보인 가격과 지금 점검한 가격이 다르면 약속과 다른 알림이 된다 — 만들지 않고 옵션을 다시 읽게 한다.
    if (candidate.price !== shownPrice)
        return { ...UNAVAILABLE, result: { status: 'proposal_expired' } };

    const memberId = await deps.memberId();
    const existingGuestId = memberId === null ? await deps.readGuestId() : null;
    const guestId =
        memberId === null && existingGuestId === null
            ? await deps.mintGuestId()
            : existingGuestId;
    const callerId =
        memberId ?? (guestId === null ? null : deps.guestSubject(guestId));
    if (callerId === null) return UNAVAILABLE;
    const freshGuest = memberId === null && existingGuestId === null;

    const proposal = composePriceAlertProposal({
        prepared: candidate.prepared,
        symbol,
        subject: priceAlertSubject(secret, callerId),
        basis: BASIS[kind],
        now: evaluation.now,
    });
    const token = signPriceAlertProposal(secret, proposal);
    // 방금 발급한 비회원은 확인된 주소가 있을 수 없다 — 코드 확인으로 바로 간다.
    const result: PriceAlertCreateResult = freshGuest
        ? { status: 'needs_code' }
        : await deps.create(token);
    if (result.status !== 'needs_code') {
        return { result, token: null, accountEmail: null };
    }
    const state = freshGuest ? null : await deps.stateOf(token);
    return {
        result,
        token,
        accountEmail:
            state?.status === 'ready' && state.mode === 'new'
                ? state.accountEmail
                : null,
    };
}
