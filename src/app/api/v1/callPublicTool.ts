import 'server-only';
import { validateArgs, type AgentToolSpec } from '@y0ngha/siglens-core';
import type { ApiKeyPrincipal } from '@/entities/siglens-api-key/model';
import type { Locale } from '@/shared/i18n/locales';
import { API_STATUS } from './apiResponse';
import { executePublicTool } from './executePublicTool';
import { fail, type Failure } from './freshAnalysisOutcomes';
import type { PublicToolResult } from './publicToolOutcome';
import { decideRateLimit } from './rateLimitHeaders';

/**
 * 오류 하나에 싣는 스키마 위반 수. 배열 인자는 원소마다 위반이 하나씩 나오고 위반마다 허용값 목록이 붙어, 상한이 없으면
 * 작은 요청이 몇 MB짜리 오류를 만든다.
 */
const MAX_REPORTED_ISSUES = 20;

/** 인자가 도구 스키마와 맞지 않을 때의 거절. 위반은 `MAX_REPORTED_ISSUES`개까지만 싣는다. */
export function invalidArgs(issues: readonly unknown[]): Failure {
    return fail(
        API_STATUS.badRequest,
        'invalid_args',
        'The tool arguments do not match the tool schema.',
        { issues: issues.slice(0, MAX_REPORTED_ISSUES) }
    );
}

/** 도구 호출 한 번의 입력. `args`는 아직 검증하지 않은 클라이언트 값이다. */
export interface PublicToolCall {
    readonly spec: AgentToolSpec;
    readonly args: Record<string, unknown>;
    readonly principal: ApiKeyPrincipal;
    readonly locale: Locale;
    /** 클라이언트 끊김. 실행기가 도구 마감과 합친다. */
    readonly signal: AbortSignal;
}

export interface PublicToolCallResult {
    readonly result: PublicToolResult;
    /** 한도를 통과했을 때의 `data` 버킷 `X-RateLimit-*`. 검증이나 한도에서 거절됐으면 비어 있고, 429의 헤더는 `result.headers`에 있다. */
    readonly limitHeaders: Record<string, string>;
}

/**
 * 인증을 마친 도구 호출의 공통 순서: 스키마 검증 → 회원 단위 `data` 한도 소비 → 실행. REST(`tools/[name]`)와
 * MCP(`mcp`)가 같이 쓰므로 둘의 검증·한도·실행 규칙이 갈라지지 않는다. 값싼 거절을 한도 소비 앞에 두어 잘못된 요청이
 * 분당 한도를 깎지 않게 한다.
 */
export async function callPublicTool({
    spec,
    args,
    principal,
    locale,
    signal,
}: PublicToolCall): Promise<PublicToolCallResult> {
    const validated = validateArgs(spec.inputSchema, args);
    if (!validated.ok)
        return {
            result: invalidArgs(validated.issues),
            limitHeaders: {},
        };
    const limit = await decideRateLimit(principal.userId, 'data');
    if (!limit.ok) return { result: limit, limitHeaders: {} };
    return {
        result: await executePublicTool(
            spec,
            validated.value,
            principal,
            locale,
            signal
        ),
        limitHeaders: limit.headers,
    };
}
