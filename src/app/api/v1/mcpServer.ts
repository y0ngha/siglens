import 'server-only';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
    CallToolRequestSchema,
    ErrorCode,
    ListToolsRequestSchema,
    McpError,
    type CallToolResult,
    type Tool,
} from '@modelcontextprotocol/sdk/types.js';
import type { AgentToolSpec, JsonSchemaProperty } from '@y0ngha/siglens-core';
import type { ApiKeyPrincipal } from '@/entities/siglens-api-key/model';
import {
    PUBLIC_API_CHART_DATA,
    PUBLIC_API_MCP,
} from '@/shared/config/publicApi';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';
import { errorBody, okBody } from './apiResponse';
import { callPublicTool } from './callPublicTool';
import {
    findPublicApiToolSpec,
    PUBLIC_API_FRESH_ANALYSIS_TOOL,
    publicApiToolSpecs,
} from './publicApiTools';
import {
    isPublicToolStream,
    type PublicToolOutcome,
} from './publicToolOutcome';
import { decideRateLimit } from './rateLimitHeaders';

const UNEXPECTED_ERROR = 'Unexpected server error.';

/** 클라이언트 모델이 서버 전체에 대해 읽는 안내. 도구마다의 설명은 `tools/list`가 준다. */
const INSTRUCTIONS = [
    'SIGLENS gives market data and AI chart analysis for US and Korean stocks and crypto.',
    'Use search_ticker first when you have a company name instead of a symbol.',
    'Read get_cached_analysis before run_fresh_analysis: a new analysis spends the LLM key of the account owner. If run_fresh_analysis times out on your side, wait a minute and call it again with the same arguments. The generation keeps running and its result is then returned from the cache.',
    'Notes inside a result can mention tools that this server does not have, such as web_search. Ignore those mentions.',
    'Quotes can be delayed and data has its own dates. Report the times given in the results. This is not investment advice.',
].join('\n');

/** MCP 요청 한 건의 신원과 수명. */
export interface McpRequestContext {
    readonly principal: ApiKeyPrincipal;
    readonly locale: Locale;
    /** 클라이언트 끊김. */
    readonly signal: AbortSignal;
}

/**
 * `get_chart_data`의 MCP용 명세. REST 기본값(지표 전부, 100봉)은 MCP 크기 상한을 넘으므로, 그대로 두면 명세를 따른 첫 호출이
 * 항상 `result_too_large`다. 여기서는 지표를 골라 적게 한다.
 */
function forMcp(spec: AgentToolSpec): AgentToolSpec {
    if (spec.name !== PUBLIC_API_CHART_DATA.tool) return spec;
    const { indicators } = spec.inputSchema.properties;
    if (indicators === undefined) return spec;
    const chosen: JsonSchemaProperty = {
        ...indicators,
        description: `Indicators to return. Name only the ones you need: a result over ${PUBLIC_API_MCP.maxResultChars} characters is refused, and all of them at ${PUBLIC_API_CHART_DATA.defaultBars} bars is over that.`,
    };
    return {
        ...spec,
        inputSchema: {
            ...spec.inputSchema,
            properties: { ...spec.inputSchema.properties, indicators: chosen },
            required: [...(spec.inputSchema.required ?? []), 'indicators'],
        },
    };
}

function toMcpTool(spec: AgentToolSpec): Tool {
    const { name, description, inputSchema } = forMcp(spec);
    const generates = name === PUBLIC_API_FRESH_ANALYSIS_TOOL;
    return {
        name,
        description,
        inputSchema: {
            type: 'object',
            properties: { ...inputSchema.properties },
            required: [...(inputSchema.required ?? [])],
            additionalProperties: inputSchema.additionalProperties,
        },
        // 새 분석 생성만 회원의 LLM 키를 쓴다. 나머지는 읽기 전용이라 클라이언트가 확인 없이 부를 수 있다.
        annotations: {
            readOnlyHint: !generates,
            destructiveHint: false,
            openWorldHint: true,
        },
    };
}

function textResult(body: unknown, isError: boolean): CallToolResult {
    return {
        content: [{ type: 'text', text: JSON.stringify(body) }],
        isError,
    };
}

const sizeOf = (result: CallToolResult): number =>
    JSON.stringify(result.content).length;

/**
 * 도구 결과를 MCP 결과로 바꾼다. 본문은 REST와 같은 봉투(`{ data, meta }` / `{ error }`)를 JSON 문자열로 싣는다.
 *
 * 결과는 클라이언트 모델의 컨텍스트에 그대로 들어가므로 `maxResultChars`를 넘기지 않는다. 성공이 넘으면 본문 대신 줄여서
 * 다시 부르라는 오류를 준다(잘린 JSON은 모델이 잘못 읽는다). 오류가 넘으면 `details`를 뺀다.
 */
function toCallToolResult(
    outcome: PublicToolOutcome,
    toolName: string
): CallToolResult {
    if (!outcome.ok) {
        const detailed = textResult(
            errorBody(outcome.code, outcome.message, outcome.details),
            true
        );
        return sizeOf(detailed) <= PUBLIC_API_MCP.maxResultChars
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
    const size = sizeOf(result);
    return size <= PUBLIC_API_MCP.maxResultChars
        ? result
        : textResult(
              errorBody(
                  'result_too_large',
                  `The result is ${size} characters, over the MCP limit of ${PUBLIC_API_MCP.maxResultChars}. Ask for less: fewer bars, or only the indicators you need.`
              ),
              true
          );
}

async function callTool(
    name: string,
    args: Record<string, unknown>,
    context: McpRequestContext
): Promise<CallToolResult> {
    const spec = findPublicApiToolSpec(name);
    if (spec === undefined)
        return textResult(
            errorBody('unknown_tool', 'No such tool. See tools/list.'),
            true
        );
    const { result } = await callPublicTool({ spec, args, ...context });
    // 긴 생성(`run_fresh_analysis`)은 끝까지 기다린다. 그동안의 침묵은 전송 계층의 keep-alive가 메운다.
    return toCallToolResult(
        isPublicToolStream(result) ? await result.completion : result,
        name
    );
}

/**
 * 요청 하나를 처리할 MCP 서버. 세션을 두지 않으므로(stateless) 요청마다 새로 만들고, 신원은 요청의 API 키에서 온
 * `context.principal`뿐이다. 도구 목록·실행·한도는 REST와 같은 소스를 쓴다.
 *
 * 저수준 `Server`를 쓰는 이유는 도구 명세가 이미 JSON Schema이기 때문이다. 고수준 `McpServer`는 zod 스키마를 요구한다.
 */
export function createMcpServer(context: McpRequestContext): Server {
    const server = new Server(
        { name: PUBLIC_API_MCP.serverName, version: PUBLIC_API_MCP.version },
        { capabilities: { tools: {} }, instructions: INSTRUCTIONS }
    );
    // SDK는 핸들러가 던진 오류의 message를 응답에 그대로 싣고 기록은 남기지 않는다. 내부 오류 문구가 나가지 않게 두 핸들러
    // 모두 여기서 기록하고 고정 문구로 닫는다.
    server.setRequestHandler(ListToolsRequestSchema, async () => {
        try {
            // REST의 `GET /tools`와 같이 목록 조회도 회원의 `data` 한도를 쓴다.
            const limit = await decideRateLimit(
                context.principal.userId,
                'data'
            );
            if (!limit.ok)
                throw new McpError(ErrorCode.InvalidRequest, limit.message);
            return { tools: publicApiToolSpecs().map(toMcpTool) };
        } catch (error) {
            if (error instanceof McpError) throw error;
            console.error(
                '[api/v1/mcp] tools/list failed:',
                redactDbErrorForLog(error)
            );
            throw new McpError(ErrorCode.InternalError, UNEXPECTED_ERROR);
        }
    });
    server.setRequestHandler(
        CallToolRequestSchema,
        async ({ params }): Promise<CallToolResult> => {
            try {
                return await callTool(
                    params.name,
                    params.arguments ?? {},
                    context
                );
            } catch (error) {
                console.error(
                    '[api/v1/mcp] tool call failed:',
                    redactDbErrorForLog(error)
                );
                return textResult(
                    errorBody('internal_error', UNEXPECTED_ERROR),
                    true
                );
            }
        }
    );
    return server;
}
