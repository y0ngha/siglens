import type { MarketArticleRepository } from '@/entities/market-article/api/marketArticleRepository';
import {
    US_PREOPEN_KO_SCOPE,
    type MarketArticleListItem,
    type PreopenArticleRecord,
    type UsPreopenSnapshot,
} from '@/entities/market-article/model';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { PreopenCollectInput } from './collectUsPreopenSnapshot';
import type { MarketWrapComposer } from './marketWrapComposer';
import {
    notifyFailureOnce,
    type FailureNotice,
    type OperatorNotifier,
} from './notifyFailure';
import {
    SIMILARITY_WINDOW,
    publishMarketArticle,
    type PublishDeps,
} from './publishMarketArticle';
import {
    MAX_ATTEMPTS,
    existingRowGate,
    type SessionClock,
    type SessionGate,
} from './sessionGate';
import { toMarketPreopenInput } from './toMarketPreopenInput';

/** 장 시작 전 글에만 필요한 바깥 세계. 없으면 이 크론은 장 시작 전 글을 만들지 않는다(`MARKET_PREOPEN_ENABLED`가 꺼짐). */
export interface PreopenReportDeps {
    repository: Pick<MarketArticleRepository, 'findPreopenBySlug'>;
    collect(input: PreopenCollectInput): Promise<UsPreopenSnapshot>;
    /** 글 제목(`buildPreopenTitle` + 번역). 스냅샷에서만 만든다. */
    buildTitle(snapshot: UsPreopenSnapshot): Promise<string>;
    /** 장 시작 전 글의 캐시 태그(허브 + 그 날짜) 무효화. */
    revalidate(sessionDate: string): void;
}

/** `runPreopenReport`가 쓰는 의존성. `MarketReportDeps`가 이 모양을 그대로 만족한다. */
export interface PreopenRunDeps extends PublishDeps {
    repository: Pick<MarketArticleRepository, 'listRecent' | 'upsert'>;
    composer: MarketWrapComposer;
    notify: OperatorNotifier;
    preopen: PreopenReportDeps;
}

export interface PreopenRunOptions {
    now: Date;
    isDeadlineReached: () => boolean;
    deadlineSignal?: AbortSignal;
}

type PreopenSkip = Extract<SessionGate, { kind: 'exists' | 'exhausted' }>;

export type PreopenReportResult =
    | { article: 'preopen'; skipped: PreopenSkip['kind'] }
    | {
          article: 'preopen';
          sessionDate: string;
          outcome: 'published' | 'data_only';
          indexable: boolean;
          attempts: number;
      };

function errorName(error: unknown): string {
    return error instanceof Error ? error.name : typeof error;
}

/** 서술을 시도하고도 `data_only`가 된 글인가(장 마감 글의 연속 알림과 같은 정의). */
function isAttemptedDataOnly(item: {
    status: string;
    model: string | null;
}): boolean {
    return item.status === 'data_only' && item.model !== null;
}

/**
 * 실패한 시도를 `failed` 행으로 남긴다(창 안의 다음 tick이 `attempts < MAX_ATTEMPTS`면 다시 시도한다). 이 쓰기가 실패해도
 * 원래 오류를 가리지 않는다.
 */
async function recordFailure(
    deps: PreopenRunDeps,
    snapshot: UsPreopenSnapshot,
    attempts: number,
    existing: PreopenArticleRecord | null,
    error: unknown,
    now: Date
): Promise<void> {
    const alreadyAlerted = existing?.verification.alerted === true;
    const notice: FailureNotice = {
        kind: 'run_failed',
        article: 'preopen',
        sessionDate: snapshot.sessionDate,
        detail: `시도 ${attempts}/${MAX_ATTEMPTS}: ${errorName(error)}`,
    };
    const sent = await notifyFailureOnce(deps.notify, notice, alreadyAlerted);
    const title = await deps.preopen
        .buildTitle(snapshot)
        .catch(() => snapshot.sessionDate);
    try {
        await deps.repository.upsert({
            kind: 'preopen',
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
            `[market-report] failed preopen row not saved (${now.toISOString()}):`,
            redactDbErrorForLog(writeError)
        );
    }
}

/**
 * 장 시작 전 글 한 tick: 게이트 → 수집 → 작성 → 발행. 장 마감 글(`runMarketReport`)과 같은 모양이다. 호출부가 이 tick이
 * 장 시작 전 창 안인지(`isPreopenWindow`) 이미 판정했으므로 여기서는 기존 행만 본다 — 같은 날짜는 한 번만 만들어진다.
 *
 * 수집이 던지면(선물 시세 전부 없음 등) 행을 남기지 않고 던진다: 창 안의 다음 tick이 다시 시도한다. 작성·저장이 던지면
 * `failed` 행을 남기고 다시 던진다.
 */
export async function runPreopenReport(
    deps: PreopenRunDeps,
    clock: SessionClock,
    { now, isDeadlineReached, deadlineSignal }: PreopenRunOptions
): Promise<PreopenReportResult> {
    const existing = await deps.preopen.repository.findPreopenBySlug({
        market: 'us',
        slug: clock.sessionDate,
        locale: 'ko',
    });
    const gate = existingRowGate(existing);
    if (gate.kind === 'exists' || gate.kind === 'exhausted') {
        console.log(`[market-report] preopen skipped: ${gate.kind}`);
        return { article: 'preopen', skipped: gate.kind };
    }
    const attempts = gate.attempts + 1;

    const snapshot = await deps.preopen
        .collect({
            sessionDate: clock.sessionDate,
            earlyClose: clock.earlyClose,
            now,
        })
        .catch((error: unknown): Promise<never> => {
            console.error(
                '[market-report] preopen collect failed:',
                redactDbErrorForLog(error)
            );
            throw error;
        });

    try {
        if (isDeadlineReached())
            throw new Error(
                '[market-report] deadline reached before preopen compose'
            );
        const wrapInput = toMarketPreopenInput(snapshot);
        const composed =
            deadlineSignal === undefined
                ? await deps.composer(wrapInput)
                : await deps.composer(wrapInput, { signal: deadlineSignal });
        const recent: MarketArticleListItem[] =
            await deps.repository.listRecent(
                SIMILARITY_WINDOW + 1,
                US_PREOPEN_KO_SCOPE,
                { includeScheduled: true }
            );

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
                    article: 'preopen',
                    sessionDate: snapshot.sessionDate,
                    detail: `직전 세션(${previous.sessionDate})도 서술 없이 표만 나갔어요.`,
                },
                alreadyAlerted
            ));

        const outcome = await publishMarketArticle(
            // 발행이 부르는 `revalidate`는 장 시작 전 글의 태그다.
            { ...deps, revalidate: deps.preopen.revalidate },
            {
                snapshot,
                title: await deps.preopen.buildTitle(snapshot),
                composed,
                attempts,
                now,
                recent,
                alerted: alreadyAlerted || sentStreak,
            }
        );
        return {
            article: 'preopen',
            sessionDate: snapshot.sessionDate,
            outcome: outcome.status,
            indexable: outcome.indexable,
            attempts,
        };
    } catch (error) {
        console.error(
            '[market-report] preopen compose or publish failed:',
            redactDbErrorForLog(error)
        );
        await recordFailure(deps, snapshot, attempts, existing, error, now);
        throw error;
    }
}
