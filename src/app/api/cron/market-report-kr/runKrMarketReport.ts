import type { MarketArticleRepository } from '@/entities/market-article/api/marketArticleRepository';
import {
    KR_CLOSE_KO_SCOPE,
    KR_PREOPEN_KO_SCOPE,
    type KrCloseSnapshot,
    type KrPreopenSnapshot,
    type MarketArticleListItem,
    type MarketArticleRecordOf,
    type MarketArticleScope,
} from '@/entities/market-article/model';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { MarketWrapComposer } from '../market-report/marketWrapComposer';
import {
    notifyFailureOnce,
    type FailureNotice,
    type OperatorNotifier,
} from '../market-report/notifyFailure';
import {
    SIMILARITY_WINDOW,
    publishMarketArticle,
    type PublishDeps,
} from '../market-report/publishMarketArticle';
import type { KrCloseCollectInput } from './collectKrCloseSnapshot';
import type { KrPreopenCollectInput } from './collectKrPreopenSnapshot';
import {
    KR_MAX_ATTEMPTS,
    isKrFinalCloseTick,
    krRowGate,
    krTickAt,
    type KrArticleKind,
} from './krSessionGate';
import { toKrMarketPreopenInput, toKrMarketWrapInput } from './toKrWrapInput';

const LOG = '[market-report-kr]';

/** 크론이 쓰는 모든 바깥 세계. 실제 구현은 `createDeps.ts`, 테스트는 가짜다. */
export interface KrMarketReportDeps extends Omit<PublishDeps, 'revalidate'> {
    repository: Pick<
        MarketArticleRepository,
        'findKrCloseBySlug' | 'findKrPreopenBySlug' | 'listRecent' | 'upsert'
    >;
    collectClose(input: KrCloseCollectInput): Promise<KrCloseSnapshot>;
    collectPreopen(input: KrPreopenCollectInput): Promise<KrPreopenSnapshot>;
    /** 글 제목(`buildKrCloseTitle`·`buildKrPreopenTitle` + 번역). 스냅샷에서만 만든다. */
    buildCloseTitle(snapshot: KrCloseSnapshot): Promise<string>;
    buildPreopenTitle(snapshot: KrPreopenSnapshot): Promise<string>;
    composer: MarketWrapComposer;
    notify: OperatorNotifier;
    /** 글 읽기 캐시 태그(허브 + 그 날짜) 무효화. 종류마다 태그가 다르다. */
    revalidate(sessionDate: string, kind: KrArticleKind): void;
}

export interface RunKrMarketReportOptions {
    now: Date;
    isDeadlineReached: () => boolean;
    /** 크론 데드라인에 맞춰 중단되는 신호. 작성기가 모델 호출 도중에도 끊기게 넘긴다. 없으면 끊지 않는다. */
    deadlineSignal?: AbortSignal;
}

type SkipReason =
    | 'holiday'
    | 'weekend'
    | 'too_early'
    | 'session_started'
    | 'always_open'
    | 'exists'
    | 'exhausted';

export type KrMarketReportResult =
    | { skipped: 'disabled' | SkipReason }
    | {
          article: KrArticleKind;
          sessionDate: string;
          outcome: 'published' | 'data_only';
          indexable: boolean;
          attempts: number;
      };

function errorName(error: unknown): string {
    return error instanceof Error ? error.name : typeof error;
}

/** 서술을 시도하고도 `data_only`가 된 글인가. 서술을 시도하지 않은 표 전용 글(`model: null`)은 세지 않는다. */
function isAttemptedDataOnly(item: {
    status: string;
    model: string | null;
}): boolean {
    return item.status === 'data_only' && item.model !== null;
}

/**
 * 실패한 시도를 `failed` 행으로 남긴다(다음 tick이 `attempts < KR_MAX_ATTEMPTS`면 다시 시도한다). 이 쓰기가 실패해도 원래
 * 오류를 가리지 않는다.
 */
async function recordFailure(
    deps: KrMarketReportDeps,
    snapshot: KrCloseSnapshot | KrPreopenSnapshot,
    title: string,
    attempts: number,
    existing: Pick<MarketArticleRecordOf<unknown>, 'verification'> | null,
    error: unknown,
    now: Date
): Promise<void> {
    const alreadyAlerted = existing?.verification.alerted === true;
    const notice: FailureNotice = {
        kind: 'run_failed',
        market: 'kr',
        article: snapshot.kind,
        sessionDate: snapshot.sessionDate,
        detail: `시도 ${attempts}/${KR_MAX_ATTEMPTS}: ${errorName(error)}`,
    };
    const sent = await notifyFailureOnce(deps.notify, notice, alreadyAlerted);
    try {
        await deps.repository.upsert({
            kind: snapshot.kind,
            market: 'kr',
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
            `${LOG} failed row not saved (${now.toISOString()}):`,
            redactDbErrorForLog(writeError)
        );
    }
}

interface KindSpec<S extends KrCloseSnapshot | KrPreopenSnapshot> {
    kind: KrArticleKind;
    existing: Pick<MarketArticleRecordOf<unknown>, 'verification'> | null;
    collect(): Promise<S>;
    title(snapshot: S): Promise<string>;
    input(snapshot: S): Parameters<MarketWrapComposer>[0];
    scope: MarketArticleScope;
}

/**
 * 한 종류의 글을 만든다: 수집 → 작성 → 발행(+ 실패 기록·알림). 마감 글과 시작 전 글이 같은 흐름이라 한 곳에 둔다.
 * 던지는 경우(호출 틀이 `[market-report-kr] run failed`로 기록한다): 수집 실패(행 없음, 다음 tick이 다시), 작성·저장 실패
 * (`failed` 행을 남기고 다시 던진다). `data_only`는 실패가 아니다.
 */
async function produce<S extends KrCloseSnapshot | KrPreopenSnapshot>(
    deps: KrMarketReportDeps,
    spec: KindSpec<S>,
    { now, isDeadlineReached, deadlineSignal }: RunKrMarketReportOptions,
    attempts: number,
    onCollectFailed: (error: unknown) => Promise<void>
): Promise<KrMarketReportResult> {
    const snapshot = await spec.collect().catch(async (error: unknown) => {
        console.error(
            `${LOG} ${spec.kind} collect failed:`,
            redactDbErrorForLog(error)
        );
        await onCollectFailed(error);
        throw error;
    });
    let title = snapshot.sessionDate;
    try {
        title = await spec.title(snapshot);
        if (isDeadlineReached())
            throw new Error(`${LOG} deadline reached before compose`);
        const input = spec.input(snapshot);
        const composed =
            deadlineSignal === undefined
                ? await deps.composer(input)
                : await deps.composer(input, { signal: deadlineSignal });
        const recent: MarketArticleListItem[] =
            await deps.repository.listRecent(
                SIMILARITY_WINDOW + 1,
                spec.scope,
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
        const alreadyAlerted = spec.existing?.verification.alerted === true;
        const sentStreak =
            streak &&
            (await notifyFailureOnce(
                deps.notify,
                {
                    kind: 'data_only_streak',
                    market: 'kr',
                    article: spec.kind,
                    sessionDate: snapshot.sessionDate,
                    detail: `직전 세션(${previous.sessionDate})도 서술 없이 표만 나갔어요.`,
                },
                alreadyAlerted
            ));

        const outcome = await publishMarketArticle(
            {
                ...deps,
                revalidate: sessionDate =>
                    deps.revalidate(sessionDate, spec.kind),
            },
            {
                snapshot,
                title,
                composed,
                attempts,
                now,
                recent,
                alerted: alreadyAlerted || sentStreak,
            }
        );
        return {
            article: spec.kind,
            sessionDate: snapshot.sessionDate,
            outcome: outcome.status,
            indexable: outcome.indexable,
            attempts,
        };
    } catch (error) {
        console.error(
            `${LOG} ${spec.kind} compose or publish failed:`,
            redactDbErrorForLog(error)
        );
        await recordFailure(
            deps,
            snapshot,
            title,
            attempts,
            spec.existing,
            error,
            now
        );
        throw error;
    }
}

/**
 * 한 tick의 일: 게이트 → 수집 → 작성 → 발행 → 알림. 어느 글을 만들지는 core 세션 게이트(`krTickAt`)가 한국 시각으로 정한다:
 * 장 시작 전 글은 개장 60분 전부터, 장 마감 글은 마감 20분 뒤부터다. 크론이 한 창에 여러 번 불려도 같은 세션 날짜는 한 번만
 * 만들어진다(기존 행이 있으면 건너뛰고, 키가 같으면 upsert가 한 행으로 합친다).
 */
export async function runKrMarketReport(
    deps: KrMarketReportDeps,
    options: RunKrMarketReportOptions
): Promise<KrMarketReportResult> {
    const { now } = options;
    const tick = krTickAt(now);
    if (tick.kind === 'none') {
        const skipKind = tick.reason;
        console.log(`${LOG} skipped: ${skipKind}`);
        return { skipped: skipKind };
    }

    if (tick.kind === 'preopen') {
        const existing = await deps.repository.findKrPreopenBySlug(
            tick.sessionDate
        );
        const gate = krRowGate(existing);
        if (gate.kind === 'exists' || gate.kind === 'exhausted') {
            console.log(`${LOG} preopen skipped: ${gate.kind}`);
            return { skipped: gate.kind };
        }
        return produce<KrPreopenSnapshot>(
            deps,
            {
                kind: 'preopen',
                existing,
                collect: () =>
                    deps.collectPreopen({
                        sessionDate: tick.sessionDate,
                        now,
                    }),
                title: snapshot => deps.buildPreopenTitle(snapshot),
                input: toKrMarketPreopenInput,
                scope: KR_PREOPEN_KO_SCOPE,
            },
            options,
            gate.attempts + 1,
            async () => undefined
        );
    }

    const existing = await deps.repository.findKrCloseBySlug(tick.sessionDate);
    const gate = krRowGate(existing);
    if (gate.kind === 'exists' || gate.kind === 'exhausted') {
        console.log(`${LOG} close skipped: ${gate.kind}`);
        return { skipped: gate.kind };
    }
    return produce<KrCloseSnapshot>(
        deps,
        {
            kind: 'close',
            existing,
            collect: () =>
                deps.collectClose({
                    sessionDate: tick.sessionDate,
                    closeAtMs: tick.closeAtMs,
                    now,
                }),
            title: snapshot => deps.buildCloseTitle(snapshot),
            input: toKrMarketWrapInput,
            scope: KR_CLOSE_KO_SCOPE,
        },
        options,
        gate.attempts + 1,
        // 행이 없으면 다음 tick이 다시 시도한다. 마지막 tick까지 행이 없으면 사람이 알아야 한다.
        async error => {
            if (existing === null && isKrFinalCloseTick(now.getTime()))
                await notifyFailureOnce(
                    deps.notify,
                    {
                        kind: 'no_row',
                        market: 'kr',
                        article: 'close',
                        sessionDate: tick.sessionDate,
                        detail: `수집 실패: ${errorName(error)}`,
                    },
                    false
                );
        }
    );
}
