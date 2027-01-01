// 생성 자리는 실물을 만료가 있는 가짜 Redis 위에서 돌린다.
vi.mock('@/shared/cache/redisClient', async () => {
    const { slotRedis } = await import('@/shared/test-utils/fakeSlotRedis');
    return { getRedisClient: () => slotRedis.client };
});
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    runMarketNewsDigest: vi.fn(),
}));

import {
    runMarketNewsDigest,
    type NewsAnalysisResponse,
    type SubmitMarketNewsDigestOptions,
} from '@y0ngha/siglens-core';
import type { GenerationLease } from '@/shared/cache/generationSlot';
import { slotRedis } from '@/shared/test-utils/fakeSlotRedis';
import { generateMarketNewsDigest } from '../api/generateMarketNewsDigest';
import {
    marketNewsDigestSlot,
    readLatestMarketNewsDigest,
} from '../api/marketNewsDigestCooldown';
import { DEFAULT_DIGEST_MODEL_ID } from '../lib/marketNewsConstants';

const SCOPE = { category: 'crypto', locale: 'ko' } as const;
const SLOT = 'market-news:digest-cooldown:crypto:ko';
const OPTIONS: SubmitMarketNewsDigestOptions = {
    category: 'crypto',
    categoryLabel: '암호화폐',
    modelId: DEFAULT_DIGEST_MODEL_ID,
    news: [],
};
const digest = (currentDriverKo: string): NewsAnalysisResponse => ({
    currentDriverKo,
    keyEventsKo: [],
    upcomingEventsKo: [],
    overallSentiment: 'neutral',
});

describe('generateMarketNewsDigest', () => {
    let lease: GenerationLease | null = null;

    beforeEach(async () => {
        vi.clearAllMocks();
        slotRedis.reset();
        lease = await marketNewsDigestSlot.claim(SCOPE);
        vi.mocked(runMarketNewsDigest).mockResolvedValue({
            status: 'done',
            result: digest('흐름'),
        });
    });

    it.each([
        ['적힌 자리', true, true, true],
        ['적힌 자리', true, false, false],
        ['적지 못한 자리', false, true, false],
        ['적지 못한 자리', false, false, false],
        ['자리 없음', null, true, false],
        ['자리 없음', null, false, false],
    ] as const)(
        '%s(isRecorded %s), 빈 캐시 %s → 강제 %s',
        async (_label, isRecorded, isCachedEmpty, forced) => {
            await generateMarketNewsDigest(OPTIONS, {
                ...SCOPE,
                lease:
                    isRecorded === null || lease === null
                        ? null
                        : { ...lease, isRecorded },
                isCachedEmpty,
            });

            expect(vi.mocked(runMarketNewsDigest).mock.calls).toEqual([
                [forced ? { ...OPTIONS, force: true } : OPTIONS],
            ]);
        }
    );

    it('성공하면 마지막 생성본을 남기고 쿨다운을 세운다', async () => {
        await generateMarketNewsDigest(OPTIONS, {
            ...SCOPE,
            lease,
            isCachedEmpty: false,
        });

        await expect(
            readLatestMarketNewsDigest('crypto', 'ko')
        ).resolves.toMatchObject({ digest: digest('흐름') });
        expect(slotRedis.stateOf(SLOT)).toBe('cooldown');
    });

    it.each(['done', 'cached'] as const)(
        '본문이 빈 %s 결과는 저장하지 않고 대기로 바꾼 뒤 던진다',
        async status => {
            vi.mocked(runMarketNewsDigest).mockResolvedValue({
                status,
                result: digest(' '),
            });

            await expect(
                generateMarketNewsDigest(OPTIONS, {
                    ...SCOPE,
                    lease,
                    isCachedEmpty: true,
                })
            ).rejects.toThrow(`digest has no body (${status})`);
            await expect(
                readLatestMarketNewsDigest('crypto', 'ko')
            ).resolves.toBeNull();
            expect(slotRedis.stateOf(SLOT)).toBe('backoff');
        }
    );

    it('모델을 부르지 않고 끝나면 자리를 돌려준다', async () => {
        vi.mocked(runMarketNewsDigest).mockResolvedValue({
            status: 'miss_no_trigger',
        });

        await generateMarketNewsDigest(OPTIONS, {
            ...SCOPE,
            lease,
            isCachedEmpty: false,
        });

        expect(slotRedis.stateOf(SLOT)).toBeNull();
    });

    it('허락 없이 부른 호출은 실패해도 자리를 건드리지 않는다', async () => {
        vi.mocked(runMarketNewsDigest).mockRejectedValue(new Error('llm down'));

        await expect(
            generateMarketNewsDigest(OPTIONS, {
                ...SCOPE,
                lease: null,
                isCachedEmpty: false,
            })
        ).rejects.toThrow('llm down');
        expect(slotRedis.stateOf(SLOT)).toBe('generating');
    });
});
