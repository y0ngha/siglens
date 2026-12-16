import {
    type AgentMessage,
    runAgentTurn,
    splitAgentFollowUps,
    type Tier,
} from '@y0ngha/siglens-core';
import {
    AgentTurnError,
    agentEventStream,
} from '@/app/api/ai/chat/agentEventStream';
import {
    agentGlobalLimitsFromEnv,
    createAgentCounters,
} from '@/app/api/ai/chat/counters';
import { createFollowUpTextFilter } from '@/app/api/ai/chat/followUps';
import type {
    ChatMessageRecord,
    NewChatMessage,
} from '@/entities/chat-conversation/model';
import { generateGuestConversationKey } from '@/entities/guest-chat-log/server/generateGuestConversationKey';
import { getAgentProvider } from '@/entities/llm-provider/api/agent/getAgentProvider';
import {
    AGENT_FALLBACK_MODEL,
    AGENT_MODEL,
    type AgentProviderState,
} from '@/entities/llm-provider/api/agent/router';
import {
    availableToolNames,
    createToolExecutor,
} from '@/features/agent-tools/server/createToolExecutor';
import {
    AGENT_TOOLSET_VERSION,
    SIGLENS_AGENT_TOOL_SET,
} from '@/features/agent-tools/spec/agentToolSet';
import { isGuestChatLogActive } from '@/shared/api/guestChatLogEnabled';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';
import { checkAnswerGrounding, type GroundingCheck } from './groundingCheck';
import { persistedStatusFor } from './persistedStatus';
import { isConversationGone, type ReadyTurn } from './prepareTurn';
import { recordGuestChatTurn } from './recordGuestChatTurn';
import { classifyToolResult, type ToolOutcome } from './toolOutcome';
import { createTurnCharts } from './turnCharts';
import type { TurnSlot } from './turnSlots';

/**
 * Answer length cap per provider call. Core's default (4,096) cut long
 * multi-symbol summaries mid-sentence; DeepSeek accepts far more, and a turn
 * rarely needs more than this.
 */
const AGENT_MAX_OUTPUT_TOKENS = 8_192;

/**
 * 행 저장이 대화 삭제 경합(FK 위반)으로 실패하면 원본 드라이버 오류 대신
 * `AgentTurnError('not_found')`로 바꿔 던진다 — 클라이언트에 SQL·바인딩 값이
 * 새지 않고, 이미 끝난 턴이 모호한 `server_error`로 보이지 않는다.
 */
export async function appendOrNotFound(
    repo: NonNullable<ReadyTurn['repo']>,
    conversationId: string,
    rows: NewChatMessage[]
): Promise<ChatMessageRecord[]> {
    try {
        return await repo.appendMessages(conversationId, rows);
    } catch (error) {
        if (isConversationGone(error)) throw new AgentTurnError('not_found');
        throw error;
    }
}

/**
 * 턴의 시계 메모를 만든 시각을 user 행에 저장한다(시각만 — 메모 문구에는 사용자의 현지 시각·시간대가 들어
 * 있어 저장하지 않는다). 실패해도 턴은 계속한다 — 시각이 없으면 다음 턴의 provider 캐시가 한 번 빗나갈 뿐이고,
 * 이미 끝난 (과금된) 턴을 저장 오류로 잃을 이유가 없다.
 */
async function persistTurnAt(
    repo: NonNullable<ReadyTurn['repo']>,
    conversationId: string,
    messageId: string,
    turnAt: string
): Promise<void> {
    try {
        await repo.setTurnAt(conversationId, messageId, turnAt);
    } catch (error) {
        console.warn(
            '[agent] turn time save failed:',
            redactDbErrorForLog(error)
        );
    }
}

export interface AgentTurnStreamParams {
    turn: ReadyTurn;
    /** 쿼터·락·도구 실행기가 보는 주체 — 회원 id 또는 `guest:<cookie id>`. */
    subject: string;
    guest: boolean;
    /**
     * 비회원이 이전 턴에서 받아 둔 대화 키(`parseBody`가 모양을 확인한 값). 없거나 저장이 꺼져 있으면 `null`.
     * 저장이 켜져 있을 때만 쓰이고, 없으면 서버가 새로 만든다 — 쿠키·IP에서 만들지 않는다.
     */
    guestConversationKey?: string | null;
    tier: Tier;
    locale: Locale;
    /** 클라이언트가 보낸 시간대 헤더 값. 신뢰하지 않는다 — core가 검증한다. */
    timeZone: string | undefined;
    /** 턴이 끝나면(성공·실패·중단) 정확히 한 번 불리는 슬롯·락 반납. */
    release: () => Promise<void>;
    /**
     * 이 턴이 쥔 슬롯. 새 분석(`run_fresh_analysis`) 결과만 기다리는 동안 주차해 "일하는 턴" 수에서
     * 뺀다. 반납은 `release`가 한다.
     */
    slot: TurnSlot;
    /** 줄에서 기다린 시간(ms). 기다리지 않았으면 0. `[Agent]` 줄에 싣는다. */
    queuedMs: number;
}

interface LoggedToolCall {
    name: string;
    ms: number;
    status: string;
    /** 결과가 비었거나(`empty`) 일부만 찼거나(`partial`) 오류 객체였을 때만(`error_result`). */
    outcome?: ToolOutcome['outcome'];
    reason?: string;
}

/** 결과가 비었거나 일부만 찬 호출 — 오류 객체(`error_result`)는 빈 결과로 세지 않는다. */
function isEmptyResult(call: LoggedToolCall): boolean {
    return call.outcome === 'empty' || call.outcome === 'partial';
}

/**
 * `[Agent]` 줄의 도구 호출 목록. 시간·상태에 더해, 결과 원문을 보고 빈 결과 표시를 붙인다
 * ({@link classifyToolResult}). 호출 id는 결과를 찾는 데만 쓰고 줄에는 싣지 않는다.
 */
export function describeToolCalls(
    timings: ReadonlyArray<{
        id: string;
        name: string;
        ms: number;
        status: string;
    }>,
    intermediate: readonly AgentMessage[]
): LoggedToolCall[] {
    const contentById = new Map(
        intermediate.flatMap(message =>
            message.role === 'tool' && message.toolCallId
                ? [[message.toolCallId, message.content] as const]
                : []
        )
    );
    return timings.map(({ id, name, ms, status }) => {
        const content = contentById.get(id);
        const outcome =
            status === 'ok' && content !== undefined
                ? classifyToolResult(content)
                : null;
        return outcome === null
            ? { name, ms, status }
            : { name, ms, status, ...outcome };
    });
}

/**
 * 한 번의 에이전트 턴을 SSE 스트림으로 실행한다. 클라이언트가 끊으면
 * `agentEventStream`의 `onAbort`가 provider/도구 signal을 중단시키고, 부분
 * 답변은 저장한 뒤 `release`가 불린다.
 */
export function agentTurnStream({
    turn,
    subject,
    guest,
    guestConversationKey = null,
    tier,
    locale,
    timeZone,
    release,
    slot,
    queuedMs,
}: AgentTurnStreamParams): ReadableStream<Uint8Array> {
    const {
        repo,
        conversationId,
        title,
        userMessage,
        userImages,
        userMessageId,
        userMessageSeq,
        turnAtRowId,
        history,
        earlierAnalyses,
        portfolioSymbols,
    } = turn;

    // 비회원 대화 저장은 방침 시행일 이후, 스위치가 켜져 있을 때만이다. 켜져 있으면 키를 클라이언트에 돌려줘
    // 같은 대화의 다음 턴이 같은 키로 이어지게 한다.
    const guestLogKey =
        guest && isGuestChatLogActive(new Date())
            ? (guestConversationKey ?? generateGuestConversationKey())
            : null;
    const controller = new AbortController();
    const charts = createTurnCharts();
    const executeTool = createToolExecutor(
        { analysisModel: AGENT_MODEL, earlierAnalyses },
        { onChart: charts.register }
    );
    // 도구 호출 id별 주차 해제 함수 — 새 분석을 기다리는 동안만 슬롯을 "일하는 턴"에서 뺀다.
    const unparkByCall = new Map<string, () => void>();
    const unparkCall = (id: string): void => {
        const unpark = unparkByCall.get(id);
        if (unpark === undefined) return;
        unparkByCall.delete(id);
        unpark();
    };
    // 비회원 대화 기록용 — 도구 결과는 원문이 아니라 core가 만든 `tool_end` 요약만 모은다.
    const toolEnds: Array<{
        id: string;
        status: 'ok' | 'error';
        ms: number;
        summary: string;
    }> = [];
    const toolTimings: Array<{
        /** 도구 호출 id — 결과 원문을 찾아 빈 결과를 표시하는 데만 쓰고, 로그에는 싣지 않는다. */
        id: string;
        name: string;
        ms: number;
        status: string;
    }> = [];
    // Shared across every provider call this turn makes; the router flips
    // `fallbackUsed` if/when DeepSeek fails and the fallback model answers instead.
    const providerState: AgentProviderState = { fallbackUsed: false };
    // 후속 질문 마커 줄은 클라이언트로 보내지 않는다 — 칩 항목은 `done`이 싣는다.
    const followUpFilter = createFollowUpTextFilter();

    return agentEventStream({
        meta: {
            conversationId,
            userMessageId,
            userMessageSeq,
            // Always AGENT_MODEL: this frame goes out before the turn runs,
            // so the fallback state isn't known yet.
            model: AGENT_MODEL,
            ...(title !== undefined ? { title } : {}),
            ...(guestLogKey !== null
                ? { guestConversationKey: guestLogKey }
                : {}),
        },
        onAbort: () => controller.abort(),
        work: async emit => {
            try {
                const result = await runAgentTurn(
                    {
                        userId: subject,
                        tier,
                        model: AGENT_MODEL,
                        locale,
                        history,
                        userMessage,
                        // 이번 턴 이미지만 모델에 보낸다 — core가 기록 속 과거 이미지는 싣지 않는다.
                        ...(userImages.length > 0
                            ? {
                                  userImages: userImages.map(image => ({
                                      mediaType: image.mediaType,
                                      data: image.bytes.toString('base64'),
                                  })),
                              }
                            : {}),
                        availableTools: availableToolNames(),
                        // 도구 명세·라우팅 줄·도구별 규칙 문구는 siglens가 소유한다 — core는 루프·한도·프레임만 갖는다.
                        toolSet: SIGLENS_AGENT_TOOL_SET,
                        portfolioSymbols,
                        // Untrusted; core validates and falls back to the locale's zone.
                        timeZone,
                        // The KRX holiday list lives in the app on purpose (core has no KRX calendar).
                        krSession: KR_EQUITY_SESSION,
                        signal: controller.signal,
                    },
                    {
                        callAgentProvider: getAgentProvider(providerState),
                        executeTool,
                        counters: createAgentCounters(),
                        globalLimits: agentGlobalLimitsFromEnv(),
                        // 전역 `web_search` 예산은 게이트가 아니라 실행기가 Brave 요청 직전에 차감한다(`webSearch.ts`).
                        webSearchMetering: 'executor',
                        maxOutputTokens: AGENT_MAX_OUTPUT_TOKENS,
                        onEvent: event => {
                            if (
                                event.type === 'tool_start' &&
                                event.name === 'run_fresh_analysis'
                            ) {
                                // 같은 id가 다시 오면 앞 주차를 먼저 풀어 해제 함수가 새지 않게 한다.
                                unparkCall(event.id);
                                unparkByCall.set(event.id, slot.park());
                            }
                            if (event.type === 'tool_end') {
                                unparkCall(event.id);
                                toolEnds.push({
                                    id: event.id,
                                    status: event.status,
                                    ms: event.ms,
                                    summary: event.summary,
                                });
                                toolTimings.push({
                                    id: event.id,
                                    name: event.name,
                                    ms: event.ms,
                                    status: event.status,
                                });
                            }
                            if (event.type === 'text') {
                                const delta = followUpFilter.push(event.delta);
                                if (delta) emit({ ...event, delta });
                                return;
                            }
                            if (event.type === 'tool_start') {
                                followUpFilter.reset();
                                charts.started(
                                    event.id,
                                    event.name,
                                    event.args
                                );
                            }
                            emit(event);
                            if (
                                event.type === 'tool_end' &&
                                event.status === 'ok'
                            )
                                charts.ended(event.id, block =>
                                    emit({ type: 'chart', id: event.id, block })
                                );
                        },
                    }
                );
                // Success and failure both: the note was sent to the provider either way, and the
                // next turn must rebuild it byte for byte (core does, from this instant) to keep the
                // provider's prefix cache.
                if (repo && conversationId && turnAtRowId && result.turnAt)
                    await persistTurnAt(
                        repo,
                        conversationId,
                        turnAtRowId,
                        result.turnAt
                    );
                // Known only after the turn ran: which model actually answered.
                const effectiveModel = providerState.fallbackUsed
                    ? AGENT_FALLBACK_MODEL
                    : AGENT_MODEL;
                if (!result.ok) {
                    const partial = result.partialText?.trim();
                    if (partial && repo && conversationId) {
                        await appendOrNotFound(repo, conversationId, [
                            {
                                role: 'assistant',
                                content: partial,
                                modelId: effectiveModel,
                                status: persistedStatusFor(result.error),
                            },
                        ]);
                    }
                    if (guestLogKey !== null)
                        recordGuestChatTurn({
                            conversationKey: guestLogKey,
                            question: userMessage,
                            locale,
                            model: effectiveModel,
                            outcome: {
                                kind: 'failed',
                                partialText: partial ?? '',
                                status: persistedStatusFor(result.error),
                                errorCode: result.error,
                            },
                        });
                    throw new AgentTurnError(result.error);
                }
                // Log-only grounding check: flags numbers in the final
                // answer that trace back neither to a tool result this turn
                // nor to the conversation the model was sent (earlier tool
                // results, earlier answers, the user's own message) — see
                // `checkAnswerGrounding`. Never alters the answer and must
                // never throw — a false positive/negative here is a telemetry
                // gap, not a reason to fail an otherwise-successful turn.
                const toolResults = result.intermediate
                    .filter(m => m.role === 'tool')
                    .map(m => m.content);
                let grounding: GroundingCheck | null = null;
                try {
                    grounding = checkAnswerGrounding(
                        result.assistant.content,
                        toolResults,
                        history,
                        userMessage
                    );
                    if (grounding.ungrounded.length > 0) {
                        // Serialize before logging: passing a plain object lets
                        // Node's util.inspect pretty-print it over several lines,
                        // and CloudWatch stores each line as its own event
                        // (observed 2026-09-14), breaking Logs Insights parsing.
                        // Same single-JSON shape as `[Usage]`; `[Agent]` passes a
                        // pre-stringified second argument, which also stays on
                        // one line.
                        console.warn(
                            JSON.stringify({
                                tag: '[agent] ungrounded numbers',
                                count: grounding.ungrounded.length,
                                sample: grounding.ungrounded.slice(0, 5),
                                fromConversation: grounding.fromConversation,
                                promptVersion: result.promptVersion,
                            })
                        );
                    }
                } catch (error) {
                    console.error(
                        '[agent] grounding check failed:',
                        redactDbErrorForLog(error)
                    );
                }
                // 차트 프레임이 모두 나가고 나서 저장·`done`으로 간다 — 블록은 그 도구 행에 붙는다.
                const chartsByCall = await charts.settled();
                const rowsToSave: NewChatMessage[] = [
                    ...result.intermediate.map(m => {
                        const chart =
                            m.role === 'tool' && m.toolCallId
                                ? chartsByCall.get(m.toolCallId)
                                : undefined;
                        return {
                            role: m.role,
                            content: m.content,
                            toolCalls: m.toolCalls,
                            toolCallId: m.toolCallId,
                            toolName: m.toolName,
                            ...(chart ? { chart } : {}),
                        };
                    }),
                    {
                        role: 'assistant',
                        content: result.assistant.content,
                        modelId: effectiveModel,
                        usage: {
                            ...result.usage,
                            toolsUsed: result.toolsUsed,
                            promptVersion: result.promptVersion,
                        },
                    },
                ];
                let assistantMessageId = '';
                if (repo && conversationId) {
                    const saved = await appendOrNotFound(
                        repo,
                        conversationId,
                        rowsToSave
                    );
                    assistantMessageId = saved.at(-1)?.id ?? '';
                }
                if (guestLogKey !== null)
                    recordGuestChatTurn({
                        conversationKey: guestLogKey,
                        question: userMessage,
                        locale,
                        model: effectiveModel,
                        outcome: {
                            kind: 'answered',
                            answer: result.assistant.content,
                            intermediate: result.intermediate,
                            toolEnds,
                            usage: {
                                ...result.usage,
                                toolsUsed: result.toolsUsed,
                                promptVersion: result.promptVersion,
                                stopReason: result.stopReason,
                            },
                        },
                    });
                const toolCalls = describeToolCalls(
                    toolTimings,
                    result.intermediate
                );
                console.info(
                    '[Agent]',
                    JSON.stringify({
                        conversationId,
                        userId: subject,
                        guest,
                        model: effectiveModel,
                        fallbackUsed: providerState.fallbackUsed,
                        steps: result.usage.steps,
                        toolCalls,
                        // 결과가 비었거나 일부만 찬 도구 호출 수 — "데이터 없음"으로 끝난 턴을 세는 데 쓴다.
                        emptyTools: toolCalls.filter(isEmptyResult).length,
                        ...(grounding !== null
                            ? {
                                  ungroundedNumbers:
                                      grounding.ungrounded.length,
                                  numbersFromConversation:
                                      grounding.fromConversation,
                              }
                            : {}),
                        promptVersion: result.promptVersion,
                        toolsetVersion: AGENT_TOOLSET_VERSION,
                        ms: result.usage.ms,
                        stopReason: result.stopReason,
                        queuedMs,
                    })
                );
                emit({ type: 'usage', usage: result.usage });
                // 최종 본문과 칩 항목. 저장은 원문 그대로(모델이 읽을 기록), 화면용
                // 나누기는 여기서 한 번 — 클라이언트는 core를 싣지 않는다.
                const { body: answerBody, followUps } = splitAgentFollowUps(
                    result.assistant.content
                );
                return {
                    assistantMessageId,
                    body: answerBody,
                    followUps,
                    remaining: result.remaining,
                    stopReason: result.stopReason,
                    ...(title !== undefined ? { title } : {}),
                };
            } finally {
                // `tool_end`가 안 온 호출(중단·시간 초과 경로)도 반납 전에 푼다.
                [...unparkByCall.keys()].forEach(unparkCall);
                await release();
            }
        },
    });
}
