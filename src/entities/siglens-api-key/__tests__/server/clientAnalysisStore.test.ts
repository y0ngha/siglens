const { mockGetRedisClient } = vi.hoisted(() => ({
    mockGetRedisClient: vi.fn(),
}));
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: mockGetRedisClient,
}));

import {
    readClientAnalysis,
    saveClientAnalysis,
    type ClientAnalysisRecord,
} from '@/entities/siglens-api-key/server/clientAnalysisStore';
import { PUBLIC_API_CLIENT_ANALYSIS } from '@/shared/config/publicApi';

const record: ClientAnalysisRecord = {
    symbol: 'AAPL',
    timeframe: '1Day',
    state: 'opaque',
};
const redis = { get: vi.fn(), set: vi.fn() };

describe('clientAnalysisStore', () => {
    beforeEach(() => {
        redis.get.mockReset().mockResolvedValue(null);
        redis.set.mockReset().mockResolvedValue('OK');
        mockGetRedisClient.mockReset().mockReturnValue(redis);
    });

    it('회원 id와 새 id로 만든 키에 만료 시간을 걸어 저장한다', async () => {
        const id = await saveClientAnalysis('user-7', record);
        expect(redis.set).toHaveBeenCalledExactlyOnceWith(
            `siglens-api:client-analysis:user-7:${id}`,
            record,
            { ex: PUBLIC_API_CLIENT_ANALYSIS.stateTtlSeconds }
        );
        expect(await saveClientAnalysis('user-7', record)).not.toBe(id);
    });

    it('같은 회원의 키로만 읽는다', async () => {
        redis.get.mockResolvedValue(record);
        await expect(readClientAnalysis('user-8', 'some-id')).resolves.toEqual(
            record
        );
        expect(redis.get).toHaveBeenCalledExactlyOnceWith(
            'siglens-api:client-analysis:user-8:some-id'
        );
    });

    it.each([
        ['없는 기록', null],
        ['객체가 아닌 값', 'opaque'],
        ['종목이 없는 기록', { ...record, symbol: undefined }],
        ['모르는 시간대', { ...record, timeframe: '3Day' }],
        ['상태가 없는 기록', { ...record, state: undefined }],
    ])('%s은 null로 읽는다', async (_name, stored) => {
        redis.get.mockResolvedValue(stored);
        await expect(readClientAnalysis('user-7', 'id')).resolves.toBeNull();
    });

    it('Redis가 없거나 실패하면 던진다', async () => {
        redis.set.mockRejectedValue(new Error('down'));
        redis.get.mockRejectedValue(new Error('down'));
        await expect(saveClientAnalysis('user-7', record)).rejects.toThrow(
            'down'
        );
        await expect(readClientAnalysis('user-7', 'id')).rejects.toThrow(
            'down'
        );
        mockGetRedisClient.mockReturnValue(null);
        await expect(saveClientAnalysis('user-7', record)).rejects.toThrow(
            'unavailable'
        );
        await expect(readClientAnalysis('user-7', 'id')).rejects.toThrow(
            'unavailable'
        );
    });
});
