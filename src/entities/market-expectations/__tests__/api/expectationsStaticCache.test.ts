const { isOfflineBuildMock, unstableCacheCalls } = vi.hoisted(() => ({
    isOfflineBuildMock: vi.fn(),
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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readExpectationsThroughCache } from '@/entities/market-expectations/api/expectationsStaticCache';
import type { ExpectationsDisplay } from '@/entities/market-expectations/lib/displayModel';
import { MARKET_EXPECTATIONS_CACHE_TAG } from '@/entities/market-expectations/lib/expectationsCacheTag';
import { SECONDS_PER_HOUR } from '@/shared/config/time';

const DISPLAY: ExpectationsDisplay = {
    asOf: '2026-12-10T11:00:00.000Z',
    headline: [],
    sections: [
        {
            id: 'bonds',
            rows: [],
            asOf: '2026-12-10T11:00:00.000Z',
            currentTarget: null,
        },
    ],
    trackRecord: null,
    titleFact: null,
    indexable: false,
};

beforeEach(() => {
    isOfflineBuildMock.mockReturnValue(false);
    unstableCacheCalls.length = 0;
    vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
    vi.restoreAllMocks();
});

describe('readExpectationsThroughCache', () => {
    it('구역이 있으면 found이고 한 시간짜리 태그 캐시에 둔다', async () => {
        const load = await readExpectationsThroughCache(async () => DISPLAY);

        expect(load).toEqual({ status: 'found', value: DISPLAY });
        expect(unstableCacheCalls).toEqual([
            {
                keyParts: [
                    MARKET_EXPECTATIONS_CACHE_TAG,
                    'display',
                    'rel-test-1',
                ],
                options: {
                    revalidate: SECONDS_PER_HOUR,
                    tags: [MARKET_EXPECTATIONS_CACHE_TAG],
                },
            },
        ]);
    });

    it('구역이 하나도 없으면 missing이다(캐시 안에서 던져 저장되지 않는다)', async () => {
        const load = await readExpectationsThroughCache(async () => ({
            ...DISPLAY,
            sections: [],
        }));

        expect(load).toEqual({ status: 'missing' });
        expect(console.error).not.toHaveBeenCalled();
    });

    it('읽기가 던지면 degraded이고 로그를 남긴다', async () => {
        const load = await readExpectationsThroughCache(async () => {
            throw new Error('redis down');
        });

        expect(load).toEqual({ status: 'degraded' });
        expect(console.error).toHaveBeenCalledWith(
            '[market-expectations] display read failed:',
            expect.anything()
        );
    });

    it('오프라인 빌드는 읽지 않고 degraded다', async () => {
        isOfflineBuildMock.mockReturnValue(true);
        const read = vi.fn(async () => DISPLAY);

        expect(await readExpectationsThroughCache(read)).toEqual({
            status: 'degraded',
        });
        expect(read).not.toHaveBeenCalled();
    });
});
