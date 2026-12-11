const mocks = vi.hoisted(() => ({
    isOfflineBuild: vi.fn(),
    read: vi.fn(),
    revalidateTag: vi.fn(),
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
vi.mock('@/entities/market-expectations/api/issueOddsStore', () => ({
    redisIssueOddsStore: { read: mocks.read },
}));
vi.mock('next/cache', () => ({
    revalidateTag: mocks.revalidateTag,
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
import {
    ISSUE_ODDS_CACHE_SECONDS,
    ISSUE_ODDS_EXPECTATIONS_CACHE_SECONDS,
    loadIssueOddsLinksForExpectationsStatic,
    loadIssueOddsLinksStatic,
    revalidateIssueOdds,
} from '@/entities/market-expectations/api/issueOddsStaticCache';

const LINK = {
    source: 'kalshi',
    subject: 'event-shutdown:2026-12-12',
    question: 'Government shutdown on Dec 12, 2026?',
    score: 2,
};

beforeEach(() => {
    vi.clearAllMocks();
    mocks.cacheCalls.length = 0;
    mocks.isOfflineBuild.mockReturnValue(false);
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('loadIssueOddsLinksStatic', () => {
    it('이슈 페이지와 같은 수명과 이슈별 태그로 캐시하고 이은 시장을 돌려준다', async () => {
        mocks.read.mockResolvedValue({ updatedAt: 'x', links: [LINK] });

        expect(await loadIssueOddsLinksStatic('us-shutdown')).toEqual([LINK]);
        expect(mocks.read).toHaveBeenCalledWith('us-shutdown');
        expect(mocks.cacheCalls).toEqual([
            {
                keyParts: ['issue-odds', 'issue', 'us-shutdown', 'rel-test-1'],
                options: {
                    revalidate: ISSUE_ODDS_CACHE_SECONDS,
                    tags: ['issue-odds:us-shutdown'],
                },
            },
        ]);
        expect(ISSUE_ODDS_CACHE_SECONDS).toBe(1800);
    });

    it('이음이 없으면 빈 목록이다(빈 값도 캐시에 저장된다)', async () => {
        mocks.read.mockResolvedValue(null);

        expect(await loadIssueOddsLinksStatic('none')).toEqual([]);
        expect(mocks.cacheCalls).toHaveLength(1);
    });

    it('오프라인 빌드에서는 저장소를 읽지 않는다', async () => {
        mocks.isOfflineBuild.mockReturnValue(true);

        expect(await loadIssueOddsLinksStatic('offline')).toEqual([]);
        expect(mocks.read).not.toHaveBeenCalled();
    });

    it('읽기가 던지면 빈 목록이고 이슈 페이지를 막지 않는다', async () => {
        mocks.read.mockRejectedValue(new Error('redis down'));

        expect(await loadIssueOddsLinksStatic('boom')).toEqual([]);
        expect(console.error).toHaveBeenCalled();
    });
});

describe('loadIssueOddsLinksForExpectationsStatic', () => {
    it('시장 기대 페이지와 같은 3600초 수명으로, 같은 이슈별 태그로 캐시한다(페이지 주기를 끌어내리지 않는다)', async () => {
        mocks.read.mockResolvedValue({ updatedAt: 'x', links: [LINK] });

        expect(
            await loadIssueOddsLinksForExpectationsStatic('us-shutdown-1h')
        ).toEqual([LINK]);
        expect(mocks.cacheCalls).toEqual([
            {
                keyParts: [
                    'issue-odds',
                    'expectations',
                    'us-shutdown-1h',
                    'rel-test-1',
                ],
                options: {
                    revalidate: ISSUE_ODDS_EXPECTATIONS_CACHE_SECONDS,
                    tags: ['issue-odds:us-shutdown-1h'],
                },
            },
        ]);
        expect(ISSUE_ODDS_EXPECTATIONS_CACHE_SECONDS).toBe(3600);
    });

    it('읽기가 던지면 빈 목록이다', async () => {
        mocks.read.mockRejectedValue(new Error('redis down'));

        expect(
            await loadIssueOddsLinksForExpectationsStatic('boom-1h')
        ).toEqual([]);
    });
});

describe('revalidateIssueOdds', () => {
    it('그 이슈의 태그만 무효화한다', () => {
        revalidateIssueOdds('us-shutdown');

        expect(mocks.revalidateTag).toHaveBeenCalledTimes(1);
        expect(mocks.revalidateTag).toHaveBeenCalledWith(
            'issue-odds:us-shutdown',
            'max'
        );
    });
});
