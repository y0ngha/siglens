import type { GuestChatToolCall, GuestChatToolResultSummary } from '../model';

/** 도구 인자 한 값의 문자 수 상한. 질문에서 뽑은 종목 코드·검색어가 들어오는 자리라 짧게 잘라도 의미가 남는다. */
export const TOOL_ARG_VALUE_MAX_CHARS = 200;
/** 인자 키 수 상한. */
export const TOOL_ARG_MAX_KEYS = 20;
/** 도구 결과 요약 문자 수 상한. 결과 원문을 담지 않는 크기다. */
export const TOOL_SUMMARY_MAX_CHARS = 300;
/** 도구 이름 상한(`tool_name` 컬럼과 같은 자릿수). */
export const TOOL_NAME_MAX_CHARS = 64;

const clip = (text: string, max: number): string =>
    text.length <= max ? text : text.slice(0, max);

/**
 * 도구 인자를 저장 크기로 줄인다. 문자열은 잘라 담고, 숫자·불린은 그대로, 중첩 값(배열·객체)은 JSON 문자열로
 * 펴서 잘라 담는다. 키 수도 막는다 — 모델이 만든 인자는 믿지 않는다.
 */
export function clipToolArgs(
    args: Readonly<Record<string, unknown>>
): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(args)
            .slice(0, TOOL_ARG_MAX_KEYS)
            .map(([key, value]): [string, unknown] => {
                const name = clip(key, TOOL_NAME_MAX_CHARS);
                if (typeof value === 'number' || typeof value === 'boolean')
                    return [name, value];
                if (value === null || value === undefined) return [name, null];
                const text =
                    typeof value === 'string'
                        ? value
                        : (JSON.stringify(value) ?? '');
                return [name, clip(text, TOOL_ARG_VALUE_MAX_CHARS)];
            })
    );
}

export function clipToolCall(call: {
    readonly name: string;
    readonly args: Readonly<Record<string, unknown>>;
}): GuestChatToolCall {
    return {
        name: clip(call.name, TOOL_NAME_MAX_CHARS),
        args: clipToolArgs(call.args),
    };
}

export function clipToolSummary(
    name: string,
    end:
        | {
              readonly status: 'ok' | 'error';
              readonly ms: number;
              readonly summary: string;
          }
        | undefined
): GuestChatToolResultSummary {
    return {
        name: clip(name, TOOL_NAME_MAX_CHARS),
        status: end?.status ?? 'unknown',
        ms: end === undefined ? null : Math.max(0, Math.round(end.ms)),
        summary: clip(end?.summary ?? '', TOOL_SUMMARY_MAX_CHARS),
    };
}
