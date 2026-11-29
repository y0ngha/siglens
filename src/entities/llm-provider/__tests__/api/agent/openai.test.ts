const { mockCreate, MockOpenAI } = vi.hoisted(() => {
    const create = vi.fn();
    const MockOpenAI = vi.fn().mockImplementation(function () {
        return { chat: { completions: { create } } };
    });
    return { mockCreate: create, MockOpenAI };
});
vi.mock('openai', () => ({ default: MockOpenAI }));

import {
    MODEL_SPECS,
    type AgentStreamEvent,
    type AgentToolSpec,
} from '@y0ngha/siglens-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { callOpenAiAgent } from '@/entities/llm-provider/api/agent/openai';
import { AGENT_FALLBACK_MODEL } from '@/entities/llm-provider/api/agent/router';
import { defined } from '@/shared/test-utils/defined';

/** 공급자 어댑터가 도구 명세를 공급자 형식으로 옮기는지만 보는 작은 명세. */
const QUOTE_TOOL: AgentToolSpec = {
    name: 'get_quote',
    description: 'Latest price and day change for up to 3 symbols.',
    costClass: 'free',
    inputSchema: {
        type: 'object',
        properties: {
            symbols: {
                type: 'array',
                description: 'Up to 3 symbols',
                items: { type: 'string' },
            },
        },
        required: ['symbols'],
        additionalProperties: false,
    },
};

async function* chunks(items: unknown[]) {
    for (const i of items) yield i;
}

const TOOL_STREAM = [
    {
        choices: [
            {
                delta: {
                    role: 'assistant',
                    tool_calls: [
                        {
                            index: 0,
                            id: 'call_abc',
                            type: 'function',
                            function: {
                                name: 'get_quote',
                                arguments: '{"symbols":["AAPL"]}',
                            },
                        },
                    ],
                },
                finish_reason: 'tool_calls',
            },
        ],
    },
    {
        choices: [],
        usage: { prompt_tokens: 500, completion_tokens: 20, total_tokens: 520 },
    },
];

function opts(overrides = {}) {
    return {
        apiKey: 'oa',
        apiModelId: MODEL_SPECS['gpt-6-luna'].apiModelId,
        model: 'gpt-6-luna' as const,
        system: 'sys',
        messages: [{ role: 'user' as const, content: 'AAPL?' }],
        tools: [QUOTE_TOOL],
        maxOutputTokens: 4096,
        signal: new AbortController().signal,
        onEvent: vi.fn<(e: AgentStreamEvent) => void>(),
        ...overrides,
    };
}

function lastParams() {
    return defined(mockCreate.mock.lastCall, 'create call')[0];
}

describe('callOpenAiAgent', () => {
    beforeEach(() => vi.clearAllMocks());

    it('OpenAI 기본 엔드포인트로 요청하고 본문이 정확히 이 모양이다', async () => {
        mockCreate.mockResolvedValue(chunks(TOOL_STREAM));
        await callOpenAiAgent(opts());
        expect(MockOpenAI).toHaveBeenCalledWith({
            apiKey: 'oa',
            baseURL: 'https://api.openai.com/v1',
        });
        const params = lastParams();
        expect(params).toEqual({
            model: 'gpt-6-luna',
            messages: [
                { role: 'system', content: 'sys' },
                { role: 'user', content: 'AAPL?' },
            ],
            tools: [
                {
                    type: 'function',
                    function: {
                        name: 'get_quote',
                        description: QUOTE_TOOL.description,
                        parameters: QUOTE_TOOL.inputSchema,
                    },
                },
            ],
            tool_choice: 'auto',
            max_completion_tokens: 4096,
            reasoning_effort: 'none',
            stream: true,
            stream_options: { include_usage: true },
        });
    });

    it('추론 강도는 폴백 모델 스펙의 off 강도와 같다', async () => {
        mockCreate.mockResolvedValue(chunks(TOOL_STREAM));
        await callOpenAiAgent(opts());
        expect(lastParams().reasoning_effort).toBe(
            MODEL_SPECS[AGENT_FALLBACK_MODEL].reasoning.off.effort
        );
    });

    it('max_tokens와 샘플링 파라미터는 보내지 않는다(gpt-6은 max_tokens를 400으로 거절한다)', async () => {
        mockCreate.mockResolvedValue(chunks(TOOL_STREAM));
        await callOpenAiAgent(opts());
        const params = lastParams();
        expect(params).not.toHaveProperty('max_tokens');
        expect(params).not.toHaveProperty('temperature');
        expect(params).not.toHaveProperty('top_p');
        expect(params).not.toHaveProperty('thinking');
    });

    it("core가 toolChoice 'required'를 주면 그대로 전달한다", async () => {
        mockCreate.mockResolvedValue(chunks(TOOL_STREAM));
        await callOpenAiAgent(opts({ toolChoice: 'required' }));
        expect(lastParams().tool_choice).toBe('required');
    });

    it('도구 호출을 파싱하고 tool_use로 끝낸다', async () => {
        mockCreate.mockResolvedValue(chunks(TOOL_STREAM));
        const o = opts();
        const r = await callOpenAiAgent(o);
        expect(r.stopReason).toBe('tool_use');
        expect(r.toolCalls).toEqual([
            { id: 'call_abc', name: 'get_quote', args: { symbols: ['AAPL'] } },
        ]);
        expect(o.onEvent).toHaveBeenCalledWith({
            type: 'tool_call',
            call: r.toolCalls[0],
        });
    });

    it("tool call 없는 'stop'은 end", async () => {
        mockCreate.mockResolvedValue(
            chunks([
                {
                    choices: [
                        { delta: { content: '답' }, finish_reason: 'stop' },
                    ],
                },
            ])
        );
        const r = await callOpenAiAgent(opts());
        expect(r.stopReason).toBe('end');
        expect(r.text).toBe('답');
    });

    it('usage를 정규화하고 [Usage] 로그에 apiModelId를 기록한다', async () => {
        const info = vi.spyOn(console, 'info').mockImplementation(() => {});
        try {
            mockCreate.mockResolvedValue(chunks(TOOL_STREAM));
            const r = await callOpenAiAgent(opts());
            expect(r.usage).toEqual({
                promptTokens: 500,
                cachedTokens: 0,
                cacheWriteTokens: 0,
                outputTokens: 20,
            });
            const line = info.mock.calls
                .map(c => String(c[0]))
                .find(l => l.includes('[Usage]'));
            expect(JSON.parse(defined(line, 'usage log line'))).toMatchObject({
                jobId: 'agent',
                model: 'gpt-6-luna',
                outputTokens: 20,
            });
        } finally {
            info.mockRestore();
        }
    });

    it('재생되는 assistant tool call에 provider 전용 extra 필드를 붙이지 않는다', async () => {
        mockCreate.mockResolvedValue(chunks(TOOL_STREAM));
        await callOpenAiAgent(
            opts({
                messages: [
                    { role: 'user', content: 'q' },
                    {
                        role: 'assistant',
                        content: '',
                        toolCalls: [
                            { id: 'call_00_ds', name: 'get_quote', args: {} },
                        ],
                    },
                    {
                        role: 'tool',
                        content: '{}',
                        toolCallId: 'call_00_ds',
                        toolName: 'get_quote',
                    },
                ],
            })
        );
        const toolCalls = lastParams().messages[2].tool_calls;
        expect(toolCalls).toEqual([
            {
                id: 'call_00_ds',
                type: 'function',
                function: { name: 'get_quote', arguments: '{}' },
            },
        ]);
    });
});
