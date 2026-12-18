const { mockGetRedisClient } = vi.hoisted(() => ({
    mockGetRedisClient: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: mockGetRedisClient,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    FINANCIALS_INDEXABLE_TTL_SECONDS,
    readFinancialsIndexableMap,
    recordFinancialsIndexable,
} from '../indexableStamp';

beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('recordFinancialsIndexable', () => {
    it('대문자 키에 y/n을 7일 TTL로 쓴다', async () => {
        const set = vi.fn().mockResolvedValue('OK');
        mockGetRedisClient.mockReturnValue({ set });

        await recordFinancialsIndexable('msft', true);
        await recordFinancialsIndexable('SPY', false);

        expect(set).toHaveBeenCalledWith('financials-indexable:v1:MSFT', 'y', {
            ex: FINANCIALS_INDEXABLE_TTL_SECONDS,
        });
        expect(set).toHaveBeenCalledWith('financials-indexable:v1:SPY', 'n', {
            ex: FINANCIALS_INDEXABLE_TTL_SECONDS,
        });
    });

    it('Redis 실패는 삼킨다', async () => {
        mockGetRedisClient.mockReturnValue({
            set: vi.fn().mockRejectedValue(new Error('down')),
        });
        await expect(
            recordFinancialsIndexable('MSFT', true)
        ).resolves.toBeUndefined();
    });
});

describe('readFinancialsIndexableMap', () => {
    it('기록된 종목만 맵에 싣는다', async () => {
        const mget = vi.fn().mockResolvedValue(['y', null, 'n']);
        mockGetRedisClient.mockReturnValue({ mget });

        const map = await readFinancialsIndexableMap(['MSFT', 'AAPL', 'SPY']);

        expect(mget).toHaveBeenCalledWith(
            'financials-indexable:v1:MSFT',
            'financials-indexable:v1:AAPL',
            'financials-indexable:v1:SPY'
        );
        expect(map).toEqual(
            new Map([
                ['MSFT', true],
                ['SPY', false],
            ])
        );
    });

    it('Redis가 없거나 실패하면 undefined', async () => {
        mockGetRedisClient.mockReturnValue(null);
        expect(await readFinancialsIndexableMap(['MSFT'])).toBeUndefined();

        mockGetRedisClient.mockReturnValue({
            mget: vi.fn().mockRejectedValue(new Error('down')),
        });
        expect(await readFinancialsIndexableMap(['MSFT'])).toBeUndefined();
    });
});
