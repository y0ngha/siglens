const { store } = vi.hoisted(() => ({ store: new Map<string, unknown>() }));

vi.mock('@/shared/cache/hubSsrSeed', () => ({
    readHubSsrSeed: async (surface: string) => store.get(surface) ?? null,
    writeHubSsrSeed: async (surface: string, value: unknown) => {
        store.set(surface, value);
    },
}));

// 생성 자리는 실물을 만료가 있는 가짜 Redis 위에서 돌린다.
vi.mock('@/shared/cache/redisClient', async () => {
    const { slotRedis } = await import('@/shared/test-utils/fakeSlotRedis');
    return { getRedisClient: () => slotRedis.client };
});

import type { NewsAnalysisResponse } from '@y0ngha/siglens-core';
import { slotRedis } from '@/shared/test-utils/fakeSlotRedis';
import {
    keepsMarketNewsDigestSlot,
    marketNewsDigestSlot,
    readLatestMarketNewsDigest,
    writeLatestMarketNewsDigest,
} from '../api/marketNewsDigestCooldown';

const DIGEST: NewsAnalysisResponse = {
    currentDriverKo: '흐름',
    keyEventsKo: [],
    upcomingEventsKo: [],
    overallSentiment: 'neutral',
};

describe('keepsMarketNewsDigestSlot', () => {
    it.each([
        ['done', true],
        ['cached', true],
        ['miss_no_trigger', false],
        ['no_news', false],
    ] as const)('%s → %s', (status, keeps) => {
        expect(keepsMarketNewsDigestSlot(status)).toBe(keeps);
    });
});

describe('marketNewsDigestSlot', () => {
    afterEach(() => {
        vi.useRealTimers();
    });

    it('카테고리·로케일마다 따로이고, 성공 뒤에는 1시간 쿨다운이 선다', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        slotRedis.reset();
        const key = 'market-news:digest-cooldown:general:en';
        const scope = { category: 'general', locale: 'en' } as const;

        await (await marketNewsDigestSlot.claim(scope))?.complete();

        expect(slotRedis.stateOf(key)).toBe('cooldown');
        expect(slotRedis.secondsLeft(key)).toBe(3600);
        await expect(
            marketNewsDigestSlot.claim({ category: 'general', locale: 'ko' })
        ).resolves.not.toBeNull();
    });
});

describe('마지막 생성본', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-09T21:05:00.000Z'));
        store.clear();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('저장한 시각을 생성 시각으로 붙여 저장하고, 같은 값을 돌려주고 읽는다', async () => {
        const latest = {
            digest: DIGEST,
            generatedAt: '2026-12-09T21:05:00.000Z',
        };

        await expect(
            writeLatestMarketNewsDigest('general', 'ko', DIGEST)
        ).resolves.toEqual(latest);
        await expect(
            readLatestMarketNewsDigest('general', 'ko')
        ).resolves.toEqual(latest);
    });

    it('카테고리·로케일이 다르면 없는 것이고, 본문만 저장하던 옛 키의 값은 읽지 않는다', async () => {
        await writeLatestMarketNewsDigest('general', 'ko', DIGEST);
        store.set('market-news-digest-latest:stock:ko', DIGEST);

        await expect(
            readLatestMarketNewsDigest('general', 'en')
        ).resolves.toBeNull();
        await expect(
            readLatestMarketNewsDigest('stock', 'ko')
        ).resolves.toBeNull();
    });
});
