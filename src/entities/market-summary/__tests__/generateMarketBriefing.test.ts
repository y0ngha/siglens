// 생성 자리는 실물을 만료가 있는 가짜 Redis 위에서 돌린다.
vi.mock('@/shared/cache/redisClient', async () => {
    const { slotRedis } = await import('@/shared/test-utils/fakeSlotRedis');
    return { getRedisClient: () => slotRedis.client };
});
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    runBriefing: vi.fn(),
}));
vi.mock('../api/latestMarketBriefing', () => ({
    writeLatestMarketBriefing: vi.fn(),
}));

import {
    runBriefing,
    type MarketBriefingContext,
    type MarketSummaryData,
} from '@y0ngha/siglens-core';
import { US_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import { slotRedis } from '@/shared/test-utils/fakeSlotRedis';
import { generateMarketBriefing } from '../api/generateMarketBriefing';
import { writeLatestMarketBriefing } from '../api/latestMarketBriefing';
import { marketBriefingSlot } from '../api/marketBriefingCooldown';

const SUMMARY: MarketSummaryData = { indices: [], sectors: [] };
const CONTEXT: MarketBriefingContext = {
    marketLabel: 'US market',
    volatility: null,
};
const SLOT = 'hub-prewarm:market-briefing-cooldown:us';
const answer = (status: 'done' | 'cached', summary: string) => ({
    status,
    briefing: { summary } as never,
    generatedAt: '2026-12-15T02:00:00.000Z',
});
const generate = async (holdsSlot: boolean) => {
    const lease = await marketBriefingSlot.claim('us');
    return generateMarketBriefing(
        US_DASHBOARD_SCOPE,
        SUMMARY,
        CONTEXT,
        {},
        holdsSlot ? lease : null
    );
};

describe('generateMarketBriefing', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        slotRedis.reset();
    });

    it('만든 글(done)을 마지막 생성본으로 남기고 자리를 쿨다운으로 바꾼다', async () => {
        vi.mocked(runBriefing).mockResolvedValue(answer('done', '흐름'));

        await expect(generate(true)).resolves.toEqual(answer('done', '흐름'));
        expect(vi.mocked(writeLatestMarketBriefing).mock.calls).toEqual([
            [
                US_DASHBOARD_SCOPE,
                {
                    briefing: { summary: '흐름' },
                    generatedAt: '2026-12-15T02:00:00.000Z',
                },
            ],
        ]);
        expect(slotRedis.stateOf(SLOT)).toBe('cooldown');
    });

    it('캐시에서 온 글(cached)은 마지막 생성본으로 남기지 않는다', async () => {
        vi.mocked(runBriefing).mockResolvedValue(answer('cached', '흐름'));

        await generate(true);

        expect(writeLatestMarketBriefing).not.toHaveBeenCalled();
    });

    it('요약이 비면 저장하지 않고 대기로 바꾼 뒤 던진다', async () => {
        vi.mocked(runBriefing).mockResolvedValue(answer('done', ''));

        await expect(generate(true)).rejects.toThrow('no summary');
        expect(writeLatestMarketBriefing).not.toHaveBeenCalled();
        expect(slotRedis.stateOf(SLOT)).toBe('backoff');
    });

    it.each([
        ['성공', () => Promise.resolve(answer('cached', '흐름'))],
        ['실패', () => Promise.reject(new Error('llm down'))],
    ])('자리를 잡지 않은 호출은 %s해도 건드리지 않는다', async (_l, run) => {
        vi.mocked(runBriefing).mockImplementation(run);

        await generate(false).catch(() => undefined);

        expect(slotRedis.stateOf(SLOT)).toBe('generating');
    });
});
