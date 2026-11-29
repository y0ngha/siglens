const { mockCreate, MockOpenAI } = vi.hoisted(() => {
    const mockCreate = vi.fn();
    const MockOpenAI = vi.fn().mockImplementation(function () {
        return { responses: { create: mockCreate } };
    });
    return { mockCreate, MockOpenAI };
});

vi.mock('openai', () => ({
    default: MockOpenAI,
}));

import { ProviderCallTimeoutError } from '@/entities/llm-provider/api/callDeadline';
import { callOpenaiChat } from '@/entities/llm-provider/api/openai';

const BASE_OPTIONS = {
    apiKey: 'server-key',
    model: 'gpt-6-luna', // apiModelId
    contents: 'Hello',
} as const;

const GPT5_OPTIONS = {
    ...BASE_OPTIONS,
    model: 'gpt-6.2-astra', // apiModelId with reasoning
} as const;

describe('callOpenaiChat', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('호출 전체 마감', () => {
        it('마감을 넘기면 연결을 끊고 timeout 오류를 던진다', async () => {
            vi.useFakeTimers();
            try {
                mockCreate.mockReturnValue(new Promise(() => {}));

                const pending = callOpenaiChat({
                    ...BASE_OPTIONS,
                    limits: { timeoutMs: 30_000, maxRetries: 0 },
                });
                const assertion = expect(pending).rejects.toBeInstanceOf(
                    ProviderCallTimeoutError
                );
                await vi.advanceTimersByTimeAsync(30_000);
                await assertion;

                const requestOptions = mockCreate.mock.calls[0][1] as {
                    signal: AbortSignal;
                };
                expect(requestOptions.signal.aborted).toBe(true);
            } finally {
                vi.useRealTimers();
            }
        });

        it('성공하면 타이머를 정리해 마감 뒤에 abort되지 않는다', async () => {
            vi.useFakeTimers();
            try {
                mockCreate.mockResolvedValue({ output_text: 'Hi' });

                await callOpenaiChat({
                    ...BASE_OPTIONS,
                    limits: { timeoutMs: 30_000 },
                });
                await vi.advanceTimersByTimeAsync(60_000);

                const requestOptions = mockCreate.mock.calls[0][1] as {
                    signal: AbortSignal;
                };
                expect(requestOptions.signal.aborted).toBe(false);
            } finally {
                vi.useRealTimers();
            }
        });

        it('실패해도 타이머를 정리해 마감 뒤에 abort되지 않는다', async () => {
            vi.useFakeTimers();
            try {
                mockCreate.mockRejectedValue(new Error('provider down'));

                await expect(
                    callOpenaiChat({
                        ...BASE_OPTIONS,
                        limits: { timeoutMs: 30_000 },
                    })
                ).rejects.toThrow('provider down');
                await vi.advanceTimersByTimeAsync(60_000);

                const requestOptions = mockCreate.mock.calls[0][1] as {
                    signal: AbortSignal;
                };
                expect(requestOptions.signal.aborted).toBe(false);
            } finally {
                vi.useRealTimers();
            }
        });

        it('timeoutMs가 없으면 signal을 넘기지 않는다', async () => {
            mockCreate.mockResolvedValue({ output_text: 'Hi' });

            await callOpenaiChat(BASE_OPTIONS);

            expect(mockCreate.mock.calls[0][1]).toBeUndefined();
        });
    });

    describe('API 키 라우팅', () => {
        it('apiKey로 OpenAI를 호출한다', async () => {
            mockCreate.mockResolvedValue({ output_text: 'Hi' });

            const result = await callOpenaiChat(BASE_OPTIONS);

            expect(result).toBe('Hi');
            expect(MockOpenAI).toHaveBeenCalledWith({ apiKey: 'server-key' });
            expect(mockCreate).toHaveBeenCalledTimes(1);
        });

        it('BYOK 키를 받으면 그 키로 호출한다 (환경변수 폴백 금지)', async () => {
            mockCreate.mockResolvedValue({ output_text: 'Hi' });

            await callOpenaiChat({ ...BASE_OPTIONS, apiKey: 'user-key' });

            expect(MockOpenAI).toHaveBeenCalledWith({ apiKey: 'user-key' });
            expect(MockOpenAI).toHaveBeenCalledTimes(1);
        });

        it('limits를 받으면 출력 상한·timeout·재시도를 그 값으로 건다', async () => {
            mockCreate.mockResolvedValue({ output_text: 'Hi' });

            await callOpenaiChat({
                ...BASE_OPTIONS,
                limits: {
                    maxOutputTokens: 1500,
                    timeoutMs: 30_000,
                    maxRetries: 0,
                },
            });

            expect(MockOpenAI).toHaveBeenCalledWith({
                apiKey: 'server-key',
                timeout: 30_000,
                maxRetries: 0,
            });
            expect(mockCreate.mock.calls[0][0].max_output_tokens).toBe(1500);
        });

        it('호출이 실패하면 에러가 전파된다', async () => {
            mockCreate.mockRejectedValue(new Error('api error'));

            await expect(callOpenaiChat(BASE_OPTIONS)).rejects.toThrow(
                'api error'
            );
        });
    });

    describe('Responses API 파라미터', () => {
        it('input과 instructions로 호출한다', async () => {
            mockCreate.mockResolvedValue({ output_text: 'ok' });

            await callOpenaiChat(BASE_OPTIONS);

            const call = mockCreate.mock.calls[0][0];
            expect(call).toHaveProperty('input', 'Hello');
            expect(call).not.toHaveProperty('messages');
        });

        it('systemInstruction을 instructions로 전달한다', async () => {
            mockCreate.mockResolvedValue({ output_text: 'ok' });

            await callOpenaiChat({
                ...BASE_OPTIONS,
                systemInstruction: 'Be concise',
            });

            const call = mockCreate.mock.calls[0][0];
            expect(call.instructions).toBe('Be concise');
        });

        it('systemInstruction이 없으면 instructions를 포함하지 않는다', async () => {
            mockCreate.mockResolvedValue({ output_text: 'ok' });

            await callOpenaiChat(BASE_OPTIONS);

            const call = mockCreate.mock.calls[0][0];
            expect(call).not.toHaveProperty('instructions');
        });

        it('reasoning 지원 모델에 reasoning.effort를 전달한다', async () => {
            mockCreate.mockResolvedValue({ output_text: 'deep answer' });

            await callOpenaiChat(GPT5_OPTIONS);

            const call = mockCreate.mock.calls[0][0];
            expect(call.reasoning).toBeDefined();
            expect(call.reasoning.effort).toBeDefined();
        });

        it('gpt-6-luna에 스펙 기본 상태(effort none)를 전달한다', async () => {
            mockCreate.mockResolvedValue({ output_text: 'ok' });

            await callOpenaiChat(BASE_OPTIONS);

            const call = mockCreate.mock.calls[0][0];
            expect(call.reasoning).toEqual({ effort: 'none' });
        });
    });

    describe('모델 검증', () => {
        it('알 수 없는 model 이면 에러를 던진다', async () => {
            await expect(
                callOpenaiChat({
                    ...BASE_OPTIONS,
                    model: 'unknown-model-123',
                })
            ).rejects.toThrow('Unknown model: unknown-model-123');
            expect(mockCreate).not.toHaveBeenCalled();
        });
    });

    describe('다중 턴 입력', () => {
        it('배열 형태의 contents를 Responses API input으로 변환한다', async () => {
            mockCreate.mockResolvedValue({ output_text: 'ok' });

            await callOpenaiChat({
                ...BASE_OPTIONS,
                contents: [
                    { role: 'user', text: 'Hello' },
                    { role: 'assistant', text: 'Hi' },
                    { role: 'user', text: 'How are you?' },
                ],
            });

            const call = mockCreate.mock.calls[0][0];
            expect(Array.isArray(call.input)).toBe(true);
            expect(call.input).toHaveLength(3);
        });
    });

    describe('응답 파싱', () => {
        it('output_text가 빈 문자열이면 경고 로그 후 그대로 반환한다', async () => {
            mockCreate.mockResolvedValue({ output_text: '' });
            const warnSpy = vi
                .spyOn(console, 'warn')
                .mockImplementation(() => {});

            const result = await callOpenaiChat(BASE_OPTIONS);

            expect(result).toBe('');
            expect(warnSpy).toHaveBeenCalledWith(
                '[openai] Provider returned empty string'
            );
            warnSpy.mockRestore();
        });

        it('output_text가 null이면 에러를 던진다', async () => {
            mockCreate.mockResolvedValue({ output_text: null });

            await expect(callOpenaiChat(BASE_OPTIONS)).rejects.toThrow(
                '[openai] Provider returned null/undefined response'
            );
        });

        it('output_text가 undefined이면 에러를 던진다', async () => {
            mockCreate.mockResolvedValue({ output_text: undefined });

            await expect(callOpenaiChat(BASE_OPTIONS)).rejects.toThrow(
                '[openai] Provider returned null/undefined response'
            );
        });
    });
});
