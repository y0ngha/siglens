import type { ToolExecutionContext } from '@y0ngha/siglens-core';
import type { ToolRuntime } from '@/features/agent-tools/model';

/** 도구를 실행기 없이 직접 부르는 테스트의 회원 컨텍스트. */
export function toolContext(
    over: Partial<ToolExecutionContext> = {}
): ToolExecutionContext {
    return {
        userId: 'member-1',
        tier: 'member',
        locale: 'ko',
        signal: new AbortController().signal,
        ...over,
    };
}

export function makeToolRuntime(over: Partial<ToolRuntime> = {}): ToolRuntime {
    return {
        analysisModel: 'deepseek-v4.1-flash',
        ensureSymbolData: () => Promise.resolve(),
        ...over,
    };
}
