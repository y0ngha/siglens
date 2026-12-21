import {
    SHAREABLE_KIND_VALUES,
    type ShareableKind,
} from '@/shared/db/constants';
import type { SignupNudgeVariant } from '@/shared/lib/anonAnalysisCount';

/**
 * 왜 `shared`에 있나: 이 카탈로그는 도메인 어휘지만 `shared/hooks`(`useFunnelNudgeShown`)·
 * `shared/ui`(`PlainAnalysisView`)·`shared/db/schema`가 직접 쓴다. `entities`에 두면
 * shared가 상위 레이어를 import하게 되어 의존 방향(`CLAUDE.md` Layer Dependency Rules)을
 * 깬다. features·widgets·entities/funnel·수집 라우트도 같은 한 곳에서 import한다.
 */

/**
 * 가입 퍼널 이벤트 카탈로그 — 닫힌 유니언. 이벤트나 context
 * 값을 늘리면 수집 라우트 검증·리포트 스크립트·개인정보처리방침의 고지 범위도 같이 본다.
 *
 * 검색어·URL·자유 문장은 어떤 context에도 넣지 않는다. 400일 보관되는 테이블이라
 * 한 번 섞이면 방침(§1 "서비스 이용 행태")이 거짓이 된다. `isFunnelEventPayload`가
 * 여분 키를 거부하는 이유다.
 */

/** 넛지 종류 — 모달이 뜨는 것만. */
export const FUNNEL_NUDGE_KINDS = [
    'anon_auto',
    'reasoning_toggle',
    // 잠긴 시간 프레임 클릭이 연 모달. 게이트 `timeframe`(클릭 자체)과 이름을 달리 둔다 —
    // 같으면 lastGate·리포트에서 한 줄로 합쳐져 "모달을 보고 가입했나"를 가를 수 없다.
    'timeframe_nudge',
    'rate_limit',
    'model_gate',
    'member_setup',
    'member_symbol',
] as const;
export type FunnelNudgeKind = (typeof FUNNEL_NUDGE_KINDS)[number];

/** 잠긴 요소 클릭 — 모달 없이 가입 페이지로 가거나 모달을 **여는** 클릭. */
export const FUNNEL_GATES = [
    'timeframe',
    'model',
    'locked_detail',
    'reasoning_toggle',
    'portfolio_page',
] as const;
export type FunnelGate = (typeof FUNNEL_GATES)[number];

/**
 * 하루 무료 전체 공개 띠의 가입 링크(`meter_clicked`)를 눌렀다는 last-gate 값.
 * 소진 카드 클릭은 기존 `locked_detail` 게이트로 남으므로 공개 쪽만 따로 둔다 — 그래야
 * 가입 귀속표에서 공개·소진 두 상태를 같은 방식으로 비교할 수 있다.
 */
export const FUNNEL_METER_REVEALED_GATE = 'meter_revealed';

/** 비회원이 마지막으로 누른 것 — 게이트거나 넛지 종류, 또는 공개 띠 클릭. */
export type FunnelLastGate =
    | FunnelGate
    | FunnelNudgeKind
    | typeof FUNNEL_METER_REVEALED_GATE;
export const FUNNEL_LAST_GATES: readonly FunnelLastGate[] = [
    ...FUNNEL_GATES,
    ...FUNNEL_NUDGE_KINDS,
    FUNNEL_METER_REVEALED_GATE,
];

export const FUNNEL_NUDGE_CTAS = [
    'signup',
    'login',
    'settings',
    'add',
] as const;
export type FunnelNudgeCta = (typeof FUNNEL_NUDGE_CTAS)[number];

/**
 * 비회원 하루 무료 전체 공개 미터의 노출 상태. 공개 띠(`revealed`)나 소진 카드
 * (`exhausted`)가 화면에 보였을 때 `meter_shown`으로 남긴다.
 */
export const METER_STATES = ['revealed', 'exhausted'] as const;
export type MeterState = (typeof METER_STATES)[number];

/**
 * 화면 사이를 잇는 정해진 링크(`path_clicked`). 누른 곳의 종류만 남기고 종목·주소는 싣지 않는다(방침 v19 §2).
 * - `guide_symbol`: 가이드 글 중간의 "지금 이 신호가 나온 종목" 링크(`GuideLiveSymbols`)
 * - `tab_chart`: 차트가 아닌 탭에서 누른 종목 탭 줄의 차트 탭(`SymbolTabs`)
 * - `chart_overall`: 차트 분석 끝의 "종합 분석 보기"(`ChartAnalysisNextActions`)
 * - `symbol_ai`: 종목 화면의 시그렌즈 AI 링크(떠 있는 `AskAiFab`, 차트 분석 끝의 인라인 링크)
 * - `strip_chart`: 종목의 다른 탭 제목 아래 차트 분석 결론 띠의 "차트 분석 보기"(`ChartConclusionStrip`)
 * - `chip_ai`: 차트 분석 끝의 질문 칩 세 개(`AskAiQuestionChips`). 누르면 시그렌즈 AI가 그 질문을 바로 보낸다
 */
export const FUNNEL_PATHS = [
    'guide_symbol',
    'tab_chart',
    'chart_overall',
    'symbol_ai',
    'strip_chart',
    'chip_ai',
] as const;
export type FunnelPath = (typeof FUNNEL_PATHS)[number];

export const SIGNUP_METHODS = ['email', 'oauth'] as const;
export type SignupMethod = (typeof SIGNUP_METHODS)[number];

/**
 * 관심종목 담기 지점. `home_onboarding`·`portfolio_page`는 2026-10 동선 개편으로 더 이상 발화하지
 * 않지만 과거 이벤트 집계가 이 값을 그대로 읽으므로 카탈로그에서 지우지 않는다.
 */
export const WATCHLIST_SOURCES = [
    'home_onboarding',
    'symbol_header',
    'portfolio_page',
    'nudge',
    'search',
    'home_popular',
    'watchlist_page',
] as const;
export type WatchlistSource = (typeof WATCHLIST_SOURCES)[number];
/** 병합 한 번에 들어올 수 있는 종목 수 상한 — 관심종목 상한보다 넉넉히. */
export const WATCHLIST_MERGE_MAX = 1000;

export const REPORT_ENABLED_SOURCES = ['settings', 'nudge'] as const;
export type ReportEnabledSource = (typeof REPORT_ENABLED_SOURCES)[number];

/**
 * `variant`는 `anon_auto`에만 붙는다 — 자동 넛지만 문구를 번갈아 쓴다. `Record`라
 * `SignupNudgeVariant`에 값이 늘면 여기서 컴파일 오류로 드러난다.
 */
const NUDGE_VARIANT_SET: Record<SignupNudgeVariant, true> = {
    reasoning: true,
    emailReport: true,
};
export const FUNNEL_NUDGE_VARIANTS = Object.keys(
    NUDGE_VARIANT_SET
) as readonly SignupNudgeVariant[];

export interface FunnelContextByEvent {
    nudge_shown: { kind: FunnelNudgeKind; variant?: SignupNudgeVariant };
    nudge_clicked: {
        kind: FunnelNudgeKind;
        variant?: SignupNudgeVariant;
        cta: FunnelNudgeCta;
    };
    /**
     * `meter`는 소진 카드(`exhausted`)에서 누른 `locked_detail`에만 붙는다 — 기존
     * `locked_detail` 집계(기준선)는 그대로 두고 소진 카드 클릭만 따로 가를 수 있다.
     */
    gate_clicked: { gate: FunnelGate; meter?: 'exhausted' };
    meter_shown: { state: MeterState };
    /** 공개 띠의 가입 링크 클릭. 소진 카드의 클릭은 `gate_clicked`가 맡는다. */
    meter_clicked: { state: 'revealed' };
    signup_completed: { method: SignupMethod; lastGate: FunnelLastGate | null };
    watchlist_added: { source: WatchlistSource };
    watchlist_merged: { count: number };
    report_enabled: { source: ReportEnabledSource };
    /**
     * 분석 공유 링크를 만들었다. 키는 `kind`가 아니라 `shareKind`다 — `countByKeyAndEvent`가 `kind`를
     * 게이트 표로 모으므로 `kind`로 두면 공유 행이 퍼널 게이트 표에 섞인다. 종목·id·URL은 싣지 않는다.
     */
    share_created: { shareKind: ShareableKind };
    /** 공유 링크 페이지를 열었다. 링크 미리보기 봇이 세지 않도록 클라이언트에서만 보낸다. */
    share_opened: { shareKind: ShareableKind };
    /**
     * 결론 카드("한눈에 보기")의 가격 줄이 실제 값으로 화면에 보였다. 종목·시간 프레임·주소는 싣지 않는다 —
     * 기기 구분은 리포트가 같은 날 `visitor_days`와 `visitor_hash`로 잇는다.
     */
    analysis_seen: Record<string, never>;
    /** 화면 사이를 잇는 정해진 링크를 눌렀다. 키는 `kind`가 아니라 `path`다(`kind`는 게이트 표가 모은다). */
    path_clicked: { path: FunnelPath };
}
export type FunnelEvent = keyof FunnelContextByEvent;
export type ContextOf<E extends FunnelEvent> = FunnelContextByEvent[E];
/** DB `context` 컬럼의 타입 — 모든 이벤트 context의 유니언. */
export type FunnelEventContext = FunnelContextByEvent[FunnelEvent];
export type FunnelEventPayload = {
    [E in FunnelEvent]: { event: E; context: ContextOf<E> };
}[FunnelEvent];

const EVENT_SET: Record<FunnelEvent, true> = {
    nudge_shown: true,
    nudge_clicked: true,
    gate_clicked: true,
    meter_shown: true,
    meter_clicked: true,
    signup_completed: true,
    watchlist_added: true,
    watchlist_merged: true,
    report_enabled: true,
    share_created: true,
    share_opened: true,
    analysis_seen: true,
    path_clicked: true,
};
export const FUNNEL_EVENTS = Object.keys(EVENT_SET) as readonly FunnelEvent[];

/**
 * 라우트가 받는 본문 전체의 상한(바이트). 유효한 context는 100바이트를 넘지 않으므로
 * 1KB면 넉넉하다 — 이보다 크면 JSON.parse 전에 거른다(`SERVER.md#SA-7`).
 */
export const FUNNEL_BODY_MAX_BYTES = 1024;

/** 닫힌 목록 멤버십 + 타입 가드 — 호출부가 `as` 없이 좁힌다. */
export function isOneOf<T extends string>(
    values: readonly T[],
    value: unknown
): value is T {
    return (
        typeof value === 'string' &&
        (values as readonly string[]).includes(value)
    );
}

function hasOnlyKeys(
    record: Record<string, unknown>,
    allowed: readonly string[]
): boolean {
    const allowedSet = new Set(allowed);
    return Object.keys(record).every(key => allowedSet.has(key));
}

function isNudgeKindContext(ctx: Record<string, unknown>): boolean {
    if (!isOneOf(FUNNEL_NUDGE_KINDS, ctx.kind)) return false;
    if (ctx.variant === undefined) return true;
    return (
        ctx.kind === 'anon_auto' && isOneOf(FUNNEL_NUDGE_VARIANTS, ctx.variant)
    );
}

function isShareContext(ctx: Record<string, unknown>): boolean {
    return (
        hasOnlyKeys(ctx, ['shareKind']) &&
        isOneOf(SHAREABLE_KIND_VALUES, ctx.shareKind)
    );
}

const CONTEXT_VALIDATORS: {
    [E in FunnelEvent]: (ctx: Record<string, unknown>) => boolean;
} = {
    nudge_shown: ctx =>
        hasOnlyKeys(ctx, ['kind', 'variant']) && isNudgeKindContext(ctx),
    nudge_clicked: ctx =>
        hasOnlyKeys(ctx, ['kind', 'variant', 'cta']) &&
        isNudgeKindContext(ctx) &&
        isOneOf(FUNNEL_NUDGE_CTAS, ctx.cta),
    gate_clicked: ctx =>
        hasOnlyKeys(ctx, ['gate', 'meter']) &&
        isOneOf(FUNNEL_GATES, ctx.gate) &&
        (ctx.meter === undefined || ctx.meter === 'exhausted'),
    meter_shown: ctx =>
        hasOnlyKeys(ctx, ['state']) && isOneOf(METER_STATES, ctx.state),
    meter_clicked: ctx =>
        hasOnlyKeys(ctx, ['state']) && ctx.state === 'revealed',
    signup_completed: ctx =>
        hasOnlyKeys(ctx, ['method', 'lastGate']) &&
        isOneOf(SIGNUP_METHODS, ctx.method) &&
        (ctx.lastGate === null || isOneOf(FUNNEL_LAST_GATES, ctx.lastGate)),
    watchlist_added: ctx =>
        hasOnlyKeys(ctx, ['source']) && isOneOf(WATCHLIST_SOURCES, ctx.source),
    watchlist_merged: ctx =>
        hasOnlyKeys(ctx, ['count']) &&
        typeof ctx.count === 'number' &&
        Number.isInteger(ctx.count) &&
        ctx.count >= 0 &&
        ctx.count <= WATCHLIST_MERGE_MAX,
    report_enabled: ctx =>
        hasOnlyKeys(ctx, ['source']) &&
        isOneOf(REPORT_ENABLED_SOURCES, ctx.source),
    share_created: isShareContext,
    share_opened: isShareContext,
    analysis_seen: ctx => hasOnlyKeys(ctx, []),
    path_clicked: ctx =>
        hasOnlyKeys(ctx, ['path']) && isOneOf(FUNNEL_PATHS, ctx.path),
};

/** 라우트 입력 검증. 모르는 event·여분 키·잘못된 enum은 전부 거부한다. */
export function isFunnelEventPayload(
    value: unknown
): value is FunnelEventPayload {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return false;
    }
    // 위에서 비null·비배열 객체임을 확인했다. 값 타입은 아래에서 키별로 다시 본다.
    const record = value as Record<string, unknown>;
    if (!hasOnlyKeys(record, ['event', 'context'])) return false;
    const { event, context } = record;
    if (!isOneOf(FUNNEL_EVENTS, event)) return false;
    if (
        typeof context !== 'object' ||
        context === null ||
        Array.isArray(context)
    ) {
        return false;
    }
    // 위에서 비null·비배열 객체임을 확인했다. 값 타입은 검증기가 키별로 다시 본다.
    return CONTEXT_VALIDATORS[event](context as Record<string, unknown>);
}
