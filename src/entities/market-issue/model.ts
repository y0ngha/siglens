import type {
    MarketIssueStageValue,
    MarketIssueStatusValue,
    MarketIssueTopicValue,
} from '@/shared/db/constants';

/**
 * 주요 이슈(`market_issues`)의 모양.
 *
 * `MarketIssueReactionEntry`·`MarketIssueVerdict`는 core의 `evaluateMarketIssue`·`marketIssue` 타입과 **같은 모양을
 * siglens 쪽에서 따로 적은 것**이다. core 3.6.0에는 아직 없어서(C5 릴리스 전) 저장소가 컴파일되게 하려는 임시
 * 구조적 타입이며, core 릴리스 뒤에는 이 정의를 core import로 바꾸고 구조적 대입으로 모양이 같은지 확인한다.
 * DB는 jsonb 열을 모양 없이 안다(`shared/db/schema.ts`).
 */

export type MarketIssueTopic = MarketIssueTopicValue;
export type MarketIssueStage = MarketIssueStageValue;
export type MarketIssueStatus = MarketIssueStatusValue;

/** 시장 반응 한 줄: 지표 이름과 변화 값(단위는 지표마다 다르다: %·bp). */
export interface MarketIssueReactionEntry {
    metric: string;
    value: number;
}

/** `evaluateMarketIssue`의 판정. */
export type MarketIssueVerdict = 'pass' | 'candidate' | 'reject';

/** 판정·브리프 검증 기록(`market_issues.verification`). */
export interface MarketIssueVerification {
    verdict: MarketIssueVerdict;
    reasons: string[];
    /** 브리프(제목+3문장) 검사·리뷰를 통과했는지. 브리프가 없으면 false. */
    briefVerified: boolean;
}

/** 이슈 한 건. 날짜는 ISO 문자열이다(데이터 캐시가 JSON이라). */
export interface MarketIssueRecord {
    id: string;
    slug: string;
    market: string;
    topic: MarketIssueTopic;
    eventKey: string | null;
    titleKo: string;
    summaryKo: string | null;
    stage: MarketIssueStage;
    status: MarketIssueStatus;
    scheduled: boolean;
    firstSeen: string;
    lastSeen: string;
    articleCount: number;
    outletCount: number;
    reaction: MarketIssueReactionEntry[];
    verification: MarketIssueVerification;
    indexable: boolean;
    createdAt: string;
    updatedAt: string;
}

/** `upsertIssue` 입력. `slug`가 충돌 키다. */
export interface MarketIssueUpsertInput {
    slug: string;
    market: string;
    topic: MarketIssueTopic;
    eventKey: string | null;
    titleKo: string;
    summaryKo: string | null;
    stage: MarketIssueStage;
    status: MarketIssueStatus;
    scheduled: boolean;
    firstSeen: Date;
    lastSeen: Date;
    articleCount: number;
    outletCount: number;
    reaction: MarketIssueReactionEntry[];
    verification: MarketIssueVerification;
    indexable: boolean;
}

/** 국면 변경 기록 한 줄. */
export interface MarketIssueStageEvent {
    id: string;
    issueId: string;
    stage: MarketIssueStage;
    at: string;
    reaction: MarketIssueReactionEntry[] | null;
}

/** 이슈 열림 판정 창: 마지막 기사가 이 안에 있어야 "열린" 이슈다. */
export const MARKET_ISSUE_QUIET_HOURS = 48;
/** 화면에 올리는 활성 이슈 수 상한. */
export const MARKET_ISSUE_ACTIVE_LIMIT = 3;
