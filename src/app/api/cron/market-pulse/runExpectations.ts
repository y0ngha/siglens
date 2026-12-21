import { reactionWindow } from '@/entities/macro-snapshot/lib/reactionWindow';
import {
    groupByFamily,
    type LoadedExpectations,
} from '@/entities/market-expectations/api/loadExpectations';
import { buildOutcomeRecord } from '@/entities/market-expectations/lib/buildOutcomeRecord';
import {
    isRecordableSubject,
    matchCalendarEvent,
} from '@/entities/market-expectations/lib/calendarEventMatch';
import { currentBucketSignature } from '@/entities/market-expectations/lib/currentBucketSignature';
import {
    isDailySnapshotWindow,
    planExpectationsTick,
} from '@/entities/market-expectations/lib/expectationTickPlan';
import { groupOfSource } from '@/entities/market-expectations/lib/sourceGroup';
import {
    nextHealth,
    healthUnitsOf,
    okByUnit,
    staleSourceKey,
    staleSources,
    type HealthUnitKey,
    type SourceHealthState,
} from '@/entities/market-expectations/lib/sourceHealth';
import {
    ACTIVE_SOURCE_GROUPS,
    type ExpectationFamily,
    type ExpectationSourceGroup,
    type IndexReactionEntry,
    type MarketExpectation,
} from '@/entities/market-expectations/model';
import { MACRO_SLOT_MINUTES } from '@/shared/config/macroPulse';
import {
    OUTCOME_REACTION_INSTRUMENTS,
    OUTCOME_REACTION_WINDOW_MINUTES,
} from '@/shared/config/marketExpectations';
import {
    MS_PER_DAY,
    MS_PER_HOUR,
    MS_PER_MINUTE,
    MS_PER_SECOND,
} from '@/shared/config/time';
import {
    redactDbErrorForLog,
    redactedErrorMessage,
} from '@/shared/db/redactDbErrorForLog';
import { reportStaleSources } from './expectationsAlert';
import type { MarketPulseDeps, StepResult } from './types';

/**
 * 수집 단계의 시간 상한. 느린 출처 하나가 크론 전체를 락 TTL(14분) 너머로 끌지 않도록, 이 시간이 지나면 못 끝낸 수집
 * 단위를 `timeout` 실패로 닫고 단계를 끝낸다. 정상 최악이 약 2분이라 그 위에 여유를 둔다.
 */
const EXPECTATIONS_STEP_TIMEOUT_MS = 150 * MS_PER_SECOND;

/** 이 단계가 쓰는 의존성만. */
type ExpectationsStepDeps = Pick<MarketPulseDeps, 'expectations' | 'notify'>;

/**
 * 결과 기록을 시도하는 시점: 발표 +60분 반응을 담은 슬롯(15분)이 저장된 뒤. 이보다 이르면 반응이 비어 한 번 기록한
 * 결과(첫 기록을 둔다)가 영영 반응 없이 남는다.
 */
const OUTCOME_SETTLE_MS =
    (OUTCOME_REACTION_WINDOW_MINUTES + MACRO_SLOT_MINUTES) * MS_PER_MINUTE;

/** 결과 기록 후보를 찾는 범위: 정산 시각이 최근 4일 ~ 앞으로 2일인 대상(발표일과 정산 시각이 하루 안팎 어긋난다). */
const CANDIDATE_LOOKBACK_MS = 4 * MS_PER_DAY;
const CANDIDATE_LOOKAHEAD_MS = 2 * MS_PER_DAY;
/** 캘린더에서 읽는 과거 범위. 후보 범위와 정산 오차를 덮는다. */
const CALENDAR_LOOKBACK_MS = 6 * MS_PER_DAY;
/** 발표 전후로 지표 슬롯을 읽는 폭. 기준(발표 직전)과 반응(+60분 뒤)을 덮는다. */
const REACTION_READ_BEFORE_MS = MS_PER_HOUR;
const REACTION_READ_AFTER_MS = 2 * MS_PER_HOUR;
const ISO_DATE_LENGTH = 10;
const ISO_SECONDS_LENGTH = 19;

type ExpectationsData = {
    refresh: StepResult<{
        families: string[];
        failedSources: string[];
        /** 5%p 구간이 바뀌어 페이지 캐시를 무효화했는가. */
        bucketChanged: boolean;
    }>;
    daily: StepResult<{ written: number }>;
    outcomes: StepResult<{ recorded: number }>;
    alert: StepResult<{ staleSources: string[]; sent: boolean }>;
};
/**
 * 시간 상한에 걸린 결과. 끝낸 수집 단위의 Redis 최신값은 쓰였고(`refresh`), 못 끝낸 단위는 직전 항목이 이어 붙는다.
 * 일일 스냅샷과 결과 기록은 부분 데이터로 쓰지 않고 건너뛴다(다음 tick이 다시 한다).
 */
export type ExpectationsTimedOut = { status: 'timeout' } & ExpectationsData;
export type ExpectationsResult =
    | StepResult<ExpectationsData>
    | ExpectationsTimedOut;

function failed(
    part: string,
    error: unknown
): { status: 'failed'; error: string } {
    const message = redactedErrorMessage(error);
    console.error(`[market-pulse] expectations ${part} failed:`, message);
    return { status: 'failed', error: message };
}

const utcDate = (now: Date): string =>
    now.toISOString().slice(0, ISO_DATE_LENGTH);

/** FMP 캘린더 형식(`YYYY-MM-DD HH:mm:ss`, UTC 벽시계). */
const calendarInstant = (date: Date): string =>
    date.toISOString().slice(0, ISO_SECONDS_LENGTH).replace('T', ' ');

async function groupsWrittenToday(
    deps: ExpectationsStepDeps,
    now: Date
): Promise<ReadonlySet<ExpectationSourceGroup>> {
    // 일일 창 밖에서는 계획이 쓰지 않으므로 조회하지 않는다.
    if (!isDailySnapshotWindow(now)) return new Set();
    try {
        return await deps.expectations.repo.listGroupsWrittenOn(utcDate(now));
    } catch (error) {
        // 모르면 "아직 아무것도 안 썼다"로 본다 — 일일 쓰기가 멱등이라 중복은 해롭지 않다.
        console.error(
            '[market-pulse] expectations written-groups read failed:',
            redactDbErrorForLog(error)
        );
        return new Set();
    }
}

/** 이번 수집 결과를 건강 단위별 상태에 반영한다(FRED는 시리즈마다). */
async function updateHealth(
    deps: ExpectationsStepDeps,
    loaded: LoadedExpectations,
    now: Date
): Promise<void> {
    const outcome = okByUnit(loaded.statuses, loaded.items);
    await Promise.all(
        [...outcome].map(async ([unit, isOk]) => {
            const previous = await deps.expectations.health.read(unit);
            await deps.expectations.health.write(
                unit,
                nextHealth(previous, isOk, now)
            );
        })
    );
}

async function runAlert(
    deps: ExpectationsStepDeps,
    now: Date
): Promise<ExpectationsData['alert']> {
    try {
        const entries = await Promise.all(
            ACTIVE_SOURCE_GROUPS.flatMap(healthUnitsOf).map(
                async (unit): Promise<[HealthUnitKey, SourceHealthState]> => [
                    unit,
                    await deps.expectations.health.read(unit),
                ]
            )
        );
        const stale = staleSources(new Map(entries), now);
        const sent = await reportStaleSources({
            stale,
            now,
            slot: deps.expectations.alertSlot,
            notify: deps.notify,
        });
        return {
            status: 'ok',
            staleSources: stale.map(staleSourceKey),
            sent,
        };
    } catch (error) {
        return failed('alert', error);
    }
}

/** 이번 결과를 단위별 건강 상태에 반영하고, 기준 시간을 넘긴 소스가 있으면 알린다. */
async function updateHealthAndAlert(
    deps: ExpectationsStepDeps,
    loaded: LoadedExpectations,
    now: Date
): Promise<ExpectationsData['alert']> {
    try {
        await updateHealth(deps, loaded, now);
        return await runAlert(deps, now);
    } catch (error) {
        return failed('health', error);
    }
}

async function dailyOrSkip(
    deps: ExpectationsStepDeps,
    loaded: LoadedExpectations,
    now: Date,
    plan: { daily: boolean },
    signal: AbortSignal
): Promise<ExpectationsData['daily']> {
    if (signal.aborted) return { status: 'skipped', reason: 'timeout' };
    if (!plan.daily) return { status: 'skipped', reason: 'not-daily-tick' };
    return writeDaily(deps, loaded, now);
}

async function runRefreshAndDaily(
    deps: ExpectationsStepDeps,
    now: Date,
    plan: { daily: boolean },
    signal: AbortSignal
): Promise<Pick<ExpectationsData, 'refresh' | 'daily' | 'alert'>> {
    const attempt = await deps.expectations.load(now, signal).then(
        (loaded: LoadedExpectations) => ({ loaded, error: null }),
        (error: unknown) => ({ loaded: null, error })
    );
    if (attempt.loaded === null) {
        return {
            refresh: failed('refresh', attempt.error),
            daily: plan.daily
                ? failed('daily', attempt.error)
                : { status: 'skipped', reason: 'not-daily-tick' },
            alert: { status: 'skipped', reason: 'no-load' },
        };
    }
    const { loaded } = attempt;
    const failedStatuses = loaded.statuses.filter(status => !status.ok);
    if (failedStatuses.length > 0) {
        console.warn(
            `[market-pulse] expectations source failures: ${failedStatuses
                .map(status => `${status.group}(${status.detail ?? ''})`)
                .join(' ')}`
        );
    }

    const refresh = await refreshLatest(
        deps,
        loaded,
        now,
        failedStatuses.map(status => status.group)
    );
    const daily = await dailyOrSkip(deps, loaded, now, plan, signal);
    const alert = await updateHealthAndAlert(deps, loaded, now);
    return { refresh, daily, alert };
}

const itemKey = (item: MarketExpectation): string =>
    `${item.source}|${item.subject}|${item.sourceRef}`;

/**
 * 이번 tick에 실패한 수집 단위의 직전 항목을 새 항목 뒤에 이어 붙인다. 가족 값은 통째로 덮어쓰므로 이어 붙이지 않으면
 * 한 소스의 일시 실패가 그 소스의 항목을 3시간 TTL을 기다리지 않고 바로 지운다. 항목의 `asOf`는 원래 값을 그대로 둬
 * 화면이 오래된 값임을 알 수 있다. 이번에 이미 같은 항목을 받았으면(ZQ 마지막 정상본 대체 등) 새 쪽을 쓴다.
 */
async function withCarriedOver(
    deps: ExpectationsStepDeps,
    family: ExpectationFamily,
    items: readonly MarketExpectation[],
    failedGroups: readonly ExpectationSourceGroup[]
): Promise<readonly MarketExpectation[]> {
    if (failedGroups.length === 0) return items;
    const previous = await deps.expectations.cache.readLatest(family);
    if (previous === null) return items;
    const present = new Set(items.map(itemKey));
    const carried = previous.items.filter(
        item =>
            failedGroups.includes(groupOfSource(item.source)) &&
            !present.has(itemKey(item))
    );
    return [...items, ...carried];
}

/**
 * 쓴 최신값으로 구간 서명을 만들어 직전 서명과 비교하고, 바뀌었으면 페이지 캐시를 무효화한다. 서명은 무효화가 끝난 뒤에만
 * 저장한다 — 무효화가 던지면 다음 tick이 다시 "바뀜"으로 보고 재시도한다. 이 단계의 실패는 수집(`refresh`)을 실패로 만들지
 * 않는다(페이지는 한 시간 TTL로 어차피 새로 구워진다).
 */
async function revalidateOnBucketChange(
    deps: ExpectationsStepDeps,
    written: ReadonlyMap<ExpectationFamily, readonly MarketExpectation[]>,
    loaded: LoadedExpectations,
    now: Date
): Promise<boolean> {
    try {
        const previous = await deps.expectations.bucketStore.read();
        const next = currentBucketSignature({
            byFamily: written,
            freshZqRaw: loaded.freshZqRaw,
            previous,
            now,
        });
        const changed = deps.expectations.revalidateIfBucketChanged(
            previous,
            next
        );
        await deps.expectations.bucketStore.write(next);
        return changed;
    } catch (error) {
        console.error(
            '[market-pulse] expectations bucket revalidate failed:',
            redactDbErrorForLog(error)
        );
        return false;
    }
}

async function refreshLatest(
    deps: ExpectationsStepDeps,
    loaded: LoadedExpectations,
    now: Date,
    failedSources: readonly ExpectationSourceGroup[]
): Promise<ExpectationsData['refresh']> {
    try {
        const asOf = now.toISOString();
        const byFamily = groupByFamily(loaded.items);
        const written = new Map(
            await Promise.all(
                [...byFamily].map(
                    async ([family, items]): Promise<
                        [ExpectationFamily, readonly MarketExpectation[]]
                    > => {
                        const withCarried = await withCarriedOver(
                            deps,
                            family,
                            items,
                            failedSources
                        );
                        await deps.expectations.cache.writeLatest(family, {
                            asOf,
                            items: withCarried,
                        });
                        return [family, withCarried];
                    }
                )
            )
        );
        if (loaded.freshZqRaw !== null) {
            await deps.expectations.cache.writeZqRaw(loaded.freshZqRaw);
        }
        const bucketChanged = await revalidateOnBucketChange(
            deps,
            written,
            loaded,
            now
        );
        return {
            status: 'ok',
            families: [...byFamily.keys()],
            failedSources: [...failedSources],
            bucketChanged,
        };
    } catch (error) {
        return failed('refresh', error);
    }
}

async function writeDaily(
    deps: ExpectationsStepDeps,
    loaded: LoadedExpectations,
    now: Date
): Promise<ExpectationsData['daily']> {
    try {
        // 이번에 새로 받지 못한 ZQ는 마지막 정상 원본(어제 값일 수 있다)이라 오늘 행으로 남기지 않는다 — 다음 시간당 tick이 다시 받는다.
        const items = loaded.items.filter(
            item => item.source !== 'zq' || loaded.freshZqRaw !== null
        );
        const written = await deps.expectations.repo.upsertDailySnapshot(
            utcDate(now),
            items,
            now
        );
        return { status: 'ok', written };
    } catch (error) {
        return failed('daily', error);
    }
}

/**
 * 발표 시각 전후의 지표 반응. 한 지표가 실패하거나 비어 있으면 그 지표만 뺀다. 모두 비면 빈 객체이고,
 * `buildOutcomeRecord`가 빈 반응을 `null`로 바꾼다.
 */
async function readReaction(
    deps: ExpectationsStepDeps,
    eventAt: Date
): Promise<Record<string, IndexReactionEntry>> {
    const from = new Date(eventAt.getTime() - REACTION_READ_BEFORE_MS);
    const to = new Date(eventAt.getTime() + REACTION_READ_AFTER_MS);
    const entries = await Promise.all(
        OUTCOME_REACTION_INSTRUMENTS.map(
            async (instrument): Promise<[string, IndexReactionEntry][]> => {
                try {
                    const rows = await deps.expectations.readMacroRange(
                        instrument,
                        from,
                        to
                    );
                    const reaction = reactionWindow(
                        instrument,
                        rows,
                        eventAt,
                        OUTCOME_REACTION_WINDOW_MINUTES
                    );
                    return reaction === null
                        ? []
                        : [
                              [
                                  instrument,
                                  {
                                      change: reaction.change,
                                      unit: reaction.unit,
                                  },
                              ],
                          ];
                } catch (error) {
                    console.error(
                        `[market-pulse] expectations reaction ${instrument} failed:`,
                        redactDbErrorForLog(error)
                    );
                    return [];
                }
            }
        )
    );
    return Object.fromEntries(entries.flat());
}

const warnedUnmatched = new Set<string>();

/**
 * 정산 시각이 지났는데 캘린더에 맞는 발표가 없으면 한 번만 경고한다. FMP가 이름을 바꾸면 결과가 조용히 영영 안 쌓이므로
 * 이 로그가 유일한 단서다. 프로세스당 subject마다 한 번이라 15분 tick이 로그를 채우지 않는다.
 */
function warnUnmatchedOnce(subject: string, resolvesAt: Date, now: Date): void {
    if (
        now.getTime() < resolvesAt.getTime() + OUTCOME_SETTLE_MS ||
        warnedUnmatched.has(subject)
    ) {
        return;
    }
    warnedUnmatched.add(subject);
    console.warn(
        `[market-pulse] expectations outcome ${subject}: no calendar match after settle time`
    );
}

async function recordOutcomes(
    deps: ExpectationsStepDeps,
    now: Date
): Promise<ExpectationsData['outcomes']> {
    try {
        const candidates = (
            await deps.expectations.repo.listPendingOutcomeCandidates(
                new Date(now.getTime() - CANDIDATE_LOOKBACK_MS),
                new Date(now.getTime() + CANDIDATE_LOOKAHEAD_MS)
            )
        ).filter(candidate => isRecordableSubject(candidate.subject));
        if (candidates.length === 0) return { status: 'ok', recorded: 0 };
        const events = await deps.expectations.announcedSince(
            calendarInstant(new Date(now.getTime() - CALENDAR_LOOKBACK_MS))
        );
        const results = await Promise.all(
            candidates.map(async (candidate): Promise<number> => {
                try {
                    if (candidate.resolvesAt === null) return 0;
                    const matched = matchCalendarEvent(
                        candidate.subject,
                        candidate.resolvesAt,
                        events
                    );
                    if (matched === null) {
                        warnUnmatchedOnce(
                            candidate.subject,
                            candidate.resolvesAt,
                            now
                        );
                        return 0;
                    }
                    if (
                        now.getTime() <
                        matched.at.getTime() + OUTCOME_SETTLE_MS
                    ) {
                        return 0;
                    }
                    const reaction = await readReaction(deps, matched.at);
                    const recorded = await deps.expectations.repo.recordOutcome(
                        buildOutcomeRecord(candidate, matched, reaction)
                    );
                    return recorded ? 1 : 0;
                } catch (error) {
                    console.error(
                        `[market-pulse] expectations outcome ${candidate.subject} failed:`,
                        redactDbErrorForLog(error)
                    );
                    return 0;
                }
            })
        );
        return {
            status: 'ok',
            recorded: results.reduce((sum, count) => sum + count, 0),
        };
    } catch (error) {
        return failed('outcomes', error);
    }
}

/**
 * 시장 기대 단계. `MARKET_EXPECTATIONS_ENABLED`가 꺼지면 요청 없이 건너뛴다.
 *
 * - 시간당(분 < 15): 모든 출처를 모아 Redis 최신값(가족별 3시간)과 ZQ 원본을 갱신하고 소스 건강을 센다.
 * - 일일 스냅샷: UTC 22:00 이후 첫 tick(그날 행이 없을 때). 일부 소스만 빠졌으면 이후 시간당 tick이 다시 쓴다.
 * - 결과 기록: 시간당. 경제 캘린더에 `actual`이 도착한 추적 대상을 발표 +60분 반응과 함께 한 번 남긴다.
 * - 알림: 소스가 24시간(ZQ는 26시간) 넘게 비거나 실패하면 운영자 메일 하루 한 통.
 *
 * 네 하위 작업은 서로 격리돼 하나가 던져도 나머지가 돈다. 단계 전체는 `EXPECTATIONS_STEP_TIMEOUT_MS`(150초)를 넘기면
 * `timeout`으로 끝난다: 못 끝낸 수집 단위는 실패로 닫혀 직전 항목이 이어 붙고, 끝낸 단위의 최신값만 쓰이며, 일일 스냅샷과
 * 결과 기록은 건너뛴다.
 */
export async function runExpectations(
    deps: ExpectationsStepDeps,
    now: Date
): Promise<ExpectationsResult> {
    if (!deps.expectations.isEnabled()) {
        return { status: 'skipped', reason: 'disabled' };
    }
    const plan = planExpectationsTick({
        now,
        groupsWrittenToday: await groupsWrittenToday(deps, now),
    });
    const controller = new AbortController();
    const timer = setTimeout(() => {
        console.warn(
            `[market-pulse] expectations step timed out after ${EXPECTATIONS_STEP_TIMEOUT_MS / MS_PER_SECOND}s`
        );
        controller.abort();
    }, EXPECTATIONS_STEP_TIMEOUT_MS);
    try {
        return await runPlanned(deps, now, plan, controller.signal);
    } finally {
        clearTimeout(timer);
    }
}

async function outcomesOrSkip(
    deps: ExpectationsStepDeps,
    now: Date,
    plan: { outcomes: boolean },
    signal: AbortSignal
): Promise<ExpectationsData['outcomes']> {
    if (signal.aborted) return { status: 'skipped', reason: 'timeout' };
    if (!plan.outcomes) return { status: 'skipped', reason: 'not-hourly-tick' };
    return recordOutcomes(deps, now);
}

async function runPlanned(
    deps: ExpectationsStepDeps,
    now: Date,
    plan: ReturnType<typeof planExpectationsTick>,
    signal: AbortSignal
): Promise<ExpectationsResult> {
    const collected = plan.refresh
        ? await runRefreshAndDaily(deps, now, plan, signal)
        : ({
              refresh: { status: 'skipped', reason: 'not-hourly-tick' },
              daily: { status: 'skipped', reason: 'not-daily-tick' },
              alert: { status: 'skipped', reason: 'no-refresh' },
          } satisfies Pick<ExpectationsData, 'refresh' | 'daily' | 'alert'>);
    const outcomes = await outcomesOrSkip(deps, now, plan, signal);
    return {
        status: signal.aborted ? 'timeout' : 'ok',
        ...collected,
        outcomes,
    };
}
