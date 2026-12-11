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
    /**
     * 지금까지 본 가장 강한 반응 강도(임계값의 배수, `evaluateMarketIssue`의 `strength`의 최댓값). 다음 판정의
     * `previous.peak`가 되어 확대·완화를 가른다. 판정 기록이 없는 옛 행에는 없다(0으로 읽는다).
     */
    peak?: number;
    /**
     * 브리프 작성 기록. 브리프 단계가 시도할 때마다 갱신한다. 판정 단계가 `verification`을 다시 쓸 때 그대로 이어 받는다
     * (잃으면 시도 횟수가 0으로 돌아가 같은 이슈를 끝없이 다시 쓴다).
     */
    brief?: MarketIssueBriefState;
    /**
     * 브리프가 검증된 시점의 SEO 자가 점검 결과(spec §14-5: 제목·설명 길이, 같은 종류 직전 글과의 근접 중복). 이유가 하나라도
     * 있으면 색인하지 않는다(`isIssueIndexable`). 점검 전의 옛 행에는 없다(통과로 읽는다).
     */
    seo?: MarketIssueSeoState;
}

/** `verification.seo`: 걸린 이유(`SeoCopyReason`)와 같은 종류 직전 이슈 요약과의 최대 유사도. */
export interface MarketIssueSeoState {
    reasons: string[];
    similarity: number | null;
}

/** 브리프 시도 기록(`verification.brief`). */
export interface MarketIssueBriefState {
    /** core 검사·검토가 거절한 횟수. 공급자 오류(던짐)는 세지 않는다. 상한에 닿으면 더 쓰지 않는다. */
    rejections: number;
    /**
     * 연속 공급자 오류·시간 초과 횟수. 거절과 따로 센다. 없으면 0이다. 모델이 답하면(거절이든 통과든) 0으로 돌아간다(필드를
     * 생략한다). 상한에 닿으면 더 쓰지 않고, 그 전에는 횟수가 늘수록 재시도 간격이 배로 늘어난다.
     */
    providerFailures?: number;
    /** 마지막 시도 시각(ISO). 공급자 오류도 갱신해 다음 tick이 곧바로 다시 부르지 않게 한다. */
    lastAttemptAt: string;
    /** 마지막으로 통과한 브리프의 프롬프트 버전(`쓰기/검토`). 아직 통과 전이면 null. */
    promptVersions: string | null;
    /** 마지막 거절 사유(결함 종류와 이유 몇 건). 운영자가 로그 없이 볼 수 있게 남긴다. */
    problems: string[];
}

/**
 * 이슈 한 건. 날짜는 ISO 문자열이다(데이터 캐시가 JSON이라).
 *
 * 불변식: `published`여도 `summaryKo`는 브리프 단계가 채우기 전까지 `null`이고 `verification.briefVerified`는 `false`다
 * (판정과 브리프는 다른 단계). 그래서 독자에게 보이는 읽기(화면·sitemap·메타)는 `briefVerified`가 참인 이슈만(또는
 * 최소한 `summaryKo`가 `null`이 아닌 이슈만) 올려야 한다. 이 저장소의 `listActive`는 그 거름을 하지 않는다.
 */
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

/** 한 묶음의 판정 저장 입력(`saveClusterDecision`): 이슈 한 행 + 이을 기사 + 선택적 국면 변경. */
export interface MarketIssueClusterSaveInput {
    issue: MarketIssueUpsertInput;
    /** 이슈에 이을 기사 id. 이미 이어진 기사는 건너뛴다. */
    newsIds: readonly string[];
    /** 이번 판정이 만든 국면 변경. 국면이 안 바뀌었으면 `null`. */
    stageEvent: {
        stage: MarketIssueStage;
        at: Date;
        reaction: MarketIssueReactionEntry[] | null;
    } | null;
}

export interface MarketIssueClusterSaveResult {
    record: MarketIssueRecord;
    /** 같은 (이슈, 국면, 시각) 기록이 이미 있었다면 `false`다. */
    stageEventWritten: boolean;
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

/**
 * 묶기·판정이 읽는 기사 한 건: `market_news`의 분석된 행(범위 `market`, 주제 `other` 아님)에서 필요한 열만이다.
 * `outlet`은 FMP가 준 발행처 그대로이고, 하위 브랜드 합치기(`normalizeOutlet`)는 판정 직전에 한다.
 */
export interface IssueClusterArticle {
    id: string;
    outlet: string;
    publishedAt: Date;
    titleKo: string;
    topic: MarketIssueTopic;
    eventKey: string | null;
}

/** 이슈에 이어진 기사 한 건: 시간순 목록과 브리프 입력이 읽는다. 날짜는 ISO 문자열이다(데이터 캐시가 JSON이라). */
export interface IssueTimelineArticle {
    id: string;
    outlet: string;
    publishedAt: string;
    titleKo: string;
    /** 원문 주소(`market_news.url`). 화면의 기사 제목이 이 주소로 연결된다. */
    url: string;
    /** 한국어 요약. 분석 전 행은 null. 브리프 입력에만 쓰고 화면에는 싣지 않는다. */
    summaryKo: string | null;
}

/** 브리프가 통과해 저장할 값. */
export interface MarketIssueBriefSave {
    titleKo: string;
    summaryKo: string;
    verification: MarketIssueVerification;
    indexable: boolean;
}
