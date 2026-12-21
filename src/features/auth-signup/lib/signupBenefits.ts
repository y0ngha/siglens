import {
    AGENT_LIMITS,
    getAllowedTimeframes,
    getMeteredRevealPolicy,
    getModelAccess,
    isInfoDepthAllowed,
    isTimeframeAllowed,
    TIER_CONFIG,
    type Tier,
    type TierConfig,
    type Timeframe,
} from '@y0ngha/siglens-core';
import { SIGNED_UP_USER_TIER } from '@/entities/auth/lib/authUseCaseConstants';
import { EMAIL_REPORT_TIERS } from '@/entities/email-report/lib/emailReportConstants';
import { isValidTimeframe } from '@/shared/config/market';
import { WATCHLIST_MAX_MEMBER } from '@/shared/config/watchlist';

/**
 * 가입 화면의 "회원 혜택" 한 줄. 판별 유니언이라 줄마다 문구에 필요한 값만 싣는다.
 * 분석의 하루 사용 한도는 등급 간 차이가 없어(`TIER_CONFIG.limits`) 일부러 항목이 없다. 시그렌즈 AI 질문
 * 횟수는 다르다(`AGENT_LIMITS.turnsPerDay`) — 그 차이만 `agent` 항목이 된다.
 */
export type SignupBenefit =
    | { readonly kind: 'levels' }
    | {
          readonly kind: 'timeframes';
          readonly from: Timeframe;
          readonly to: Timeframe;
      }
    | { readonly kind: 'detail' }
    | { readonly kind: 'models'; readonly count: number }
    | { readonly kind: 'emailReport' }
    | { readonly kind: 'agent' }
    | { readonly kind: 'watchlist'; readonly max: number };

/** 시그렌즈 AI 한도 중 이 혜택이 보는 두 가지(core `AGENT_LIMITS`의 부분). */
type AgentLimits = Pick<
    typeof AGENT_LIMITS,
    'turnsPerDay' | 'conversationsMax'
>;

/**
 * 지지선·저항선 가격을 모든 종목에서 보는지. 비회원은 하루 몇 종목만 가격대가 열리고(`getMeteredRevealPolicy`)
 * 나머지는 "회원 전용"으로 잠긴다. 종목 화면의 "가입하고 가격대 보기"를 누르고 온 사람이 찾는 혜택이라 맨 앞에 둔다.
 */
function levelsBenefit(
    config: TierConfig,
    signedUpTier: Tier
): SignupBenefit | null {
    const guestIsMetered = getMeteredRevealPolicy('free', config) !== null;
    const memberIsMetered =
        getMeteredRevealPolicy(signedUpTier, config) !== null;
    return guestIsMetered && !memberIsMetered ? { kind: 'levels' } : null;
}

/** 회원 등급이 무료(비회원) 등급과 다른 시간 프레임의 범위. 같으면 `null`. */
function timeframesBenefit(
    config: TierConfig,
    signedUpTier: Tier
): SignupBenefit | null {
    // 가입 혜택 문구가 화면에 없는 기능을 약속하지 않도록, core가 등급에 열어 둔 주기 중 siglens 화면이 내는
    // 것(`TIMEFRAMES`)만 센다.
    const extra = getAllowedTimeframes(signedUpTier, config).filter(
        timeframe =>
            isValidTimeframe(timeframe) &&
            !isTimeframeAllowed('free', timeframe, config)
    );
    const [from] = extra;
    const to = extra.at(-1);
    if (from === undefined || to === undefined) return null;
    return { kind: 'timeframes', from, to };
}

/**
 * 회원만 더 보는 분석 항목이 있는지. '상세 분석' 토글은 이 설정 말고도 클라이언트에서
 * `tier !== 'free'`로 한 번 더 막힌다(`features/symbol-model/hooks/useEffectiveReasoning.ts`).
 * 가입 회원 등급은 member라 두 조건이 같이 열리지만, 둘은 별개의 게이트다.
 */
function detailBenefit(
    config: TierConfig,
    signedUpTier: Tier
): SignupBenefit | null {
    const hasExtraDepth = config.infoDepth[signedUpTier].some(
        depth =>
            isInfoDepthAllowed(signedUpTier, depth, config) &&
            !isInfoDepthAllowed('free', depth, config)
    );
    return hasExtraDepth ? { kind: 'detail' } : null;
}

/** 로그인해야 고를 수 있는 모델의 수. */
function modelsBenefit(
    config: TierConfig,
    signedUpTier: Tier
): SignupBenefit | null {
    const count = config.models[signedUpTier].filter(
        model => getModelAccess(model, config) === 'member'
    ).length;
    return count > 0 ? { kind: 'models', count } : null;
}

/** 메일 리포트가 가입한 회원부터 열리는지(무료 등급이 이미 받으면 혜택이 아니다). */
function emailReportBenefit(
    emailReportTiers: readonly Tier[],
    signedUpTier: Tier
): SignupBenefit | null {
    return emailReportTiers.includes(signedUpTier) &&
        !emailReportTiers.includes('free')
        ? { kind: 'emailReport' }
        : null;
}

/**
 * 시그렌즈 AI를 질문 횟수 제한 없이 쓰고 대화가 저장되는지. 문구가 둘을 함께 약속하므로 둘 다 맞을 때만
 * 항목이 된다: 비회원은 하루 횟수가 정해져 있고 회원은 무제한이며, 회원만 대화를 저장한다.
 */
function agentBenefit(
    limits: AgentLimits,
    signedUpTier: Tier
): SignupBenefit | null {
    const unlimitedTurns =
        Number.isFinite(limits.turnsPerDay.free) &&
        limits.turnsPerDay[signedUpTier] === Infinity;
    const savesConversations =
        limits.conversationsMax[signedUpTier] > limits.conversationsMax.free;
    return unlimitedTurns && savesConversations ? { kind: 'agent' } : null;
}

/**
 * 가입하면 새로 열리는 것을 등급 설정에서 계산한다. 문구가 설정과 어긋나 부풀려지지 않도록
 * 손으로 적은 목록이 아니라 core `TIER_CONFIG`·`AGENT_LIMITS`와 같은 판정을 쓰고, 가입 회원 등급이 무료와
 * 실제로 다른 항목만 돌려준다. 순서는 화면 순서다: 가격대, 시간 프레임, 상세 분석, 모델, 메일 리포트,
 * 시그렌즈 AI, 관심종목과 보유종목.
 *
 * 관심종목과 보유종목 항목은 늘 있다. 보유종목 관리는 회원만 쓰는 기능이라(저장 액션이 비회원을 막는다)
 * 등급 설정에서 계산할 값이 없고, 숫자는 회원 계정의 저장 상한(`WATCHLIST_MAX_MEMBER`)을 그대로 싣는다.
 */
export function signupBenefits(
    config: TierConfig = TIER_CONFIG,
    emailReportTiers: readonly Tier[] = EMAIL_REPORT_TIERS,
    signedUpTier: Tier = SIGNED_UP_USER_TIER,
    agentLimits: AgentLimits = AGENT_LIMITS
): SignupBenefit[] {
    return [
        levelsBenefit(config, signedUpTier),
        timeframesBenefit(config, signedUpTier),
        detailBenefit(config, signedUpTier),
        modelsBenefit(config, signedUpTier),
        emailReportBenefit(emailReportTiers, signedUpTier),
        agentBenefit(agentLimits, signedUpTier),
        { kind: 'watchlist', max: WATCHLIST_MAX_MEMBER } as const,
    ].flatMap(benefit => (benefit === null ? [] : [benefit]));
}
