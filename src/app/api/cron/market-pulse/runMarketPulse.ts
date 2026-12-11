import { slotOf } from '@/entities/macro-snapshot/lib/slotOf';
import {
    MACRO_FMP_INSTRUMENTS,
    MACRO_SLOT_MINUTES,
    MACRO_SNAPSHOT_RETENTION_MS,
    MACRO_YAHOO_INSTRUMENTS,
} from '@/shared/config/macroPulse';
import {
    MARKET_ISSUE_BRIEF_CALL_TIMEOUT_MS,
    MARKET_ISSUE_STEP_BUDGET_MS,
} from '@/shared/config/marketIssues';
import { redactedErrorMessage } from '@/shared/db/redactDbErrorForLog';
import { buildSnapshotRows } from './buildSnapshotRows';
import { canStartCallBeforeLeaseEnds } from './leaseTiming';
import {
    capByDailyBudget,
    capKrByBudget,
    newsAnalyzeLimit,
    pulseNewsCategories,
} from './newsAnalyzeLimit';
import { runCloseWatchdog, type CloseWatchdogResult } from './runCloseWatchdog';
import { runExpectations, type ExpectationsResult } from './runExpectations';
import { runIssueOdds, type IssueOddsResult } from './runIssueOdds';
import { runIssues, type IssuesResult } from './runIssues';
import { reportSnapshotOutcome } from './snapshotAlert';
import type { MarketPulseDeps, PulseNewsCategory, StepResult } from './types';

/** 하루 한 번 보관 기간이 지난 슬롯을 지우는 시각(UTC 시). 이 시의 첫 tick(분 < 15)이 지운다. */
const PRUNE_HOUR_UTC = 18;

interface MarketPulseOptions {
    now: Date;
    /** 새 뉴스 카테고리를 시작하지 않는 마감(소프트). */
    isDeadlineReached: () => boolean;
    /**
     * 시장 기대 수집을 시작하지 않는 마감(하드). 락 TTL 안에 수집이 끝날 시간이 남지 않았을 때만 true다.
     * 소프트 마감(`isDeadlineReached`)과 달리 시간당 tick의 수집을 건너뛰게 하지 않는다 — 건너뛰면 데이터가 한 시간씩 비기 때문이다.
     * 주지 않으면 마감이 없는 것으로 본다.
     */
    isHardDeadlineReached?: () => boolean;
    /**
     * 락이 풀리기 전(여유 포함)의 마지막 안전 시각(epoch ms, `leaseSafeUntilMs`). 브리프 단계가 모델 호출을 시작하기 전에
     * `이 시각 - 지금 >= 호출 상한`인지 본다. 주지 않으면 락 기준 제한이 없는 것으로 본다.
     */
    leaseSafeUntilMs?: number;
}

export interface MarketPulseResult {
    slotAt: string;
    snapshot: StepResult<{
        written: number;
        fetched: number;
        missing: string[];
        /** 행을 하나도 못 받은 소스(`fmp`·`yahoo`). 비어 있지 않으면 알림 기준으로 실패 tick이다. */
        emptySources: string[];
    }>;
    news: StepResult<{
        categories: Record<string, StepResult<{ analyzeLimit: number }>>;
    }>;
    expectations: ExpectationsResult;
    issues: IssuesResult;
    /** 장 마감 글 독립 감시(spec §9). */
    watchdog: CloseWatchdogResult;
    issueOdds: IssueOddsResult;
    prune: StepResult<{ deleted: number }>;
}

/** 18:00~18:14 UTC의 tick 하나만 true다(15분 간격이라 하루에 한 번). 지우는 쿼리가 멱등이라 놓쳐도 다음 날 따라잡는다. */
function isPruneTick(now: Date): boolean {
    return (
        now.getUTCHours() === PRUNE_HOUR_UTC &&
        now.getUTCMinutes() < MACRO_SLOT_MINUTES
    );
}

function failed(
    step: string,
    error: unknown
): { status: 'failed'; error: string } {
    const message = redactedErrorMessage(error);
    console.error(`[market-pulse] ${step} step failed:`, message);
    return { status: 'failed', error: message };
}

async function collectSnapshot(
    deps: MarketPulseDeps,
    now: Date
): Promise<MarketPulseResult['snapshot']> {
    try {
        const [fmp, yahoo] = await Promise.all([
            deps.fetchFmpQuotes(MACRO_FMP_INSTRUMENTS),
            deps.fetchYahooQuotes(MACRO_YAHOO_INSTRUMENTS),
        ]);
        const { rows, missing, emptySources } = buildSnapshotRows({
            slotAt: slotOf(now),
            fmp,
            yahoo,
        });
        if (rows.length === 0) {
            throw new Error(
                `no quotes fetched from ${emptySources.join(', ')}`
            );
        }
        const written = await deps.snapshots.insertSlot(rows);
        if (missing.length > 0) {
            console.warn(
                `[market-pulse] snapshot missing: ${missing.join(',')}`
            );
        }
        return {
            status: 'ok',
            written,
            fetched: rows.length,
            missing,
            emptySources,
        };
    } catch (error) {
        return failed('snapshot', error);
    }
}

/**
 * 알림 기준의 성공: 단계가 던지지 않았고 두 소스(FMP·Yahoo) 모두 한 행 이상 받았다. 한 소스가 통째로 비면 다른 소스의
 * 행이 저장돼도 실패 tick이다 — 아니면 소스 하나의 장기 장애가 부분 성공에 가려 보이지 않는다. 일부 지표만 빠진 건 성공이다.
 */
function isHealthy(result: MarketPulseResult['snapshot']): boolean {
    return result.status === 'ok' && result.emptySources.length === 0;
}

function failureDetail(result: MarketPulseResult['snapshot']): string {
    if (result.status === 'failed') return result.error;
    if (result.status === 'ok' && result.emptySources.length > 0) {
        return `${result.emptySources.join(', ')} 소스에서 시세를 한 건도 받지 못했어요.`;
    }
    return '';
}

async function runSnapshot(
    deps: MarketPulseDeps,
    now: Date
): Promise<MarketPulseResult['snapshot']> {
    const result = await collectSnapshot(deps, now);
    await reportSnapshotOutcome({
        ok: isHealthy(result),
        now,
        detail: failureDetail(result),
        tracker: deps.failureTracker,
        notify: deps.notify,
    });
    return result;
}

async function runNews(
    deps: MarketPulseDeps,
    { now, isDeadlineReached }: MarketPulseOptions
): Promise<MarketPulseResult['news']> {
    if (!deps.isNewsEnabled()) return { status: 'skipped', reason: 'disabled' };
    const categories: Record<string, StepResult<{ analyzeLimit: number }>> = {};
    // 분석(LLM)이 있어 한 카테고리씩 순서대로 돈다(앞 결과가 다음 시작 여부를 정하므로 병렬·reduce로 바꾸지 않는다).
    // 마감이 지났으면 새 카테고리를 시작하지 않는다.
    for (const category of pulseNewsCategories(deps.issues.isKrEnabled())) {
        categories[category] = isDeadlineReached()
            ? { status: 'skipped', reason: 'deadline' }
            : await ingestOne(deps, category, now);
    }
    return { status: 'ok', categories };
}

/** tick 한도를 하루 상한으로 자른 보강 수. 한국은 자기 하루 몫과 미국 예약분까지 함께 본다(`capKrByBudget`). */
async function analyzeLimitOf(
    deps: MarketPulseDeps,
    category: PulseNewsCategory,
    tickLimit: number,
    now: Date
): Promise<number> {
    if (tickLimit === 0) return 0;
    const used = await deps.newsBudget.used(now);
    if (category !== 'kr') return capByDailyBudget(tickLimit, used);
    return capKrByBudget(
        tickLimit,
        used,
        await deps.newsBudget.used(now, 'kr')
    );
}

async function ingestOne(
    deps: MarketPulseDeps,
    category: PulseNewsCategory,
    now: Date
): Promise<StepResult<{ analyzeLimit: number }>> {
    try {
        const tickLimit = newsAnalyzeLimit(category, now);
        // 하루 상한은 보강하려는 tick에서만 읽는다(한도 0이면 Redis를 건드리지 않는다).
        const analyzeLimit = await analyzeLimitOf(
            deps,
            category,
            tickLimit,
            now
        );
        const result = await deps.ingestNews(category, analyzeLimit);
        console.log(
            `[market-pulse] news ${category} (limit ${analyzeLimit}): ${JSON.stringify(result)}`
        );
        if (result.status === 'ok') {
            await deps.newsBudget.record(
                now,
                result.analyzed,
                category === 'kr' ? 'kr' : undefined
            );
            // `seo-prewarm`이 소유를 되찾을 때 3시간 신선도 표식이 맞도록 같은 표식을 남긴다.
            await deps.markNewsIngested(category);
        }
        return { status: 'ok', analyzeLimit };
    } catch (error) {
        return failed(`news:${category}`, error);
    }
}

/** `runExpectations`는 하위 작업을 스스로 격리하지만 예상 밖 던짐이 뒤 단계(prune)를 막지 않도록 한 번 더 감싼다. */
async function runExpectationsIsolated(
    deps: MarketPulseDeps,
    { now, isHardDeadlineReached }: MarketPulseOptions
): Promise<ExpectationsResult> {
    // 스냅샷이 하드 마감을 넘길 만큼 늘어졌을 때만 건너뛴다. 뉴스보다 앞에서 돌아 소프트 마감에는 걸리지 않는다.
    if (isHardDeadlineReached?.() === true) {
        return { status: 'skipped', reason: 'deadline' };
    }
    try {
        return await runExpectations(deps, now);
    } catch (error) {
        return failed('expectations', error);
    }
}

/**
 * 주요 이슈 단계. 뉴스 적재 뒤에 돌아 이번 tick에 분류된 기사까지 본다. 자기 시간 상한(`MARKET_ISSUE_STEP_BUDGET_MS`)이 있어
 * 넘으면 새 묶음을 시작하지 않는다. 하드 마감이 지났으면(스냅샷·뉴스가 늘어졌다는 뜻) 아예 시작하지 않는다 — 락 TTL을
 * 넘기느니 다음 tick에 하는 편이 낫다(판정이 멱등이다). 던지면 prune을 막지 않도록 잡는다.
 */
async function runIssuesIsolated(
    deps: MarketPulseDeps,
    { now, isHardDeadlineReached, leaseSafeUntilMs }: MarketPulseOptions
): Promise<IssuesResult> {
    if (isHardDeadlineReached?.() === true) {
        return { status: 'skipped', reason: 'deadline' };
    }
    const startedAt = Date.now();
    try {
        return await runIssues(
            deps,
            now,
            () => Date.now() - startedAt >= MARKET_ISSUE_STEP_BUDGET_MS,
            () => isHardDeadlineReached?.() === true,
            () =>
                leaseSafeUntilMs === undefined ||
                canStartCallBeforeLeaseEnds(
                    leaseSafeUntilMs,
                    Date.now(),
                    MARKET_ISSUE_BRIEF_CALL_TIMEOUT_MS
                )
        );
    } catch (error) {
        return failed('issues', error);
    }
}

/**
 * 사건 확률 이음 단계. 이슈 단계 뒤에 돌아 이번 tick에 공개된 이슈까지 본다. 던지면 prune을 막지 않도록 잡는다(단계가 이미
 * 던짐을 가두지만 한 번 더 둔다).
 */
async function runIssueOddsIsolated(
    deps: MarketPulseDeps,
    { now, isHardDeadlineReached }: MarketPulseOptions
): Promise<IssueOddsResult> {
    if (isHardDeadlineReached?.() === true) {
        return { status: 'skipped', reason: 'deadline' };
    }
    try {
        return await runIssueOdds(deps, now);
    } catch (error) {
        return failed('issueOdds', error);
    }
}

async function runPrune(
    deps: MarketPulseDeps,
    now: Date
): Promise<MarketPulseResult['prune']> {
    if (!isPruneTick(now))
        return { status: 'skipped', reason: 'not-prune-tick' };
    try {
        const deleted = await deps.snapshots.pruneBefore(
            new Date(now.getTime() - MACRO_SNAPSHOT_RETENTION_MS)
        );
        return { status: 'ok', deleted };
    } catch (error) {
        return failed('prune', error);
    }
}

/**
 * 15분 tick 한 번. 단계마다 자기 try/catch가 있어 한 단계가 던져도 나머지가 돈다 — 결과는 단계별로 응답에 실린다.
 *
 * 1. snapshot: 24/7. 거시 지표 시세를 슬롯 한 개로 저장하고 연속 실패를 센다(`snapshotAlert`).
 * 2. watchdog: 장 마감 60분 뒤까지 글 행이 없으면 운영자에게 한 번 알린다(`runCloseWatchdog`). 감시는 DB 한 번 읽기뿐이라
 *    snapshot 바로 뒤에 두어, 뒤 단계(뉴스 LLM이 마감까지 걸리는 tick 등)가 길어도 알림이 밀리거나 건너뛰지 않는다.
 * 3. expectations: 시장 기대(예측시장·금리 선물·채권·포지션·코인 파생) 수집·일일 스냅샷·결과 기록(`runExpectations`).
 *    뉴스(LLM, 최대 마감까지)보다 앞서 돌아 시간당 수집이 뉴스 지연에 밀려 건너뛰지 않는다.
 * 4. news: FMP 뉴스 4종 적재(한국 단계가 켜졌으면 네이버 시장 뉴스 `kr`도, `MARKET_ISSUES_KR_ENABLED`). 보강 수는 tick 한도와 하루 상한 800건으로 제한한다(`newsAnalyzeLimit`).
 * 5. issues: 주요 이슈 묶기·판정·저장과 48시간 퇴장(`runIssues`). `MARKET_ISSUES_ENABLED`가 켜졌을 때만 돈다(기본 꺼짐).
 * 6. issueOdds: 활성 이슈에 사건 확률(Kalshi·Polymarket)을 맞춰 잇는다(`runIssueOdds`). 이슈 단계가 켜졌을 때만 돈다.
 * 7. prune: 하루 한 번 보관 기간이 지난 슬롯 삭제.
 */
export async function runMarketPulse(
    deps: MarketPulseDeps,
    options: MarketPulseOptions
): Promise<MarketPulseResult> {
    const { now } = options;
    const snapshot = await runSnapshot(deps, now);
    const watchdog = await runCloseWatchdog(deps, now);
    const expectations = await runExpectationsIsolated(deps, options);
    const news = await runNews(deps, options);
    const issues = await runIssuesIsolated(deps, options);
    const issueOdds = await runIssueOddsIsolated(deps, options);
    const prune = await runPrune(deps, now);
    return {
        slotAt: slotOf(now).toISOString(),
        snapshot,
        news,
        expectations,
        issues,
        watchdog,
        issueOdds,
        prune,
    };
}
