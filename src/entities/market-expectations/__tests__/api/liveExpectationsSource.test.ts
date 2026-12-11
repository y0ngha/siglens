const mocks = vi.hoisted(() => ({
    readLatest: vi.fn(),
    readZqRaw: vi.fn(),
    weekAgoMany: vi.fn(),
    listRecentOutcomes: vi.fn(),
    readCalendarEstimates: vi.fn(),
    db: { tag: 'db' },
    repoCtor: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/entities/market-expectations/api/expectationCache', () => ({
    redisExpectationCache: {
        readLatest: mocks.readLatest,
        readZqRaw: mocks.readZqRaw,
    },
}));
vi.mock('@/entities/market-expectations/api/expectationRepository', () => ({
    DrizzleExpectationRepository: class {
        constructor(db: unknown) {
            mocks.repoCtor(db);
        }
        weekAgoMany = mocks.weekAgoMany;
        listRecentOutcomes = mocks.listRecentOutcomes;
    },
}));
vi.mock('@/entities/market-expectations/api/readCalendarEstimates', () => ({
    readCalendarEstimates: mocks.readCalendarEstimates,
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: mocks.db }),
}));

import { describe, expect, it, vi } from 'vitest';
import { liveExpectationsSource } from '@/entities/market-expectations/api/liveExpectationsSource';

const NOW = new Date('2026-12-10T12:00:00.000Z');

describe('liveExpectationsSource', () => {
    it('최신값과 ZQ 원본은 Redis 캐시에서 읽는다', async () => {
        const latest = { asOf: NOW.toISOString(), items: [] };
        const zq = { asOf: NOW.toISOString(), contracts: [], missing: [] };
        mocks.readLatest.mockResolvedValue(latest);
        mocks.readZqRaw.mockResolvedValue(zq);

        expect(await liveExpectationsSource.readLatest('policy_rate')).toBe(
            latest
        );
        expect(await liveExpectationsSource.readZqRaw(NOW)).toBe(zq);
        expect(mocks.readLatest).toHaveBeenCalledWith('policy_rate');
        expect(mocks.readZqRaw).toHaveBeenCalledWith(NOW);
    });

    it('1주 전과 결과 기록은 DB 연결로 만든 저장소에서 읽는다', async () => {
        const rows = { 'fomc:x': [{ source: 'kalshi' }] };
        const outcomes = [{ hitBucket: true }];
        mocks.weekAgoMany.mockResolvedValue(rows);
        mocks.listRecentOutcomes.mockResolvedValue(outcomes);

        expect(await liveExpectationsSource.weekAgoMany(['fomc:x'], NOW)).toBe(
            rows
        );
        expect(await liveExpectationsSource.listRecentOutcomes(24)).toBe(
            outcomes
        );
        expect(mocks.repoCtor).toHaveBeenCalledWith(mocks.db);
        expect(mocks.weekAgoMany).toHaveBeenCalledWith(['fomc:x'], NOW);
        expect(mocks.listRecentOutcomes).toHaveBeenCalledWith(24);
    });

    it('경제 캘린더 예상치는 캘린더 읽기에 현재 시각을 넘겨 읽는다', async () => {
        const rows = [{ dateEt: '2026-12-15 13:30:00', event: 'x' }];
        mocks.readCalendarEstimates.mockResolvedValue(rows);

        expect(await liveExpectationsSource.readCalendarEstimates?.(NOW)).toBe(
            rows
        );
        expect(mocks.readCalendarEstimates).toHaveBeenCalledWith(NOW);
    });
});
