const { mockAuth, mockConsume, mockExecute } = vi.hoisted(() => ({
    mockAuth: vi.fn(),
    mockConsume: vi.fn(),
    mockExecute: vi.fn(),
}));
vi.mock('@/entities/siglens-api-key/server/apiKeyAuth', () => ({
    authenticateApiKey: mockAuth,
}));
vi.mock('@/entities/siglens-api-key/server/rateLimit', async () => {
    const actual = await vi.importActual<
        typeof import('@/entities/siglens-api-key/server/rateLimit')
    >('@/entities/siglens-api-key/server/rateLimit');
    return { ...actual, consumeRateLimit: mockConsume };
});
vi.mock('@/features/agent-tools/server/createToolExecutor', () => ({
    availableToolNames: () =>
        new Set([
            'search_ticker',
            'get_quote',
            'get_my_portfolio',
            'run_fresh_analysis',
            'web_search',
            'get_market_report',
        ]),
    createToolExecutor: vi.fn(),
}));
vi.mock('@/app/api/v1/executePublicTool', () => ({
    executePublicTool: mockExecute,
    resolveApiLocale: () => 'en',
}));

import { POST } from '@/app/api/v1/tools/[name]/route';
import { GET as listTools } from '@/app/api/v1/tools/route';
import { RateLimiterUnavailableError } from '@/entities/siglens-api-key/server/rateLimit';

const principal = {
    keyId: 'key-1',
    keyName: 'n',
    keyPrefix: 'slk_abcdef',
    userId: 'user-1',
    tier: 'member' as const,
};
const allowedVerdict = {
    allowed: true,
    window: 'minute' as const,
    limit: 60,
    remaining: 59,
    resetAtEpochSeconds: 1_792_000_020,
    retryAfterSeconds: 20,
};

function call(
    name: string,
    body: unknown = { symbols: ['AAPL'] },
    headers: Record<string, string> = { authorization: 'Bearer slk_x' }
): Promise<Response> {
    return POST(
        new Request(`https://siglens.io/api/v1/tools/${name}`, {
            method: 'POST',
            headers,
            body: typeof body === 'string' ? body : JSON.stringify(body),
        }),
        { params: Promise.resolve({ name }) }
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockAuth.mockResolvedValue({ status: 'ok', principal });
    mockConsume.mockResolvedValue(allowedVerdict);
    mockExecute.mockResolvedValue({
        ok: true,
        data: { quotes: [] },
        truncated: false,
    });
});

describe('POST /api/v1/tools/{name} — 인증', () => {
    it('키가 없으면 401이고 한도·실행에 닿지 않는다', async () => {
        mockAuth.mockResolvedValue({ status: 'invalid' });
        const response = await call('get_quote', {}, {});
        expect(response.status).toBe(401);
        expect(mockConsume).not.toHaveBeenCalled();
        expect(mockExecute).not.toHaveBeenCalled();
    });

    it('폐기된 키도 같은 401이다', async () => {
        // 인증기는 폐기·미인증·없는 키를 모두 invalid로 접는다(apiKeyAuth.test).
        mockAuth.mockResolvedValue({ status: 'invalid' });
        const response = await call('search_ticker', { query: 'apple' });
        expect(response.status).toBe(401);
        await expect(response.json()).resolves.toMatchObject({
            error: { code: 'invalid_api_key' },
        });
    });
});

describe('POST /api/v1/tools/{name} — 도구 선택', () => {
    it.each(['web_search', 'no_such_tool'])(
        '%s는 404 unknown_tool이고 한도도 소비하지 않는다',
        async name => {
            const response = await call(name, {});
            expect(response.status).toBe(404);
            await expect(response.json()).resolves.toMatchObject({
                error: { code: 'unknown_tool' },
            });
            expect(mockConsume).not.toHaveBeenCalled();
            expect(mockExecute).not.toHaveBeenCalled();
        }
    );
});

describe('POST /api/v1/tools/{name} — run_fresh_analysis', () => {
    it('model은 스키마가 받아들이고 실행에 그대로 전달된다', async () => {
        const response = await call('run_fresh_analysis', {
            symbol: 'AAPL',
            kind: 'technical',
            model: 'claude-opus-5-5',
        });
        expect(response.status).toBe(200);
        expect(mockExecute.mock.calls[0][0].name).toBe('run_fresh_analysis');
        expect(mockExecute.mock.calls[0][1]).toEqual({
            symbol: 'AAPL',
            kind: 'technical',
            model: 'claude-opus-5-5',
        });
    });

    it('로스터에 없는 model은 400 invalid_args이고 한도를 소비하지 않는다', async () => {
        const response = await call('run_fresh_analysis', {
            symbol: 'AAPL',
            kind: 'technical',
            model: 'no-such-model',
        });
        expect(response.status).toBe(400);
        expect(mockConsume).not.toHaveBeenCalled();
        expect(mockExecute).not.toHaveBeenCalled();
    });

    it('userId 같은 필드는 여전히 거절한다', async () => {
        const response = await call('run_fresh_analysis', {
            symbol: 'AAPL',
            kind: 'technical',
            userId: 'someone-else',
        });
        expect(response.status).toBe(400);
        expect(mockExecute).not.toHaveBeenCalled();
    });

    it('캐시 적중 결과의 meta.source·model을 응답 meta에 싣는다', async () => {
        mockExecute.mockResolvedValue({
            ok: true,
            data: { found: true },
            truncated: false,
            meta: { source: 'cache', model: 'claude-opus-5-5' },
        });
        const response = await call('run_fresh_analysis', {
            symbol: 'AAPL',
            kind: 'technical',
            model: 'claude-opus-5-5',
        });
        await expect(response.json()).resolves.toEqual({
            data: { found: true },
            meta: {
                tool: 'run_fresh_analysis',
                source: 'cache',
                model: 'claude-opus-5-5',
            },
        });
        expect(mockConsume).toHaveBeenCalledTimes(1);
        expect(mockConsume).toHaveBeenCalledWith('user-1', 'data');
    });

    it('ai 버킷 429는 X-RateLimit-AI-*와 Retry-After를 싣고 data 버킷 X-RateLimit-*를 덮지 않는다', async () => {
        mockExecute.mockResolvedValue({
            ok: false,
            status: 429,
            code: 'rate_limited',
            message: 'Rate limit exceeded (ai bucket, minute window).',
            headers: {
                'X-RateLimit-AI-Limit': '10',
                'X-RateLimit-AI-Remaining': '0',
                'X-RateLimit-AI-Reset': '1792000040',
                'Retry-After': '17',
            },
        });
        const response = await call('run_fresh_analysis', {
            symbol: 'AAPL',
            kind: 'technical',
            model: 'claude-opus-5-5',
        });
        expect(response.status).toBe(429);
        // ai 버킷 상태
        expect(response.headers.get('X-RateLimit-AI-Limit')).toBe('10');
        expect(response.headers.get('X-RateLimit-AI-Remaining')).toBe('0');
        expect(response.headers.get('X-RateLimit-AI-Reset')).toBe('1792000040');
        expect(response.headers.get('Retry-After')).toBe('17');
        // data 버킷 상태는 그대로(이 요청이 소비한 data 한도)
        expect(response.headers.get('X-RateLimit-Limit')).toBe('60');
        expect(response.headers.get('X-RateLimit-Remaining')).toBe('59');
        expect(response.headers.get('X-RateLimit-Reset')).toBe('1792000020');
    });

    it('오류 details(provider_error의 provider·status)를 본문에 싣는다', async () => {
        mockExecute.mockResolvedValue({
            ok: false,
            status: 502,
            code: 'provider_error',
            message: 'The anthropic API rejected the request with HTTP 401.',
            details: { provider: 'anthropic', status: 401 },
        });
        const response = await call('run_fresh_analysis', {
            symbol: 'AAPL',
            kind: 'technical',
            model: 'claude-opus-5-5',
        });
        expect(response.status).toBe(502);
        await expect(response.json()).resolves.toMatchObject({
            error: {
                code: 'provider_error',
                details: { provider: 'anthropic', status: 401 },
            },
        });
    });
});

describe('POST /api/v1/tools/{name} — get_chart_data', () => {
    const base = { symbol: 'AAPL', timeframe: '1Day' };

    it.each([
        ['필수 인자만', base],
        ['지표 일부', { ...base, indicators: ['rsi', 'macd', 'ma'] }],
        ['all', { ...base, indicators: ['all'] }],
        ['빈 배열', { ...base, indicators: [] }],
        ['bars 하한', { ...base, bars: 1 }],
        ['bars 상한', { ...base, bars: 500 }],
    ])('%s는 통과하고 data 버킷을 소비한 뒤 실행한다', async (_label, body) => {
        const response = await call('get_chart_data', body);
        expect(response.status).toBe(200);
        expect(mockConsume).toHaveBeenCalledWith('user-1', 'data');
        expect(mockConsume).not.toHaveBeenCalledWith('user-1', 'ai');
        expect(mockExecute).toHaveBeenCalledTimes(1);
        const [spec, args] = mockExecute.mock.calls.find(
            ([s]) => s.name === 'get_chart_data'
        )!;
        expect(spec.name).toBe('get_chart_data');
        expect(args).toEqual(body);
        const json = (await response.json()) as { meta: { tool: string } };
        expect(json.meta.tool).toBe('get_chart_data');
    });

    it('모르는 지표 이름은 400 invalid_args이고 허용 이름을 알려 주며 한도를 소비하지 않는다', async () => {
        const response = await call('get_chart_data', {
            ...base,
            indicators: ['rsi', 'bogus'],
        });
        expect(response.status).toBe(400);
        const json = (await response.json()) as {
            error: {
                code: string;
                details: { issues: Array<{ path: string; message: string }> };
            };
        };
        expect(json.error.code).toBe('invalid_args');
        const [issue] = json.error.details.issues;
        expect(issue?.path).toBe('indicators[1]');
        expect(issue?.message).toMatch(/^expected one of all\|rsi\|macd/);
        expect(issue?.message).toContain('regression');
        expect(mockConsume).not.toHaveBeenCalled();
        expect(mockExecute).not.toHaveBeenCalled();
    });

    it.each([
        ['bars 0', { ...base, bars: 0 }, 'minimum 1'],
        ['bars 501', { ...base, bars: 501 }, 'maximum 500'],
        ['bars 소수', { ...base, bars: 10.5 }, 'expected integer'],
        ['bars 문자열', { ...base, bars: '10' }, 'expected integer'],
        ['모르는 timeframe', { ...base, timeframe: '2Day' }, 'expected one of'],
        [
            'indicators가 배열이 아님',
            { ...base, indicators: 'rsi' },
            'expected array',
        ],
    ])('%s는 400 invalid_args', async (_label, body, message) => {
        const response = await call('get_chart_data', body);
        expect(response.status).toBe(400);
        const json = (await response.json()) as {
            error: { details: { issues: Array<{ message: string }> } };
        };
        expect(json.error.details.issues[0]?.message).toContain(message);
        expect(mockConsume).not.toHaveBeenCalled();
    });

    it('symbol·timeframe은 필수다', async () => {
        const response = await call('get_chart_data', {});
        expect(response.status).toBe(400);
        const json = (await response.json()) as {
            error: { details: { issues: Array<{ path: string }> } };
        };
        expect(json.error.details.issues.map(i => i.path)).toEqual([
            'symbol',
            'timeframe',
        ]);
    });

    it('timeframe_not_allowed는 403과 details로 나간다', async () => {
        mockExecute.mockResolvedValue({
            ok: false,
            status: 403,
            code: 'timeframe_not_allowed',
            message: 'This timeframe is not available for the account tier.',
            details: { tier: 'free', allowedTimeframes: ['1Day'] },
        });
        const response = await call('get_chart_data', {
            ...base,
            timeframe: '5Min',
        });
        expect(response.status).toBe(403);
        await expect(response.json()).resolves.toMatchObject({
            error: {
                code: 'timeframe_not_allowed',
                details: { allowedTimeframes: ['1Day'] },
            },
        });
    });
});

describe('POST /api/v1/tools/{name} — 스트리밍 응답(생성 시작 뒤)', () => {
    const body = {
        symbol: 'AAPL',
        kind: 'technical',
        model: 'claude-opus-5-5',
    };

    it('200 + json + no-transform으로 시작하고 최종 본문이 일반 봉투와 같은 모양이다', async () => {
        mockExecute.mockResolvedValue({
            streaming: true,
            completion: Promise.resolve({
                ok: true,
                data: { found: true },
                truncated: false,
                meta: { source: 'fresh', model: 'claude-opus-5-5' },
            }),
        });
        const response = await call('run_fresh_analysis', body);

        expect(response.status).toBe(200);
        expect(response.headers.get('Content-Type')).toContain(
            'application/json'
        );
        expect(response.headers.get('Cache-Control')).toBe(
            'no-store, no-transform'
        );
        expect(response.headers.get('X-Accel-Buffering')).toBe('no');
        // data 버킷 한도 헤더는 스트림 응답에도 실린다.
        expect(response.headers.get('X-RateLimit-Limit')).toBe('60');
        const text = await response.text();
        expect(text.startsWith('\n')).toBe(true);
        expect(JSON.parse(text)).toEqual({
            data: { found: true },
            meta: {
                tool: 'run_fresh_analysis',
                source: 'fresh',
                model: 'claude-opus-5-5',
            },
        });
    });

    it('스트림 응답에는 소비한 ai 버킷 상태(X-RateLimit-AI-*)가 data 버킷 헤더와 함께 실린다', async () => {
        mockExecute.mockResolvedValue({
            streaming: true,
            headers: {
                'X-RateLimit-AI-Limit': '10',
                'X-RateLimit-AI-Remaining': '7',
                'X-RateLimit-AI-Reset': '1792000020',
            },
            completion: Promise.resolve({
                ok: true,
                data: {},
                truncated: false,
            }),
        });
        const response = await call('run_fresh_analysis', body);
        expect(response.headers.get('X-RateLimit-AI-Limit')).toBe('10');
        expect(response.headers.get('X-RateLimit-AI-Remaining')).toBe('7');
        expect(response.headers.get('X-RateLimit-AI-Reset')).toBe('1792000020');
        // data 버킷 헤더는 이름이 겹치지 않고 그대로 있다.
        expect(response.headers.get('X-RateLimit-Limit')).toBe('60');
        await response.text();
    });

    it('시작 뒤의 실패는 상태 200 그대로 본문에 { error }로 온다', async () => {
        mockExecute.mockResolvedValue({
            streaming: true,
            completion: Promise.resolve({
                ok: false,
                status: 502,
                code: 'provider_error',
                message:
                    'The anthropic API rejected the request with HTTP 401.',
                details: { provider: 'anthropic', status: 401 },
            }),
        });
        const response = await call('run_fresh_analysis', body);

        expect(response.status).toBe(200);
        expect(JSON.parse(await response.text())).toEqual({
            error: {
                code: 'provider_error',
                message:
                    'The anthropic API rejected the request with HTTP 401.',
                details: { provider: 'anthropic', status: 401 },
            },
        });
    });

    it('completion이 예기치 않게 reject되면 내부 상세 없는 internal_error 봉투', async () => {
        mockExecute.mockResolvedValue({
            streaming: true,
            completion: Promise.reject(new Error('secret connection string')),
        });
        const response = await call('run_fresh_analysis', body);
        const text = await response.text();
        expect(JSON.parse(text)).toMatchObject({
            error: { code: 'internal_error' },
        });
        expect(text).not.toContain('secret');
    });

    it('스트림이 아닌 결과(사전 거절)는 일반 상태 코드와 본문이다', async () => {
        mockExecute.mockResolvedValue({
            ok: false,
            status: 400,
            code: 'byok_key_required',
            message: 'No key.',
            details: { provider: 'anthropic' },
        });
        const response = await call('run_fresh_analysis', body);
        expect(response.status).toBe(400);
        expect(response.headers.get('Content-Type')).toContain(
            'application/json'
        );
        await expect(response.json()).resolves.toMatchObject({
            error: { code: 'byok_key_required' },
        });
    });
});

describe('POST /api/v1/tools/{name} — 요청 검증', () => {
    it('깨진 JSON은 400 invalid_body이고 한도를 소비하지 않는다', async () => {
        const response = await call('get_quote', '{"symbols":');
        expect(response.status).toBe(400);
        expect(mockConsume).not.toHaveBeenCalled();
    });

    it('스키마 위반은 400 invalid_args + issues, 한도 미소비', async () => {
        const response = await call('get_quote', {});
        expect(response.status).toBe(400);
        await expect(response.json()).resolves.toMatchObject({
            error: {
                code: 'invalid_args',
                details: { issues: [{ path: 'symbols', message: 'required' }] },
            },
        });
        expect(mockConsume).not.toHaveBeenCalled();
        expect(mockExecute).not.toHaveBeenCalled();
    });

    it('스키마에 없는 필드(userId 등)는 거절한다', async () => {
        const response = await call('get_my_portfolio', {
            userId: 'someone-else',
        });
        expect(response.status).toBe(400);
        await expect(response.json()).resolves.toMatchObject({
            error: {
                code: 'invalid_args',
                details: {
                    issues: [{ path: 'userId', message: 'unknown field' }],
                },
            },
        });
        expect(mockExecute).not.toHaveBeenCalled();
    });

    it('본문이 너무 크면 413', async () => {
        const response = await call('search_ticker', {
            query: 'x'.repeat(10_000),
        });
        expect(response.status).toBe(413);
    });
});

describe('POST /api/v1/tools/{name} — 한도', () => {
    it('data 버킷을 키 id로 소비한다', async () => {
        await call('get_quote');
        // 회원(userId) 단위로 센다 — 키 id가 아니다.
        expect(mockConsume).toHaveBeenCalledWith('user-1', 'data');
    });

    it('한도 초과는 429이고 도구를 실행하지 않는다', async () => {
        mockConsume.mockResolvedValue({
            ...allowedVerdict,
            allowed: false,
            remaining: 0,
        });
        const response = await call('get_quote');
        expect(response.status).toBe(429);
        expect(response.headers.get('Retry-After')).toBe('20');
        expect(mockExecute).not.toHaveBeenCalled();
    });

    it('한도 저장소 장애는 503 rate_limiter_unavailable이고 실행하지 않는다', async () => {
        mockConsume.mockRejectedValue(new RateLimiterUnavailableError());
        const response = await call('get_quote');
        expect(response.status).toBe(503);
        await expect(response.json()).resolves.toMatchObject({
            error: { code: 'rate_limiter_unavailable' },
        });
        expect(mockExecute).not.toHaveBeenCalled();
    });
});

describe('POST /api/v1/tools/{name} — 실행과 응답', () => {
    it('검증된 인자와 principal로 실행하고 { data, meta } + 한도 헤더로 답한다', async () => {
        mockExecute.mockResolvedValue({
            ok: true,
            data: { quotes: [{ symbol: 'AAPL' }] },
        });
        const response = await call('get_quote', { symbols: ['AAPL'] });
        expect(response.status).toBe(200);
        expect(response.headers.get('X-RateLimit-Limit')).toBe('60');
        expect(response.headers.get('X-RateLimit-Remaining')).toBe('59');
        expect(response.headers.get('X-RateLimit-Reset')).toBe('1792000020');
        expect(response.headers.get('Cache-Control')).toBe('no-store');
        await expect(response.json()).resolves.toEqual({
            data: { quotes: [{ symbol: 'AAPL' }] },
            meta: { tool: 'get_quote' },
        });
        const [spec, args, who, locale] = mockExecute.mock.calls[0];
        expect(spec.name).toBe('get_quote');
        expect(args).toEqual({ symbols: ['AAPL'] });
        expect(who).toBe(principal);
        expect(locale).toBe('en');
    });

    it('결과가 잘렸으면 meta.truncated: true를 싣는다', async () => {
        mockExecute.mockResolvedValue({
            ok: true,
            data: { truncated: true, preview: '{"items":[' },
            truncated: true,
        });
        const response = await call('get_quote');
        await expect(response.json()).resolves.toEqual({
            data: { truncated: true, preview: '{"items":[' },
            meta: { tool: 'get_quote', truncated: true },
        });
    });

    it('잘리지 않았으면 meta에 truncated 키가 없다', async () => {
        mockExecute.mockResolvedValue({
            ok: true,
            data: { quotes: [] },
            truncated: false,
        });
        const body = (await (await call('get_quote')).json()) as {
            meta: Record<string, unknown>;
        };
        expect(body.meta).toEqual({ tool: 'get_quote' });
    });

    it('실행기 오류는 매핑된 상태와 한도 헤더로 답한다', async () => {
        mockExecute.mockResolvedValue({
            ok: false,
            status: 400,
            code: 'invalid_symbol',
            message: 'A symbol argument is not a valid ticker shape.',
        });
        const response = await call('get_quote', { symbols: ['??'] });
        expect(response.status).toBe(400);
        expect(response.headers.get('X-RateLimit-Remaining')).toBe('59');
        await expect(response.json()).resolves.toMatchObject({
            error: { code: 'invalid_symbol' },
        });
    });

    it('인자 없는 도구는 빈 본문으로 호출할 수 있다', async () => {
        const response = await call('get_my_portfolio', '');
        expect(response.status).toBe(200);
    });

    it('예상 밖 throw는 내부 상세 없는 500 JSON', async () => {
        mockExecute.mockRejectedValue(new Error('secret connection string'));
        const response = await call('get_quote');
        expect(response.status).toBe(500);
        expect(await response.text()).not.toContain('secret');
    });
});

describe('지정 회원 전용 상태의 REST', () => {
    const ownerId = '00000000-0000-4000-8000-000000000007';

    beforeEach(() => {
        vi.stubEnv('PUBLIC_API_ENABLED', '');
        vi.stubEnv('PUBLIC_API_OWNER_USER_IDS', ownerId);
        mockAuth.mockResolvedValue({
            status: 'ok',
            principal: { ...principal, userId: ownerId },
        });
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('MCP에만 여는 도구는 이 상태에서도 부를 수 없다', async () => {
        const response = await call('get_market_report', { market: 'us' });
        expect(response.status).toBe(404);
        await expect(response.json()).resolves.toMatchObject({
            error: { code: 'unknown_tool' },
        });
        expect(mockExecute).not.toHaveBeenCalled();
        // 같은 회원이 공개 도구는 부를 수 있다(상태 설정이 잘못돼 거절된 것이 아니다).
        expect((await call('get_quote')).status).toBe(200);
    });

    it('도구 목록에도 나오지 않는다', async () => {
        const response = await listTools(
            new Request('https://siglens.io/api/v1/tools', {
                headers: { authorization: 'Bearer slk_x' },
            })
        );
        expect(response.status).toBe(200);
        const listed = JSON.stringify(await response.json());
        expect(listed).toContain('get_quote');
        expect(listed).not.toContain('get_market_report');
    });
});
