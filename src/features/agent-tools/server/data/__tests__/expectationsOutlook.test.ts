vi.mock('server-only', () => ({}));
vi.mock('@/entities/market-expectations/api/expectationsOutlookCache', () => ({
    getExpectationsOutlookStatic: vi.fn(),
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getExpectationsOutlookStatic } from '@/entities/market-expectations/api/expectationsOutlookCache';
import type { ToolRuntime } from '@/features/agent-tools/model';
import { readOutlookField } from '@/features/agent-tools/server/data/expectationsOutlook';

const loadMock = vi.mocked(getExpectationsOutlookStatic);
const agentRuntime: ToolRuntime = {
    analysisModel: 'deepseek-v4.1-flash',
    ensureSymbolData: async () => {},
};
const publicRuntime: ToolRuntime = {
    ...agentRuntime,
    allowUnofficialSources: false,
};

const OUTLOOK = {
    event: 'FOMC rate decision on 2027-01-27',
    resolvesAt: '2027-01-27',
    topOutcome: 'Hike 25bp',
    prob: 75,
    sourceKind: 'futures' as const,
    asOf: '2026-12-10T11:00:00.000Z',
};

beforeEach(() => {
    loadMock.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('readOutlookField', () => {
    it('다음 큰 일정 요약에 페이지 주소를 붙인다', async () => {
        loadMock.mockResolvedValue(OUTLOOK);

        const field = await readOutlookField('get_economy', agentRuntime);

        expect(field).toEqual({
            ...OUTLOOK,
            pageUrl: expect.stringMatching(/\/market\/expectations$/),
        });
    });

    it('공개 API 실행기에서는 저장소를 읽지 않고 null이다(제3자 재배포 금지)', async () => {
        loadMock.mockResolvedValue(OUTLOOK);

        expect(await readOutlookField('get_economy', publicRuntime)).toBeNull();
        expect(loadMock).not.toHaveBeenCalled();
    });

    it('보여 줄 것이 없거나 읽기가 실패하면 null이고 던지지 않는다', async () => {
        loadMock.mockResolvedValueOnce(null);
        loadMock.mockRejectedValueOnce(new Error('redis down'));

        expect(
            await readOutlookField('get_market_overview', agentRuntime)
        ).toBeNull();
        expect(
            await readOutlookField('get_market_overview', agentRuntime)
        ).toBeNull();
    });
});
