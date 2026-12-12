import 'server-only';
import type { FearGreedLabel } from '@y0ngha/siglens-core';
import type { EmailTokenStore } from '@/entities/email-token/types';
import { validateWatchlistSymbol } from '@/entities/watchlist/lib/validateWatchlistSymbol';
import type { MailAlertTopicOptionsRecord } from '@/shared/db/constants';
import type {
    MailAlertOwner,
    MailAlertSubscriberRepository,
    MailAlertTopicOptionsChange,
    PriceAlertRecord,
    PriceAlertRepository,
    UserRepository,
} from '@/shared/db/types';
import type { Locale } from '@/shared/i18n/locales';
import type { AuthUserRecord } from '@/shared/lib/auth/types';
import { isUniqueViolationError } from '../lib/dbErrorKind';
import {
    FEAR_GREED_ALERT_ZONES,
    MAIL_ALERT_MAX_TOPICS,
    MAIL_ALERT_RATE_LIMITS,
    SYMBOL_ALERT_CATEGORIES,
} from '../lib/mailAlertConstants';
import { maskEmail } from '../lib/maskEmail';
import { isPriceAlertLive, priceAlertAsOf } from '../lib/priceAlertExpiry';
import {
    categoriesFromStored,
    categoriesToStored,
    resolveCategories,
    resolveZones,
    zonesFromStored,
    zonesToStored,
} from '../lib/symbolAlertOptions';
import {
    parseTopicInput,
    parseTopicsInput,
    rowToTopic,
    topicToRow,
    type MailAlertTopicRow,
} from '../lib/topics';
import type {
    FearGreedMailAlertState,
    MailAlertAddResult,
    MailAlertFearGreedMarket,
    MailAlertChangeResult,
    MailAlertConfirmState,
    MailAlertConsentSource,
    MailAlertLinkAuth,
    MailAlertManageView,
    MailAlertRequestCodeState,
    MailAlertState,
    MailAlertTopic,
    PriceAlertView,
    SymbolAlertCategory,
    SymbolAlertOptionResult,
    SymbolMailAlertState,
} from '../model';
import {
    confirmMailAlertCode,
    requestMailAlertCode,
    type MailAlertCodeDeps,
    type MailAlertRateLimiter,
} from './mailAlertCode';

/** 알림 id(`price_alerts.id`)의 모양. 아닌 값은 저장소까지 가지 않는다. */
const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 게스트 브라우저의 서명된 쿠키. `read`는 서명이 맞는 구독자 id만 돌려준다. */
export interface MailAlertGuestCookie {
    read(): Promise<string | null>;
    write(subscriberId: string): Promise<void>;
    clear(): Promise<void>;
}

export interface MailAlertFlowDeps {
    /** 공개 스위치(`isMailAlertLaunched`). 꺼져 있으면 모든 흐름이 `unavailable`이다. */
    readonly launched: boolean;
    /** 서명 비밀이 설정돼 있는지. 없으면 수신거부 링크가 안 되는 메일이 나가므로 신청을 받지 않는다. */
    readonly signingReady: boolean;
    /**
     * 아침 시장 요약(`market_wrap`) 항목을 받을 수 있게 열렸는가(`isMarketWrapMailEnabled() && isMarketWrapMailOpen(now)`).
     * 닫혀 있으면 이 종류의 신청·추가는 거절한다. 방침 개정 전에 공개 액션으로 저장되지 않게 하는 서버 쪽 문이다.
     */
    readonly marketWrapOpen: (now: Date) => boolean;
    readonly subscribers: Pick<
        MailAlertSubscriberRepository,
        | 'upsertVerified'
        | 'findByOwner'
        | 'findForMember'
        | 'listTopics'
        | 'addTopic'
        | 'updateTopicOptions'
        | 'removeTopic'
        | 'setIncludePortfolio'
        | 'deleteByOwner'
        | 'linkVerifiedMember'
    >;
    /** 설정 화면의 가격대 알림 목록과 지우기. 소유자 조건은 저장소가 문장 안에서 붙인다(DB-12). */
    readonly priceAlerts: Pick<
        PriceAlertRepository,
        'listForSubscriber' | 'cancel'
    >;
    /** 가격대 알림 공개 스위치(`isPriceAlertLaunched()`). 꺼져 있으면 목록은 비고 지우기는 `unavailable`이다. */
    readonly priceAlertsEnabled: boolean;
    readonly users: Pick<UserRepository, 'findByEmail'>;
    readonly currentUser: () => Promise<AuthUserRecord | null>;
    readonly guestCookie: MailAlertGuestCookie;
    /** 설정 링크의 서명(`alert-manage`) 검증. 이 값이 `link` 소유자의 유일한 권한이다. */
    readonly verifyLink: (link: MailAlertLinkAuth) => boolean;
    readonly rateLimit: MailAlertRateLimiter;
    /** 한도 카운터를 0으로 되돌린다(새 코드를 보낼 때 확인 시도 카운터). */
    readonly resetCounter: (key: string) => Promise<void>;
    readonly ipHash: () => Promise<string>;
    /** Redis 미설정이면 `null` — 코드를 저장할 곳이 없으니 신청을 받지 않는다. */
    readonly emailTokens: EmailTokenStore | null;
    readonly emailDispatcher: MailAlertCodeDeps['emailDispatcher'];
    readonly buildCodeMessage: MailAlertCodeDeps['buildMessage'];
    readonly locale: Locale;
}

/**
 * 읽기 전용 쿠키로 도는 흐름(RSC 렌더가 부르는 설정 화면 로더)의 의존성. 렌더 중에는 쿠키를 쓰거나 지울 수
 * 없으므로, 쿠키를 건드리는 `write`·`clear`는 타입에서 아예 빠진다. 낡은 쿠키는 액션이 다음에 지운다.
 */
export type MailAlertManageDeps = Omit<MailAlertFlowDeps, 'guestCookie'> & {
    readonly guestCookie: Pick<MailAlertGuestCookie, 'read'>;
};

/**
 * 호출자가 누구인지. **서명된 설정 링크가 있으면 링크가 먼저다**: 서명이 맞으면 그 링크가 가리키는
 * 구독자(`link`)가 소유자이고, 세션 회원의 구독으로 대신 움직이지 않는다. 링크가 있는데 서명이 틀리면
 * 아무도 알아보지 못한 것(`anonymous`)으로 거절한다 — 세션이나 쿠키로 조용히 넘어가지 않는다. 링크가 없을
 * 때만 세션 회원(이메일 인증됨) → 게스트 쿠키 순이다. 인증 전 회원은 아무것도 가져오지 못하고 코드로 주소를
 * 확인해야 하므로 따로 구분한다.
 */
export type Caller =
    | { readonly kind: 'link'; readonly subscriberId: string }
    | { readonly kind: 'member'; readonly user: AuthUserRecord }
    | { readonly kind: 'unverified'; readonly user: AuthUserRecord }
    | { readonly kind: 'guest'; readonly subscriberId: string }
    | { readonly kind: 'anonymous' };

export function isEnabled(
    deps: Pick<MailAlertFlowDeps, 'launched' | 'signingReady'>
): boolean {
    return deps.launched && deps.signingReady;
}

export async function resolveCaller(
    deps: MailAlertManageDeps,
    link: MailAlertLinkAuth | undefined
): Promise<Caller> {
    if (link !== undefined) {
        return deps.verifyLink(link)
            ? { kind: 'link', subscriberId: link.s }
            : { kind: 'anonymous' };
    }
    const user = await deps.currentUser();
    if (user !== null && user.emailVerified) return { kind: 'member', user };
    // 이메일 인증 전 회원이어도 `user_id`로 이미 연결된 행이 있으면 그 행의 주인이다: 연결은 같은 주소의
    // 코드 확인을 마친 뒤에만 생긴다(`linkVerifiedMember`). 조회는 `user_id = 내 id`를 문장 안에 담는다(DB-12).
    if (user !== null) {
        const linked = await deps.subscribers.findByOwner({
            kind: 'member',
            userId: user.id,
        });
        if (linked !== null) return { kind: 'member', user };
    }
    const subscriberId = await deps.guestCookie.read();
    if (subscriberId !== null) return { kind: 'guest', subscriberId };
    return user === null ? { kind: 'anonymous' } : { kind: 'unverified', user };
}

/**
 * 회원이 소유자일 때 비회원 때 신청한 같은 주소의 행을 먼저 이 회원에게 연결한다(`findForMember`가
 * 인증된 본인 주소로만 가져온다). 항목·제거·삭제가 모두 연결된 행을 가리켜야 하기 때문이다.
 */
export async function ownerOf(
    deps: MailAlertManageDeps,
    caller: Caller
): Promise<MailAlertOwner | null> {
    if (caller.kind === 'link') {
        return { kind: 'link', subscriberId: caller.subscriberId };
    }
    if (caller.kind === 'member') {
        await deps.subscribers.findForMember(caller.user.id);
        return { kind: 'member', userId: caller.user.id };
    }
    if (caller.kind === 'guest') {
        return { kind: 'guest', subscriberId: caller.subscriberId };
    }
    return null;
}

/** 쿠키가 가리키던 행이 없어졌다(수신 거부로 지워졌거나 회원에게 연결됐다). 쿠키만 비운다. */
export async function forgetStaleCookie(
    deps: MailAlertFlowDeps,
    caller: Caller
): Promise<void> {
    if (caller.kind === 'guest') await deps.guestCookie.clear();
}

function consentSourceOf(topic: MailAlertTopic): MailAlertConsentSource {
    switch (topic.kind) {
        // 종목 공포 탐욕도 종목 화면(헤더의 알림 패널, 공포 탐욕 탭)에서 신청한다.
        case 'symbol':
        case 'symbol_fear_greed':
            return 'symbol';
        case 'fear_greed':
            return 'fear_greed';
        case 'signal':
            return 'signal_hub';
        // 매일 시장 글(`/market/daily`)의 신청 칸에서 담는다.
        case 'market_wrap':
            return 'market_daily';
    }
}

/**
 * 두 요청이 같은 회원을 동시에 연결하면 `user_id` 유니크(23505)에 한쪽이 걸릴 수 있다. 다시 시도하면
 * 상대가 커밋한 행이 보여 주소로 같은 행을 찾으므로(이미 연결됨) 한 번만 재시도한다.
 */
export async function upsertVerifiedOnce(
    deps: MailAlertFlowDeps,
    email: string,
    consentSource: MailAlertConsentSource
): Promise<{ id: string; created: boolean }> {
    const attempt = () =>
        deps.subscribers.upsertVerified({
            email,
            locale: deps.locale,
            consentSource,
        });
    return attempt().catch((error: unknown) => {
        if (!isUniqueViolationError(error)) throw error;
        return attempt();
    });
}

/** 저장소가 돌려주는 항목 행: 종류, 키, 세부 선택(없으면 `null`). */
interface StoredTopicRow {
    readonly kind: string;
    readonly key: string;
    readonly options?: MailAlertTopicOptionsRecord | null;
}

function hasTopic(
    rows: readonly { kind: string; key: string }[],
    topic: MailAlertTopic
): boolean {
    const wanted = topicToRow(topic);
    return rows.some(row => row.kind === wanted.kind && row.key === wanted.key);
}

/** 목록의 항목을 전부 받고 있는가. 홈 카드처럼 항목 여럿을 한 번에 받는 화면은 전부 받을 때만 "받는 중"이다. */
function hasAllTopics(
    rows: readonly { kind: string; key: string }[],
    topics: readonly MailAlertTopic[]
): boolean {
    return topics.every(topic => hasTopic(rows, topic));
}

/**
 * 로그인한 회원이 자기 계정 주소로 방금 코드 확인을 마쳤다면 그 행을 계정에 연결한다. 계정 이메일이 아직
 * 인증 전이면 `upsertVerified`가 연결하지 못하고, 그러면 탈퇴 때 행이 남는다(방침 §4는 탈퇴 시 즉시 파기를
 * 약속한다). 주소 일치는 여기서도 저장소가 문장 안에서 다시 확인한다. 이미 연결된 행이면 아무 일도 없다.
 */
export async function linkSessionMember(
    deps: MailAlertFlowDeps,
    verifiedEmail: string,
    subscriberId: string
): Promise<void> {
    const user = await deps.currentUser();
    if (user === null || user.email !== verifiedEmail) return;
    await deps.subscribers.linkVerifiedMember(user.id, subscriberId);
}

/** 대화상자가 열릴 때의 상태. 읽기 전용이라 한도도 쓰지 않는다. */
export async function getMailAlertState(
    deps: MailAlertFlowDeps,
    topicInput: unknown
): Promise<MailAlertState> {
    const topics = parseTopics(topicInput);
    if (
        !isEnabled(deps) ||
        topics.length === 0 ||
        !topics.every(topic => isTopicOpen(deps, topic))
    ) {
        return { status: 'unavailable' };
    }

    const caller = await resolveCaller(deps, undefined);
    if (caller.kind === 'anonymous') {
        return { status: 'new', accountEmail: null };
    }
    if (caller.kind === 'unverified') {
        return { status: 'new', accountEmail: caller.user.email };
    }
    if (caller.kind === 'member') {
        const row = await deps.subscribers.findForMember(caller.user.id);
        const rows =
            row === null
                ? []
                : await deps.subscribers.listTopics({
                      kind: 'member',
                      userId: caller.user.id,
                  });
        const maskedEmail = maskEmail(caller.user.email);
        return hasAllTopics(rows, topics)
            ? { status: 'subscribed', maskedEmail }
            : { status: 'member', maskedEmail };
    }
    const owner: MailAlertOwner = {
        kind: 'guest',
        subscriberId: caller.subscriberId,
    };
    const row = await deps.subscribers.findByOwner(owner);
    if (row === null) {
        await forgetStaleCookie(deps, caller);
        return { status: 'new', accountEmail: null };
    }
    const rows = await deps.subscribers.listTopics(owner);
    const maskedEmail = maskEmail(row.email);
    return hasAllTopics(rows, topics)
        ? { status: 'subscribed', maskedEmail }
        : { status: 'known', maskedEmail };
}

/** 이 종목의 두 항목(추세·신호, 공포 탐욕)이 켜져 있는지와 고른 범주·구간으로 `ready` 상태를 만든다. */
function symbolStateOf(
    owner: 'member' | 'guest',
    maskedEmail: string,
    rows: readonly StoredTopicRow[],
    symbol: string,
    portfolio: boolean
): SymbolMailAlertState {
    const signals = rows.find(
        row => row.kind === 'symbol' && row.key === symbol
    );
    const fearGreed = rows.find(
        row => row.kind === 'symbol_fear_greed' && row.key === symbol
    );
    return {
        status: 'ready',
        owner,
        maskedEmail,
        signals: signals !== undefined,
        fearGreed: fearGreed !== undefined,
        categories:
            signals === undefined
                ? []
                : resolveCategories(categoriesFromStored(signals.options)),
        fearGreedZones:
            fearGreed === undefined
                ? []
                : resolveZones(zonesFromStored(fearGreed.options)),
        portfolio,
    };
}

/**
 * 종목 화면의 알림 버튼과 패널이 읽는 상태: 이 종목의 두 항목이 켜져 있는지와 받는 주소. 읽기 전용이라 한도도
 * 쓰지 않는다. 소유자는 {@link getMailAlertState}와 같은 규칙(세션 회원 → 같은 브라우저의 쿠키)으로 정한다.
 *
 * 회원 종목 화면을 열 때마다 불리므로 아무것도 쓰지 않는다: 비회원 때 만든 같은 주소의 행을 계정에 연결하는
 * `findForMember`(UPDATE)를 부르지 않고 `user_id`로 연결된 항목만 읽는다. 아직 연결되지 않은 행은 그 회원이
 * 항목을 켜거나(`addMailAlertTopicFlow`) 메일 설정을 열 때(`loadMailAlertManage`) 연결된다 — 그 전까지 버튼은
 * 꺼진 모양이다.
 */
export async function getSymbolMailAlertState(
    deps: MailAlertFlowDeps,
    symbolInput: unknown
): Promise<SymbolMailAlertState> {
    const topic = parseTopicInput({ kind: 'symbol', symbol: symbolInput });
    if (!isEnabled(deps) || topic === null || topic.kind !== 'symbol') {
        return { status: 'unavailable' };
    }
    const { symbol } = topic;
    const caller = await resolveCaller(deps, undefined);
    if (caller.kind === 'anonymous') {
        return { status: 'new', accountEmail: null };
    }
    if (caller.kind === 'unverified') {
        return { status: 'new', accountEmail: caller.user.email };
    }
    if (caller.kind === 'member') {
        // 행이 없으면 빈 목록이다(소유자 조건이 `user_id`라 다른 행을 읽지 않는다). 구독자 행도 같은 조건의
        // 읽기라(`findByOwner`, UPDATE 없음) 함께 읽어 "보유종목과 관심종목 전체"가 켜졌는지 싣는다.
        const owner: MailAlertOwner = {
            kind: 'member',
            userId: caller.user.id,
        };
        const [rows, subscriber] = await Promise.all([
            deps.subscribers.listTopics(owner),
            deps.subscribers.findByOwner(owner),
        ]);
        return symbolStateOf(
            'member',
            maskEmail(caller.user.email),
            rows,
            symbol,
            subscriber?.includePortfolio === true
        );
    }
    const owner: MailAlertOwner = {
        kind: 'guest',
        subscriberId: caller.subscriberId,
    };
    const row = await deps.subscribers.findByOwner(owner);
    if (row === null) {
        await forgetStaleCookie(deps, caller);
        return { status: 'new', accountEmail: null };
    }
    return symbolStateOf(
        'guest',
        maskEmail(row.email),
        await deps.subscribers.listTopics(owner),
        symbol,
        false
    );
}

/** 물어본 시장마다 받는 구간(받지 않으면 빈 배열)으로 `ready` 상태를 만든다. */
function fearGreedStateOf(
    owner: 'member' | 'guest',
    maskedEmail: string,
    rows: readonly StoredTopicRow[],
    markets: readonly MailAlertFearGreedMarket[]
): FearGreedMailAlertState {
    const zones = Object.fromEntries(
        markets.map(market => {
            const row = rows.find(
                candidate =>
                    candidate.kind === 'fear_greed' && candidate.key === market
            );
            return [
                market,
                row === undefined
                    ? []
                    : resolveZones(zonesFromStored(row.options)),
            ];
        })
    );
    return { status: 'ready', owner, maskedEmail, zones };
}

/**
 * 공포 탐욕 알림 패널(홈은 미국과 한국, 공포 탐욕 지수 화면은 그 시장)이 읽는 시장별 상태. 입력은 `{ markets }`(시장 하나
 * 이상)다. 소유자와 읽기 규칙은 {@link getSymbolMailAlertState}와 같다: 아무것도 쓰지 않고 한도도 쓰지 않는다.
 */
export async function getFearGreedMailAlertState(
    deps: MailAlertFlowDeps,
    input: unknown
): Promise<FearGreedMailAlertState> {
    // 종류는 이 함수가 정한다. 객체가 아닌 입력은 시장이 없어 아래에서 unavailable이 된다.
    const topics = parseTopics(
        Object.assign({}, input, { kind: 'fear_greed' })
    );
    const markets = topics.flatMap(topic =>
        // Stryker disable next-line ConditionalExpression: 결과가 같음 — 위에서 종류를 fear_greed로 정해 다른 종류는 오지 않는다(타입 좁히기용)
        topic.kind === 'fear_greed' ? [topic.market] : []
    );
    if (!isEnabled(deps) || markets.length === 0) {
        return { status: 'unavailable' };
    }
    const caller = await resolveCaller(deps, undefined);
    // Stryker disable next-line ConditionalExpression,BlockStatement: 결과가 같음 — 빼도 쿠키 소유자 조회가 null이라 같은 new가 된다(조회 하나를 아끼는 분기)
    if (caller.kind === 'anonymous') {
        return { status: 'new', accountEmail: null };
    }
    if (caller.kind === 'unverified') {
        return { status: 'new', accountEmail: caller.user.email };
    }
    if (caller.kind === 'member') {
        const rows = await deps.subscribers.listTopics({
            kind: 'member',
            userId: caller.user.id,
        });
        return fearGreedStateOf(
            'member',
            maskEmail(caller.user.email),
            rows,
            markets
        );
    }
    const owner: MailAlertOwner = {
        kind: 'guest',
        subscriberId: caller.subscriberId,
    };
    const row = await deps.subscribers.findByOwner(owner);
    if (row === null) {
        await forgetStaleCookie(deps, caller);
        return { status: 'new', accountEmail: null };
    }
    return fearGreedStateOf(
        'guest',
        maskEmail(row.email),
        await deps.subscribers.listTopics(owner),
        markets
    );
}

/** 아직 열리지 않은 주제(처리방침 시행 전의 `market_wrap`)는 구독·조회를 막는다. 해지는 막지 않는다. */
function isTopicOpen(deps: MailAlertFlowDeps, topic: MailAlertTopic): boolean {
    return topic.kind !== 'market_wrap' || deps.marketWrapOpen(new Date());
}

/**
 * 액션이 받는 입력은 믿을 수 없는 값이다. 폼은 `FormData` 그대로, 훅이 부른 호출은 평범한 객체로 오며
 * 둘 다 종류별 허용 목록 검증(`parseTopicsInput`)을 거친다. 비어 있으면 입력이 잘못된 것이다.
 */
function parseTopics(input: unknown): readonly MailAlertTopic[] {
    if (input instanceof FormData) return parseTopicsInput(input);
    return typeof input === 'object' && input !== null
        ? parseTopicsInput(Object.fromEntries(Object.entries(input)))
        : [];
}

/**
 * 항목들을 한 소유자에게 전부 더하거나 하나도 더하지 않는다. 먼저 남은 자리를 센다: 이미 받는 항목은 자리를 더
 * 쓰지 않으므로 새 항목 수만 남은 자리와 견주고, 모자라면 아무것도 더하지 않고 `limit_reached`다. 소유자가 없으면
 * (`subscriber_missing`) 첫 항목에서 곧바로 나온다(행은 한 번 확인되면 요청 동안 그대로다). 저장소의 잠금은 항목마다라
 * 세는 동안 다른 요청이 자리를 채우는 드문 경합에서는 저장소가 막아 거기까지만 남을 수 있다.
 */
async function addTopicsFor(
    deps: MailAlertFlowDeps,
    owner: MailAlertOwner,
    topics: readonly MailAlertTopic[]
): Promise<'added' | 'limit_reached' | 'subscriber_missing'> {
    const owned = await deps.subscribers.listTopics(owner);
    const fresh = topics.filter(topic => !hasTopic(owned, topic));
    if (owned.length + fresh.length > MAIL_ALERT_MAX_TOPICS) {
        return 'limit_reached';
    }
    for (const topic of topics) {
        const outcome = await deps.subscribers.addTopic(
            owner,
            topicToRow(topic),
            MAIL_ALERT_MAX_TOPICS
        );
        if (outcome !== 'added' && outcome !== 'exists') return outcome;
    }
    return 'added';
}

/** 1단계: 입력한 주소로 인증 코드를 보낸다. 봇 함정이 채워졌으면 성공처럼 응답하고 아무것도 보내지 않는다. */
export async function requestMailAlertCodeFlow(
    deps: MailAlertFlowDeps,
    input: { readonly email: string; readonly honeypotFilled: boolean }
): Promise<MailAlertRequestCodeState> {
    if (!isEnabled(deps) || deps.emailTokens === null) {
        return { status: 'unavailable' };
    }
    if (input.honeypotFilled) {
        return { status: 'code_sent', email: input.email.trim() };
    }
    const result = await requestMailAlertCode(input.email, {
        emailTokens: deps.emailTokens,
        emailDispatcher: deps.emailDispatcher,
        rateLimit: deps.rateLimit,
        resetCounter: deps.resetCounter,
        ipHash: await deps.ipHash(),
        buildMessage: deps.buildCodeMessage,
    });
    return result;
}

/**
 * 2단계: 코드를 확인하고 구독자 행과 이 화면의 항목을 만든다. 주소로 연결할 인증된 회원이 있으면 행이
 * 그 회원에게 붙고(저장소가 같은 문장에서 정한다) 그 경우 쿠키는 필요 없다 — 회원은 세션으로 들어온다.
 * 응답은 계정이나 구독자가 이미 있었는지에 따라 달라지지 않는다.
 */
export async function confirmMailAlertFlow(
    deps: MailAlertFlowDeps,
    input: {
        readonly email: string;
        readonly code: string;
        readonly topicInput: unknown;
    }
): Promise<MailAlertConfirmState> {
    const topics = parseTopics(input.topicInput);
    if (!isEnabled(deps) || deps.emailTokens === null) {
        return { status: 'unavailable' };
    }
    if (
        topics.length === 0 ||
        !topics.every(topic => isTopicOpen(deps, topic))
    ) {
        return { status: 'invalid' };
    }

    const outcome = await confirmMailAlertCode(input.email, input.code, {
        emailTokens: deps.emailTokens,
        rateLimit: deps.rateLimit,
        ipHash: await deps.ipHash(),
    });
    if (outcome.status === 'invalid_email') return { status: 'invalid' };
    if (outcome.status !== 'verified') return { status: outcome.status };

    const { id } = await upsertVerifiedOnce(
        deps,
        outcome.email,
        consentSourceOf(topics[0])
    );
    await linkSessionMember(deps, outcome.email, id);
    const asGuest = await addTopicsFor(
        deps,
        { kind: 'guest', subscriberId: id },
        topics
    );
    const maskedEmail = maskEmail(outcome.email);
    if (asGuest !== 'subscriber_missing') {
        if (asGuest === 'limit_reached') return { status: 'limit_reached' };
        await deps.guestCookie.write(id);
        return { status: 'subscribed', maskedEmail, signInToManage: false };
    }
    // 행이 인증된 회원에게 연결돼 있다(비회원 소유자로는 닿지 않는다) — 그 회원 소유자로 담는다.
    const member = await deps.users.findByEmail(outcome.email);
    if (member === null) return { status: 'unavailable' };
    const asMember = await addTopicsFor(
        deps,
        { kind: 'member', userId: member.id },
        topics
    );
    if (asMember === 'subscriber_missing') return { status: 'unavailable' };
    if (asMember === 'limit_reached') return { status: 'limit_reached' };
    // 그 회원으로 로그인한 화면이면 세션이 이 행을 가리킨다. 아니면(로그인 전, 다른 계정) 쿠키를 쓸 수 없어 로그인해야 고친다.
    const sessionUser = await deps.currentUser();
    return {
        status: 'subscribed',
        maskedEmail,
        signInToManage: sessionUser?.id !== member.id,
    };
}

/**
 * 코드 없이 항목을 더한다: 이메일이 인증된 회원(세션)이거나 같은 브라우저의 서명된 쿠키가 있을 때만이다.
 * 둘 다 아니면 `needs_code`.
 */
export async function addMailAlertTopicFlow(
    deps: MailAlertFlowDeps,
    topicInput: unknown
): Promise<MailAlertAddResult> {
    const topics = parseTopics(topicInput);
    if (!isEnabled(deps)) return { status: 'unavailable' };
    if (
        topics.length === 0 ||
        !topics.every(topic => isTopicOpen(deps, topic))
    ) {
        return { status: 'invalid' };
    }

    const allowed = await deps.rateLimit({
        key: `mail-alert:topic:ip:${await deps.ipHash()}`,
        ...MAIL_ALERT_RATE_LIMITS.topicAddPerIp,
    });
    if (!allowed) return { status: 'rate_limited' };

    const caller = await resolveCaller(deps, undefined);
    if (caller.kind === 'member') {
        const existing = await deps.subscribers.findForMember(caller.user.id);
        if (existing === null) {
            await upsertVerifiedOnce(
                deps,
                caller.user.email,
                consentSourceOf(topics[0])
            );
        }
        const owner: MailAlertOwner = {
            kind: 'member',
            userId: caller.user.id,
        };
        const outcome = await addTopicsFor(deps, owner, topics);
        if (outcome === 'limit_reached') return { status: 'limit_reached' };
        if (outcome === 'subscriber_missing') return { status: 'needs_code' };
        return {
            status: 'subscribed',
            maskedEmail: maskEmail(caller.user.email),
        };
    }
    if (caller.kind !== 'guest') return { status: 'needs_code' };

    const owner: MailAlertOwner = {
        kind: 'guest',
        subscriberId: caller.subscriberId,
    };
    const outcome = await addTopicsFor(deps, owner, topics);
    if (outcome === 'limit_reached') return { status: 'limit_reached' };
    if (outcome === 'subscriber_missing') {
        await forgetStaleCookie(deps, caller);
        return { status: 'needs_code' };
    }
    const subscriber = await deps.subscribers.findByOwner(owner);
    return subscriber === null
        ? { status: 'needs_code' }
        : { status: 'subscribed', maskedEmail: maskEmail(subscriber.email) };
}

/**
 * 세부 선택 하나의 요청. `topic`은 선택을 담는 항목 행이다: 범주(`signals`)는 그 종목의 `symbol` 항목, 공포 탐욕 구간
 * (`fearGreed`)은 종목이면 `symbol_fear_greed`, 시장이면 `fear_greed` 항목이다.
 */
type AlertOptionInput =
    | {
          readonly part: 'signals';
          readonly topic: MailAlertTopicRow;
          readonly value: SymbolAlertCategory;
          readonly on: boolean;
      }
    | {
          readonly part: 'fearGreed';
          readonly topic: MailAlertTopicRow;
          readonly value: FearGreedLabel;
          readonly on: boolean;
      };

/**
 * 액션이 받는 세부 선택 요청(`{ symbol | market, part, value, on }`). 모양, 심볼 또는 시장, 값의 허용 목록을 모두 확인하고
 * 하나라도 어긋나면 `null`이다. 시장(`market`)은 공포 탐욕 구간에만 있다.
 */
function parseAlertOptionInput(input: unknown): AlertOptionInput | null {
    // Stryker disable next-line ConditionalExpression: 결과가 같음 — 객체가 아닌 원시 값은 `Object.entries`가 `symbol`·`market`을 못 내놓아 바로 아래 검사에서 같이 `null`이 된다
    if (typeof input !== 'object' || input === null) return null;
    const { symbol, market, part, value, on } = Object.fromEntries(
        Object.entries(input)
    );
    if (typeof on !== 'boolean') return null;
    const zone = FEAR_GREED_ALERT_ZONES.find(item => item === value);
    if (market !== undefined) {
        const topic = parseTopicInput({ kind: 'fear_greed', market });
        return topic === null || part !== 'fearGreed' || zone === undefined
            ? null
            : { part, topic: topicToRow(topic), value: zone, on };
    }
    if (typeof symbol !== 'string') return null;
    const validated = validateWatchlistSymbol(symbol);
    if (!validated.ok) return null;
    if (part === 'signals') {
        const category = SYMBOL_ALERT_CATEGORIES.find(item => item === value);
        return category === undefined
            ? null
            : {
                  part,
                  topic: { kind: 'symbol', key: validated.symbol },
                  value: category,
                  on,
              };
    }
    if (part === 'fearGreed') {
        return zone === undefined
            ? null
            : {
                  part,
                  topic: { kind: 'symbol_fear_greed', key: validated.symbol },
                  value: zone,
                  on,
              };
    }
    return null;
}

/** 현재 선택에 값 하나를 더하거나 빼 저장할 다음 상태를 정한다. 고른 것이 하나도 남지 않으면 항목을 지운다. */
function nextOptionsChange(
    input: AlertOptionInput,
    current: MailAlertTopicOptionsRecord | null | undefined
): MailAlertTopicOptionsChange {
    if (input.part === 'signals') {
        const held =
            current === undefined
                ? []
                : resolveCategories(categoriesFromStored(current));
        const next = input.on
            ? [...held, input.value]
            : held.filter(category => category !== input.value);
        return next.length === 0
            ? { action: 'remove' }
            : { action: 'save', options: categoriesToStored(next) };
    }
    const held =
        current === undefined ? [] : resolveZones(zonesFromStored(current));
    const next = input.on
        ? [...held, input.value]
        : held.filter(zone => zone !== input.value);
    return next.length === 0
        ? { action: 'remove' }
        : { action: 'save', options: zonesToStored(next) };
}

/** 이 켜기가 항목을 새로 만드는가. 신원이 없거나 소유자에게 그 항목이 아직 없으면 만든다. */
async function createsTopic(
    deps: MailAlertFlowDeps,
    caller: Caller,
    wanted: MailAlertTopicRow
): Promise<boolean> {
    const owner = await ownerOf(deps, caller);
    if (owner === null) return true;
    const rows = await deps.subscribers.listTopics(owner);
    return !rows.some(
        row => row.kind === wanted.kind && row.key === wanted.key
    );
}

/**
 * 종목 알림의 세부 선택 하나(범주 또는 공포 탐욕 구간), 또는 시장 공포 탐욕 알림의 구간 하나를 켜거나 끈다. 읽기-쓰기는 저장소가 구독자 행 잠금 아래에서
 * 한 번에 하므로 스위치를 연달아 눌러도 서로 덮지 않는다. 항목이 없을 때 켜면 그 하나만 고른 항목이 만들어지고(상한을
 * 센다), 고른 것이 모두 꺼지면 항목이 지워진다(받을 것이 없어지면 구독자도). 소유자와 권한은 코드 없이 항목을 더하는
 * 흐름(`addMailAlertTopicFlow`)과 같고, 메일 속 서명 링크(`link`)로는 끄기만 된다(링크의 권한은 줄이는 것뿐이다).
 */
export async function setSymbolAlertOptionFlow(
    deps: MailAlertFlowDeps,
    input: unknown,
    link: MailAlertLinkAuth | undefined
): Promise<SymbolAlertOptionResult> {
    if (!isEnabled(deps)) return { status: 'unavailable' };
    const parsed = parseAlertOptionInput(input);
    if (parsed === null || (parsed.on && link !== undefined)) {
        return { status: 'invalid' };
    }
    const caller = await resolveCaller(deps, link);
    if (parsed.on) {
        // 항목을 새로 만드는 켜기만 항목 추가 한도를 쓴다. 이미 있는 항목의 선택을 고치는 켜기는 사람이 칩을 여러 번
        // 눌러도 추가 한도(시간당 30)를 갉지 않도록 더 넓은 따로의 한도를 쓴다.
        const creates = await createsTopic(deps, caller, parsed.topic);
        const allowed = await deps.rateLimit(
            creates
                ? {
                      key: `mail-alert:topic:ip:${await deps.ipHash()}`,
                      ...MAIL_ALERT_RATE_LIMITS.topicAddPerIp,
                  }
                : {
                      key: `mail-alert:topic-option:ip:${await deps.ipHash()}`,
                      ...MAIL_ALERT_RATE_LIMITS.topicOptionPerIp,
                  }
        );
        if (!allowed) return { status: 'rate_limited' };
    }
    if (caller.kind === 'member' && parsed.on) {
        const existing = await deps.subscribers.findForMember(caller.user.id);
        if (existing === null) {
            await upsertVerifiedOnce(
                deps,
                caller.user.email,
                parsed.topic.kind === 'fear_greed' ? 'fear_greed' : 'symbol'
            );
        }
    }
    const owner = await ownerOf(deps, caller);
    if (owner === null) {
        return parsed.on ? { status: 'needs_code' } : { status: 'saved' };
    }
    const outcome = await deps.subscribers.updateTopicOptions(
        owner,
        parsed.topic,
        current => nextOptionsChange(parsed, current),
        MAIL_ALERT_MAX_TOPICS
    );
    switch (outcome.status) {
        case 'saved':
            return { status: 'saved' };
        case 'limit_reached':
            return { status: 'limit_reached' };
        case 'subscriber_missing':
            await forgetStaleCookie(deps, caller);
            return parsed.on ? { status: 'needs_code' } : { status: 'saved' };
        case 'removed':
            if (!outcome.subscriberDeleted) return { status: 'saved' };
            await forgetStaleCookie(deps, caller);
            return { status: 'subscriber_removed' };
    }
}

/** 항목 하나를 뺀다. 마지막 항목이면 구독자도 지워진다. */
export async function removeMailAlertTopicFlow(
    deps: MailAlertFlowDeps,
    topicInput: unknown,
    link: MailAlertLinkAuth | undefined
): Promise<MailAlertChangeResult> {
    const topics = parseTopics(topicInput);
    if (!isEnabled(deps)) return { status: 'unavailable' };
    if (topics.length === 0) return { status: 'invalid' };

    const caller = await resolveCaller(deps, link);
    const owner = await ownerOf(deps, caller);
    if (owner === null) return { status: 'not_found' };
    // 항목마다 뺀다. 하나라도 지웠으면 성공이고, 구독자는 마지막 항목을 뺄 때 지워진다(이미 지워진 구독자의 나머지 항목은 없어 `deleted`가 거짓이다).
    let deleted = false;
    let subscriberDeleted = false;
    for (const topic of topics) {
        const result = await deps.subscribers.removeTopic(
            owner,
            topicToRow(topic)
        );
        deleted ||= result.deleted;
        subscriberDeleted ||= result.subscriberDeleted;
    }
    if (!deleted) {
        return { status: 'not_found' };
    }
    if (subscriberDeleted) {
        await forgetStaleCookie(deps, caller);
        return { status: 'subscriber_removed' };
    }
    return { status: 'ok' };
}

/** 알림 메일을 모두 그만 받는다(구독자 삭제). */
export async function unsubscribeMailAlertFlow(
    deps: MailAlertFlowDeps,
    link: MailAlertLinkAuth | undefined
): Promise<MailAlertChangeResult> {
    if (!isEnabled(deps)) return { status: 'unavailable' };
    const caller = await resolveCaller(deps, link);
    const owner = await ownerOf(deps, caller);
    if (owner === null) return { status: 'not_found' };
    const deleted = await deps.subscribers.deleteByOwner(owner);
    if (!deleted) return { status: 'not_found' };
    await forgetStaleCookie(deps, caller);
    return { status: 'subscriber_removed' };
}

/**
 * 보유종목·관심종목 전체 받기 스위치 — 회원 것이라 회원만 바꾼다. 아직 받는 항목이 없어 구독자 행이 없는 회원이
 * 켜면 그 자리에서 계정 주소로 행을 만든다(신청 화면은 `settings`). 끄는 쪽은 행을 만들지 않는다.
 */
export async function setMailAlertIncludePortfolioFlow(
    deps: MailAlertFlowDeps,
    value: boolean
): Promise<MailAlertChangeResult> {
    if (!isEnabled(deps)) return { status: 'unavailable' };
    const caller = await resolveCaller(deps, undefined);
    if (caller.kind !== 'member') return { status: 'not_found' };
    if (
        value &&
        (await deps.subscribers.findForMember(caller.user.id)) === null
    ) {
        // 인증된 회원이 이 스위치를 직접 켜는 것이 수신 동의다(신청 화면 `settings`로 남긴다).
        await upsertVerifiedOnce(deps, caller.user.email, 'settings');
    }
    const owner = await ownerOf(deps, caller);
    if (owner === null) return { status: 'not_found' };
    const result = await deps.subscribers.setIncludePortfolio(owner, value);
    if (!result.found) return { status: 'not_found' };
    return result.subscriberDeleted
        ? { status: 'subscriber_removed' }
        : { status: 'ok' };
}

/** 저장 행 → 화면 모양. 제안 id·구독자 id 같은 화면이 몰라도 되는 값은 싣지 않는다. */
function toPriceAlertView(record: PriceAlertRecord): PriceAlertView {
    return {
        id: record.id,
        symbol: record.symbol,
        market: record.market,
        condition: record.condition,
        basis: record.basis,
        analysisAt: record.analysisAt,
        referenceClose: record.referenceClose,
        createdAt: record.createdAt,
        expiresOn: record.expiresOn,
        status: record.status,
        firedSession: record.firedSession,
        firedClose: record.firedClose,
        firedAt: record.firedAt,
    };
}

/**
 * 가격대 알림 하나를 지운다. 소유자는 항목 제거와 같은 규칙(링크 서명 → 세션 회원 → 쿠키)으로 정하고, 알림 id가
 * 그 소유자의 것이 아니면 저장소가 아무 행도 가리키지 못해 `not_found`다. 알림이 마지막 받을 것이었으면
 * 구독자도 지워진다(`subscriber_removed`).
 */
export async function cancelPriceAlertFlow(
    deps: MailAlertFlowDeps,
    alertId: unknown,
    link: MailAlertLinkAuth | undefined
): Promise<MailAlertChangeResult> {
    if (!isEnabled(deps) || !deps.priceAlertsEnabled) {
        return { status: 'unavailable' };
    }
    if (typeof alertId !== 'string' || !UUID_PATTERN.test(alertId)) {
        return { status: 'invalid' };
    }
    const caller = await resolveCaller(deps, link);
    const owner = await ownerOf(deps, caller);
    if (owner === null) return { status: 'not_found' };
    const result = await deps.priceAlerts.cancel(owner, alertId);
    if (!result.deleted) return { status: 'not_found' };
    if (result.subscriberDeleted) {
        await forgetStaleCookie(deps, caller);
        return { status: 'subscriber_removed' };
    }
    return { status: 'ok' };
}

export type MailAlertManageLoad =
    | { readonly status: 'ready'; readonly view: MailAlertManageView }
    | { readonly status: 'unidentified' }
    | { readonly status: 'unavailable' };

/**
 * 설정 화면의 현재 상태. 호출자를 알아보지 못하면 `unidentified`(메일 속 링크로 열어 달라는 안내)다. 받는 항목이
 * 아직 없는 회원은 빈 목록의 `ready`다 — 보유종목·관심종목 전체 스위치를 그 화면에서 켤 수 있어야 한다. RSC 렌더가
 * 부르므로 쿠키를 쓰지 않는다: 쿠키가 가리키는 행이 없으면(낡은 쿠키) 그대로 `unidentified`이고, 쿠키 정리는
 * 액션이 한다.
 */
export async function loadMailAlertManage(
    deps: MailAlertManageDeps,
    link: MailAlertLinkAuth | undefined
): Promise<MailAlertManageLoad> {
    if (!isEnabled(deps)) return { status: 'unavailable' };
    const caller = await resolveCaller(deps, link);
    if (caller.kind === 'anonymous' || caller.kind === 'unverified') {
        return { status: 'unidentified' };
    }
    const owner = await ownerOf(deps, caller);
    if (owner === null) return { status: 'unidentified' };
    const row =
        caller.kind === 'member'
            ? await deps.subscribers.findForMember(caller.user.id)
            : await deps.subscribers.findByOwner(owner);
    if (row === null) {
        return caller.kind === 'member'
            ? {
                  status: 'ready',
                  view: {
                      maskedEmail: maskEmail(caller.user.email),
                      topics: [],
                      includePortfolio: false,
                      priceAlerts: [],
                      firedPriceAlerts: [],
                      hasSubscriber: false,
                  },
              }
            : { status: 'unidentified' };
    }
    const rows = await deps.subscribers.listTopics(owner);
    const alerts = deps.priceAlertsEnabled
        ? (await deps.priceAlerts.listForSubscriber(owner)).map(
              toPriceAlertView
          )
        : [];
    const asOf = priceAlertAsOf(new Date());
    return {
        status: 'ready',
        view: {
            maskedEmail: maskEmail(row.email),
            topics: rows.flatMap(topicRow => rowToTopic(topicRow) ?? []),
            includePortfolio:
                caller.kind === 'member' ? row.includePortfolio : null,
            // 만료 세션을 판정하는 실행이 지났지만 아직 정리되지 않은 진행 중 알림은 더는 판정되지 않으니 보이지 않는다.
            priceAlerts: alerts.filter(
                alert =>
                    alert.status === 'active' && isPriceAlertLive(alert, asOf)
            ),
            firedPriceAlerts: alerts
                .filter(alert => alert.status === 'fired')
                .toSorted(
                    (a, b) =>
                        (b.firedAt?.getTime() ?? 0) -
                        (a.firedAt?.getTime() ?? 0)
                ),
            hasSubscriber: true,
        },
    };
}
