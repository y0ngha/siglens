import 'server-only';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';
import { withTimeout } from '@/shared/lib/withTimeout';

const TIMED_OUT = Symbol('timed out');

/** 로그에 `TimeoutError`로 남아 실패와 시간 초과가 갈린다. */
function timeoutError(): Error {
    const error = new Error('step timed out');
    error.name = 'TimeoutError';
    return error;
}

/**
 * 도구의 읽기 한 단계를 `timeoutMs`까지만 기다린다(SERVER.md#SA-14). 던지거나 시간을 넘기면 로그를 남기고 `fallback`을
 * 돌려준다. 넘긴 읽기는 취소되지 않고 뒤에서 마저 돈다.
 */
export async function boundedStep<T>(
    toolName: string,
    step: string,
    load: () => Promise<T>,
    timeoutMs: number,
    fallback: T
): Promise<T> {
    try {
        const value = await withTimeout<T | typeof TIMED_OUT>(
            load(),
            timeoutMs,
            TIMED_OUT
        );
        if (value !== TIMED_OUT) return value;
        logToolDegrade(toolName, step, timeoutError());
    } catch (error) {
        logToolDegrade(toolName, step, error);
    }
    return fallback;
}
