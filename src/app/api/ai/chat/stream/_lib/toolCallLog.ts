import type { AgentMessage } from '@y0ngha/siglens-core';
import { classifyToolResult, type ToolOutcome } from './toolOutcome';

/** 턴 중 `tool_end` 이벤트로 모은 도구 호출 한 건의 시간·상태. */
export interface ToolTiming {
    /** 도구 호출 id — 결과 원문을 찾아 빈 결과를 표시하는 데만 쓰고, 로그에는 싣지 않는다. */
    id: string;
    name: string;
    ms: number;
    status: string;
}

/** `[Agent]` 줄에 싣는 도구 호출 한 건. */
export interface LoggedToolCall {
    name: string;
    ms: number;
    status: string;
    /** 결과가 비었거나(`empty`) 일부만 찼거나(`partial`) 오류 객체였을 때만(`error_result`). */
    outcome?: ToolOutcome['outcome'];
    reason?: string;
}

/**
 * `[Agent]` 줄의 도구 호출 목록. 시간·상태에 더해, 결과 원문을 보고 빈 결과 표시를 붙인다
 * ({@link classifyToolResult}). 던진 호출(`status !== 'ok'`)과 결과 원문을 찾지 못한 호출은 표시 없이 둔다.
 */
export function describeToolCalls(
    timings: readonly ToolTiming[],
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

/** `outcome`이 같은 호출 수. */
export function countOutcome(
    calls: readonly LoggedToolCall[],
    outcome: ToolOutcome['outcome']
): number {
    return calls.filter(call => call.outcome === outcome).length;
}
