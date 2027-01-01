vi.mock('server-only', () => ({}));

const mocks = vi.hoisted(() => ({
    db: { marker: 'db' },
    constructed: vi.fn(),
    findByUser: vi.fn(),
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: mocks.db }),
}));
vi.mock('@/entities/watchlist/api', () => ({
    DrizzleWatchlistRepository: class {
        constructor(db: unknown) {
            mocks.constructed(db);
        }
        findByUser = mocks.findByUser;
    },
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadWatchlistNewestFirst } from '@/entities/watchlist/server/loadWatchlistNewestFirst';

const row = (symbol: string, createdAt: string) => ({
    id: symbol,
    userId: 'u1',
    symbol,
    companyName: `${symbol} Inc`,
    createdAt: new Date(createdAt),
});

describe('loadWatchlistNewestFirst', () => {
    beforeEach(() => vi.resetAllMocks());

    it('그 회원의 행을 최근에 담은 순으로 돌려주고 원본 배열은 바꾸지 않는다', async () => {
        const rows = [
            row('MID', '2026-12-02T00:00:00Z'),
            row('OLD', '2026-12-01T00:00:00Z'),
            row('NEW', '2026-12-03T00:00:00Z'),
        ];
        mocks.findByUser.mockResolvedValue(rows);
        const loaded = await loadWatchlistNewestFirst('u1');
        expect(loaded).toEqual([rows[2], rows[0], rows[1]]);
        expect(rows.map(r => r.symbol)).toEqual(['MID', 'OLD', 'NEW']);
        expect(mocks.constructed).toHaveBeenCalledWith(mocks.db);
        expect(mocks.findByUser).toHaveBeenCalledWith('u1');
    });

    it('읽기 실패를 삼키지 않는다', async () => {
        mocks.findByUser.mockRejectedValue(new Error('db down'));
        await expect(loadWatchlistNewestFirst('u1')).rejects.toThrow('db down');
    });
});
