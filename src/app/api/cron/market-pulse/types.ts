import type {
    MarketIssueBriefInput,
    RunMarketIssueBriefResult,
} from '@y0ngha/siglens-core';
import type { MacroSnapshotRepository } from '@/entities/macro-snapshot/api/macroSnapshotRepository';
import type { ExpectationBucketStore } from '@/entities/market-expectations/api/expectationBucketStore';
import type { ExpectationCache } from '@/entities/market-expectations/api/expectationCache';
import type { ExpectationHealthStore } from '@/entities/market-expectations/api/expectationHealthStore';
import type { ExpectationRepository } from '@/entities/market-expectations/api/expectationRepository';
import type { IssueOddsStore } from '@/entities/market-expectations/api/issueOddsStore';
import type { LoadedExpectations } from '@/entities/market-expectations/api/loadExpectations';
import type { BucketSignature } from '@/entities/market-expectations/lib/bucketChange';
import type { AnnouncedCalendarEvent } from '@/entities/market-expectations/lib/calendarEventMatch';
import type { IssueOddsIssue } from '@/entities/market-expectations/lib/issueOddsMatch';
import type { MarketExpectation } from '@/entities/market-expectations/model';
import type { MarketIssueRepository } from '@/entities/market-issue/api/marketIssueRepository';
import type { IssueLabelTranslator } from '@/entities/market-issue/lib/issueReactionLabels';
import type { CalendarRow } from '@/entities/market-issue/lib/scheduledReleases';
import type { IngestMarketNewsCategoryResult } from '@/entities/market-news/api/ingestMarketNewsCategory';
import type { IndexNowQueueEntry } from '@/shared/api/indexNowQueue';
import type { MarketIssueMarket } from '@/shared/config/marketIssues';
import type { EmailMessage } from '@/shared/email/types';

/** 한 지표의 시세 — FMP·Yahoo 어느 쪽에서 왔든 같은 모양으로 맞춘다. */
export interface PulseQuote {
    price: number;
    /** 전일 대비 등락률(%). 소스가 못 주면 null. */
    changePct: number | null;
    quoteAt: Date | null;
}

/** 심볼 → 시세. 못 받은 심볼은 `null`이거나 키가 없다. */
export type PulseQuotes = ReadonlyMap<string, PulseQuote | null>;

/** 연속 실패 횟수와 하루 한 번 알림 표식. Redis가 없으면 알림은 나가지 않는다(카운터가 서지 않는다). */
export interface SnapshotFailureTracker {
    /** 성공한 tick — 연속 실패를 0으로 되돌린다. */
    recordSuccess(): Promise<void>;
    /** 실패한 tick — 지금까지의 연속 실패 횟수(이번 포함)를 돌려준다. */
    recordFailure(): Promise<number>;
    /** 그날(UTC) 알림 자리를 잡는다. 처음이면 true. */
    claimDailyAlert(now: Date): Promise<boolean>;
    /** 메일이 나가지 못했을 때 그날 알림 자리를 돌려줘 다음 tick이 다시 시도하게 한다. */
    releaseDailyAlert(now: Date): Promise<void>;
}

/** 하루 카운터의 한 몫. 생략하면 전체(미국·한국 합)다. */
export type NewsBudgetScope = 'kr';

/** 뉴스 보강(LLM) 하루 상한을 세는 카운터. Redis가 없으면 상한 없이 tick별 한도만 적용된다. */
export interface NewsAnalyzeBudget {
    /**
     * 그날(UTC) 이미 보강한 기사 수. 모르면(Redis 없음·장애) 0. `scope`가 `'kr'`이면 그중 한국 뉴스가 쓴 몫만 센다
     * (전체 카운터에는 한국 몫도 들어 있다).
     */
    used(now: Date, scope?: NewsBudgetScope): Promise<number>;
    /** 보강한 기사 수를 더한다. `'kr'`은 한국 카운터와 전체 카운터에 함께 더한다. 실패는 삼킨다. */
    record(now: Date, count: number, scope?: NewsBudgetScope): Promise<void>;
}

export type OperatorNotifier = (
    message: Omit<EmailMessage, 'to'>
) => Promise<boolean>;

/** 시장 기대 단계(`expectations`)의 의존성. */
export interface ExpectationsDeps {
    /** `MARKET_EXPECTATIONS_ENABLED` — 꺼지면 단계 전체를 요청 없이 건너뛴다. */
    isEnabled(): boolean;
    /**
     * 모든 출처를 한 번 모은다(수집 단위마다 격리돼 던지지 않는다). `signal`이 중단되면 아직 못 끝낸 단위는
     * `timeout` 실패로 돌려주고 끝낸 단위의 결과는 남긴다.
     */
    load(now: Date, signal: AbortSignal): Promise<LoadedExpectations>;
    cache: Pick<ExpectationCache, 'readLatest' | 'writeLatest' | 'writeZqRaw'>;
    repo: Pick<
        ExpectationRepository,
        | 'upsertDailySnapshot'
        | 'listGroupsWrittenOn'
        | 'listPendingOutcomeCandidates'
        | 'recordOutcome'
    >;
    health: ExpectationHealthStore;
    /** 직전 tick의 화면 구간 서명(Redis, 2일). 5%p 구간이 바뀐 tick만 페이지를 새로 굽게 한다. */
    bucketStore: ExpectationBucketStore;
    /** 구간이 바뀌었으면 `/market/expectations`의 캐시를 무효화하고 `true`. */
    revalidateIfBucketChanged(
        previous: BucketSignature | null,
        next: BucketSignature
    ): boolean;
    /** 알림은 하루 한 통. 자리를 잡으면 true, 메일이 못 나가면 돌려준다. */
    alertSlot: {
        claim(now: Date): Promise<boolean>;
        release(now: Date): Promise<void>;
    };
    /** 경제 캘린더(미국)에서 `actual`이 채워진 발표. `fromEt`는 FMP 형식 `YYYY-MM-DD HH:mm:ss`(UTC 벽시계). */
    announcedSince(fromEt: string): Promise<AnnouncedCalendarEvent[]>;
    readMacroRange: MacroSnapshotRepository['readRange'];
}

/** 주요 이슈 단계(`issues`)의 의존성. */
export interface IssuesDeps {
    /** `MARKET_ISSUES_ENABLED` — 기본 꺼짐. 검증이 끝나 켜기 전에는 단계 전체를 요청 없이 건너뛴다. */
    isEnabled(): boolean;
    /**
     * `MARKET_ISSUES_KR_ENABLED` — 기본 꺼짐. 켜지면 한국 시장의 묶기·판정이 돌고 한국 뉴스(`kr`)를 이 크론이 적재한다
     * (`isEnabled`가 꺼져 있으면 함께 꺼진 값이다).
     */
    isKrEnabled(): boolean;
    repo: Pick<
        MarketIssueRepository,
        | 'findOpen'
        | 'listArticlesOfIssues'
        | 'saveClusterDecision'
        | 'retireQuiet'
        | 'listSlugsWithPrefix'
        | 'listNeedingBrief'
        | 'listIssueArticles'
        | 'saveBrief'
        | 'saveBriefAttempt'
        | 'listPublicSince'
    >;
    /**
     * 그 시장 일반 피드의 후보 기사(`market_news`, 범위 `market`·주제 `other` 아님)를 `[since, until]`에서 읽는다. 미국은
     * 일반 피드(`__NEWS_GENERAL__`), 한국은 네이버 시장 피드(`__NEWS_KR__`)다.
     */
    listWindowArticles: (
        market: MarketIssueMarket,
        since: Date,
        until: Date
    ) => ReturnType<MarketIssueRepository['listWindowArticles']>;
    /** 미국·한국 경제 캘린더 행. `fromDate`·`toDate`는 `YYYY-MM-DD`(UTC)다. */
    listCalendar(fromDate: string, toDate: string): Promise<CalendarRow[]>;
    readMacroRange: MacroSnapshotRepository['readRange'];
    brief: IssueBriefDeps;
}

/**
 * 이슈에 사건 확률을 잇는 단계(`issueOdds`)의 의존성. 이슈 단계가 켜졌을 때만 돈다(`issues.isEnabled`).
 * 이슈가 공개되거나 갱신된 뒤 다음 tick마다 활성 이슈를 다시 맞춰 보고, 이음이 바뀐 이슈만 쓰고 무효화한다.
 */
export interface IssueOddsDeps {
    /** 공개 중인 활성 이슈(검증된 브리프가 있는 발행 이슈, 최대 `MARKET_ISSUE_ACTIVE_LIMIT`건). */
    listActive(now: Date): Promise<IssueOddsIssue[]>;
    /**
     * 가장 최근 수집한 사건 확률(Redis 최신값). 읽지 못했거나 아직 없으면 `null` — 빈 배열(수집됐지만 열린 시장이 없다)과
     * 다르다. `null`이면 이번 tick은 이음을 건드리지 않는다.
     */
    readEventOdds(): Promise<readonly MarketExpectation[] | null>;
    store: IssueOddsStore;
    /** 이음이 바뀐 이슈의 데이터 캐시 태그를 무효화한다. */
    revalidate(slug: string): void;
}

/** 이슈 브리프(제목과 3문장 요약) 단계의 의존성: 모델 호출, 캐시 무효화, IndexNow. */
export interface IssueBriefDeps {
    /** core `runMarketIssueBrief`. 공급자 오류와 중단(`signal`)은 던진다. */
    run(
        input: MarketIssueBriefInput,
        options: { signal: AbortSignal }
    ): Promise<RunMarketIssueBriefResult>;
    /** 브리프 입력의 라벨(지표 이름, 시각)을 한국어로 만드는 번역자. */
    loadLabels(): Promise<IssueLabelTranslator>;
    /** 그 이슈의 페이지 태그와 목록 태그를 무효화한다. */
    revalidateIssue(slug: string): void;
    /** 목록 태그만 무효화한다(이슈가 내려갔을 때). */
    revalidateList(): void;
    /** IndexNow 대기열에 넣는다(운영 호스트가 아니면 0). */
    enqueueIndexNow(
        entries: readonly IndexNowQueueEntry[],
        now: Date
    ): Promise<number>;
}

/** 장 마감 글 독립 감시(`runCloseWatchdog`)의 의존성. */
export interface CloseWatchdogDeps {
    /** 장 마감 글 스위치(`MARKET_REPORT_ENABLED`). 꺼져 있으면 글이 없는 것이 정상이라 감시하지 않는다. */
    isEnabled(): boolean;
    /** 그 세션 날짜(ET `YYYY-MM-DD`)의 장 마감 글 행이 있는가(상태 무관). */
    hasCloseRow(sessionDate: string): Promise<boolean>;
    /** 세션당 알림 자리. 처음이면 true. */
    claimAlert(sessionDate: string): Promise<boolean>;
    releaseAlert(sessionDate: string): Promise<void>;
}

export interface MarketPulseDeps {
    fetchFmpQuotes(symbols: readonly string[]): Promise<PulseQuotes>;
    fetchYahooQuotes(symbols: readonly string[]): Promise<PulseQuotes>;
    snapshots: Pick<MacroSnapshotRepository, 'insertSlot' | 'pruneBefore'>;
    ingestNews(
        category: PulseNewsCategory,
        analyzeLimit: number
    ): Promise<IngestMarketNewsCategoryResult>;
    /** `MARKET_PULSE_NEWS_ENABLED` — 꺼지면 뉴스 단계를 건너뛰고 `seo-prewarm`이 수집을 맡는다. */
    isNewsEnabled(): boolean;
    newsBudget: NewsAnalyzeBudget;
    /** 카테고리 적재가 끝났음을 `seo-prewarm`이 읽는 신선도 표식(`markCronIngested`)으로 남긴다. */
    markNewsIngested(category: PulseNewsCategory): Promise<void>;
    failureTracker: SnapshotFailureTracker;
    notify: OperatorNotifier;
    expectations: ExpectationsDeps;
    issues: IssuesDeps;
    closeWatchdog: CloseWatchdogDeps;
    issueOdds: IssueOddsDeps;
}

/**
 * 이 크론이 맡는 뉴스 카테고리. FMP 네 개는 늘 맡고, `kr`(네이버 시장 뉴스)은 `MARKET_ISSUES_KR_ENABLED`가 켜졌을 때만 맡는다
 * (`isKrEnabled`). `articles`는 `seo-prewarm`에 남는다.
 */
export type PulseNewsCategory = 'general' | 'stock' | 'crypto' | 'forex' | 'kr';

export type StepResult<T extends object = object> =
    | ({ status: 'ok' } & T)
    | { status: 'skipped'; reason: string }
    | { status: 'failed'; error: string };
