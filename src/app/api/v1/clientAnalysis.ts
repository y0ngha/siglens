import 'server-only';
import type { CallToolResult, Tool } from '@modelcontextprotocol/sdk/types.js';
import {
    completeAnalysisHandoff,
    prepareAnalysisHandoff,
    TOOL_TIMEOUT_MS,
    validateArgs,
    type AnalysisHandoff,
    type JsonSchemaObject,
    type Timeframe,
} from '@y0ngha/siglens-core';
import type { ApiKeyPrincipal } from '@/entities/siglens-api-key/model';
import {
    readClientAnalysis,
    saveClientAnalysis,
} from '@/entities/siglens-api-key/server/clientAnalysisStore';
import { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import { resolveAssetInfoOrNull } from '@/entities/ticker/server/resolveAssetInfo';
import { resolveKrxTickTable } from '@/entities/ticker/server/resolveKrxTickTable';
import { DEFAULT_TIMEFRAME } from '@/features/agent-tools/server/freshAnalysis/runFreshAnalysis';
import { TIMEFRAMES } from '@/shared/config/market';
import { PUBLIC_API_CLIENT_ANALYSIS } from '@/shared/config/publicApi';
import { isAdmissibleSymbolShape } from '@/shared/config/ticker';
import { SECONDS_PER_MINUTE } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';
import { runWithoutServerLlm } from '@/shared/lib/serverLlmPolicy';
import { withTimeout } from '@/shared/lib/withTimeout';
import { API_STATUS } from './apiResponse';
import { invalidArgs } from './callPublicTool';
import { analysisSuccess, fail, type Failure } from './freshAnalysisOutcomes';
import { toCallToolResult } from './mcpResult';
import { decideRateLimit } from './rateLimitHeaders';
import { loadTechnicalPromptOptions } from './technicalPromptOptions';

export const PREPARE_ANALYSIS_TOOL = 'prepare_analysis';
export const SUBMIT_ANALYSIS_TOOL = 'submit_analysis';

const LOG_TAG = `[api/v1/mcp] ${PREPARE_ANALYSIS_TOOL}`;

const STATE_TTL_MINUTES =
    PUBLIC_API_CLIENT_ANALYSIS.stateTtlSeconds / SECONDS_PER_MINUTE;

const PREPARE_SCHEMA = {
    type: 'object',
    properties: {
        symbol: {
            type: 'string',
            description:
                'Ticker symbol as used on SIGLENS (e.g. AAPL, 005930.KS, BTCUSD). Use search_ticker first when unsure.',
        },
        timeframe: {
            type: 'string',
            enum: TIMEFRAMES,
            description: 'Bar interval of the analysis. Default 1Day.',
        },
    },
    required: ['symbol'],
    additionalProperties: false,
} as const satisfies JsonSchemaObject;

/** `answer`를 뺀 부분. core의 스키마 부분집합에는 객체 타입이 없어 `answer`는 따로 확인한다. */
const SUBMIT_ID_SCHEMA = {
    type: 'object',
    properties: {
        analysis_id: {
            type: 'string',
            description: `The id ${PREPARE_ANALYSIS_TOOL} gave you.`,
        },
    },
    required: ['analysis_id'],
    additionalProperties: false,
} as const satisfies JsonSchemaObject;

/**
 * 분석을 **클라이언트의 모델**이 쓰게 하는 두 도구. 사이트와 같은 프롬프트를 내주고, 쓴 답을 받아 사이트와 같은 후처리로 마무리한다.
 * LLM 키가 필요 없다. MCP에만 있다: 답을 쓸 모델이 연결의 반대편에 있어야 하고, 답변이 REST 본문 상한보다 크다.
 *
 * 결과는 요청한 회원에게만 돌려주고 공유 캐시나 분석 이력에 남기지 않는다. 밖에서 쓴 글이라 다른 사용자에게 보여 줄 수 없다.
 */
export const CLIENT_ANALYSIS_TOOLS: readonly Tool[] = [
    {
        name: PREPARE_ANALYSIS_TOOL,
        description: [
            'Start a technical chart analysis that you write yourself, with the prompt SIGLENS gives its own model. No API key is spent.',
            '',
            `The result holds an analysis id, instructions, the market data and the JSON schema of the answer. Write the answer from them alone, then call ${SUBMIT_ANALYSIS_TOOL}. The result is long (over 100,000 characters) and the id works for ${STATE_TTL_MINUTES} minutes.`,
        ].join('\n'),
        inputSchema: {
            ...PREPARE_SCHEMA,
            properties: { ...PREPARE_SCHEMA.properties },
            required: [...PREPARE_SCHEMA.required],
        },
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            openWorldHint: true,
        },
        _meta: {
            'anthropic/maxResultSizeChars':
                PUBLIC_API_CLIENT_ANALYSIS.maxPromptChars,
        },
    },
    {
        name: SUBMIT_ANALYSIS_TOOL,
        description: [
            `Finish an analysis started with ${PREPARE_ANALYSIS_TOOL}. SIGLENS checks the prices and patterns, fills in the risk level, the trend and the indicator cards from its own calculations, and returns the final analysis. Report that result to the user, not your draft.`,
            '',
            'On `invalid_answer`, fix what the message says and submit again with the same id. Only you receive the result. It is not published on SIGLENS.',
        ].join('\n'),
        inputSchema: {
            ...SUBMIT_ID_SCHEMA,
            properties: {
                ...SUBMIT_ID_SCHEMA.properties,
                answer: {
                    type: 'object',
                    description:
                        'Your analysis, as a JSON object that follows the response schema.',
                },
            },
            required: [...SUBMIT_ID_SCHEMA.required, 'answer'],
        },
        annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            openWorldHint: false,
        },
    },
];

export function isClientAnalysisTool(name: string): boolean {
    return CLIENT_ANALYSIS_TOOLS.some(tool => tool.name === name);
}

interface ClientAnalysisContext {
    readonly principal: ApiKeyPrincipal;
    readonly locale: Locale;
}

/**
 * 프롬프트는 JSON 봉투에 넣지 않고 글 그대로 싣는다. 이스케이프된 긴 문자열은 클라이언트 모델이 읽기 어렵고 토큰도 더 든다.
 */
function promptResult(
    id: string,
    symbol: string,
    timeframe: Timeframe,
    handoff: AnalysisHandoff
): CallToolResult {
    const sections = [
        [
            `analysis_id: ${id}`,
            '',
            `Write the SIGLENS technical analysis of ${symbol} on ${timeframe} bars yourself. Follow INSTRUCTIONS as the rules for the answer and do what REQUEST asks, using only the data in it. Then call ${SUBMIT_ANALYSIS_TOOL} with this analysis_id and, as \`answer\`, one JSON object that follows RESPONSE SCHEMA. Do not show that JSON to the user.`,
        ].join('\n'),
        `# INSTRUCTIONS\n\n${handoff.system}`,
        `# REQUEST\n\n${handoff.prompt}`,
        `# RESPONSE SCHEMA\n\n${JSON.stringify(handoff.responseSchema)}`,
    ];
    return {
        content: sections.map(text => ({ type: 'text' as const, text })),
        isError: false,
    };
}

async function prepare(
    args: Record<string, unknown>,
    { principal, locale }: ClientAnalysisContext
): Promise<CallToolResult> {
    const refuse = (failure: Failure): CallToolResult =>
        toCallToolResult(failure, PREPARE_ANALYSIS_TOOL);

    const validated = validateArgs(PREPARE_SCHEMA, args);
    if (!validated.ok) return refuse(invalidArgs(validated.issues));
    const symbol = String(validated.value.symbol).toUpperCase();
    if (!isAdmissibleSymbolShape(symbol))
        return refuse(
            fail(
                API_STATUS.badRequest,
                'invalid_symbol',
                'A symbol argument is not a valid ticker shape.'
            )
        );
    // 안전한 캐스트: `PREPARE_SCHEMA`의 열거가 `TIMEFRAMES`라 검증을 통과한 값은 그중 하나다.
    const timeframe =
        (validated.value.timeframe as Timeframe | undefined) ??
        DEFAULT_TIMEFRAME;
    const limit = await decideRateLimit(principal.userId, 'data');
    if (!limit.ok) return refuse(limit);

    const build = async (): Promise<CallToolResult> => {
        const [profile, asset, krxTickTable] = await Promise.all([
            resolveMarketProfile(symbol),
            resolveAssetInfoOrNull(symbol, PREPARE_ANALYSIS_TOOL),
            resolveKrxTickTable(symbol),
        ]);
        const handoff = await prepareAnalysisHandoff(
            symbol,
            asset?.name ?? symbol,
            timeframe,
            asset?.fmpSymbol,
            await loadTechnicalPromptOptions({
                symbol,
                timeframe,
                locale,
                principal,
                profile,
                fmpSymbol: asset?.fmpSymbol,
                krxTickTable,
                logTag: LOG_TAG,
            })
        );
        if (handoff.status === 'error') {
            const { tier, allowedTimeframes } = handoff.error;
            return refuse(
                fail(
                    API_STATUS.forbidden,
                    'timeframe_not_allowed',
                    'This timeframe is not available for the account tier.',
                    { tier, allowedTimeframes }
                )
            );
        }
        if (handoff.dataAsOf === null)
            return refuse(
                fail(
                    API_STATUS.notFound,
                    'bars_not_found',
                    'No price bars exist for this symbol and timeframe.'
                )
            );
        const id = await saveClientAnalysis(principal.userId, {
            symbol,
            timeframe,
            state: handoff.state,
        });
        return promptResult(id, symbol, timeframe, handoff);
    };
    // 회사명 번역이 사이트의 LLM 키를 쓰지 않게 막는다(`executePublicTool`과 같은 규칙).
    const work = runWithoutServerLlm(build);
    const result = await withTimeout<CallToolResult | 'timeout'>(
        work,
        TOOL_TIMEOUT_MS.free,
        'timeout'
    );
    if (result !== 'timeout') return result;
    console.warn(LOG_TAG, 'timed out', { symbol, timeframe });
    // `work`는 뒤에서 계속 돈다. 응답을 이미 보낸 뒤의 실패도 기록에 남긴다.
    work.catch((error: unknown) =>
        console.error(
            LOG_TAG,
            'failed after the timeout:',
            redactDbErrorForLog(error)
        )
    );
    return refuse(
        fail(
            API_STATUS.gatewayTimeout,
            'tool_timeout',
            'The tool did not finish before its deadline.'
        )
    );
}

async function submit(
    { answer, ...rest }: Record<string, unknown>,
    { principal }: ClientAnalysisContext
): Promise<CallToolResult> {
    const refuse = (failure: Failure): CallToolResult =>
        toCallToolResult(failure, SUBMIT_ANALYSIS_TOOL);

    const validated = validateArgs(SUBMIT_ID_SCHEMA, rest);
    if (!validated.ok) return refuse(invalidArgs(validated.issues));
    if (typeof answer !== 'object' || answer === null)
        return refuse(
            invalidArgs([{ path: 'answer', message: 'expected object' }])
        );
    const limit = await decideRateLimit(principal.userId, 'data');
    if (!limit.ok) return refuse(limit);

    const record = await readClientAnalysis(
        principal.userId,
        String(validated.value.analysis_id)
    );
    const startAgain = `Call ${PREPARE_ANALYSIS_TOOL} again and write the analysis from the new prompt.`;
    if (record === null)
        return refuse(
            fail(
                API_STATUS.notFound,
                'analysis_not_found',
                `No analysis with this id is waiting for an answer. Ids expire after ${STATE_TTL_MINUTES} minutes. ${startAgain}`
            )
        );
    const completed = completeAnalysisHandoff(
        record.state,
        JSON.stringify(answer),
        { tierContext: { userId: principal.userId, tier: principal.tier } }
    );
    switch (completed.status) {
        case 'stale_state':
            return refuse(
                fail(
                    API_STATUS.unprocessable,
                    'analysis_outdated',
                    `SIGLENS was updated after this prompt was made. ${startAgain}`
                )
            );
        case 'invalid_answer':
            return refuse(
                fail(
                    API_STATUS.unprocessable,
                    'invalid_answer',
                    `${completed.reason} Correct the answer and submit it again with the same analysis_id.`
                )
            );
        case 'done':
            return toCallToolResult(
                analysisSuccess('technical', record.timeframe, completed, {
                    source: 'client',
                }),
                SUBMIT_ANALYSIS_TOOL
            );
    }
}

/** 두 도구 중 하나를 실행한다. 던진 오류는 MCP 핸들러가 기록하고 고정 문구로 닫는다. */
export async function callClientAnalysisTool(
    name: string,
    args: Record<string, unknown>,
    context: ClientAnalysisContext
): Promise<CallToolResult> {
    return name === PREPARE_ANALYSIS_TOOL
        ? prepare(args, context)
        : submit(args, context);
}
