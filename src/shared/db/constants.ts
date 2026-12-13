import type { Tier } from '@y0ngha/siglens-core';

/** user `tier` 컬럼의 enum 값. `satisfies`로 core의 `Tier` 유니온과 어긋나면 컴파일이 실패하게 묶는다. */
export const USER_TIER_VALUES = [
    'free',
    'member',
    'pro',
] as const satisfies readonly Tier[];

/**
 * DB `oauth_provider` enum 값의 미러 — 로그인 가능한 provider 목록이 아니다(`SupportedOAuthProvider` 참고).
 * `kakao`는 코드가 삭제된 레거시 값이다. 2026-04-30~05-03 master에서 활성화된 적이 있어
 * `oauth_accounts`에 행이 남아 있을 수 있으므로 enum에서 빼지 않는다(enum 값 제거는 타입 재생성 필요).
 *
 * 왜 `shared/lib/types.ts`가 아니라 여기에 두나: `funnelEvents.ts`가 이 파일을 import하고
 * `types.ts`가 다시 `funnelEvents.ts`를 import하므로, 여기서 `types.ts`를 import하면
 * 타입 import 순환이 생긴다.
 */
export type OAuthProvider = 'google' | 'kakao' | 'apple';

/** `oauth_provider` Postgres enum values. `kakao`는 레거시 값이다 — `OAuthProvider` 주석 참고. */
export const OAUTH_PROVIDER_VALUES = [
    'google',
    'kakao',
    'apple',
] as const satisfies readonly OAuthProvider[];

/** `terms` 테이블이 구분하는 약관 문서 종류. */
export const TERMS_KIND_VALUES = ['privacy', 'tos'] as const;
export type TermsKind = (typeof TERMS_KIND_VALUES)[number];

/**
 * 메일 리포트 수신을 마지막으로 켠 화면. `email_report_subscriptions.consent_source` 컬럼의 허용 값이며
 * (마이그레이션 CHECK와 같다), 정책 문서의 "수신에 동의한 화면"과 짝이다.
 */
export const EMAIL_REPORT_CONSENT_SOURCE_VALUES = [
    'settings',
    'signup_email',
    'signup_oauth',
] as const;
export type EmailReportConsentSource =
    (typeof EMAIL_REPORT_CONSENT_SOURCE_VALUES)[number];

/**
 * 알림 메일 신청 화면(`mail_alert_subscribers.consent_source`)의 허용 값 — 마이그레이션 CHECK와 같다.
 * `schema.ts`는 entities를 import할 수 없어 여기에 두고, 이 값들이 `entities/mail-alert/model.ts`의
 * 유니온과 같은지는 `src/shared/db/__tests__/mailAlertSchema.test.ts`가 고정한다.
 */
export const MAIL_ALERT_CONSENT_SOURCE_VALUES = [
    'symbol',
    'fear_greed',
    'signal_hub',
    'settings',
    'agent_chat',
    /** 매일 시장 글 화면(`/market/daily`)에서 신청한 아침 시장 요약 메일. */
    'market_daily',
] as const;
export type MailAlertConsentSourceValue =
    (typeof MAIL_ALERT_CONSENT_SOURCE_VALUES)[number];

/**
 * 정기 리포트에서 회원이 종목마다 직접 고른 보기(`email_report_symbol_prefs.mode`)의 허용 값 — 마이그레이션 CHECK와
 * 같다. `detail`은 상세 카드, `summary`는 요약 표다.
 */
export const EMAIL_REPORT_SYMBOL_MODE_VALUES = ['detail', 'summary'] as const;
export type EmailReportSymbolMode =
    (typeof EMAIL_REPORT_SYMBOL_MODE_VALUES)[number];

/** `mail_alert_topics.kind`의 허용 값 — 마이그레이션 CHECK와 같다. */
export const MAIL_ALERT_TOPIC_KIND_VALUES = [
    'symbol',
    'signal',
    'fear_greed',
    'symbol_fear_greed',
    /** 아침 미국 증시 마감 요약(키는 시장 `us`). */
    'market_wrap',
] as const;
export type MailAlertTopicKindValue =
    (typeof MAIL_ALERT_TOPIC_KIND_VALUES)[number];

/**
 * `mail_alert_topics.options`에 저장되는 세부 선택. `symbol` 항목은 `categories`(추세, 가격대, 매매 계획, 매수 신호, 매도
 * 신호), `symbol_fear_greed` 항목은 `zones`(공포 탐욕 5단계 라벨)를 쓴다. 값 문자열의 허용 목록은 `shared/db`가 알지
 * 못하는 도메인 값이라 항목을 읽는 `mail-alert` 엔티티가 검증한다.
 */
export interface MailAlertTopicOptionsRecord {
    categories?: string[];
    zones?: string[];
}

/** `mail_alert_deliveries.status`의 허용 값 — 마이그레이션 CHECK와 같다. */
/** `mail_unsubscribe_events.kind`: 항목 하나만 뺐는가(`topic`), 구독자 전체를 지웠는가(`all`). */
export const MAIL_UNSUBSCRIBE_KIND_VALUES = ['topic', 'all'] as const;
export type MailUnsubscribeKind = (typeof MAIL_UNSUBSCRIBE_KIND_VALUES)[number];

/** 수신 거부 집계 행을 남기는 기간(일). 지난 행은 메일 알림 정리 크론이 지운다. */
export const MAIL_UNSUBSCRIBE_RETENTION_DAYS = 400;

export const MAIL_ALERT_DELIVERY_STATUS_VALUES = [
    'pending',
    'sent',
    'failed',
] as const;

/**
 * 알림 메일의 발송 회차(`mail_alert_deliveries.edition`의 허용 값, 마이그레이션 CHECK와 같다). 시장마다 그 장이
 * 끝난 뒤 한 번 보낸다. 회차를 거르는 순서도 이 목록이다.
 *
 * - `morning`: 미국 장(신호·달라진 점·가격대 알림·미국 공포 탐욕·아침 시장 요약)과 크립토 공포 탐욕. 한국 시간 아침이다.
 * - `kr_close`: 한국 장(신호·달라진 점·가격대 알림·한국 공포 탐욕). 한국 장 마감 뒤 같은 날 저녁이다.
 */
export const MAIL_ALERT_EDITION_VALUES = ['morning', 'kr_close'] as const;
export type MailAlertEditionValue = (typeof MAIL_ALERT_EDITION_VALUES)[number];

/** `price_alerts.market`의 허용 값 — 마이그레이션 CHECK와 같다. */
export const PRICE_ALERT_MARKET_VALUES = ['us', 'kr'] as const;
export type PriceAlertMarketValue = (typeof PRICE_ALERT_MARKET_VALUES)[number];

/** `price_alerts.condition`의 허용 값 — 마이그레이션 CHECK와 같다. */
export const PRICE_ALERT_CONDITION_VALUES = [
    'enter_zone',
    'close_below',
    'close_above',
] as const;
export type PriceAlertConditionValue =
    (typeof PRICE_ALERT_CONDITION_VALUES)[number];

/** `price_alerts.approach`의 허용 값(구간 알림에만 쓴다) — 마이그레이션 CHECK와 같다. */
export const PRICE_ALERT_APPROACH_VALUES = [
    'from_above',
    'from_below',
] as const;
export type PriceAlertApproachValue =
    (typeof PRICE_ALERT_APPROACH_VALUES)[number];

/** `price_alerts.basis`의 허용 값 — 마이그레이션 CHECK와 같다. */
export const PRICE_ALERT_BASIS_VALUES = [
    'analysis_entry_zone',
    'analysis_invalidation',
    'price_level',
] as const;
export type PriceAlertBasisValue = (typeof PRICE_ALERT_BASIS_VALUES)[number];

/** `price_alerts.status`의 허용 값 — 마이그레이션 CHECK와 같다. */
export const PRICE_ALERT_STATUS_VALUES = ['active', 'fired'] as const;
export type PriceAlertStatusValue = (typeof PRICE_ALERT_STATUS_VALUES)[number];

/** `signal_scan_cursors.last_outcome`의 허용 값 — 마이그레이션 CHECK와 같다. */
export const SIGNAL_SCAN_OUTCOME_VALUES = [
    'recorded',
    'failed',
    'stale',
] as const;
export type SignalScanOutcome = (typeof SIGNAL_SCAN_OUTCOME_VALUES)[number];

/** `market_articles.kind`의 허용 값 — 마이그레이션 CHECK와 같다. */
export const MARKET_ARTICLE_KIND_VALUES = [
    'close',
    'preopen',
    'issue',
] as const;
export type MarketArticleKindValue =
    (typeof MARKET_ARTICLE_KIND_VALUES)[number];

/** `market_articles.market`의 허용 값 — 마이그레이션 CHECK와 같다. */
export const MARKET_ARTICLE_MARKET_VALUES = ['us', 'kr'] as const;
export type MarketArticleMarketValue =
    (typeof MARKET_ARTICLE_MARKET_VALUES)[number];

/** `market_articles.status`의 허용 값 — 마이그레이션 CHECK와 같다. */
export const MARKET_ARTICLE_STATUS_VALUES = [
    'published',
    'data_only',
    'failed',
] as const;
export type MarketArticleStatusValue =
    (typeof MARKET_ARTICLE_STATUS_VALUES)[number];

/** `market_news.scope`의 허용 값 — 마이그레이션 CHECK와 같다. 뉴스 카드 분석이 정한다(없으면 NULL). */
export const MARKET_NEWS_SCOPE_VALUES = ['market', 'sector', 'single'] as const;
export type MarketNewsScopeValue = (typeof MARKET_NEWS_SCOPE_VALUES)[number];

/** `market_news.topic`과 `market_issues.topic`의 허용 값 — 마이그레이션 CHECK와 같다. */
export const MARKET_ISSUE_TOPIC_VALUES = [
    'monetary_policy',
    'macro_surprise',
    'fiscal',
    'trade_sanctions',
    'war_conflict',
    'financial_system',
    'market_structure',
    'megacap',
    'crypto',
    'other',
] as const;
export type MarketIssueTopicValue = (typeof MARKET_ISSUE_TOPIC_VALUES)[number];

/** `market_issues.stage`·`market_issue_events.stage`의 허용 값 — 마이그레이션 CHECK와 같다. */
export const MARKET_ISSUE_STAGE_VALUES = [
    'start',
    'escalate',
    'ease',
    'end',
] as const;
export type MarketIssueStageValue = (typeof MARKET_ISSUE_STAGE_VALUES)[number];

/** `market_issues.status`의 허용 값 — 마이그레이션 CHECK와 같다. */
export const MARKET_ISSUE_STATUS_VALUES = [
    'candidate',
    'published',
    'retired',
] as const;
export type MarketIssueStatusValue =
    (typeof MARKET_ISSUE_STATUS_VALUES)[number];

/** 공유 가능한 분석 종류 — Postgres enum이자 UI 판별자로 함께 쓴다. */
export const SHAREABLE_KIND_VALUES = [
    'chart',
    'overall',
    'news',
    'fundamental',
    'financials',
    'congress',
    'options',
    'fear-greed',
] as const;
export type ShareableKind = (typeof SHAREABLE_KIND_VALUES)[number];

/** 종목 심볼 컬럼(`varchar`)의 길이. 스키마와 입력 검증기가 같은 값을 쓰도록 여기서 내보낸다. */
export const SYMBOL_MAX_LENGTH = 32;
