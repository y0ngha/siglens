import type { FearGreedLabel, SignalType, Trend } from '@y0ngha/siglens-core';
import type { SignalHistoryMarket } from '@/entities/signal-history/types';
import type {
    PriceAlertConditionRecord,
    PriceAlertRecord,
} from '@/shared/db/types';

/** 공포·탐욕 알림을 받을 수 있는 시장. 크립토 지수는 있지만 크립토 종목은 v1에서 알리지 않는다. */
export type MailAlertFearGreedMarket = 'us' | 'kr' | 'crypto';

/**
 * 종목 알림(`symbol` 항목)이 말하는 변화의 범주. 사용자가 범주마다 켜고 끈다.
 *
 * - `trend`: 추세가 바뀜. `level`: 종가가 AI 분석의 지지선·저항선을 넘음. `plan`: 진입 구간에 들어오거나 벗어남, 무효화
 *   기준에 닿음(`plan_zone`, `plan_stopped`). `bullish`·`bearish`: 새로 잡힌 신호 가운데 매수 쪽·매도 쪽(방향은 코어 탐지기가
 *   정한 `direction` 그대로다).
 */
export type SymbolAlertCategory =
    | 'trend'
    | 'level'
    | 'plan'
    | 'bullish'
    | 'bearish';

/** 받을 항목 하나. 화면마다 자기 대상만 구독한다. */
export type MailAlertTopic =
    /**
     * 대문자 정규형(관심종목과 같다). 미국·한국 주식과 ETF. `categories`는 받을 범주이고 `undefined`면 모든 범주다(세부
     * 선택이 생기기 전에 신청한 기존 구독자).
     */
    | {
          readonly kind: 'symbol';
          readonly symbol: string;
          readonly categories?: readonly SymbolAlertCategory[];
      }
    /** 신호별 종목 페이지가 여는 신호 유형 중 하나(`MAIL_ALERT_SIGNAL_TYPES`). */
    | { readonly kind: 'signal'; readonly signalType: SignalType }
    /** 시장 공포 탐욕 지수가 고른 구간에 들어설 때. `zones`가 `undefined`면 극단 구간(극단적 공포, 극단적 탐욕)이다. */
    | {
          readonly kind: 'fear_greed';
          readonly market: MailAlertFearGreedMarket;
          readonly zones?: readonly FearGreedLabel[];
      }
    /**
     * 종목 하나의 공포 탐욕 지수가 고른 구간에 들어설 때. 대상은 `symbol`과 같다(미국·한국 주식과 ETF). `zones`가
     * `undefined`면 극단 구간(극단적 공포, 극단적 탐욕)이다.
     */
    | {
          readonly kind: 'symbol_fear_greed';
          readonly symbol: string;
          readonly zones?: readonly FearGreedLabel[];
      }
    /** 아침 미국 증시 마감 요약. 지금은 미국 하나다(키 `us`). */
    | {
          readonly kind: 'market_wrap';
          readonly market: MailAlertMarketWrapMarket;
      };

/** 아침 시장 요약 메일을 받을 수 있는 시장. */
export type MailAlertMarketWrapMarket = 'us';

/** 처음 신청한 화면. `mail_alert_subscribers.consent_source`의 허용 값과 같다. */
export type MailAlertConsentSource =
    | 'symbol'
    | 'fear_greed'
    | 'signal_hub'
    | 'settings'
    /** 시그렌즈 AI 대화에서 만든 가격대 알림. */
    | 'agent_chat'
    /** 매일 시장 글 화면(`/market/daily`)에서 신청한 아침 시장 요약 메일. */
    | 'market_daily';

/** 메일 한 통에 실리는 항목. `section`은 "담은 종목"(mine)과 "신호별 새 종목"(hub)을 가른다. */
export type MailAlertItem =
    | {
          readonly kind: 'signal';
          readonly section: 'mine' | 'hub';
          readonly market: SignalHistoryMarket;
          readonly symbol: string;
          readonly name: string | null;
          readonly signalType: SignalType;
          readonly sessionDate: string;
          readonly changePercent: number | null;
      }
    | {
          readonly kind: 'fear_greed';
          readonly market: MailAlertFearGreedMarket;
          readonly zone: FearGreedLabel;
          readonly date: string;
          readonly score: number;
      }
    | {
          readonly kind: 'symbol_fear_greed';
          readonly market: SignalHistoryMarket;
          readonly symbol: string;
          readonly zone: FearGreedLabel;
          /** 구간에 들어선 세션 날짜(`YYYY-MM-DD`). */
          readonly date: string;
          readonly score: number;
      }
    | MailAlertMarketWrapItem
    | MailAlertChangeItem;

/** 아침 요약 메일 표의 한 줄이 가리키는 값. 이름은 템플릿이 카탈로그 키로 옮긴다. */
export const MARKET_WRAP_ROW_KEYS = [
    'spx',
    'nasdaq',
    'dow',
    'russell',
    'vix',
    'us10y',
    'gold',
] as const;
export type MarketWrapRowKey = (typeof MARKET_WRAP_ROW_KEYS)[number];

/** 아침 요약 표의 한 줄. 값은 스냅샷 그대로이고(`us10y`만 %, 나머지는 시세), 등락률을 모르는 줄은 `null`이다. */
export interface MarketWrapMailRow {
    readonly key: MarketWrapRowKey;
    readonly value: number;
    readonly changePct: number | null;
}

/** 다음 거래일 일정 한 줄. 시각은 한국 시간이다(`kstDate`는 `YYYY-MM-DD`, `timeKst`는 `HH:mm`). 템플릿이 날짜를 항상 붙인다. */
export interface MarketWrapMailScheduleRow {
    readonly kstDate: string;
    readonly timeKst: string;
    readonly label: string;
}

/**
 * 아침 요약 메일의 시장 기대 한 줄: 다음 FOMC에서 가장 높은 결과의 확률. 글을 쓸 때 저장한 시장 기대(스냅샷 v3)에서 옮긴다.
 * `steps`는 현재 상단에서 몇 칸(25bp) 움직이나(인상 양수, 동결 0)이고, `sourceKind`가 "금리 선물"인지 "예측시장 참가자 전망"인지
 * 정한다. 문장은 템플릿이 카탈로그로 만든다.
 */
export interface MarketWrapMailExpectation {
    readonly steps: number;
    /** 25bp를 넘는 폭이라 `steps`가 최소값. */
    readonly over: boolean;
    /** 5%p 단위(0~100). */
    readonly pct: number;
    readonly sourceKind: 'futures' | 'prediction_market';
}

/** 아침 메일에 싣는 주요 이슈 한 줄: 제목과 이슈 페이지 슬러그. 글에 박제된 이슈에서 옮긴다. */
export interface MarketWrapMailIssue {
    readonly slug: string;
    readonly title: string;
}

/** 아침 메일에 싣는 실적 한 줄: 종목(`이름 (코드)`)과 코드가 만든 문장 재료(`주당순이익 …, 정규장 +3.20%`). 모델 글이 아니다. */
export interface MarketWrapMailEarning {
    readonly label: string;
    readonly detail: string;
}

/** 아침 메일에 싣는 발언 한 줄: 인물, 그 인물을 말하는 저장된 기사 요약의 첫 문장, 매체. 모델 글이 아니다. */
export interface MarketWrapMailRemark {
    readonly speaker: string;
    readonly summary: string;
    readonly outlet: string;
}

/**
 * 아침 미국 증시 마감 요약(`market_wrap`) 한 건. 마감 글(`market_articles`)의 표 스냅샷이 숫자의 유일한 출처이고
 * `summary`는 글의 서술 요약이다 — 서술이 없는 글(`data_only`)은 `null`이라 표만 나간다.
 */
export interface MailAlertMarketWrapItem {
    readonly kind: 'market_wrap';
    readonly market: MailAlertMarketWrapMarket;
    /** 마감한 미국 세션의 ET 날짜(`YYYY-MM-DD`). */
    readonly sessionDate: string;
    readonly title: string;
    /** 줄바꿈(`\n`)이 들어 있을 수 있다. */
    readonly summary: string | null;
    /** 스냅샷에 있는 줄만(없는 값은 줄을 만들지 않는다). */
    readonly rows: readonly MarketWrapMailRow[];
    /** 다음 거래일 지표 일정, 최대 `MAIL_ALERT_MARKET_WRAP_MAX_SCHEDULE`줄. */
    readonly nextSession: readonly MarketWrapMailScheduleRow[];
    /** 다음 FOMC의 시장 기대 한 줄. 글에 시장 기대가 없으면(v1·v2 글, 못 모은 글) `null`이고 줄을 싣지 않는다. */
    readonly expectation: MarketWrapMailExpectation | null;
    /** 글을 쓸 때 활성이던 공개 이슈, 최대 `MAIL_ALERT_MARKET_WRAP_MAX_ISSUES`줄. 없으면 빈 배열이고 줄을 싣지 않는다. */
    readonly issues: readonly MarketWrapMailIssue[];
    /** 그날 나온 주요 기업 실적, 최대 `MAIL_ALERT_MARKET_WRAP_MAX_EARNINGS`줄. 없으면(옛 글 포함) 빈 배열이고 블록을 싣지 않는다. */
    readonly earnings: readonly MarketWrapMailEarning[];
    /** 그날 인물 발언, 최대 `MAIL_ALERT_MARKET_WRAP_MAX_REMARKS`줄. 없으면 빈 배열이고 블록을 싣지 않는다. */
    readonly remarks: readonly MarketWrapMailRemark[];
    /** 글 주소(사이트 상대 경로). */
    readonly url: string;
}

/**
 * 종목의 달라진 점 하나(코어가 두 종가 사이를 읽은 결과를 메일이 말하는 모양으로 옮긴 것). 가격은 그 분석이 만든
 * 값 그대로이고, `analyzedAt`은 그 값을 낸 시그렌즈 AI 분석의 시각(ISO)이다 — 줄마다 근거 날짜를 적는다(CS-18).
 * 추세는 두 종가의 판정만 말한다(분석이 보여 준 추세와 무관한 계산값).
 */
export type MailAlertChange =
    | {
          readonly kind: 'trend';
          readonly from: Trend;
          readonly to: Trend;
      }
    | {
          readonly kind: 'level';
          readonly side: 'support' | 'resistance';
          /** `down`: 종가가 선의 아래쪽(지지선은 이하)으로, `up`: 위쪽(저항선은 이상)으로 옮겨 갔다. */
          readonly direction: 'down' | 'up';
          readonly price: number;
          /**
           * 같은 종목·같은 변 `side`·같은 `direction`으로 같은 날 함께 넘은 다른 선들(`mergeOverlappingChanges`가 한 줄로 합친다).
           * 없으면 `price` 하나만 넘은 것이다. 줄은 `price`와 이 값을 쉼표로 이어 말한다.
           */
          readonly alsoPrices?: readonly number[];
          readonly close: number;
          readonly analyzedAt: string;
      }
    | {
          readonly kind: 'plan_zone';
          readonly position: 'in_zone' | 'above_zone' | 'below_zone';
          readonly low: number;
          readonly high: number;
          readonly close: number;
          readonly analyzedAt: string;
      }
    | {
          readonly kind: 'plan_stopped';
          readonly stop: number;
          readonly close: number;
          readonly analyzedAt: string;
      };

/** "담은 종목에서 달라진 점"의 한 줄: 추세, 지지·저항선, 진입 구간·무효화 기준의 변화. */
export interface MailAlertChangeItem {
    readonly kind: 'change';
    readonly section: 'mine';
    readonly market: SignalHistoryMarket;
    readonly symbol: string;
    readonly name: string | null;
    /** 그 종가의 세션 날짜(`YYYY-MM-DD`). */
    readonly sessionDate: string;
    readonly change: MailAlertChange;
}

/** 메일에 실리는 신호 줄. */
export type MailAlertSignalItem = Extract<MailAlertItem, { kind: 'signal' }>;

/** "담은 종목" 섹션의 줄: 새 신호 아니면 달라진 점. */
export type MailAlertMineItem = MailAlertSignalItem | MailAlertChangeItem;

/** 메일에 실리는 공포·탐욕 극단 구간 진입 줄. */
export type MailAlertFearGreedItem = Extract<
    MailAlertItem,
    { kind: 'fear_greed' }
>;

/** 메일에 실리는 종목 공포·탐욕 극단 구간 진입 줄. */
export type MailAlertSymbolFearGreedItem = Extract<
    MailAlertItem,
    { kind: 'symbol_fear_greed' }
>;

/** 종목 화면의 알림 패널이 켜고 끄는 두 가지. `signals`는 추세·주요 신호(`symbol` 항목), `fearGreed`는 종목 공포 탐욕(`symbol_fear_greed` 항목)이다. */
export type SymbolMailAlertKind = 'signals' | 'fearGreed';

/**
 * 종목 화면의 알림 버튼과 패널이 읽는 이 종목의 상태. 주소는 가린 모양만 내려간다.
 *
 * - `new`: 코드로 주소를 확인해야 한다(처음인 비회원, 이메일 인증 전 회원은 `accountEmail`이 채워진다).
 * - `ready`: 코드 없이 켜고 끌 수 있다(이메일이 인증된 회원이거나 같은 브라우저에서 신청한 주소). `owner`는 설정
 *   화면이 어디인지 가른다 — 회원은 메일 설정, 비회원은 알림만 있는 설정 화면이다.
 */
export type SymbolMailAlertState =
    | { readonly status: 'unavailable' }
    | {
          readonly status: 'new';
          readonly accountEmail: string | null;
      }
    | {
          readonly status: 'ready';
          readonly owner: 'member' | 'guest';
          readonly maskedEmail: string;
          readonly signals: boolean;
          readonly fearGreed: boolean;
          /** 켜 둔 종목 알림 범주(`signals`가 꺼져 있으면 빈 배열). */
          readonly categories: readonly SymbolAlertCategory[];
          /** 받을 공포 탐욕 구간(`fearGreed`가 꺼져 있으면 빈 배열). */
          readonly fearGreedZones: readonly FearGreedLabel[];
          /**
           * "보유종목과 관심종목 전체" 알림이 켜져 있는지(회원만, 비회원은 늘 `false`). 켜져 있으면 관심종목에 담은
           * 이 종목도 그 알림이 덮는다.
           */
          readonly portfolio: boolean;
      };

/**
 * 공포 탐욕 알림 패널(홈, 공포 탐욕 지수 화면)이 읽는 시장별 상태. 소유자 규칙은 종목 상태(`SymbolMailAlertState`)와 같다.
 */
export type FearGreedMailAlertState =
    | { readonly status: 'unavailable' }
    | {
          readonly status: 'new';
          readonly accountEmail: string | null;
      }
    | {
          readonly status: 'ready';
          readonly owner: 'member' | 'guest';
          readonly maskedEmail: string;
          /** 물어본 시장마다 받는 구간. 빈 배열이면 그 시장은 받지 않는다. */
          readonly zones: Readonly<
              Partial<
                  Record<MailAlertFearGreedMarket, readonly FearGreedLabel[]>
              >
          >;
      };

/**
 * 대화상자가 열릴 때 서버가 알려 주는 이 화면 항목의 상태. 주소는 가린 모양(`maskEmail`)만 내려간다.
 *
 * - `new`: 코드로 주소를 확인해야 한다. 이메일 인증 전 회원이면 `accountEmail`이 채워져 그 주소를 고정해 보여 준다.
 * - `member`: 이메일이 인증된 회원 — 코드 없이 받을 수 있다.
 * - `known`: 같은 브라우저에서 이미 신청한 주소(서명된 쿠키)로 이 항목만 더한다.
 * - `subscribed`: 이 항목은 이미 받고 있다.
 */
export type MailAlertState =
    | { readonly status: 'unavailable' }
    | { readonly status: 'new'; readonly accountEmail: string | null }
    | { readonly status: 'member'; readonly maskedEmail: string }
    | { readonly status: 'known'; readonly maskedEmail: string }
    | { readonly status: 'subscribed'; readonly maskedEmail: string };

/**
 * 종목 알림의 세부 선택 하나를 켜거나 끈 결과. `subscriber_removed`는 마지막 받을 것을 꺼서 구독자 행이 지워졌다는 뜻이다.
 * `needs_code`는 이 브라우저의 신청 기록이 없어 주소 확인부터 해야 한다는 뜻이다.
 */
export type SymbolAlertOptionResult =
    | { readonly status: 'saved' }
    | { readonly status: 'subscriber_removed' }
    | {
          readonly status:
              | 'invalid'
              | 'unavailable'
              | 'needs_code'
              | 'limit_reached'
              | 'rate_limited';
      };

/** 코드 요청(1단계) 결과. `invalid_email`만 형식 오류이고, 주소·계정 존재 여부는 어느 상태에도 드러나지 않는다. */
export type MailAlertRequestCodeState =
    | { readonly status: 'idle' }
    | { readonly status: 'code_sent'; readonly email: string }
    | { readonly status: 'invalid_email' }
    | { readonly status: 'rate_limited' }
    | { readonly status: 'unavailable' };

/** 코드 확인(2단계) 결과. */
export type MailAlertConfirmState =
    | { readonly status: 'idle' }
    | {
          readonly status: 'subscribed';
          readonly maskedEmail: string;
          /**
           * 확인한 주소가 이 브라우저에서 로그인하지 않은 회원 계정에 연결돼 있다. 그 행은 회원 세션으로만 고칠 수 있어
           * (비회원 쿠키는 연결된 행을 가리키지 못한다) 화면은 스위치 대신 로그인 안내를 보인다. 코드를 받아 주소 주인임을
           * 확인한 뒤에만 오는 값이라 계정이 있는지를 남에게 알리지 않는다.
           */
          readonly signInToManage: boolean;
      }
    | {
          readonly status:
              | 'wrong_code'
              | 'expired'
              | 'too_many'
              | 'rate_limited'
              | 'limit_reached'
              | 'invalid'
              | 'unavailable';
      };

/** 코드 없이 항목을 더한 결과. `needs_code`는 코드 확인부터 해야 한다는 뜻이다. */
export type MailAlertAddResult =
    | { readonly status: 'subscribed'; readonly maskedEmail: string }
    | {
          readonly status:
              | 'needs_code'
              | 'limit_reached'
              | 'rate_limited'
              | 'invalid'
              | 'unavailable';
      };

/** 항목 하나 제거, 모두 그만 받기, 보유 종목 스위치 결과. */
export interface MailAlertChangeResult {
    readonly status:
        | 'ok'
        | 'subscriber_removed'
        | 'not_found'
        | 'invalid'
        | 'unavailable';
}

/** 메일 속 링크가 싣는 서명된 구독자 id. 없으면 세션이나 쿠키로 소유자를 정한다. */
export interface MailAlertLinkAuth {
    readonly s: string;
    readonly sig: string;
}

/** 설정 화면이 그리는 구독자의 현재 항목. */
export interface MailAlertManageView {
    readonly maskedEmail: string;
    readonly topics: readonly MailAlertTopic[];
    /** 회원일 때만 스위치가 의미 있다. */
    readonly includePortfolio: boolean | null;
    /** 살아 있는 가격대 알림(진행 중, 만료 세션을 판정하는 실행 전까지). 공개 전이면 비어 있다. */
    readonly priceAlerts: readonly PriceAlertView[];
    /** 알린 지 얼마 안 된 가격대 알림(보존 기간 안, 최근 순). */
    readonly firedPriceAlerts: readonly PriceAlertView[];
    /**
     * 구독자 행이 있는지. 받는 항목이 없어도(알린 가격대 알림만 남은 비회원 등) 행이 있으면 "알림 모두 끄기"로 신청
     * 정보를 지울 수 있어야 한다. 아직 행이 없는 회원만 `false`다.
     */
    readonly hasSubscriber: boolean;
}

/** 가격대 알림이 읽는 가격의 출처. DB `price_alerts.basis`의 허용 값과 같다. */
export type PriceAlertBasis =
    | 'analysis_entry_zone'
    | 'analysis_invalidation'
    | 'price_level';

/**
 * 알림 조건의 DB 모양. core의 `PriceLevelCondition`과 같은 세 모양이지만 `shared/db`가 core를 import하지
 * 않으려고 저장 계층 타입을 그대로 쓴다(이름 하나로 두 계층이 같은 모양을 본다).
 */
export type PriceAlertCondition = PriceAlertConditionRecord;

/** 화면과 메일이 그리는 가격대 알림 한 건. */
export interface PriceAlertView {
    readonly id: string;
    readonly symbol: string;
    readonly market: PriceAlertRecord['market'];
    readonly condition: PriceAlertCondition;
    readonly basis: PriceAlertBasis;
    /** 기준이 된 AI 분석 시각. 가격을 직접 말한 알림은 null. */
    readonly analysisAt: Date | null;
    readonly referenceClose: number;
    readonly createdAt: Date;
    /** 만료 세션: 그 시장에서 마지막으로 종가를 판정하는 세션의 날짜(한국 날짜가 아니다). */
    readonly expiresOn: string;
    readonly status: PriceAlertRecord['status'];
    readonly firedSession: string | null;
    readonly firedClose: number | null;
    /** 알림 메일을 선점한 시각(DB 시계). 알리지 않은 알림은 null. */
    readonly firedAt: Date | null;
}

/** 분할 등으로 가격 기준이 달라져 끝낸 가격대 알림을 알리는 줄. */
export interface MailAlertVoidedPriceAlertItem {
    readonly kind: 'price_alert_voided';
    readonly alertId: string;
    readonly symbol: string;
}

/** 메일에 실리는 가격대 알림 줄. 조건을 충족한 첫 종가와 그 세션을 함께 든다. */
export interface MailAlertPriceAlertItem {
    readonly kind: 'price_alert';
    readonly alertId: string;
    readonly symbol: string;
    readonly market: PriceAlertRecord['market'];
    readonly condition: PriceAlertCondition;
    readonly basis: PriceAlertBasis;
    readonly analysisAt: Date | null;
    readonly referenceClose: number;
    readonly createdAt: Date;
    /** 조건을 처음 충족한 종가의 세션(`YYYY-MM-DD`)과 그 종가. */
    readonly firedSession: string;
    readonly firedClose: number;
    /**
     * 구간 알림에서 그 종가가 구간의 어디에 있는지(코어 판정 그대로). 구간 안이면 `inside`, 구간을 건너뛰어
     * 아래·위에서 마감했으면 `below`·`above`. 구간이 아닌 알림은 `null`.
     */
    readonly zonePosition: 'inside' | 'below' | 'above' | null;
}

/**
 * 시그렌즈 AI 대화가 만든 가격대 알림 제안. 서명된 토큰이 담는 값이자 카드가 그리는 값이다. 서버가 쓰는 곳은
 * 한 곳(`proposePriceAlert` 도구)이고, 만들기 버튼이 누르는 액션이 서명·만료·소유자를 확인한 뒤에야 DB에 쓴다.
 * 모델이 쓴 자유 문구는 담지 않는다 — 가격은 분석·시세·사용자가 말한 숫자에서만 온다.
 */
export interface PriceAlertProposal {
    /** 같은 제안을 두 번 눌러도 알림이 하나만 생기게 하는 id(`price_alerts.proposal_id`). */
    readonly proposalId: string;
    /** 제안을 받은 호출자의 서명된 해시. 다른 브라우저로 복사한 토큰이 아무것도 만들지 못하게 한다. */
    readonly subject: string;
    readonly symbol: string;
    readonly market: PriceAlertRecord['market'];
    readonly condition: PriceAlertCondition;
    readonly basis: PriceAlertBasis;
    /** 가격대가 나온 AI 분석의 `analyzedAt`(ISO). 직접 말한 가격이면 null. */
    readonly analysisAt: string | null;
    /**
     * `startsAfterSession` 세션의 종가(장중이면 전일 종가). 발송기의 분할 판정이 지금 읽은 일봉의 그 세션 종가와 견주는
     * 값이라 장중 시세가 아니라 마감 종가여야 한다 — 하루 +70% 같은 등락이 분할로 오인되지 않는다.
     */
    readonly referenceClose: number;
    /** 알림을 제안할 때 읽은 시세의 시각(ISO). 공급자가 시각을 주지 않으면 null. */
    readonly quoteAt: string | null;
    /** 만들 때 마지막으로 마감된 세션(`YYYY-MM-DD`). 그 뒤 종가만 판정한다. */
    readonly startsAfterSession: string;
    /** 종가를 판정하는 마지막 세션(`YYYY-MM-DD`). */
    readonly expiresOn: string;
    /** 제안이 만료되는 시각(unix 초). */
    readonly exp: number;
}

/** 만든 알림에 실제로 저장된 조건과 마지막 판정 세션(`YYYY-MM-DD`). */
export interface PriceAlertStoredTerms {
    readonly condition: PriceAlertCondition;
    readonly expiresOn: string;
}

/**
 * 만든 알림을 어디서 관리하는지. `member`는 siglens.io에 로그인한 회원이라 알림 메일 설정 화면이 알아본다. `guest`는 쿠키가
 * ai 호스트에만 있어 siglens.io에서는 알아볼 수 없으므로 메일 속 설정 링크로 관리한다.
 */
export type PriceAlertOwnerKind = 'member' | 'guest';

/**
 * 카드가 열릴 때의 상태. `ready`는 누르면 만들 수 있다는 뜻이고 `mode`가 어떻게 만드는지 가른다:
 * `member`(이메일이 인증된 회원) · `known`(같은 브라우저에서 이미 신청한 주소) · `new`(코드로 주소를 확인해야 한다).
 */
export type PriceAlertProposalState =
    | {
          readonly status: 'ready';
          readonly mode: 'member' | 'known';
          readonly maskedEmail: string;
      }
    | {
          readonly status: 'ready';
          readonly mode: 'new';
          /** 이메일 인증 전 회원이면 계정 주소 — 입력 칸에 채워 고정한다. */
          readonly accountEmail: string | null;
      }
    | {
          readonly status: 'created';
          readonly maskedEmail: string;
          readonly owner: PriceAlertOwnerKind;
          /** 저장된 알림의 값. 만든 시각에 다시 계산되므로 제안과 다를 수 있어, 카드는 이 값을 보인다. */
          readonly stored: PriceAlertStoredTerms;
      }
    | {
          readonly status:
              | 'exists'
              | 'limit_reached'
              | 'proposal_expired'
              | 'proposal_stale'
              | 'already_met'
              | 'invalid'
              | 'unavailable';
      };

/** 만들기 버튼 결과. `needs_code`는 이 브라우저에 확인된 주소가 없다는 뜻이라 코드 확인부터 해야 한다. */
export type PriceAlertCreateResult =
    | {
          readonly status: 'created';
          readonly maskedEmail: string;
          readonly owner: PriceAlertOwnerKind;
          /** 저장된 알림의 값. 만든 시각에 다시 계산되므로 제안과 다를 수 있어, 카드는 이 값을 보인다. */
          readonly stored: PriceAlertStoredTerms;
      }
    | {
          readonly status:
              | 'exists'
              | 'limit_reached'
              | 'needs_code'
              | 'rate_limited'
              | 'proposal_expired'
              /** 제안 뒤 세션이 마감돼 가격을 다시 읽어야 하는데 읽지 못했다 — 다시 요청해 달라고 안내한다. */
              | 'proposal_stale'
              /** 제안 뒤 세션이 마감됐고 새 시세가 이미 조건을 충족한다 — 알림을 만들지 않았다. */
              | 'already_met'
              | 'invalid'
              | 'unavailable';
      };

/**
 * 분석 카드의 "이 가격대 알림 받기" 액션의 결과. `result`는 AI 대화 카드와 같은 만들기 결과다. 코드 확인이 필요하면
 * (`needs_code`) 서버가 서명한 제안 `token`과 이메일 인증 전 회원의 계정 주소(`accountEmail`)가 함께 와서, 같은 코드 확인
 * 폼(`PriceAlertGuestForm`)이 이어받는다. 못 만든 이유(가격대 없음·범위 밖·시세 없음·지원하지 않는 시장 등)는 모두
 * `unavailable`로 접는다 — 이미 충족(`already_met`)만 따로 말한다.
 */
export interface ChartPriceAlertOutcome {
    readonly result: PriceAlertCreateResult;
    readonly token: string | null;
    readonly accountEmail: string | null;
}

/** 코드 확인과 알림 만들기를 한 번에 하는 비회원 흐름의 결과. 코드 오류는 `MailAlertConfirmState`와 같은 이름이다. */
export type PriceAlertConfirmState =
    | { readonly status: 'idle' }
    | {
          readonly status: 'created';
          readonly maskedEmail: string;
          readonly owner: PriceAlertOwnerKind;
          /** 저장된 알림의 값. 만든 시각에 다시 계산되므로 제안과 다를 수 있어, 카드는 이 값을 보인다. */
          readonly stored: PriceAlertStoredTerms;
      }
    | {
          readonly status:
              | 'exists'
              | 'wrong_code'
              | 'expired'
              | 'too_many'
              | 'rate_limited'
              | 'limit_reached'
              | 'proposal_expired'
              | 'proposal_stale'
              | 'already_met'
              | 'invalid'
              | 'invalid_email'
              | 'unavailable';
      };
