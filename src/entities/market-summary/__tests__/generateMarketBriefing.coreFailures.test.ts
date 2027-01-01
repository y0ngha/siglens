// 생성 자리는 실물을 만료가 있는 가짜 Redis 위에서 돌린다.
vi.mock('@/shared/cache/redisClient', async () => {
    const { slotRedis } = await import('@/shared/test-utils/fakeSlotRedis');
    return { getRedisClient: () => slotRedis.client };
});
vi.mock('../api/latestMarketBriefing', () => ({
    writeLatestMarketBriefing: vi.fn(),
}));

import { US_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import { chatCompletionStream } from '@/shared/test-utils/deepSeekStream';
import { slotRedis } from '@/shared/test-utils/fakeSlotRedis';
import { generateMarketBriefing } from '../api/generateMarketBriefing';
import { marketBriefingSlot } from '../api/marketBriefingCooldown';

const SLOT = 'hub-prewarm:market-briefing-cooldown:us';

/** core의 `runBriefing`이 실제로 던지는 오류로 확인한다 — 공급자의 HTTP 응답만 바꾼다. */
describe('core가 던지는 실패는 이유를 가리지 않고 대기다', () => {
    const answerWith = (content: string, finishReason: string) =>
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => chatCompletionStream(content, finishReason))
        );
    const failureOf = async (signal?: AbortSignal): Promise<unknown> => {
        const lease = await marketBriefingSlot.claim('us');
        return generateMarketBriefing(
            US_DASHBOARD_SCOPE,
            { indices: [], sectors: [] },
            { marketLabel: 'US market', volatility: null },
            { signal },
            lease
        ).then(
            () => undefined,
            (error: unknown) => error
        );
    };

    beforeEach(() => {
        slotRedis.reset();
        // core의 클라이언트는 키마다 재사용되며 처음 만들 때의 `fetch`를 붙든다 — 테스트마다 키를 바꿔 새 응답을 쓰게 한다.
        vi.stubEnv('DEEPSEEK_API_KEY', crypto.randomUUID());
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        vi.spyOn(console, 'log').mockImplementation(() => undefined);
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
    });

    it.each([
        [
            '토큰 상한에서 잘린 답',
            '{"summary":"잘린',
            'length',
            { message: expect.stringContaining('token limit') },
        ],
        ['해석할 수 없는 답', '{"summary":', 'stop', { name: 'SyntaxError' }],
    ])('%s', async (_label, content, finishReason, expected) => {
        answerWith(content, finishReason);

        expect(await failureOf()).toMatchObject(expected);
        expect(slotRedis.stateOf(SLOT)).toBe('backoff');
    });

    it('빈 본문이 거듭돼 재시도를 다 쓴 실패', async () => {
        vi.useFakeTimers();
        answerWith('', 'stop');

        const failure = failureOf();
        await vi.advanceTimersByTimeAsync(60_000);

        expect(await failure).toMatchObject({ message: 'AI_SERVER_UNSTABLE' });
        expect(slotRedis.stateOf(SLOT)).toBe('backoff');
    });

    it('마감으로 중단된 생성 — 비용은 이미 나갔다', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(
                (_url: string, init: RequestInit) =>
                    new Promise((_resolve, reject) => {
                        init.signal?.addEventListener('abort', () =>
                            reject(init.signal?.reason)
                        );
                    })
            )
        );
        const deadline = new AbortController();

        const failure = failureOf(deadline.signal);
        try {
            await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
        } finally {
            deadline.abort();
        }

        expect(await failure).toMatchObject({ name: 'AbortError' });
        expect(slotRedis.stateOf(SLOT)).toBe('backoff');
    });
});
