const mocks = vi.hoisted(() => ({
    isOfflineBuild: vi.fn(),
    assemble: vi.fn(),
    cacheCalls: [] as {
        keyParts: readonly string[];
        options: { revalidate: number; tags: string[] };
    }[],
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/api/offlineBuild', () => ({
    isOfflineBuild: mocks.isOfflineBuild,
}));
vi.mock('@/shared/config/release', () => ({ RELEASE_ID: 'rel-test-1' }));
vi.mock('react', async importOriginal => ({
    ...(await importOriginal<typeof import('react')>()),
    cache: <T>(fn: T) => fn,
}));
vi.mock('@/entities/market-expectations/api/liveExpectationsSource', () => ({
    liveExpectationsSource: { marker: 'live' },
}));
vi.mock(
    '@/entities/market-expectations/lib/assembleExpectationsDisplay',
    () => ({
        assembleExpectationsDisplay: mocks.assemble,
    })
);
vi.mock('next/cache', () => ({
    unstable_cache:
        <T>(
            fn: () => Promise<T>,
            keyParts: readonly string[],
            options: { revalidate: number; tags: string[] }
        ) =>
        async (): Promise<T> => {
            mocks.cacheCalls.push({ keyParts, options });
            return JSON.parse(JSON.stringify(await fn())) as T;
        },
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCalendarHintsStatic } from '@/entities/market-expectations/api/calendarHintsStaticCache';
import { buildExpectationsDisplay } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import { SECONDS_PER_DAY } from '@/shared/config/time';
import { fullInput } from '../fixtures/displayFixtures';

beforeEach(() => {
    vi.clearAllMocks();
    mocks.cacheCalls.length = 0;
    mocks.isOfflineBuild.mockReturnValue(false);
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('loadCalendarHintsStatic', () => {
    it('/economy 페이지와 같은 24시간 수명으로 시장 기대 태그를 달아 캐시한다(페이지 주기를 끌어내리지 않는다)', async () => {
        mocks.assemble.mockResolvedValue(buildExpectationsDisplay(fullInput()));

        const hints = await loadCalendarHintsStatic();

        expect(hints.length).toBeGreaterThan(0);
        expect(mocks.cacheCalls).toEqual([
            {
                keyParts: [
                    'market-expectations',
                    'calendar-hints',
                    'rel-test-1',
                ],
                options: {
                    revalidate: SECONDS_PER_DAY,
                    tags: ['market-expectations'],
                },
            },
        ]);
    });

    it('붙일 줄이 없으면 빈 배열이고 오류로 기록하지 않는다', async () => {
        mocks.assemble.mockResolvedValue({
            ...buildExpectationsDisplay(fullInput()),
            sections: [],
        });

        expect(await loadCalendarHintsStatic()).toEqual([]);
        expect(console.error).not.toHaveBeenCalled();
    });

    it('읽기가 던지면 빈 배열이고 페이지를 막지 않는다', async () => {
        mocks.assemble.mockRejectedValue(new Error('redis down'));

        expect(await loadCalendarHintsStatic()).toEqual([]);
        expect(console.error).toHaveBeenCalled();
    });

    it('오프라인 빌드에서는 읽지 않는다', async () => {
        mocks.isOfflineBuild.mockReturnValue(true);

        expect(await loadCalendarHintsStatic()).toEqual([]);
        expect(mocks.assemble).not.toHaveBeenCalled();
    });
});
