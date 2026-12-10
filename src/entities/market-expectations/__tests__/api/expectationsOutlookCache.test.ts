const { isOfflineBuildMock, loadMock, unstableCacheCalls } = vi.hoisted(() => ({
    isOfflineBuildMock: vi.fn(),
    loadMock: vi.fn(),
    unstableCacheCalls: [] as {
        keyParts: readonly string[];
        options: { revalidate: number; tags: string[] };
    }[],
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/api/offlineBuild', () => ({
    isOfflineBuild: isOfflineBuildMock,
}));
vi.mock('@/shared/config/release', () => ({ RELEASE_ID: 'rel-test-1' }));
vi.mock('@/entities/market-expectations/api/loadToolExpectations', () => ({
    loadExpectationsOutlook: loadMock,
}));
// 데이터 캐시의 JSON 저장만 흉내 낸다: 안쪽 함수가 던지면 아무것도 저장되지 않고 그대로 전파된다.
vi.mock('next/cache', () => ({
    unstable_cache:
        <T>(
            fn: () => Promise<T>,
            keyParts: readonly string[],
            options: { revalidate: number; tags: string[] }
        ) =>
        async (): Promise<T> => {
            unstableCacheCalls.push({ keyParts, options });
            return JSON.parse(JSON.stringify(await fn())) as T;
        },
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getExpectationsOutlookStatic } from '@/entities/market-expectations/api/expectationsOutlookCache';
import { MARKET_EXPECTATIONS_CACHE_TAG } from '@/entities/market-expectations/lib/expectationsCacheTag';

const OUTLOOK = {
    event: 'FOMC rate decision on 2027-01-27',
    resolvesAt: '2027-01-27',
    topOutcome: 'Hold',
    prob: 80,
    sourceKind: 'futures' as const,
    asOf: '2026-12-10T11:00:00.000Z',
};

beforeEach(() => {
    isOfflineBuildMock.mockReturnValue(false);
    loadMock.mockReset();
    unstableCacheCalls.length = 0;
});

describe('getExpectationsOutlookStatic', () => {
    it('값을 15분짜리 태그 캐시에 두고 화면과 같은 태그를 쓴다', async () => {
        loadMock.mockResolvedValue(OUTLOOK);

        expect(await getExpectationsOutlookStatic()).toEqual(OUTLOOK);

        expect(unstableCacheCalls).toHaveLength(1);
        expect(unstableCacheCalls[0]?.options).toEqual({
            revalidate: 900,
            tags: [MARKET_EXPECTATIONS_CACHE_TAG],
        });
        expect(unstableCacheCalls[0]?.keyParts).toContain('rel-test-1');
    });

    it('보여 줄 것이 없으면 null이고 캐시 안쪽에서 던져 저장하지 않는다', async () => {
        loadMock.mockResolvedValue(null);

        await expect(getExpectationsOutlookStatic()).resolves.toBeNull();
    });

    it('읽기 실패는 호출한 도구가 처리하도록 그대로 던진다', async () => {
        loadMock.mockRejectedValue(new Error('redis down'));

        await expect(getExpectationsOutlookStatic()).rejects.toThrow(
            'redis down'
        );
    });

    it('오프라인 빌드에서는 저장소를 읽지 않는다', async () => {
        isOfflineBuildMock.mockReturnValue(true);

        expect(await getExpectationsOutlookStatic()).toBeNull();
        expect(loadMock).not.toHaveBeenCalled();
    });
});
