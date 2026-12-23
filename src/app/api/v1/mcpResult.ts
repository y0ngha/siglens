import 'server-only';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { PUBLIC_API_MCP } from '@/shared/config/publicApi';
import { errorBody, okBody } from './apiResponse';
import type { PublicToolOutcome } from './publicToolOutcome';

/** JSON 본문 하나를 담은 MCP 결과. */
export function textResult(body: unknown, isError: boolean): CallToolResult {
    return {
        content: [{ type: 'text', text: JSON.stringify(body) }],
        isError,
    };
}

const sizeOf = (result: CallToolResult): number =>
    JSON.stringify(result.content).length;

const fitsLimit = (result: CallToolResult): boolean =>
    sizeOf(result) <= PUBLIC_API_MCP.maxResultChars;

/**
 * 도구 결과를 MCP 결과로 바꾼다. 본문은 REST와 같은 봉투(`{ data, meta }` / `{ error }`)를 JSON 문자열로 싣는다.
 *
 * 결과는 클라이언트 모델의 컨텍스트에 그대로 들어가므로 `maxResultChars`를 넘기지 않는다. 성공이 넘으면 본문 대신 줄여서
 * 다시 부르라는 오류를 준다(잘린 JSON은 모델이 잘못 읽는다). 오류가 넘으면 `details`를 뺀다.
 */
export function toCallToolResult(
    outcome: PublicToolOutcome,
    toolName: string
): CallToolResult {
    if (!outcome.ok) {
        const detailed = textResult(
            errorBody(outcome.code, outcome.message, outcome.details),
            true
        );
        return fitsLimit(detailed)
            ? detailed
            : textResult(errorBody(outcome.code, outcome.message), true);
    }
    const result = textResult(
        okBody(outcome.data, {
            tool: toolName,
            ...(outcome.truncated ? { truncated: true as const } : {}),
            ...outcome.meta,
        }),
        false
    );
    return fitsLimit(result)
        ? result
        : textResult(
              errorBody(
                  'result_too_large',
                  `The result is ${sizeOf(result)} characters, over the MCP limit of ${PUBLIC_API_MCP.maxResultChars}. Ask for less: fewer bars, or only the indicators you need.`
              ),
              true
          );
}
