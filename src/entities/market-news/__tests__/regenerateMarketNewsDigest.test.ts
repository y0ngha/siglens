const mocks = vi.hoisted(() => ({
    run: vi.fn(),
    select: vi.fn(),
    write: vi.fn(),
}));

vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    runMarketNewsDigest: mocks.run,
}));
vi.mock('../api/marketNewsRepository', () => ({
    getMarketNewsList: vi.fn(async () => []),
}));
vi.mock('../lib/digestInput', async importOriginal => ({
    ...(await importOriginal<typeof import('../lib/digestInput')>()),
    selectDigestNews: mocks.select,
}));
vi.mock('../api/marketNewsDigestCooldown', () => ({
    writeLatestMarketNewsDigest: mocks.write,
}));

import { regenerateMarketNewsDigest } from '../api/regenerateMarketNewsDigest';

const DIGEST = {
    currentDriverKo: '흐름',
    keyEventsKo: [],
    upcomingEventsKo: [],
    overallSentiment: 'neutral',
};
const LATEST = { digest: DIGEST, generatedAt: '2026-12-09T21:46:00.000Z' };

describe('regenerateMarketNewsDigest', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.select.mockReturnValue([{ id: 'n1' }]);
        mocks.write.mockResolvedValue(LATEST);
    });

    it('core 캐시를 우회해 새로 만들고 마지막 생성본으로 저장한 값을 돌려준다', async () => {
        mocks.run.mockResolvedValue({ status: 'done', result: DIGEST });
        const { signal } = new AbortController();

        await expect(
            regenerateMarketNewsDigest('general', 'ko', signal)
        ).resolves.toBe(LATEST);
        expect(mocks.run).toHaveBeenCalledWith(
            expect.objectContaining({
                force: true,
                locale: 'ko',
                reasoning: false,
                news: [{ id: 'n1' }],
                signal,
            })
        );
        expect(mocks.write).toHaveBeenCalledWith('general', 'ko', DIGEST);
    });

    it('본문이 빈 결과는 저장하지 않고 null이다', async () => {
        mocks.run.mockResolvedValue({
            status: 'done',
            result: { ...DIGEST, currentDriverKo: '' },
        });

        await expect(
            regenerateMarketNewsDigest('general', 'ko')
        ).resolves.toBeNull();
        expect(mocks.write).not.toHaveBeenCalled();
    });

    it('기사가 없으면 모델을 부르지 않고 null이다', async () => {
        mocks.select.mockReturnValue([]);

        await expect(
            regenerateMarketNewsDigest('general', 'ko')
        ).resolves.toBeNull();
        expect(mocks.run).not.toHaveBeenCalled();
    });
});
