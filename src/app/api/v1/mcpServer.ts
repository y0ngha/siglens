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
import { errorBody } from './apiResponse';
import { callPublicTool } from './callPublicTool';
import {
    CLIENT_ANALYSIS_TOOLS,
    callClientAnalysisTool,
    isClientAnalysisTool,
    PREPARE_ANALYSIS_TOOL,
    SUBMIT_ANALYSIS_TOOL,
} from './clientAnalysis';
import { callLatestNewsTool, latestNewsTools } from './latestNews';
import { textResult, toCallToolResult } from './mcpResult';
import { findOwnerOnlyToolSpec, ownerOnlyToolSpecs } from './ownerOnlyTools';
import {
    findPublicApiToolSpec,
    PUBLIC_API_FRESH_ANALYSIS_TOOL,
    publicApiToolSpecs,
} from './publicApiTools';
import { isPublicToolStream } from './publicToolOutcome';
import { decideRateLimit } from './rateLimitHeaders';

const UNEXPECTED_ERROR = 'Unexpected server error.';
const CACHED_ANALYSIS_TOOL = 'get_cached_analysis';

/** 클라이언트 모델이 서버 전체에 대해 읽는 안내. 도구마다의 설명은 `tools/list`가 준다. */
const INSTRUCTIONS = [
    'SIGLENS gives market data and AI chart analysis for US and Korean stocks and crypto.',
    'Use search_ticker first when you have a company name instead of a symbol.',
    `For a new analysis of any kind, prefer ${PREPARE_ANALYSIS_TOOL}: it hands you the SIGLENS prompt, you write the analysis yourself, and ${SUBMIT_ANALYSIS_TOOL} finishes it. That spends no API key.`,
    'run_fresh_analysis makes SIGLENS call a model and spends the LLM key of the account owner. Use it only when the user asks for it. If it times out on your side, wait a minute and call it again with the same arguments. The generation keeps running and its result is then returned from the cache.',
    `Notes inside a result can mention tools that this server does not have, such as web_search. Ignore those mentions. When a result says to call run_fresh_analysis, use ${PREPARE_ANALYSIS_TOOL} instead.`,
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
 * REST 명세 가운데 MCP에서 달라야 하는 두 도구를 고친다.
 *
 * - `get_cached_analysis`: REST 설명은 저장된 분석이 없으면 회원의 LLM 키를 쓰는 `run_fresh_analysis`로 보낸다. MCP에는 키를
 *   쓰지 않는 길이 있으므로 그쪽을 먼저 알린다.
 * - `get_chart_data`: REST 기본값(지표 전부, 100봉)은 MCP 크기 상한을 넘으므로, 그대로 두면 명세를 따른 첫 호출이 항상
 *   `result_too_large`다. 지표를 골라 적게 한다.
 */
function forMcp(spec: AgentToolSpec): AgentToolSpec {
    if (spec.name === CACHED_ANALYSIS_TOOL)
        return {
            ...spec,
            description: `${spec.description}\n\nOn this server, create a missing analysis with ${PREPARE_ANALYSIS_TOOL}, not run_fresh_analysis: it spends no API key. Analyses finished with ${SUBMIT_ANALYSIS_TOOL} are not stored here.`,
        };
    if (spec.name !== PUBLIC_API_CHART_DATA.tool) return spec;
    const indicators: JsonSchemaProperty = {
        ...spec.inputSchema.properties.indicators,
        description: `Indicators to return. Name only the ones you need: a result over ${PUBLIC_API_MCP.maxResultChars} characters is refused, and all of them at ${PUBLIC_API_CHART_DATA.defaultBars} bars is over that.`,
    };
    return {
        ...spec,
        inputSchema: {
            ...spec.inputSchema,
            properties: { ...spec.inputSchema.properties, indicators },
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

async function callTool(
    name: string,
    args: Record<string, unknown>,
    context: McpRequestContext
): Promise<CallToolResult> {
    if (isClientAnalysisTool(name))
        return callClientAnalysisTool(name, args, context);
    if (latestNewsTools().some(tool => tool.name === name))
        return callLatestNewsTool(args, context.principal);
    const spec = findPublicApiToolSpec(name) ?? findOwnerOnlyToolSpec(name);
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
 * `context.principal`뿐이다. 도구 목록·실행·한도는 REST와 같은 소스를 쓴다. MCP에만 있는 도구는 셋으로 나뉜다: 클라이언트 모델이 쓰는 분석
 * (`clientAnalysis.ts`), 지정 회원 전용 상태에서만 여는 에이전트 도구(`ownerOnlyTools.ts`)와 최신 기사(`latestNews.ts`). 한도는 모두 같은 `data` 버킷이다.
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
            return {
                tools: [
                    ...publicApiToolSpecs().map(toMcpTool),
                    ...ownerOnlyToolSpecs().map(toMcpTool),
                    ...latestNewsTools(),
                    ...CLIENT_ANALYSIS_TOOLS,
                ],
            };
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
