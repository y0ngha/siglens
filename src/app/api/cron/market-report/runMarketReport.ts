import type { MarketArticleRepository } from '@/entities/market-article/api/marketArticleRepository';
import {
    US_CLOSE_KO_SCOPE,
    type MarketArticleListItem,
    type MarketArticleRecord,
    type UsCloseSnapshot,
} from '@/entities/market-article/model';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { CollectInput } from './collectUsCloseSnapshot';
import type { MarketWrapComposer } from './marketWrapComposer';
import {
    notifyFailureOnce,
    type FailureNotice,
    type OperatorNotifier,
} from './notifyFailure';
import {
    SIMILARITY_WINDOW,
    publishMarketArticle,
} from './publishMarketArticle';
import type { PublishDeps } from './publishMarketArticle';
import {
    runPreopenReport,
    type PreopenReportDeps,
    type PreopenReportResult,
} from './runPreopenReport';
import {
    MAX_ATTEMPTS,
    isFinalTick,
    isPreopenWindow,
    isCatchUpTick,
    sessionClockAt,
    sessionGate,
    waitsForOfficialClose,
    type SessionGate,
} from './sessionGate';
import { toMarketWrapInput } from './toMarketWrapInput';

/** 크론이 쓰는 모든 바깥 세계. 실제 구현은 `createDeps.ts`, 테스트는 가짜다. */
export interface MarketReportDeps extends PublishDeps {
    repository: Pick<
        MarketArticleRepository,
        'findBySlug' | 'listRecent' | 'upsert'
    >;
    collect(input: CollectInput): Promise<UsCloseSnapshot>;
    /** 글 제목(`buildArticleTitle` + 번역). 스냅샷에서만 만든다. */
    buildTitle(snapshot: UsCloseSnapshot): Promise<string>;
    composer: MarketWrapComposer;
    notify: OperatorNotifier;
    /**
     * 장 시작 전 글(`MARKET_PREOPEN_ENABLED`). 없으면 이 크론은 장 시작 전 글을 만들지 않고 장 마감 글만 다룬다 — 스위치가
     * 꺼진 채로는 기존 동작이 한 줄도 바뀌지 않는다.
     */
    preopen?: PreopenReportDeps;
}

export interface RunMarketReportOptions {
    now: Date;
    isDeadlineReached: () => boolean;
    /**
     * 크론 데드라인에 맞춰 중단되는 신호. 작성기가 모델 호출 도중에도 데드라인에 끊기게 넘긴다. 없으면 호출을 끊지
     * 않는다.
     */
    deadlineSignal?: AbortSignal;
}

type SkipGate = Extract<
    SessionGate,
    { kind: 'holiday' | 'too_early' | 'exists' | 'exhausted' }
>;

export type MarketReportResult =
    | PreopenReportResult
    | { skipped: 'disabled' | 'retry_later' | SkipGate['kind'] }
    | {
          sessionDate: string;
          outcome: 'published' | 'data_only';
          indexable: boolean;
          attempts: number;
      };

function isSkip(gate: SessionGate): gate is SkipGate {
    return (
        gate.kind === 'holiday' ||
        gate.kind === 'too_early' ||
        gate.kind === 'exists' ||
        gate.kind === 'exhausted'
    );
}

/** 서술을 시도하고도 `data_only`가 된 글인가. 서술을 시도하지 않은 표 전용 글(`model: null`)은 세지 않는다. */
function isAttemptedDataOnly(item: {
    status: string;
    model: string | null;
}): boolean {
    return item.status === 'data_only' && item.model !== null;
}

function errorName(error: unknown): string {
    return error instanceof Error ? error.name : typeof error;
}

/**
 * 실패한 시도를 `failed` 행으로 남긴다(다음 tick이 `attempts < MAX_ATTEMPTS`면 다시 시도한다). 이 쓰기가 실패해도
 * 원래 오류를 가리지 않는다.
 */
async function recordFailure(
    deps: MarketReportDeps,
    snapshot: UsCloseSnapshot,
    attempts: number,
    existing: MarketArticleRecord | null,
    error: unknown,
    now: Date
): Promise<void> {
    const alreadyAlerted = existing?.verification.alerted === true;
    const notice: FailureNotice = {
        kind: 'run_failed',
        sessionDate: snapshot.sessionDate,
        detail: `시도 ${attempts}/${MAX_ATTEMPTS}: ${errorName(error)}`,
    };
    const sent = await notifyFailureOnce(deps.notify, notice, alreadyAlerted);
    // 실패 원인이 제목 만들기일 수도 있다. 그때도 시도 횟수와 알림 여부는 남아야 하므로 날짜로 대신한다.
    const title = await deps
        .buildTitle(snapshot)
        .catch(() => snapshot.sessionDate);
    try {
        await deps.repository.upsert({
            kind: 'close',
            market: 'us',
            slug: snapshot.sessionDate,
            locale: 'ko',
            sessionDate: snapshot.sessionDate,
            title,
            summary: null,
            narrative: null,
            data: snapshot,
            sources: [],
            status: 'failed',
            verification: {
                attempts: [],
                ...(alreadyAlerted || sent ? { alerted: true } : {}),
            },
            model: null,
            promptVersion: null,
            indexable: false,
            attempts,
            publishedAt: null,
        });
    } catch (writeError) {
        console.error(
            `[market-report] failed row not saved (${now.toISOString()}):`,
            redactDbErrorForLog(writeError)
        );
    }
}

/**
 * 한 tick의 일: 게이트 → 수집 → 작성 → 발행 → 알림. tick이 장 시작 전 창(개장 90분 전부터 한 시간) 안이고 장 시작 전 글이
 * 켜져 있으면(`deps.preopen`) 장 시작 전 글(`runPreopenReport`)을, 아니면 장 마감 글을 다룬다. 두 창은 겹치지 않는다
 * (장 마감 글은 마감 40분 뒤부터다). 크론은 마감 뒤 매시 20분·45분·55분에 여러 번 불리고, 게이트가 "이미 끝난
 * 세션"·"너무 이른 시각"·"휴장일"을 걸러 같은 세션을 두 번 쓰지 않는다.
 *
 * 던지는 경우(호출 틀이 `[market-report] run failed`로 기록한다): 수집 실패(행 없음, 다음 tick이 다시), 작성·저장
 * 실패(`failed` 행을 남기고 다시 던진다). `data_only`는 실패가 아니다.
 */
export async function runMarketReport(
    deps: MarketReportDeps,
    { now, isDeadlineReached, deadlineSignal }: RunMarketReportOptions
): Promise<MarketReportResult> {
    const nowMs = now.getTime();
    const clock = sessionClockAt(nowMs);
    if (deps.preopen !== undefined && isPreopenWindow(clock))
        return runPreopenReport({ ...deps, preopen: deps.preopen }, clock, {
            now,
            isDeadlineReached,
            deadlineSignal,
        });
    // 휴장·이른 시각은 DB를 읽지 않고 끝낸다.
    const early = sessionGate(clock, null);
    if (early.kind === 'holiday' || early.kind === 'too_early') {
        console.log(`[market-report] skipped: ${early.kind}`);
        return { skipped: early.kind };
    }

    const existing = await deps.repository.findBySlug({
        kind: 'close',
        market: 'us',
        slug: clock.sessionDate,
        locale: 'ko',
    });
    const gate = sessionGate(clock, existing);
    if (isSkip(gate)) {
        console.log(`[market-report] skipped: ${gate.kind}`);
        return { skipped: gate.kind };
    }
    if (gate.kind === 'retry' && isCatchUpTick(nowMs)) {
        console.log('[market-report] skipped: retry_later');
        return { skipped: 'retry_later' };
    }
    const attempts = gate.attempts + 1;

    const snapshot = await deps
        .collect({
            sessionDate: clock.sessionDate,
            earlyClose: clock.earlyClose,
            closeAtMs: clock.closeAtMs,
            now,
            waitForOfficialClose: waitsForOfficialClose(nowMs),
        })
        .catch(async (error: unknown): Promise<never> => {
            console.error(
                '[market-report] collect failed:',
                redactDbErrorForLog(error)
            );
            // 행이 없으면 다음 tick이 다시 시도한다. 마지막 tick까지 행이 없으면 사람이 알아야 한다.
            if (existing === null && isFinalTick(nowMs))
                await notifyFailureOnce(
                    deps.notify,
                    {
                        kind: 'no_row',
                        sessionDate: clock.sessionDate,
                        detail: `수집 실패: ${errorName(error)}`,
                    },
                    false
                );
            throw error;
        });

    try {
        if (isDeadlineReached())
            throw new Error('[market-report] deadline reached before compose');
        const wrapInput = toMarketWrapInput(snapshot);
        const composed =
            deadlineSignal === undefined
                ? await deps.composer(wrapInput)
                : await deps.composer(wrapInput, { signal: deadlineSignal });
        const recent: MarketArticleListItem[] =
            await deps.repository.listRecent(
                SIMILARITY_WINDOW + 1,
                US_CLOSE_KO_SCOPE,
                { includeScheduled: true }
            );

        // 이틀 연속 "서술을 시도하고도 표만 나간" 세션이면 한 번 알린다(검증 기준이 맞지 않는다는 신호).
        const previous = recent.find(
            item => item.sessionDate < snapshot.sessionDate
        );
        const streak =
            isAttemptedDataOnly({
                status: composed.status,
                model: composed.model,
            }) &&
            previous !== undefined &&
            isAttemptedDataOnly(previous);
        const alreadyAlerted = existing?.verification.alerted === true;
        const sentStreak =
            streak &&
            (await notifyFailureOnce(
                deps.notify,
                {
                    kind: 'data_only_streak',
                    sessionDate: snapshot.sessionDate,
                    detail: `직전 세션(${previous.sessionDate})도 서술 없이 표만 나갔어요.`,
                },
                alreadyAlerted
            ));

        const outcome = await publishMarketArticle(deps, {
            snapshot,
            title: await deps.buildTitle(snapshot),
            composed,
            attempts,
            now,
            recent,
            alerted: alreadyAlerted || sentStreak,
        });
        return {
            sessionDate: snapshot.sessionDate,
            outcome: outcome.status,
            indexable: outcome.indexable,
            attempts,
        };
    } catch (error) {
        console.error(
            '[market-report] compose or publish failed:',
            redactDbErrorForLog(error)
        );
        await recordFailure(deps, snapshot, attempts, existing, error, now);
        throw error;
    }
}
