// 생성 자리는 실물을 만료가 있는 가짜 Redis 위에서 돌린다.
vi.mock('@/shared/cache/redisClient', async () => {
    const { slotRedis } = await import('@/shared/test-utils/fakeSlotRedis');
    return { getRedisClient: () => slotRedis.client };
});
vi.mock('@y0ngha/siglens-core', async importOriginal => {
    const actual =
        await importOriginal<typeof import('@y0ngha/siglens-core')>();
    return {
        ...actual,
        // 생성과 그 중복 제거는 실물이다(호출 수만 센다). 캐시만 비어 있는 것으로 둔다.
        runBriefing: vi.fn(actual.runBriefing),
        peekBriefingCache: async () => null,
    };
});
vi.mock('../api/marketSummaryCache', () => ({
    getCachedMarketSummary: async () => ({ indices: [], sectors: [] }),
}));
vi.mock(
    '@/entities/market-expectations/api/resolveBriefingMarketContext',
    () => ({ resolveBriefingMarketContext: async () => ({}) })
);
vi.mock('@/shared/cache/hubSsrSeed', () => ({
    readHubSsrSeed: async () => null,
    writeHubSsrSeed: async () => undefined,
}));
vi.mock('@/shared/api/market/getMarketDataProvider', () => ({
    marketDataProviderFor: () => ({}),
}));

import { runBriefing } from '@y0ngha/siglens-core';
import { chatCompletionStream } from '@/shared/test-utils/deepSeekStream';
import { slotRedis } from '@/shared/test-utils/fakeSlotRedis';
import { submitMarketBriefingAction } from '../actions/submitMarketBriefingAction';

const SLOT = 'hub-prewarm:market-briefing-cooldown:us';

describe('생성 중에 온 두 번째 방문자(저장된 브리핑 없음)', () => {
    const answer = Promise.withResolvers<Response>();
    const fetchSpy = vi.fn(() => answer.promise);

    beforeEach(() => {
        slotRedis.reset();
        vi.stubEnv('DEEPSEEK_API_KEY', 'test-key');
        vi.stubGlobal('fetch', fetchSpy);
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
    });
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
    });

    it('core가 합쳐 주는 같은 글을 받고, 모델은 한 번만 불린다', async () => {
        const first = submitMarketBriefingAction('us');
        try {
            await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
            expect(slotRedis.stateOf(SLOT)).toBe('generating');
            const second = submitMarketBriefingAction('us');
            // 답이 오기 전에 두 번째 방문자도 core에 닿았다.
            await vi.waitFor(() =>
                expect(runBriefing).toHaveBeenCalledTimes(2)
            );
            answer.resolve(chatCompletionStream('{"summary":"같은 글"}'));

            for (const result of await Promise.all([first, second])) {
                expect(result).toMatchObject({
                    briefing: {
                        status: 'done',
                        briefing: { summary: '같은 글' },
                    },
                });
            }
            expect(fetchSpy).toHaveBeenCalledTimes(1);
            expect(slotRedis.stateOf(SLOT)).toBe('cooldown');
        } finally {
            // 단언이 먼저 실패해도 진행 중인 생성을 끝낸다(이미 답했으면 아무 일도 없다).
            answer.resolve(chatCompletionStream('{}'));
            await first;
        }
    });
});
