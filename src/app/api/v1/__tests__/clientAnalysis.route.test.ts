/**
 * 클라이언트 모델이 쓰는 분석(`prepare_analysis` → `submit_analysis`)을 SDK의 실제 MCP 클라이언트와 실제 core로 왕복한다.
 * 인증, 한도, 종목 조회, 봉, Redis만 목이다.
 */
const mocks = vi.hoisted(() => ({
    auth: vi.fn(),
    consume: vi.fn(),
    assetInfo: vi.fn(),
    getBars: vi.fn(),
    getQuote: vi.fn(),
    marketProfile: vi.fn(),
    redis: vi.fn(),
    news: vi.fn(),
    complete: vi.fn(),
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => {
    const core = await importOriginal<typeof import('@y0ngha/siglens-core')>();
    // 기본은 실제 마무리다. 보관 규칙만 보는 테스트가 결과를 정할 때만 바꾼다.
    mocks.complete.mockImplementation(core.completeAnalysisHandoff);
    return { ...core, completeAnalysisHandoff: mocks.complete };
});
vi.mock('@/entities/siglens-api-key/server/apiKeyAuth', () => ({
    authenticateApiKey: mocks.auth,
}));
vi.mock(
    '@/entities/siglens-api-key/server/rateLimit',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/siglens-api-key/server/rateLimit')
        >()),
        consumeRateLimit: mocks.consume,
    })
);
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: mocks.redis,
}));
vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: mocks.marketProfile,
}));
vi.mock('@/entities/ticker/server/koreanNameStore', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/entities/ticker/server/koreanNameStore')
    >()),
    correctKrSymbolSuffix: async (symbol: string) =>
        symbol === '253450.KS' ? '253450.KQ' : symbol,
}));
vi.mock('@/entities/ticker/server/resolveAssetInfo', () => ({
    resolveAssetInfoOrNull: mocks.assetInfo,
}));
vi.mock('@/entities/ticker/server/resolveKrxTickTable', () => ({
    resolveKrxTickTable: async () => undefined,
}));
vi.mock(
    '@/features/agent-tools/server/freshAnalysis/freshAnalysisInputs',
    () => ({
        loadTechnicalAnalysisInputs: async () => ({
            session: undefined,
            promptInputs: {
                priorAnalyses: [],
                marketEvents: [],
                freshMarketEvents: [],
                earningsDates: undefined,
                instrument: undefined,
            },
            positionBucket: undefined,
            marketContext: undefined,
        }),
        loadOverallHistoryInputs: vi.fn(),
    })
);
vi.mock('@/entities/news-article/server/fetchLatestNews', () => ({
    fetchLatestNews: async () => ({
        articles: [
            {
                id: 'fresh',
                symbol: 'AAPL',
                source: 'Yonhap',
                url: 'https://example.com/fresh',
                publishedAt: '2026-12-23T01:00:00Z',
                titleEn: '방금 나온 기사',
                bodyEn: null,
            },
        ],
        sources: [{ name: 'Naver', status: 'ok', count: 1 }],
    }),
}));
vi.mock('@/entities/news-article/server/newsAnalysisRunner', () => ({
    loadNewsPromptOptions: mocks.news,
}));
vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: () => ({
        getBars: mocks.getBars,
        getQuote: mocks.getQuote,
    }),
}));

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { TOOL_TIMEOUT_MS, type Bar, type Tier } from '@y0ngha/siglens-core';
import { POST } from '@/app/api/v1/mcp/route';
import { ANALYSIS_RESULT_NOTES } from '@/features/agent-tools/spec/resultNotes';
import {
    PUBLIC_API_CLIENT_ANALYSIS,
    PUBLIC_API_MCP,
} from '@/shared/config/publicApi';
import { isServerLlmAllowed } from '@/shared/lib/serverLlmPolicy';
import { defined } from '@/shared/test-utils/defined';

const ENDPOINT = 'https://siglens.io/api/v1/mcp';
const DAY_SECONDS = 86_400;
const BAR_COUNT = 400;
/** `user-7`의 기록 키. */
const OWN_KEY = /^siglens-api:client-analysis:user-7:/;
/** `user-7`이 만든 분석을 그 회원의 종합 분석이 재료로 읽는 키. */
const OWN_TECHNICAL_KEY =
    'siglens-api:client-result:user-7:technical:AAPL:1Day:ko';

/** 추세를 잴 수 있을 만큼 길고, 완만하게 오르는 일봉. */
const bars = (): Bar[] => {
    const lastDay = Math.floor(Date.now() / 1000 / DAY_SECONDS) - 1;
    return Array.from({ length: BAR_COUNT }, (_, i) => {
        const close = 100 + i * 0.3 + Math.sin(i / 9) * 8;
        return {
            time: (lastDay - (BAR_COUNT - 1 - i)) * DAY_SECONDS,
            open: close - 1,
            high: close + 2,
            low: close - 2,
            close,
            volume: 1_000_000,
        };
    });
};

/** Upstash처럼 값을 JSON으로 저장하고 읽는 메모리 저장소. */
function fakeRedis() {
    const store = new Map<string, string>();
    return {
        store,
        set: vi.fn(
            async (key: string, value: unknown, _options: { ex: number }) => {
                store.set(key, JSON.stringify(value));
                return 'OK';
            }
        ),
        get: vi.fn(async (key: string): Promise<unknown> => {
            const raw = store.get(key);
            return raw === undefined ? null : JSON.parse(raw);
        }),
    };
}

function signInAs(userId: string, tier: Tier = 'member'): void {
    mocks.auth.mockResolvedValue({
        status: 'ok',
        principal: {
            keyId: 'k1',
            keyName: 'n',
            keyPrefix: 'slk_abcdef',
            userId,
            tier,
        },
    });
}

async function connect(): Promise<Client> {
    const client = new Client({ name: 'test', version: '0.0.0' });
    await client.connect(
        new StreamableHTTPClientTransport(new URL(ENDPOINT), {
            fetch: async (url, init) =>
                init?.method === 'POST'
                    ? POST(new Request(url, init))
                    : new Response(null, { status: 405 }),
            requestInit: { headers: { Authorization: 'Bearer slk_x' } },
        })
    );
    return client;
}

interface ToolReply {
    readonly isError: boolean;
    readonly texts: readonly string[];
}

async function call(
    name: string,
    args: Record<string, unknown>
): Promise<ToolReply> {
    const result = await (await connect()).callTool({ name, arguments: args });
    return {
        isError: result.isError === true,
        texts: (result.content as { text: string }[]).map(({ text }) => text),
    };
}

/** JSON 봉투로 온 답을 읽는다. */
const bodyOf = ({ texts }: ToolReply): Record<string, unknown> =>
    JSON.parse(texts[0] ?? 'null') as Record<string, unknown>;

async function prepareId(args: Record<string, unknown> = {}): Promise<string> {
    const { texts } = await call('prepare_analysis', {
        symbol: 'aapl',
        ...args,
    });
    const id = texts[0]?.match(/^analysis_id: (\S+)/)?.[1];
    if (id === undefined) throw new Error(`no analysis id in: ${texts[0]}`);
    return id;
}

/** 응답 스키마의 최상위 필드를 모두 채운 답변. */
const answer = {
    summary: '완만한 상승 추세입니다.',
    trend: 'bearish',
    riskLevel: 'high',
    keyLevels: {
        support: [{ price: 200, reason: '최근 저점' }],
        resistance: [{ price: 230, reason: '최근 고점' }],
    },
    priceTargets: {
        bullish: { targets: [], condition: '' },
        bearish: { targets: [], condition: '' },
    },
    patternSummaries: [],
    strategyResults: [],
    candlePatterns: [],
    trendlines: [],
};

/** 스키마가 요구하는데 `answer`에 없는 필드를 빈 값으로 채운다. */
async function completeAnswer(): Promise<Record<string, unknown>> {
    const { texts } = await call('prepare_analysis', { symbol: 'AAPL' });
    const schema = JSON.parse(
        texts.at(-1)?.replace(/^# RESPONSE SCHEMA\n\n/, '') ?? '{}'
    ) as { properties: Record<string, { type: string | string[] }> };
    const emptyOf = (type: string | string[]): unknown => {
        if (type.includes('null')) return null;
        if (type === 'array') return [];
        return type === 'object' ? {} : '';
    };
    return {
        ...Object.fromEntries(
            Object.entries(schema.properties).map(([key, { type }]) => [
                key,
                emptyOf(type),
            ])
        ),
        ...answer,
    };
}

describe('클라이언트 모델이 쓰는 분석', () => {
    let redis: ReturnType<typeof fakeRedis>;

    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        vi.spyOn(console, 'info').mockImplementation(() => undefined);
        redis = fakeRedis();
        mocks.redis.mockReset().mockReturnValue(redis);
        mocks.assetInfo.mockReset().mockResolvedValue({ name: 'Apple Inc.' });
        mocks.getBars.mockReset().mockImplementation(async () => bars());
        mocks.getQuote.mockReset().mockResolvedValue(null);
        mocks.marketProfile.mockReset().mockResolvedValue('us-equity');
        mocks.news.mockReset().mockResolvedValue({
            symbol: 'AAPL',
            companyName: 'Apple Inc.',
            locale: 'ko',
            news: [
                {
                    id: 'n1',
                    source: 'Reuters',
                    url: 'https://example.com/n1',
                    publishedAt: '2026-12-22T10:00:00Z',
                    titleEn: 'Launch',
                    bodyEn: null,
                    card: {
                        titleKo: '신제품 공개',
                        bodyKo: null,
                        summaryKo: '신제품을 공개했다.',
                        sentiment: 'bullish',
                        category: 'product',
                        priceImpact: 'medium',
                    },
                },
            ],
            upcomingCalendar: [],
        });
        mocks.consume.mockReset().mockResolvedValue({
            allowed: true,
            window: 'minute',
            limit: 60,
            remaining: 59,
            resetAtEpochSeconds: 1_792_000_020,
            retryAfterSeconds: 20,
        });
        signInAs('user-7');
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('prepare_analysis', () => {
        it('지시문, 요청, 응답 스키마를 이스케이프하지 않은 글로 준다', async () => {
            const { isError, texts } = await call('prepare_analysis', {
                symbol: 'aapl',
            });
            expect(isError).toBe(false);
            expect(texts).toHaveLength(4);
            const [head, instructions, request, schema] = texts;
            expect(head).toContain('AAPL on 1Day bars');
            expect(head).toContain('submit_analysis');
            expect(instructions).toMatch(/^# INSTRUCTIONS\n\n\S/);
            expect(request).toMatch(/^# REQUEST\n\n/);
            expect(request).toContain('Apple Inc.');
            expect(schema).toContain('"keyLevels"');
        });

        it('마무리에 쓰는 상태는 서버에만 두고 정한 시간 뒤에 지운다', async () => {
            const { texts } = await call('prepare_analysis', {
                symbol: 'AAPL',
            });
            expect(redis.set).toHaveBeenCalledExactlyOnceWith(
                expect.stringMatching(OWN_KEY),
                expect.objectContaining({
                    symbol: 'AAPL',
                    kind: 'technical',
                    timeframe: '1Day',
                    locale: 'ko',
                }),
                { ex: PUBLIC_API_CLIENT_ANALYSIS.stateTtlSeconds }
            );
            expect(texts.join('')).not.toContain('stateVersion');
        });

        it('결과가 일반 상한보다 길 수 있음을 도구 목록으로 알린다', async () => {
            const { tools } = await (await connect()).listTools();
            const tool = tools.find(({ name }) => name === 'prepare_analysis');
            expect(tool?._meta).toEqual({
                'anthropic/maxResultSizeChars':
                    PUBLIC_API_CLIENT_ANALYSIS.maxPromptChars,
            });
            expect(PUBLIC_API_CLIENT_ANALYSIS.maxPromptChars).toBeGreaterThan(
                PUBLIC_API_MCP.maxResultChars
            );
        });

        it.each([
            [
                '없는 시간대',
                { symbol: 'AAPL', timeframe: '3Day' },
                'invalid_args',
            ],
            ['없는 종류', { symbol: 'AAPL', kind: 'chat' }, 'invalid_args'],
            ['모르는 인자', { symbol: 'AAPL', userId: 'x' }, 'invalid_args'],
            ['종목 없음', {}, 'invalid_args'],
            ['종목 모양이 아닌 값', { symbol: '../etc' }, 'invalid_symbol'],
        ])('%s은 한도를 쓰지 않고 거절한다', async (_name, args, code) => {
            const reply = await call('prepare_analysis', args);
            expect(reply.isError).toBe(true);
            expect(bodyOf(reply)).toMatchObject({ error: { code } });
            expect(mocks.consume).not.toHaveBeenCalled();
        });

        it('등급이 못 쓰는 시간대는 쓸 수 있는 시간대와 함께 거절한다', async () => {
            signInAs('user-7', 'free');
            const reply = await call('prepare_analysis', {
                symbol: 'AAPL',
                timeframe: '1Week',
            });
            expect(bodyOf(reply)).toMatchObject({
                error: {
                    code: 'timeframe_not_allowed',
                    details: { tier: 'free', allowedTimeframes: ['1Day'] },
                },
            });
        });

        it('한국 종목의 틀린 시장 접미사를 바로잡는다', async () => {
            const { texts } = await call('prepare_analysis', {
                symbol: '253450.KS',
            });
            expect(texts[0]).toContain('of 253450.KQ on 1Day bars');
        });

        it('사이트의 LLM 키를 쓸 수 없는 흐름에서 돈다', async () => {
            const allowed: boolean[] = [];
            mocks.assetInfo.mockImplementation(async () => {
                allowed.push(isServerLlmAllowed());
                return null;
            });
            await prepareId();
            expect(allowed).toEqual([false]);
        });

        it('위반이 많아도 정해진 개수까지만 알린다', async () => {
            const unknown = Object.fromEntries(
                Array.from({ length: 500 }, (_, i) => [`extra${i}`, i])
            );
            const reply = await call('prepare_analysis', {
                symbol: 'AAPL',
                ...unknown,
            });
            const { error } = bodyOf(reply) as {
                error: { details: { issues: unknown[] } };
            };
            expect(error.details.issues).toHaveLength(20);
        });

        it('제때 끝나지 않으면 알리고, 뒤늦은 실패도 기록한다', async () => {
            const client = await connect();
            vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
            try {
                const late = Promise.withResolvers<Bar[]>();
                mocks.getBars.mockReturnValue(late.promise);
                const pending = client.callTool({
                    name: 'prepare_analysis',
                    arguments: { symbol: 'AAPL' },
                });
                await vi.waitFor(() =>
                    expect(mocks.getBars).toHaveBeenCalled()
                );
                await vi.advanceTimersByTimeAsync(TOOL_TIMEOUT_MS.free);
                const { content } = await pending;
                expect(JSON.stringify(content)).toContain('tool_timeout');
                expect(redis.set).not.toHaveBeenCalled();

                late.reject(new Error('bars are down'));
                await vi.waitFor(() =>
                    expect(console.error).toHaveBeenCalledWith(
                        '[api/v1/mcp] prepare_analysis',
                        'failed after the timeout:',
                        expect.anything()
                    )
                );
            } finally {
                vi.useRealTimers();
            }
        });

        it('봉이 없으면 프롬프트를 내주지 않는다', async () => {
            mocks.getBars.mockResolvedValue([]);
            const reply = await call('prepare_analysis', { symbol: 'ZZZZ' });
            expect(bodyOf(reply)).toMatchObject({
                error: { code: 'bars_not_found' },
            });
            expect(redis.set).not.toHaveBeenCalled();
        });

        it('상태를 저장하지 못하면 답할 수 없는 프롬프트를 내주지 않는다', async () => {
            mocks.redis.mockReturnValue(null);
            const reply = await call('prepare_analysis', { symbol: 'AAPL' });
            expect(bodyOf(reply)).toMatchObject({
                error: { code: 'internal_error' },
            });
        });
    });

    describe('submit_analysis', () => {
        it('답변을 사이트와 같은 후처리로 마무리해 돌려준다', async () => {
            const reply = await call('submit_analysis', {
                analysis_id: await prepareId(),
                answer: await completeAnswer(),
            });
            expect(reply.isError).toBe(false);
            // 준비 두 번의 기록과 종합 분석의 재료뿐이다. 모두 이 회원의 키다.
            expect([...redis.store.keys()]).toEqual([
                expect.stringMatching(OWN_KEY),
                expect.stringMatching(OWN_KEY),
                OWN_TECHNICAL_KEY,
            ]);
            const { data, meta } = bodyOf(reply) as {
                data: { analysis: Record<string, unknown> };
                meta: unknown;
            };
            expect(meta).toEqual({ tool: 'submit_analysis', source: 'client' });
            expect(data.analysis.summary).toBe(answer.summary);
            // 모델이 적은 추세와 위험도는 코드가 계산한 값으로 바뀐다.
            expect(data.analysis.trend).toBe('bullish');
            expect(data.analysis.riskLevel).not.toBe(answer.riskLevel);
        });

        it('기술적 분석 결과에 현재가와의 비교와 이미 깨진 가격대의 안내를 싣는다', async () => {
            // 준비할 때의 공급자 심볼로 현재가를 읽고, 현재가는 답변의 지지선 아래다.
            mocks.assetInfo.mockResolvedValue({
                name: 'Apple Inc.',
                fmpSymbol: 'AAPL-X',
            });
            mocks.getQuote.mockResolvedValue({
                price: 150,
                changesPercentage: -1,
            });
            const reply = await call('submit_analysis', {
                analysis_id: await prepareId(),
                answer: await completeAnswer(),
            });
            const { data } = bodyOf(reply) as {
                data: Record<string, unknown>;
            };
            expect(mocks.getQuote).toHaveBeenLastCalledWith('AAPL-X');
            expect(data.sinceAnalysis).toMatchObject({ priceNow: 150 });
            expect(
                (data.sinceAnalysis as { levelsBroken: unknown[] }).levelsBroken
            ).not.toEqual([]);
            expect(data.notes).toEqual([ANALYSIS_RESULT_NOTES.levelsBroken]);
            expect(data).not.toHaveProperty('sinceEarlier');
        });

        it('사이트의 LLM 키를 쓸 수 없는 흐름에서 종목을 조회한다', async () => {
            const analysis_id = await prepareId();
            const complete = await completeAnswer();
            const allowed: boolean[] = [];
            mocks.marketProfile.mockImplementation(async () => {
                allowed.push(isServerLlmAllowed());
                return 'us-equity';
            });
            mocks.getQuote.mockImplementation(async () => {
                allowed.push(isServerLlmAllowed());
                return null;
            });
            const reply = await call('submit_analysis', {
                analysis_id,
                answer: complete,
            });
            expect(reply.isError).toBe(false);
            expect(allowed.length).toBeGreaterThan(1);
            expect(allowed).not.toContain(true);
        });

        it('쓸 수 없는 답변은 이유를 알리고, 같은 id로 고친 답변을 받는다', async () => {
            const analysis_id = await prepareId();
            const complete = await completeAnswer();
            const { summary: _summary, ...withoutSummary } = complete;
            const refused = await call('submit_analysis', {
                analysis_id,
                answer: withoutSummary,
            });
            expect(bodyOf(refused)).toMatchObject({
                error: {
                    code: 'invalid_answer',
                    message: expect.stringContaining('summary'),
                },
            });
            const accepted = await call('submit_analysis', {
                analysis_id,
                answer: complete,
            });
            expect(accepted.isError).toBe(false);
        });

        it('다른 회원의 id로는 마무리할 수 없다', async () => {
            const analysis_id = await prepareId();
            const complete = await completeAnswer();
            signInAs('user-8');
            const reply = await call('submit_analysis', {
                analysis_id,
                answer: complete,
            });
            expect(bodyOf(reply)).toMatchObject({
                error: {
                    code: 'analysis_not_found',
                    message: expect.stringContaining('after 60 minutes'),
                },
            });
        });

        it('등급이 못 보는 항목은 답에서 빼고, 종합 분석의 재료에는 남긴다', async () => {
            signInAs('user-7', 'free');
            const reply = await call('submit_analysis', {
                analysis_id: await prepareId(),
                answer: await completeAnswer(),
            });
            const { data } = bodyOf(reply) as {
                data: { analysis: Record<string, unknown> };
            };
            expect(data.analysis.riskLevel ?? null).toBeNull();
            expect(
                JSON.parse(redis.store.get(OWN_TECHNICAL_KEY) ?? '{}')
            ).toMatchObject({ result: { riskLevel: expect.any(String) } });
        });

        it('재료로 보관하지 못해도 끝난 분석은 돌려준다', async () => {
            const analysis_id = await prepareId();
            const complete = await completeAnswer();
            redis.set.mockRejectedValue(new Error('down'));
            const reply = await call('submit_analysis', {
                analysis_id,
                answer: complete,
            });
            expect(reply.isError).toBe(false);
            expect(console.error).toHaveBeenCalledWith(
                '[api/v1/mcp] submit_analysis could not keep the result:',
                expect.anything()
            );
        });

        it('프롬프트를 내준 뒤 core가 바뀌었으면 처음부터 다시 하게 한다', async () => {
            const analysis_id = await prepareId();
            const [key, raw] = defined([...redis.store].at(0));
            redis.store.set(
                key,
                JSON.stringify({ ...JSON.parse(raw), state: '{}' })
            );
            const reply = await call('submit_analysis', {
                analysis_id,
                answer,
            });
            expect(bodyOf(reply)).toMatchObject({
                error: {
                    code: 'analysis_outdated',
                    message: expect.stringContaining('prepare_analysis'),
                },
            });
        });

        it.each([
            ['답변 없음', { analysis_id: 'x' }],
            ['문자열 답변', { analysis_id: 'x', answer: '{}' }],
            ['null 답변', { analysis_id: 'x', answer: null }],
            ['id 없음', { answer }],
            ['모르는 인자', { analysis_id: 'x', answer, userId: 'y' }],
        ])('%s은 한도를 쓰지 않고 거절한다', async (_name, args) => {
            const reply = await call('submit_analysis', args);
            expect(bodyOf(reply)).toMatchObject({
                error: { code: 'invalid_args' },
            });
            expect(mocks.consume).not.toHaveBeenCalled();
        });
    });

    it('기술적 분석이 아닌 종류도 준비부터 마무리까지 간다', async () => {
        const { texts } = await call('prepare_analysis', {
            symbol: 'AAPL',
            kind: 'news',
        });
        expect(texts[0]).toContain('SIGLENS news analysis of AAPL yourself');
        // 방금 가져온 기사와 저장된 기사가 함께 실리고, 어디서 왔는지 먼저 알린다.
        expect(texts[0]).toContain('Found at the sources just now: Naver 1.');
        expect(texts[2]).toMatch(/\[1\] 방금 나온 기사[^]*NOT LABELLED/);
        expect(texts[2]).toContain('신제품을 공개했다.');
        const reply = await call('submit_analysis', {
            analysis_id: texts[0]?.match(/^analysis_id: (\S+)/)?.[1],
            answer: {
                overallSentiment: 'bullish',
                currentDriverKo: '신제품 기대가 이어집니다.',
                keyEventsKo: ['신제품을 공개했습니다.'],
                upcomingEventsKo: [],
            },
        });
        expect(bodyOf(reply)).toMatchObject({
            data: {
                tab: 'news',
                analysis: { currentDriverKo: '신제품 기대가 이어집니다.' },
            },
            meta: { tool: 'submit_analysis', source: 'client' },
        });
        expect([...redis.store.keys()]).toContain(
            'siglens-api:client-result:user-7:news:AAPL:ko'
        );
    });

    describe('종합 분석의 재료로 보관하는 종류', () => {
        /** 준비 단계가 남겼을 기록을 직접 넣고, 마무리 결과를 정해 제출만 본다. */
        const submitDone = async (kind: string) => {
            mocks.complete.mockReturnValueOnce({
                status: 'done',
                kind,
                result: {
                    summary: `${kind} result`,
                    signals: [],
                    perExpiration: [],
                },
            });
            redis.store.set(
                'siglens-api:client-analysis:user-7:given',
                JSON.stringify({
                    symbol: 'AAPL',
                    kind,
                    timeframe: '1Day',
                    locale: 'ko',
                    state: 's',
                })
            );
            const { isError } = await call('submit_analysis', {
                analysis_id: 'given',
                answer: {},
            });
            expect(isError).toBe(false);
            return [...redis.store.keys()].filter(key =>
                key.startsWith('siglens-api:client-result:')
            );
        };

        it.each(['fundamental', 'options'])('%s는 보관한다', async kind => {
            await expect(submitDone(kind)).resolves.toEqual([
                `siglens-api:client-result:user-7:${kind}:AAPL:ko`,
            ]);
        });

        it.each(['financials', 'congress', 'investorFlows', 'overall'])(
            '%s는 다시 읽는 곳이 없어 보관하지 않는다',
            async kind => {
                await expect(submitDone(kind)).resolves.toEqual([]);
            }
        );
    });

    it.each([
        ['prepare_analysis', { symbol: 'AAPL' }],
        ['submit_analysis', { analysis_id: 'x', answer }],
    ])('%s은 회원의 data 한도를 쓰고, 넘으면 멈춘다', async (name, args) => {
        mocks.consume.mockResolvedValue({
            allowed: false,
            window: 'minute',
            limit: 60,
            remaining: 0,
            resetAtEpochSeconds: 1_792_000_020,
            retryAfterSeconds: 20,
        });
        const reply = await call(name, args);
        expect(bodyOf(reply)).toMatchObject({
            error: { code: 'rate_limited' },
        });
        expect(mocks.consume).toHaveBeenCalledWith('user-7', 'data');
        expect(redis.get).not.toHaveBeenCalled();
        expect(mocks.getBars).not.toHaveBeenCalled();
    });
});
