const redis = vi.hoisted(() => ({
    get: vi.fn(),
    set: vi.fn(),
    expire: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/cache/redisClient', () => ({
    getRedisClient: () => ({
        get: redis.get,
        set: redis.set,
        expire: redis.expire,
    }),
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { redisIssueOddsStore } from '@/entities/market-expectations/api/issueOddsStore';
import { SECONDS_PER_DAY } from '@/shared/config/time';

const LINK = {
    source: 'kalshi',
    subject: 'event-shutdown:2026-12-12',
    question: 'Government shutdown on Dec 12, 2026?',
    score: 2,
};

beforeEach(() => {
    redis.get.mockReset();
    redis.set.mockReset();
    redis.expire.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('redisIssueOddsStore', () => {
    it('이슈 슬러그로 만든 키에서 이음을 읽는다', async () => {
        redis.get.mockResolvedValue({
            updatedAt: '2026-12-10T12:00:00.000Z',
            links: [LINK],
        });

        expect(await redisIssueOddsStore.read('us-shutdown-20261210')).toEqual({
            updatedAt: '2026-12-10T12:00:00.000Z',
            links: [LINK],
        });
        expect(redis.get).toHaveBeenCalledWith(
            'mx:issue-odds:v1:us-shutdown-20261210'
        );
    });

    it('빈 이음도 값이다(null과 구분한다)', async () => {
        redis.get.mockResolvedValue({
            updatedAt: '2026-12-10T12:00:00.000Z',
            links: [],
        });

        expect(await redisIssueOddsStore.read('a')).toEqual({
            updatedAt: '2026-12-10T12:00:00.000Z',
            links: [],
        });
    });

    it('모양이 다른 항목은 버리고 나머지만 돌려준다', async () => {
        redis.get.mockResolvedValue({
            updatedAt: '2026-12-10T12:00:00.000Z',
            links: [LINK, { source: 'kalshi' }, 'oops', null],
        });

        expect((await redisIssueOddsStore.read('a'))?.links).toEqual([LINK]);
    });

    it.each([
        ['기록이 없다', null],
        ['시각이 없다', { links: [] }],
        ['목록이 배열이 아니다', { updatedAt: 'x', links: 'oops' }],
    ])('%s: null', async (_name, value) => {
        redis.get.mockResolvedValue(value);

        expect(await redisIssueOddsStore.read('a')).toBeNull();
    });

    it('읽기가 실패하면 null이다', async () => {
        redis.get.mockRejectedValue(new Error('down'));

        expect(await redisIssueOddsStore.read('a')).toBeNull();
    });

    it('3일 TTL로 쓰고 쓰였는지를 돌려준다', async () => {
        redis.set.mockResolvedValue('OK');
        const value = { updatedAt: '2026-12-10T12:00:00.000Z', links: [] };

        expect(await redisIssueOddsStore.write('a', value)).toBe(true);
        expect(redis.set).toHaveBeenCalledWith('mx:issue-odds:v1:a', value, {
            ex: 3 * SECONDS_PER_DAY,
        });
    });

    it('쓰기가 실패하면 false다', async () => {
        redis.set.mockRejectedValue(new Error('down'));

        expect(
            await redisIssueOddsStore.write('a', {
                updatedAt: 'x',
                links: [],
            })
        ).toBe(false);
    });

    it('이음이 그대로인 이슈의 TTL만 3일로 다시 건다(값은 쓰지 않는다)', async () => {
        redis.expire.mockResolvedValue(1);

        expect(await redisIssueOddsStore.touch('a')).toBe(true);
        expect(redis.expire).toHaveBeenCalledWith(
            'mx:issue-odds:v1:a',
            3 * SECONDS_PER_DAY
        );
        expect(redis.set).not.toHaveBeenCalled();
    });

    it('키가 없거나(0) 갱신이 실패하면 false다', async () => {
        redis.expire.mockResolvedValueOnce(0);
        redis.expire.mockRejectedValueOnce(new Error('down'));

        expect(await redisIssueOddsStore.touch('a')).toBe(false);
        expect(await redisIssueOddsStore.touch('a')).toBe(false);
    });
});
