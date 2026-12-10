import type { QualityRow, QualityToolCall } from '../model';

export const okTool = (name: string): QualityToolCall => ({
    name,
    outcome: 'ok',
    substitute: false,
});

interface TurnSpec {
    readonly ref: string;
    readonly question: string;
    readonly answer?: string;
    readonly status?: string;
    readonly usage?: Record<string, unknown> | null;
    readonly tools?: readonly QualityToolCall[];
    readonly startSeq?: number;
}

/** 질문 하나가 남기는 행들(user, 도구 호출 assistant + tool 행들, 답 assistant)을 만든다. */
export function turnRows(spec: TurnSpec): QualityRow[] {
    const tools = spec.tools ?? [];
    const base = { conversationRef: `guest:${spec.ref}` } as const;
    const start = spec.startSeq ?? 0;
    const user: QualityRow = {
        ...base,
        seq: start,
        role: 'user',
        content: spec.question,
        hasToolCalls: false,
        status: 'complete',
        usage: null,
        tool: null,
    };
    const toolRows = tools.map((tool, index): QualityRow => ({
        ...base,
        seq: start + 2 + index,
        role: 'tool',
        content: '',
        hasToolCalls: false,
        status: 'complete',
        usage: null,
        tool,
    }));
    const calls: QualityRow[] =
        tools.length === 0
            ? []
            : [
                  {
                      ...base,
                      seq: start + 1,
                      role: 'assistant',
                      content: '',
                      hasToolCalls: true,
                      status: 'complete',
                      usage: null,
                      tool: null,
                  },
              ];
    const answer: QualityRow = {
        ...base,
        seq: start + 2 + tools.length,
        role: 'assistant',
        content: spec.answer ?? '삼성전자는 오늘 종가 71,500원으로 마감했어요.',
        hasToolCalls: false,
        status: spec.status ?? 'complete',
        usage: spec.usage === undefined ? { ms: 4000 } : spec.usage,
        tool: null,
    };
    return [user, ...calls, ...toolRows, answer];
}
