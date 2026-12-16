/**
 * 도구 결과가 "비어 있었는지"를 `[Agent]` 줄에 싣기 위한 분류. core의 `tool_end` 상태는 던졌는지(`error`)만
 * 알려 주므로, `found: false`·빈 목록도 `ok`로 찍혀 "데이터 없음"으로 끝난 턴을 로그로 셀 수 없었다.
 *
 * 로그 전용이다 — 모델에게 가는 결과는 바꾸지 않고, 모양을 모르는 결과는 `null`(표시 없음)로 둔다.
 */
export type ToolOutcome =
    /** 결과 자체가 없다: 맨 위 `found: false`, 또는 맨 위 목록(`results`·`items`·`articles`·`hits`)이 비었다. */
    | { outcome: 'empty'; reason?: string }
    /** 일부만 비었다: 여러 종목 중 하나가 `found: false` 같은 경우. */
    | { outcome: 'partial'; reason?: string }
    /** 던지지 않고 `{ error: '...' }`로 돌려준 결과(예: 인자 검증 실패). */
    | { outcome: 'error_result'; reason: string };

/** 비었으면 "아무것도 못 찾음"을 뜻하는 맨 위 목록 키. */
const LIST_KEYS = ['results', 'items', 'articles', 'hits'] as const;

/** 중첩 `found: false`를 찾을 때 내려가는 최대 깊이 — 큰 결과에서 로그용 검사가 길어지지 않게. */
const MAX_DEPTH = 4;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEmptyList(value: unknown): boolean {
    return Array.isArray(value) && value.length === 0;
}

function stringReason(value: unknown): string | undefined {
    return typeof value === 'string' && value !== '' ? value : undefined;
}

/** `value`의 자식(배열 원소 또는 객체 값). 그 밖의 값은 자식이 없다. */
function childrenOf(value: unknown): readonly unknown[] {
    if (Array.isArray(value)) return value;
    return isRecord(value) ? Object.values(value) : [];
}

/** 중첩된 `found: false` 객체를 찾았을 때의 결과. 그 객체에 `reason`이 없으면 `reason`도 없다. */
interface NotFoundHit {
    reason?: string;
}

/** `value` 아래(자기 자신 제외)에서 처음 찾은 `found: false` 객체, 없으면 `undefined`. */
function nestedNotFound(
    value: unknown,
    depth: number
): NotFoundHit | undefined {
    if (depth > MAX_DEPTH) return undefined;
    return childrenOf(value).reduce<NotFoundHit | undefined>((hit, child) => {
        if (hit !== undefined) return hit;
        if (isRecord(child) && child.found === false)
            return { reason: stringReason(child.reason) };
        return nestedNotFound(child, depth + 1);
    }, undefined);
}

/** JSON이면 파싱한 값, 아니면 `undefined`. */
function parseJson(content: string): unknown {
    try {
        return JSON.parse(content);
    } catch {
        return undefined;
    }
}

function withReason<T extends 'empty' | 'partial'>(
    outcome: T,
    reason: string | undefined
): { outcome: T; reason?: string } {
    return reason ? { outcome, reason } : { outcome };
}

/**
 * 도구 결과 원문(JSON 문자열)을 분류한다. 정상 결과나 JSON이 아닌 결과는 `null`.
 * 절대 던지지 않는다.
 */
export function classifyToolResult(content: string): ToolOutcome | null {
    const parsed = parseJson(content);
    if (!isRecord(parsed)) return null;

    const error = stringReason(parsed.error);
    if (error !== undefined) return { outcome: 'error_result', reason: error };

    if (parsed.found === false)
        return withReason('empty', stringReason(parsed.reason));

    if (
        parsed.found === undefined &&
        LIST_KEYS.some(key => isEmptyList(parsed[key]))
    )
        return { outcome: 'empty', reason: 'no_results' };

    const nested = nestedNotFound(parsed, 1);
    if (nested !== undefined) return withReason('partial', nested.reason);

    return null;
}
