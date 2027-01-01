// 생성 자리는 실물을 만료가 있는 가짜 Redis 위에서 돌린다.
vi.mock('@/shared/cache/redisClient', async () => {
    const { slotRedis } = await import('@/shared/test-utils/fakeSlotRedis');
    return { getRedisClient: () => slotRedis.client };
});
vi.mock('@y0ngha/siglens-core', async importOriginal => {
    const actual =
        await importOriginal<typeof import('@y0ngha/siglens-core')>();
    // 생성과 그 중복 제거는 실물이다(호출 수만 센다). core 캐시는 환경변수가 없어 꺼져 있다.
    return { ...actual, runMacroBriefing: vi.fn(actual.runMacroBriefing) };
});
vi.mock('@/entities/economy/api/economySnapshotCache', () => ({
    getEconomySnapshot: async () => ({
        indicators: [],
        treasury: null,
        calendar: [],
    }),
}));
vi.mock('@/shared/cache/hubSsrSeed', () => ({
    readHubSsrSeed: async () => null,
}));

import { runMacroBriefing } from '@y0ngha/siglens-core';
import { generateMacroBriefing } from '@/entities/economy/api/generateMacroBriefing';
import { chatCompletionStream } from '@/shared/test-utils/deepSeekStream';
import { slotRedis } from '@/shared/test-utils/fakeSlotRedis';

const SLOT = 'hub-prewarm:macro-briefing-slot';

describe('생성 중에 온 두 번째 방문자(seed 없음)', () => {
    const answer = Promise.withResolvers<Response>();
    const fetchSpy = vi.fn(() => answer.promise);

    beforeEach(() => {
        slotRedis.reset();
        vi.stubEnv('UPSTASH_REDIS_REST_URL', undefined);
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
        const first = generateMacroBriefing(undefined, {});
        try {
            await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
            expect(slotRedis.stateOf(SLOT)).toBe('generating');
            const second = generateMacroBriefing(undefined, {});
            await vi.waitFor(() =>
                expect(runMacroBriefing).toHaveBeenCalledTimes(2)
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
            expect(slotRedis.stateOf(SLOT)).toBeNull();
        } finally {
            // 단언이 먼저 실패해도 진행 중인 생성을 끝낸다(이미 답했으면 아무 일도 없다).
            answer.resolve(chatCompletionStream('{}'));
            await first;
        }
    });
});
