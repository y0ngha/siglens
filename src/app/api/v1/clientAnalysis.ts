import 'server-only';
import type { CallToolResult, Tool } from '@modelcontextprotocol/sdk/types.js';
import {
    completeAnalysisHandoff,
    validateArgs,
    type CompleteAnalysisHandoffResult,
    type JsonSchemaObject,
    type Timeframe,
} from '@y0ngha/siglens-core';
import type { ApiKeyPrincipal } from '@/entities/siglens-api-key/model';
import {
    readClientAnalysis,
    saveClientAnalysis,
    saveClientAxisResult,
    type ClientAnalysisRecord,
    type ClientAnalysisSubject,
} from '@/entities/siglens-api-key/server/clientAnalysisStore';
import { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import { correctKrSymbolSuffix } from '@/entities/ticker/server/koreanNameStore';
import { resolveAssetInfoOrNull } from '@/entities/ticker/server/resolveAssetInfo';
import { resolveKrxTickTable } from '@/entities/ticker/server/resolveKrxTickTable';
import { DEFAULT_TIMEFRAME, TIMEFRAMES } from '@/shared/config/market';
import { PUBLIC_API_CLIENT_ANALYSIS } from '@/shared/config/publicApi';
import { isAdmissibleSymbolShape } from '@/shared/config/ticker';
import { SECONDS_PER_HOUR, SECONDS_PER_MINUTE } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';
import {
    CLIENT_ANALYSIS_KINDS,
    isClientAnalysisKind,
    usesTimeframe,
    type ClientAnalysisKind,
} from '@/shared/lib/clientAnalysisKinds';
import { runWithoutServerLlm } from '@/shared/lib/serverLlmPolicy';
import { API_STATUS } from './apiResponse';
import { invalidArgs } from './callPublicTool';
import {
    prepareClientAnalysis,
    type PreparedPrompt,
} from './clientAnalysisPrepare';
import { analysisSuccess, fail, type Failure } from './freshAnalysisOutcomes';
import { toCallToolResult } from './mcpResult';
import { decideRateLimit } from './rateLimitHeaders';
import { runWithinToolLimit } from './runWithinToolLimit';

export const PREPARE_ANALYSIS_TOOL = 'prepare_analysis';
export const SUBMIT_ANALYSIS_TOOL = 'submit_analysis';

const LOG_TAG = `[api/v1/mcp] ${PREPARE_ANALYSIS_TOOL}`;

const STATE_TTL_MINUTES =
    PUBLIC_API_CLIENT_ANALYSIS.stateTtlSeconds / SECONDS_PER_MINUTE;
const RESULT_TTL_HOURS =
    PUBLIC_API_CLIENT_ANALYSIS.resultTtlSeconds / SECONDS_PER_HOUR;
const INTRADAY_RESULT_TTL_MINUTES =
    PUBLIC_API_CLIENT_ANALYSIS.intradayResultTtlSeconds / SECONDS_PER_MINUTE;

const PREPARE_SCHEMA = {
    type: 'object',
    properties: {
        symbol: {
            type: 'string',
            description:
                'Ticker symbol as used on SIGLENS (e.g. AAPL, 005930.KS, BTCUSD). Use search_ticker first when unsure.',
        },
        kind: {
            type: 'string',
            enum: CLIENT_ANALYSIS_KINDS,
            description:
                'Which analysis to write. Default technical. Crypto has technical, news and overall only. congress covers US stocks only.',
        },
        timeframe: {
            type: 'string',
            enum: TIMEFRAMES,
            description:
                'Bar interval, for technical and overall only. Default 1Day.',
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
            'Start a SIGLENS analysis that you write yourself, with the prompt SIGLENS gives its own model. No API key is spent.',
            '',
            `The result holds an analysis id, instructions, the data and the JSON schema of the answer. Write the answer from them alone, then call ${SUBMIT_ANALYSIS_TOOL}. The result is long (a technical one is over 100,000 characters) and the id works for ${STATE_TTL_MINUTES} minutes.`,
            '',
            `- \`overall\` is written from the technical, fundamental, news and options analyses: the ones you submitted in the last ${RESULT_TTL_HOURS} hours (${INTRADAY_RESULT_TTL_MINUTES} minutes for technical below 1Day) or the ones stored on SIGLENS. The result says which it used, with the time each was made when that is known. \`analysis_inputs_missing\` lists the ones to prepare and submit first.`,
            '- `news` fetches the newest articles and adds the ones SIGLENS has stored.',
            '- `options` covers the main expirations up to about 6 months.',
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
            `Finish an analysis started with ${PREPARE_ANALYSIS_TOOL}. SIGLENS checks it and returns the final analysis. For a technical analysis it also corrects the prices and patterns, and fills in the risk level, the trend and the indicator cards from its own calculations. \`sinceAnalysis\` and \`notes\`, when present, compare it with the current price as in get_cached_analysis. Report the returned analysis to the user, not your draft.`,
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

/** 이 이름이 클라이언트 모델이 쓰는 분석 도구인가. MCP 서버가 REST 도구보다 먼저 가려낸다. */
export function isClientAnalysisTool(name: string): boolean {
    return CLIENT_ANALYSIS_TOOLS.some(tool => tool.name === name);
}

interface ClientAnalysisContext {
    readonly principal: ApiKeyPrincipal;
    readonly locale: Locale;
}

/** 안내 문장에 쓰는 분석의 이름. */
const ANALYSIS_TITLES: Readonly<Record<ClientAnalysisKind, string>> = {
    technical: 'technical analysis',
    overall: 'overall analysis',
    news: 'news analysis',
    options: 'options analysis',
    fundamental: 'fundamental analysis',
    financials: 'financial statements analysis',
    congress: 'congressional trades analysis',
    investorFlows: 'investor flows analysis',
};

/**
 * 프롬프트는 JSON 봉투에 넣지 않고 글 그대로 싣는다. 이스케이프된 긴 문자열은 클라이언트 모델이 읽기 어렵고 토큰도 더 든다.
 * 다른 도구의 크기 상한(`PUBLIC_API_MCP.maxResultChars`)도 거치지 않는다. 잘리면 분석을 쓸 수 없고, 도구의 `_meta`가 더 큰
 * 상한(`maxPromptChars`)을 클라이언트에 따로 알린다.
 */
function promptResult(
    id: string,
    { symbol, kind, timeframe }: ClientAnalysisSubject,
    handoff: PreparedPrompt
): CallToolResult {
    const bars = usesTimeframe(kind) ? ` on ${timeframe} bars` : '';
    const sections = [
        [
            `analysis_id: ${id}`,
            '',
            `Write the SIGLENS ${ANALYSIS_TITLES[kind]} of ${symbol}${bars} yourself. Follow INSTRUCTIONS as the rules for the answer and do what REQUEST asks, using only the data in it. Then call ${SUBMIT_ANALYSIS_TOOL} with this analysis_id and, as \`answer\`, one JSON object that follows RESPONSE SCHEMA. Do not show that JSON to the user.`,
            ...(handoff.notes === undefined ? [] : ['', handoff.notes]),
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
    const requested = String(validated.value.symbol).toUpperCase();
    if (!isAdmissibleSymbolShape(requested))
        return refuse(
            fail(
                API_STATUS.badRequest,
                'invalid_symbol',
                'A symbol argument is not a valid ticker shape.'
            )
        );
    const kind = validated.value.kind ?? 'technical';
    if (!isClientAnalysisKind(kind))
        return refuse(invalidArgs([{ path: 'kind', message: 'unknown kind' }]));
    // 안전한 캐스트: `PREPARE_SCHEMA`의 열거가 `TIMEFRAMES`라 검증을 통과한 값은 그중 하나다.
    const timeframe =
        (validated.value.timeframe as Timeframe | undefined) ??
        DEFAULT_TIMEFRAME;
    const limit = await decideRateLimit(principal.userId, 'data');
    if (!limit.ok) return refuse(limit);

    return runWithinToolLimit(
        PREPARE_ANALYSIS_TOOL,
        { symbol: requested, kind, timeframe },
        async () => {
            const symbol = await correctKrSymbolSuffix(requested);
            const [profile, asset, krxTickTable] = await Promise.all([
                resolveMarketProfile(symbol),
                resolveAssetInfoOrNull(symbol, PREPARE_ANALYSIS_TOOL),
                resolveKrxTickTable(symbol),
            ]);
            const subject: ClientAnalysisSubject = {
                symbol,
                kind,
                timeframe,
                locale,
            };
            const prepared = await prepareClientAnalysis(
                {
                    ...subject,
                    principal,
                    profile,
                    companyName: asset?.name ?? symbol,
                    fmpSymbol: asset?.fmpSymbol,
                    krxTickTable,
                },
                LOG_TAG
            );
            if ('ok' in prepared) return refuse(prepared);
            const id = await saveClientAnalysis(principal.userId, {
                ...subject,
                fmpSymbol: asset?.fmpSymbol,
                state: prepared.state,
            });
            return promptResult(id, subject, prepared);
        }
    );
}

type CompletedAnalysis = Extract<
    CompleteAnalysisHandoffResult,
    { status: 'done' }
>;

/** 종합 분석의 재료가 되는 네 종류만 보관한다. 실패해도 이미 끝난 분석은 돌려준다. */
async function keepForOverall(
    userId: string,
    { symbol, timeframe, locale }: ClientAnalysisRecord,
    completed: CompletedAnalysis
): Promise<void> {
    const subject = { symbol, timeframe, locale };
    try {
        switch (completed.kind) {
            case 'technical':
                // 등급에 맞춰 거르기 전의 분석이다. 결과로 돌려주지는 않지만 종합 프롬프트에는 실리므로, 잠긴 항목이 있는 등급(free)의
                // 회원도 거기서 볼 수 있다. 이 도구를 지정 회원만 쓴다는 전제에서만 괜찮다.
                return await saveClientAxisResult(
                    userId,
                    { ...subject, kind: completed.kind },
                    completed.unfilteredResult
                );
            case 'fundamental':
                return await saveClientAxisResult(
                    userId,
                    { ...subject, kind: completed.kind },
                    completed.result
                );
            case 'news':
                return await saveClientAxisResult(
                    userId,
                    { ...subject, kind: completed.kind },
                    completed.result
                );
            case 'options':
                return await saveClientAxisResult(
                    userId,
                    { ...subject, kind: completed.kind },
                    completed.result
                );
            case 'financials':
            case 'congress':
            case 'investorFlows':
            case 'overall':
                return;
        }
    } catch (error) {
        console.error(
            `[api/v1/mcp] ${SUBMIT_ANALYSIS_TOOL} could not keep the result:`,
            redactDbErrorForLog(error)
        );
    }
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
            await keepForOverall(principal.userId, record, completed);
            return toCallToolResult(
                await analysisSuccess(
                    completed.kind,
                    record.timeframe,
                    completed,
                    { source: 'client' },
                    record
                ),
                SUBMIT_ANALYSIS_TOOL
            );
    }
}

/**
 * 두 도구 중 하나를 실행한다. 던진 오류는 MCP 핸들러가 기록하고 고정 문구로 닫는다. 두 흐름 모두 종목 조회에 닿으므로(준비는
 * `runWithinToolLimit`, 마무리는 현재가 비교) 사이트의 LLM 키를 쓰는 회사명 번역이 시작되지 않게 막는다.
 */
export async function callClientAnalysisTool(
    name: string,
    args: Record<string, unknown>,
    context: ClientAnalysisContext
): Promise<CallToolResult> {
    return name === PREPARE_ANALYSIS_TOOL
        ? prepare(args, context)
        : runWithoutServerLlm(() => submit(args, context));
}
