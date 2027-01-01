const { mockRead } = vi.hoisted(() => ({ mockRead: vi.fn() }));
vi.mock('@/shared/cache/hubSsrSeed', () => ({
    readHubSsrSeed: mockRead,
    writeHubSsrSeed: vi.fn(),
}));

import { KR_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import { readLatestMarketBriefing } from '../api/latestMarketBriefing';

const saved = (summary: string) => ({
    briefing: { summary },
    generatedAt: '2026-12-15T02:00:00.000Z',
});

describe('readLatestMarketBriefing', () => {
    it('저장된 마지막 생성본을 시장별 키에서 읽는다', async () => {
        mockRead.mockResolvedValue(saved('흐름'));

        await expect(
            readLatestMarketBriefing(KR_DASHBOARD_SCOPE)
        ).resolves.toEqual(saved('흐름'));
        expect(mockRead).toHaveBeenCalledWith('market-briefing-latest:kr');
    });

    it.each([
        ['요약이 빈 글', saved('')],
        ['없음', null],
    ])('%s은 null이다', async (_label, value) => {
        mockRead.mockResolvedValue(value);

        await expect(
            readLatestMarketBriefing(KR_DASHBOARD_SCOPE)
        ).resolves.toBeNull();
    });
});
