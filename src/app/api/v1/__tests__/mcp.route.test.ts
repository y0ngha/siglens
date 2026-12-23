/**
 * `POST /api/v1/mcp`를 SDK의 실제 MCP 클라이언트로 부른다. 클라이언트의 `fetch`를 라우트 핸들러에 바로 이어, 초기화,
 * 도구 목록, 도구 호출이 실제 프로토콜로 왕복하는지 본다. 인증·한도·실행기만 목이다.
 */
const { mockAuth, mockConsume, mockExecute } = vi.hoisted(() => ({
    mockAuth: vi.fn(),
    mockConsume: vi.fn(),
    mockExecute: vi.fn(),
}));
vi.mock('@/entities/siglens-api-key/server/apiKeyAuth', () => ({
    authenticateApiKey: mockAuth,
}));
vi.mock(
    '@/entities/siglens-api-key/server/rateLimit',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/siglens-api-key/server/rateLimit')
        >()),
        consumeRateLimit: mockConsume,
    })
);
vi.mock('@/features/agent-tools/server/createToolExecutor', () => ({
    availableToolNames: () =>
        new Set([
            'search_ticker',
            'get_quote',
            'get_cached_analysis',
            'run_fresh_analysis',
            'get_market_report',
        ]),
    createToolExecutor: vi.fn(),
}));
vi.mock('@/app/api/v1/executePublicTool', () => ({
    executePublicTool: mockExecute,
    resolveApiLocale: () => 'ja',
}));

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { POST } from '@/app/api/v1/mcp/route';
import { publicApiToolSpecs } from '@/app/api/v1/publicApiTools';
import {
    PUBLIC_API_CHART_DATA,
    PUBLIC_API_MCP,
} from '@/shared/config/publicApi';

const ENDPOINT = 'https://siglens.io/api/v1/mcp';
const HTTP_METHOD_NOT_ALLOWED = 405;
const principal = {
    keyId: 'k1',
    keyName: 'n',
    keyPrefix: 'slk_abcdef',
    userId: 'user-7',
    tier: 'member' as const,
};

/** 라우트가 내보내지 않는 메서드(GET·DELETE)에는 Next처럼 405로 답한다. */
async function routeFetch(
    url: string | URL,
    init?: RequestInit
): Promise<Response> {
    return init?.method === 'POST'
        ? POST(new Request(url, init))
        : new Response(null, { status: HTTP_METHOD_NOT_ALLOWED });
}

async function connect(): Promise<Client> {
    const client = new Client({ name: 'test', version: '0.0.0' });
    await client.connect(
        new StreamableHTTPClientTransport(new URL(ENDPOINT), {
            fetch: routeFetch,
            requestInit: { headers: { Authorization: 'Bearer slk_x' } },
        })
    );
    return client;
}

interface TextToolResult {
    readonly isError: boolean;
    readonly body: unknown;
}

async function callTool(
    name: string,
    args: Record<string, unknown>
): Promise<TextToolResult> {
    const client = await connect();
    const result = await client.callTool({ name, arguments: args });
    const [first] = result.content as { type: string; text: string }[];
    return {
        isError: result.isError === true,
        body: JSON.parse(first?.text ?? 'null'),
    };
}

describe('POST /api/v1/mcp', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        mockAuth.mockReset().mockResolvedValue({ status: 'ok', principal });
        mockConsume.mockReset().mockResolvedValue({
            allowed: true,
            window: 'minute',
            limit: 60,
            remaining: 59,
            resetAtEpochSeconds: 1_792_000_020,
            retryAfterSeconds: 20,
        });
        mockExecute.mockReset().mockResolvedValue({
            ok: true,
            data: { quotes: [{ symbol: 'AAPL', price: 341.54 }] },
            truncated: false,
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllEnvs();
    });

    describe('인증', () => {
        it('유효한 키가 없으면 REST와 같은 401을 준다', async () => {
            mockAuth.mockResolvedValue({ status: 'invalid' });
            const response = await POST(
                new Request(ENDPOINT, { method: 'POST', body: '{}' })
            );
            expect(response.status).toBe(401);
            await expect(response.json()).resolves.toMatchObject({
                error: { code: 'invalid_api_key' },
            });
        });
    });

    describe('초기화와 도구 목록', () => {
        it('서버 이름과 사용 안내를 알린다', async () => {
            const client = await connect();
            expect(client.getServerVersion()).toMatchObject({
                name: PUBLIC_API_MCP.serverName,
            });
            expect(client.getInstructions()).toContain('run_fresh_analysis');
        });

        it('MCP에만 있거나 MCP용으로 고친 도구를 뺀 나머지는 REST와 같은 이름·설명·인자로 낸다', async () => {
            const { tools } = await (await connect()).listTools();
            const mcpOnly = new Set(['prepare_analysis', 'submit_analysis']);
            // 이 두 도구는 MCP용으로 설명이나 인자를 고친다.
            const adapted = new Set([
                'get_cached_analysis',
                PUBLIC_API_CHART_DATA.tool,
            ]);
            const others = tools.filter(
                tool => !adapted.has(tool.name) && !mcpOnly.has(tool.name)
            );
            expect(others).toHaveLength(
                tools.length - adapted.size - mcpOnly.size
            );
            expect(
                others.map(({ name, description, inputSchema }) => ({
                    name,
                    description,
                    properties: inputSchema.properties,
                    required: inputSchema.required,
                }))
            ).toEqual(
                publicApiToolSpecs()
                    .filter(spec => !adapted.has(spec.name))
                    .map(spec => ({
                        name: spec.name,
                        description: spec.description,
                        properties: JSON.parse(
                            JSON.stringify(spec.inputSchema.properties)
                        ),
                        required: [...(spec.inputSchema.required ?? [])],
                    }))
            );
        });

        it('LLM 키를 쓰는 run_fresh_analysis만 읽기 전용이 아니다', async () => {
            const { tools } = await (await connect()).listTools();
            expect(
                tools
                    .filter(tool => tool.annotations?.readOnlyHint !== true)
                    .map(tool => tool.name)
            ).toEqual(['run_fresh_analysis']);
        });

        it('지정 회원 전용 상태에서만 전용 도구를 더 내고, 실제로 부를 수 있다', async () => {
            const namesNow = async (): Promise<string[]> =>
                (await (await connect()).listTools()).tools.map(
                    ({ name }) => name
                );
            const args = { market: 'us' };
            expect(await namesNow()).not.toContain('get_market_report');
            const closed = await callTool('get_market_report', args);
            expect(closed.body).toMatchObject({
                error: { code: 'unknown_tool' },
            });
            expect(mockExecute).not.toHaveBeenCalled();
            // 인자가 빠진 호출이라, 도구가 열려 있을 때만 인자 오류가 난다.
            expect((await callTool('get_latest_news', {})).body).toMatchObject({
                error: { code: 'unknown_tool' },
            });

            vi.stubEnv('PUBLIC_API_ENABLED', '');
            vi.stubEnv(
                'PUBLIC_API_OWNER_USER_IDS',
                '00000000-0000-4000-8000-000000000007'
            );
            mockAuth.mockResolvedValue({
                status: 'ok',
                principal: {
                    ...principal,
                    userId: '00000000-0000-4000-8000-000000000007',
                },
            });
            expect(await namesNow()).toContain('get_market_report');
            expect((await callTool('get_latest_news', {})).body).toMatchObject({
                error: { code: 'invalid_args' },
            });
            const opened = await callTool('get_market_report', args);
            expect(opened.isError).toBe(false);
            expect(mockExecute).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({ name: 'get_market_report' }),
                args,
                expect.anything(),
                'ja',
                expect.any(AbortSignal)
            );
        });

        it('get_cached_analysis는 REST 설명에 키를 쓰지 않는 길을 덧붙인다', async () => {
            const { tools } = await (await connect()).listTools();
            const cached = tools.find(
                ({ name }) => name === 'get_cached_analysis'
            );
            const rest = publicApiToolSpecs().find(
                ({ name }) => name === 'get_cached_analysis'
            );
            expect(rest?.description).not.toContain('prepare_analysis');
            expect(cached?.description).toMatch(
                /missing analysis with prepare_analysis, not run_fresh_analysis/
            );
            expect(cached?.description).toContain(rest?.description);
        });

        it('get_chart_data는 지표를 골라 적게 하고 크기 상한을 알린다', async () => {
            const { tools } = await (await connect()).listTools();
            const chart = tools.find(
                tool => tool.name === PUBLIC_API_CHART_DATA.tool
            );
            expect(chart?.inputSchema.required).toEqual([
                'symbol',
                'timeframe',
                'indicators',
            ]);
            expect(
                JSON.stringify(chart?.inputSchema.properties?.indicators)
            ).toContain(String(PUBLIC_API_MCP.maxResultChars));
        });

        it('목록 조회는 REST의 GET /tools처럼 회원의 data 한도를 쓴다', async () => {
            await (await connect()).listTools();
            expect(mockConsume).toHaveBeenCalledWith('user-7', 'data');
        });

        it('목록을 만들다 난 예기치 못한 오류는 기록하고 내부 문구 없이 닫는다', async () => {
            const client = await connect();
            mockConsume.mockRejectedValue(new Error('password=hunter2'));
            const failure: unknown = await client
                .listTools()
                .catch((error: unknown) => error);
            expect(failure).toBeInstanceOf(Error);
            expect(String(failure)).toContain('Unexpected server error.');
            expect(String(failure)).not.toContain('hunter2');
            expect(console.error).toHaveBeenCalledWith(
                '[api/v1/mcp] tools/list failed:',
                expect.anything()
            );
        });

        it('한도를 넘으면 목록 대신 언제 다시 부를지 알린다', async () => {
            const client = await connect();
            mockConsume.mockResolvedValue({
                allowed: false,
                window: 'minute',
                limit: 60,
                remaining: 0,
                resetAtEpochSeconds: 1_792_000_020,
                retryAfterSeconds: 17,
            });
            await expect(client.listTools()).rejects.toThrow(
                'Retry after 17 seconds'
            );
        });
    });

    describe('도구 호출', () => {
        it('REST와 같은 봉투로 결과를 준다', async () => {
            await expect(
                callTool('get_quote', { symbols: ['AAPL'] })
            ).resolves.toEqual({
                isError: false,
                body: {
                    data: { quotes: [{ symbol: 'AAPL', price: 341.54 }] },
                    meta: { tool: 'get_quote' },
                },
            });
        });

        it('키 소유자의 신원과 요청 언어로 실행하고 그 회원의 한도를 소비한다', async () => {
            await callTool('get_quote', { symbols: ['AAPL'] });
            expect(mockExecute).toHaveBeenCalledWith(
                expect.objectContaining({ name: 'get_quote' }),
                { symbols: ['AAPL'] },
                principal,
                'ja',
                expect.any(AbortSignal)
            );
            expect(mockConsume).toHaveBeenCalledWith('user-7', 'data');
        });

        it('클라이언트가 끊으면 실행기가 받은 신호도 중단된다', async () => {
            const received: AbortSignal[] = [];
            mockExecute.mockImplementation(
                async (_spec, _args, _principal, _locale, signal) => {
                    received.push(signal as AbortSignal);
                    return { ok: true, data: 1, truncated: false };
                }
            );
            const disconnect = new AbortController();
            const response = await POST(
                new Request(ENDPOINT, {
                    method: 'POST',
                    signal: disconnect.signal,
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json, text/event-stream',
                    },
                    body: JSON.stringify({
                        jsonrpc: '2.0',
                        id: 1,
                        method: 'tools/call',
                        params: {
                            name: 'get_quote',
                            arguments: { symbols: ['AAPL'] },
                        },
                    }),
                })
            );
            await response.text();
            expect(received.map(signal => signal.aborted)).toEqual([false]);
            disconnect.abort();
            expect(received.map(signal => signal.aborted)).toEqual([true]);
        });

        it('긴 생성은 끝난 뒤의 결과를 준다', async () => {
            mockExecute.mockResolvedValue({
                streaming: true,
                completion: Promise.resolve({
                    ok: true,
                    data: { found: true },
                    truncated: false,
                    meta: { source: 'fresh', model: 'deepseek-v4.1-flash' },
                }),
            });
            await expect(
                callTool('run_fresh_analysis', {
                    symbol: 'AAPL',
                    kind: 'technical',
                })
            ).resolves.toEqual({
                isError: false,
                body: {
                    data: { found: true },
                    meta: {
                        tool: 'run_fresh_analysis',
                        source: 'fresh',
                        model: 'deepseek-v4.1-flash',
                    },
                },
            });
        });

        it('잘린 결과는 meta.truncated로 알린다', async () => {
            mockExecute.mockResolvedValue({
                ok: true,
                data: { truncated: true, preview: 'x' },
                truncated: true,
            });
            await expect(
                callTool('get_quote', { symbols: ['AAPL'] })
            ).resolves.toMatchObject({
                body: { meta: { truncated: true } },
            });
        });

        it('실행 실패는 오류 결과로 코드와 상세를 준다', async () => {
            mockExecute.mockResolvedValue({
                ok: false,
                status: 404,
                code: 'stale_listing',
                message: 'stale',
                details: { lastTradeDate: '2024-01-02' },
            });
            await expect(
                callTool('get_quote', { symbols: ['005930.KQ'] })
            ).resolves.toEqual({
                isError: true,
                body: {
                    error: {
                        code: 'stale_listing',
                        message: 'stale',
                        details: { lastTradeDate: '2024-01-02' },
                    },
                },
            });
        });

        it.each(['web_search', 'no_such_tool'])(
            '노출하지 않는 도구 %s는 실행하지 않고 unknown_tool이다',
            async name => {
                await expect(callTool(name, {})).resolves.toMatchObject({
                    isError: true,
                    body: { error: { code: 'unknown_tool' } },
                });
                expect(mockExecute).not.toHaveBeenCalled();
            }
        );

        it('예기치 못한 오류의 내부 문구를 내보내지 않는다', async () => {
            mockExecute.mockRejectedValue(new Error('password=hunter2'));
            const result = await callTool('get_quote', { symbols: ['AAPL'] });
            expect(result).toEqual({
                isError: true,
                body: {
                    error: {
                        code: 'internal_error',
                        message: 'Unexpected server error.',
                    },
                },
            });
        });
    });

    describe('크기 상한', () => {
        const padded = (extra: number) => {
            const envelope = JSON.stringify([
                {
                    type: 'text',
                    text: JSON.stringify({
                        data: '',
                        meta: { tool: 'get_quote' },
                    }),
                },
            ]).length;
            return 'a'.repeat(PUBLIC_API_MCP.maxResultChars - envelope + extra);
        };

        it('상한과 같은 크기의 결과는 그대로 준다', async () => {
            mockExecute.mockResolvedValue({
                ok: true,
                data: padded(0),
                truncated: false,
            });
            const { isError } = await callTool('get_quote', {
                symbols: ['AAPL'],
            });
            expect(isError).toBe(false);
        });

        it('상한을 한 글자라도 넘으면 줄여서 부르라는 오류를 준다', async () => {
            mockExecute.mockResolvedValue({
                ok: true,
                data: padded(1),
                truncated: false,
            });
            await expect(
                callTool('get_quote', { symbols: ['AAPL'] })
            ).resolves.toMatchObject({
                isError: true,
                body: { error: { code: 'result_too_large' } },
            });
        });

        it('오류 상세가 상한을 넘으면 상세를 빼고 코드와 문구만 준다', async () => {
            mockExecute.mockResolvedValue({
                ok: false,
                status: 422,
                code: 'analysis_failed',
                message: 'failed',
                details: 'a'.repeat(PUBLIC_API_MCP.maxResultChars),
            });
            await expect(
                callTool('get_quote', { symbols: ['AAPL'] })
            ).resolves.toEqual({
                isError: true,
                body: { error: { code: 'analysis_failed', message: 'failed' } },
            });
        });
    });

    describe('요청 본문', () => {
        const post = (body: string) =>
            POST(
                new Request(ENDPOINT, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json, text/event-stream',
                    },
                    body,
                })
            );

        it.each([
            [
                '상한을 넘는 본문',
                'a'.repeat(PUBLIC_API_MCP.maxRequestChars + 1),
                413,
                'body_too_large',
                `The request body exceeds ${PUBLIC_API_MCP.maxRequestChars} characters.`,
            ],
            [
                'JSON이 아닌 본문',
                '{oops',
                400,
                'invalid_body',
                'The request body is not valid JSON.',
            ],
            [
                '묶음 요청',
                JSON.stringify([
                    { jsonrpc: '2.0', id: 1, method: 'tools/list' },
                ]),
                400,
                'invalid_body',
                'JSON-RPC batches are not supported. Send one message per request.',
            ],
        ])('%s은 거절한다', async (_name, body, status, code, message) => {
            const response = await post(body);
            expect(response.status).toBe(status);
            await expect(response.json()).resolves.toEqual({
                error: { code, message },
            });
            expect(mockConsume).not.toHaveBeenCalled();
        });
    });

    it('응답을 공유 캐시에 남기거나 압축으로 버퍼링하지 않게 한다', async () => {
        const response = await POST(
            new Request(ENDPOINT, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json, text/event-stream',
                },
                body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: 1,
                    method: 'tools/list',
                }),
            })
        );
        expect(response.headers.get('Content-Type')).toBe('text/event-stream');
        expect(response.headers.get('Cache-Control')).toBe(
            'no-store, no-transform'
        );
        await response.text();
    });
});
