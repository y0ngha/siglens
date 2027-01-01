vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    runMacroBriefing: vi.fn(),
}));

import { runMacroBriefing, type EconomySnapshot } from '@y0ngha/siglens-core';
import { runUsableMacroBriefing } from '@/entities/economy/api/runUsableMacroBriefing';
import type { GenerationLease } from '@/shared/cache/generationSlot';

const SNAPSHOT: EconomySnapshot = {
    indicators: [],
    treasury: null,
    calendar: [],
};
const answer = (summary: string) => ({
    status: 'done' as const,
    briefing: { summary, highlights: [], regime: 'neutral' as const },
    generatedAt: '2026-12-15T02:00:00.000Z',
});

describe('runUsableMacroBriefing', () => {
    const lease = {
        isRecorded: true,
        complete: vi.fn(async () => undefined),
        fail: vi.fn(async () => undefined),
        release: vi.fn(async () => undefined),
    } satisfies GenerationLease;

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('쓸 수 있는 답이면 그대로 돌려주고 자리를 완료로 처리한다', async () => {
        vi.mocked(runMacroBriefing).mockResolvedValue(answer('흐름'));
        const { signal } = new AbortController();

        await expect(
            runUsableMacroBriefing(SNAPSHOT, { signal }, lease)
        ).resolves.toEqual(answer('흐름'));
        expect(runMacroBriefing).toHaveBeenCalledWith(SNAPSHOT, { signal });
        expect(lease.complete).toHaveBeenCalledTimes(1);
        expect(lease.fail).not.toHaveBeenCalled();
    });

    it.each([
        ['요약이 빈 답', async () => answer(''), 'no summary'],
        [
            '호출 실패',
            async () => {
                throw new Error('llm down');
            },
            'llm down',
        ],
    ])('%s이면 실패로 처리하고 던진다', async (_label, run, message) => {
        vi.mocked(runMacroBriefing).mockImplementation(run);

        await expect(
            runUsableMacroBriefing(SNAPSHOT, {}, lease)
        ).rejects.toThrow(message);
        expect(lease.fail).toHaveBeenCalledTimes(1);
        expect(lease.complete).not.toHaveBeenCalled();
    });

    it('허락 없이(합치기) 불러도 답을 돌려주고, 빈 답이면 던진다', async () => {
        vi.mocked(runMacroBriefing).mockResolvedValueOnce(answer('흐름'));
        await expect(
            runUsableMacroBriefing(SNAPSHOT, {}, null)
        ).resolves.toEqual(answer('흐름'));

        vi.mocked(runMacroBriefing).mockResolvedValueOnce(answer(''));
        await expect(
            runUsableMacroBriefing(SNAPSHOT, {}, null)
        ).rejects.toThrow('no summary');
    });
});
