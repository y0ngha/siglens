// 생성 자리는 실물을 만료가 있는 가짜 Redis 위에서 돌린다.
vi.mock('@/shared/cache/redisClient', async () => {
    const { slotRedis } = await import('@/shared/test-utils/fakeSlotRedis');
    return { getRedisClient: () => slotRedis.client };
});
vi.mock('@y0ngha/siglens-core', async importOriginal => {
    const actual =
        await importOriginal<typeof import('@y0ngha/siglens-core')>();
    // 캐시 조회·생성·중복 제거는 모두 실물이다(생성 호출만 센다).
    return {
        ...actual,
        runMarketNewsDigest: vi.fn(actual.runMarketNewsDigest),
    };
});
vi.mock('../api/marketNewsRepository', () => ({
    getMarketNewsList: async () => [
        {
            id: 'm1',
            symbol: '__NEWS_CRYPTO__',
            source: 'CoinWire',
            url: 'https://x/btc',
            publishedAt: '2026-06-15T10:00:00.000Z',
            titleEn: 'BTC ETF inflows',
            titleKo: 'BTC ETF 유입',
            bodyEn: 'body text',
            bodyKo: null,
            summaryKo: '유입',
            sentiment: 'bullish',
            category: 'macro',
            priceImpact: 'high',
            tickers: ['BTCUSD'],
            analyzedAt: new Date('2026-06-15T10:05:00.000Z'),
        },
    ],
}));
vi.mock('@/shared/cache/hubSsrSeed', () => ({
    readHubSsrSeed: async () => null,
    writeHubSsrSeed: async () => undefined,
}));

import { runMarketNewsDigest } from '@y0ngha/siglens-core';
import { responsesStream } from '@/shared/test-utils/deepSeekStream';
import { slotRedis } from '@/shared/test-utils/fakeSlotRedis';
import { submitMarketNewsDigestAction } from '../actions/submitMarketNewsDigestAction';

const SLOT = 'market-news:digest-cooldown:crypto:ko';
const CORE_CACHE_URL = 'https://core-cache.test';
const ANSWER = JSON.stringify({
    currentDriverKo: '같은 글',
    keyEventsKo: [],
    upcomingEventsKo: [],
    overallSentiment: 'neutral',
});

/** core 캐시(Upstash REST)의 명령 하나에 답한다. 모든 읽기는 본문이 빈 다이제스트, 나머지는 성공이다. */
function answerCacheCommand([command]: readonly unknown[]): {
    readonly result: string | number;
} {
    if (command === 'get') {
        const empty = JSON.stringify({
            currentDriverKo: '',
            keyEventsKo: [],
            upcomingEventsKo: [],
            overallSentiment: 'neutral',
        });
        return { result: Buffer.from(empty).toString('base64') };
    }
    return command === 'eval' ? { result: 1 } : { result: 'OK' };
}

describe('생성 중에 온 두 번째 방문자(마지막 생성본 없음)', () => {
    /** 모델 호출. 캐시 요청은 세지 않는다. */
    const callModel = vi.fn<() => Promise<Response>>();
    let answer = Promise.withResolvers<Response>();

    beforeEach(() => {
        vi.clearAllMocks();
        slotRedis.reset();
        answer = Promise.withResolvers<Response>();
        callModel.mockImplementation(() => answer.promise);
        vi.stubEnv('UPSTASH_REDIS_REST_URL', undefined);
        // core의 클라이언트는 키마다 재사용되며 처음 만들 때의 `fetch`를 붙든다.
        vi.stubEnv('DEEPSEEK_API_KEY', crypto.randomUUID());
        vi.stubGlobal(
            'fetch',
            async (input: string | URL | Request, init?: RequestInit) => {
                const url = input instanceof Request ? input.url : `${input}`;
                if (!url.startsWith(CORE_CACHE_URL)) return callModel();
                const body: unknown[] = JSON.parse(String(init?.body));
                return Response.json(
                    Array.isArray(body[0])
                        ? body.map(command =>
                              answerCacheCommand(command as unknown[])
                          )
                        : answerCacheCommand(body)
                );
            }
        );
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
    });
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
    });

    it('core가 합쳐 주는 같은 글을 받고, 모델은 한 번만 불린다', async () => {
        const first = submitMarketNewsDigestAction('crypto', 'ko');
        try {
            await vi.waitFor(() => expect(callModel).toHaveBeenCalledTimes(1));
            expect(slotRedis.stateOf(SLOT)).toBe('generating');
            const second = submitMarketNewsDigestAction('crypto', 'ko');
            await vi.waitFor(() =>
                expect(runMarketNewsDigest).toHaveBeenCalledTimes(2)
            );
            answer.resolve(responsesStream(ANSWER));

            for (const result of await Promise.all([first, second])) {
                expect(result).toMatchObject({
                    status: 'done',
                    result: { currentDriverKo: '같은 글' },
                });
            }
            expect(callModel).toHaveBeenCalledTimes(1);
            expect(slotRedis.stateOf(SLOT)).toBe('cooldown');
        } finally {
            // 단언이 먼저 실패해도 진행 중인 생성을 끝낸다(이미 답했으면 아무 일도 없다).
            answer.resolve(responsesStream(ANSWER));
            await first;
        }
    });

    /** 합치는 쪽은 `force`를 쓰지 않아 core 캐시의 빈 글이 먼저 나온다. 쥔 쪽이 끝나면 다음 방문은 새 글을 받는다. */
    it('빈 글을 강제로 다시 만드는 중이면 모델을 부르지 않고 오류를 받는다', async () => {
        vi.stubEnv('UPSTASH_REDIS_REST_URL', CORE_CACHE_URL);
        vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token');
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);

        const first = submitMarketNewsDigestAction('crypto', 'ko');
        try {
            await vi.waitFor(() => expect(callModel).toHaveBeenCalledTimes(1));
            expect(runMarketNewsDigest).toHaveBeenLastCalledWith(
                expect.objectContaining({ force: true })
            );

            await expect(
                submitMarketNewsDigestAction('crypto', 'ko')
            ).resolves.toMatchObject({ status: 'error' });
            expect(errorSpy).toHaveBeenCalledWith(
                '[submitMarketNewsDigestAction]',
                expect.objectContaining({
                    message: 'digest has no body (cached)',
                })
            );
            expect(callModel).toHaveBeenCalledTimes(1);
            expect(slotRedis.stateOf(SLOT)).toBe('generating');

            answer.resolve(responsesStream(ANSWER));
            await expect(first).resolves.toMatchObject({
                status: 'done',
                result: { currentDriverKo: '같은 글' },
            });
        } finally {
            answer.resolve(responsesStream(ANSWER));
            await first;
        }
    });
});
