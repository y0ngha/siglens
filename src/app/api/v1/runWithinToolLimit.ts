import 'server-only';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { TOOL_TIMEOUT_MS } from '@y0ngha/siglens-core';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { runWithoutServerLlm } from '@/shared/lib/serverLlmPolicy';
import { withTimeout } from '@/shared/lib/withTimeout';
import { API_STATUS } from './apiResponse';
import { fail } from './freshAnalysisOutcomes';
import { toCallToolResult } from './mcpResult';

/**
 * MCP에만 있는 도구의 본문을 `executePublicTool`과 같은 두 규칙 아래에서 돌린다. 회사명 번역처럼 안쪽 어딘가에서 사이트의 LLM
 * 키를 쓰지 않게 막고, 제한 시간을 넘기면 기다리지 않고 알린다.
 *
 * @param subject - 시간을 넘겼을 때 로그에 남길 요청 정보.
 */
export async function runWithinToolLimit(
    toolName: string,
    subject: Readonly<Record<string, string>>,
    run: () => Promise<CallToolResult>
): Promise<CallToolResult> {
    const logTag = `[api/v1/mcp] ${toolName}`;
    const work = runWithoutServerLlm(run);
    const result = await withTimeout<CallToolResult | 'timeout'>(
        work,
        TOOL_TIMEOUT_MS.free,
        'timeout'
    );
    if (result !== 'timeout') return result;
    console.warn(logTag, 'timed out', subject);
    // `work`는 뒤에서 계속 돈다. 응답을 이미 보낸 뒤의 실패도 기록에 남긴다.
    work.catch((error: unknown) =>
        console.error(
            logTag,
            'failed after the timeout:',
            redactDbErrorForLog(error)
        )
    );
    return toCallToolResult(
        fail(
            API_STATUS.gatewayTimeout,
            'tool_timeout',
            'The tool did not finish before its deadline.'
        ),
        toolName
    );
}
