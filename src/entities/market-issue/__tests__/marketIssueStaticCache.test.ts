const {
    getDatabaseClientMock,
    isOfflineBuildMock,
    findBySlug,
    listIssueArticles,
    listActivePublic,
    listPublicSince,
    listPublicFirstSeenBetween,
    listPublicSlugs,
} = vi.hoisted(() => ({
    getDatabaseClientMock: vi.fn(),
    isOfflineBuildMock: vi.fn(),
    findBySlug: vi.fn(),
    listIssueArticles: vi.fn(),
    listActivePublic: vi.fn(),
    listPublicSince: vi.fn(),
    listPublicFirstSeenBetween: vi.fn(),
    listPublicSlugs: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: getDatabaseClientMock,
}));
vi.mock('@/shared/api/offlineBuild', () => ({
    isOfflineBuild: isOfflineBuildMock,
}));
vi.mock('@/shared/config/release', () => ({ RELEASE_ID: 'rel-test-1' }));
vi.mock('../api/marketIssueRepository', () => ({
    DrizzleMarketIssueRepository: class {
        findBySlug = findBySlug;
        listIssueArticles = listIssueArticles;
        listActivePublic = listActivePublic;
        listPublicSince = listPublicSince;
        listPublicFirstSeenBetween = listPublicFirstSeenBetween;
        listPublicSlugs = listPublicSlugs;
    },
}));
// `unstable_cache`는 Next 요청 스코프 밖에서 쓸 수 없다 — 데이터 캐시의 JSON 저장만 흉내 내 통과시키고 키·옵션을 단언용으로
// 남긴다. 안쪽 함수가 던지면 아무것도 저장되지 않고 그대로 전파된다.
const { unstableCacheCalls, revalidateTagMock } = vi.hoisted(() => ({
    revalidateTagMock: vi.fn(),
    unstableCacheCalls: [] as {
        keyParts: readonly string[];
        options: { revalidate: number; tags: string[] };
    }[],
}));
vi.mock('next/cache', () => ({
    revalidateTag: revalidateTagMock,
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
import {
    ISSUE_SLUG,
    issueRecord,
    timelineArticles,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import {
    SECONDS_PER_DAY,
    SECONDS_PER_HOUR,
    SECONDS_PER_QUARTER_DAY,
} from '@/shared/config/time';
import {
    ISSUE_LIST_CACHE_SECONDS,
    MARKET_ISSUE_PAGE_CACHE_SECONDS,
    loadActiveIssueSummaries,
    loadActiveIssuesStatic,
    loadIssuePageStatic,
    loadIssueMonthStatic,
    loadIssueSitemapItemsStatic,
    loadAllIssueMonthStatic,
    loadAllPublicIssueListStatic,
    loadPublicIssueListStatic,
    loadPublicIssueSlugSet,
    loadPublicIssueSlugsStatic,
    revalidateMarketIssue,
    revalidateMarketIssueList,
} from '../api/marketIssueStaticCache';
import {
    MARKET_ISSUES_CACHE_TAG,
    marketIssueCacheTag,
} from '../lib/issueCacheTags';

beforeEach(() => {
    vi.clearAllMocks();
    unstableCacheCalls.length = 0;
    isOfflineBuildMock.mockReturnValue(false);
    getDatabaseClientMock.mockReturnValue({ db: {} });
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe('revalidateMarketIssue', () => {
    it('그 이슈의 페이지 태그와 목록 태그를 함께 무효화한다', () => {
        revalidateMarketIssue(ISSUE_SLUG);

        expect(revalidateTagMock).toHaveBeenCalledWith(
            `market-issue:${ISSUE_SLUG}`,
            'max'
        );
        expect(revalidateTagMock).toHaveBeenCalledWith('market-issues', 'max');
        expect(revalidateTagMock).toHaveBeenCalledTimes(2);
    });

    it('목록 무효화는 목록 태그만 건드린다(이슈 페이지는 그대로 둔다)', () => {
        revalidateMarketIssueList();

        expect(revalidateTagMock).toHaveBeenCalledTimes(1);
        expect(revalidateTagMock).toHaveBeenCalledWith(
            MARKET_ISSUES_CACHE_TAG,
            'max'
        );
    });
});

describe('loadIssuePageStatic', () => {
    it('공개 이슈는 기사와 함께 found이고 이슈 태그·30분 수명으로 캐시한다', async () => {
        findBySlug.mockResolvedValue(issueRecord());
        listIssueArticles.mockResolvedValue(timelineArticles(5));

        const load = await loadIssuePageStatic(ISSUE_SLUG);

        expect(load.status).toBe('found');
        if (load.status !== 'found') return;
        expect(load.value.issue.slug).toBe(ISSUE_SLUG);
        expect(load.value.articles).toHaveLength(5);
        expect(unstableCacheCalls).toHaveLength(1);
        expect(unstableCacheCalls[0]).toMatchObject({
            keyParts: ['market-issues', 'page', ISSUE_SLUG, 'rel-test-1'],
            options: {
                revalidate: MARKET_ISSUE_PAGE_CACHE_SECONDS,
                tags: [marketIssueCacheTag(ISSUE_SLUG)],
            },
        });
    });

    it('이슈가 없으면 missing이다', async () => {
        findBySlug.mockResolvedValue(null);

        await expect(loadIssuePageStatic('ghost-20261210')).resolves.toEqual({
            status: 'missing',
        });
        expect(listIssueArticles).not.toHaveBeenCalled();
    });

    it('판정만 통과하고 브리프가 없는 이슈는 missing이다(미검증은 숨긴다)', async () => {
        findBySlug.mockResolvedValue(unbriefedIssueRecord());

        await expect(
            loadIssuePageStatic('unbriefed-20261210')
        ).resolves.toEqual({ status: 'missing' });
        expect(listIssueArticles).not.toHaveBeenCalled();
    });

    it('후보(candidate)는 브리프가 있어도 missing이다', async () => {
        findBySlug.mockResolvedValue(issueRecord({ status: 'candidate' }));

        await expect(loadIssuePageStatic('cand-20261210')).resolves.toEqual({
            status: 'missing',
        });
    });

    it('발행 뒤 내려간(retired) 검증 이슈는 계속 found다', async () => {
        findBySlug.mockResolvedValue(issueRecord({ status: 'retired' }));
        listIssueArticles.mockResolvedValue([]);

        const load = await loadIssuePageStatic('retired-20261210');

        expect(load.status).toBe('found');
    });

    it.each(['A', 'a_b', 'a/b', '', 'x'.repeat(100)])(
        '모양이 틀린 슬러그(%j)는 DB를 읽지 않고 missing이다',
        async slug => {
            await expect(loadIssuePageStatic(slug)).resolves.toEqual({
                status: 'missing',
            });
            expect(getDatabaseClientMock).not.toHaveBeenCalled();
            expect(findBySlug).not.toHaveBeenCalled();
        }
    );

    it('DB가 던지면 degraded이고 로그를 남긴다(404로 굳히지 않는다)', async () => {
        findBySlug.mockRejectedValue(new Error('connection refused'));

        await expect(loadIssuePageStatic('boom-20261210')).resolves.toEqual({
            status: 'degraded',
        });
        expect(console.error).toHaveBeenCalled();
    });

    it('오프라인 빌드에서는 DB를 읽지 않고 degraded다', async () => {
        isOfflineBuildMock.mockReturnValue(true);

        await expect(loadIssuePageStatic('offline-20261210')).resolves.toEqual({
            status: 'degraded',
        });
        expect(getDatabaseClientMock).not.toHaveBeenCalled();
    });
});

describe('loadActiveIssuesStatic', () => {
    it('검증된 활성 이슈의 작은 모양만 담고, 목록 태그·24시간 수명으로 캐시한다', async () => {
        listActivePublic.mockResolvedValue([issueRecord()]);

        const load = await loadActiveIssuesStatic('us');

        expect(load).toEqual({
            status: 'found',
            value: [
                {
                    slug: ISSUE_SLUG,
                    titleKo: '미국 도매물가 급등',
                    summaryKo: issueRecord().summaryKo,
                    lastSeen: '2026-12-10T15:40:00.000Z',
                    indexable: true,
                },
            ],
        });
        // /news의 literal revalidate(24시간)보다 짧으면 그 페이지의 재생성 주기를 끌어내린다.
        expect(unstableCacheCalls[0]?.options).toEqual({
            revalidate: SECONDS_PER_DAY,
            tags: [MARKET_ISSUES_CACHE_TAG],
        });
        expect(SECONDS_PER_DAY).toBe(86_400);
        expect(listActivePublic).toHaveBeenCalledWith(
            'us',
            3,
            expect.any(Date)
        );
    });

    it('이슈가 없으면 빈 배열로 found이고, 캐시에는 { items: [] } 값이 저장된다(던지지 않는다)', async () => {
        listActivePublic.mockResolvedValue([]);

        await expect(loadActiveIssuesStatic('us')).resolves.toEqual({
            status: 'found',
            value: [],
        });
        expect(unstableCacheCalls).toHaveLength(1);
        expect(unstableCacheCalls[0]?.options.tags).toEqual([
            MARKET_ISSUES_CACHE_TAG,
        ]);
        expect(console.error).not.toHaveBeenCalled();
    });

    it('DB가 던지면 degraded이고 빈 배열(found)로 오인하지 않는다', async () => {
        listActivePublic.mockRejectedValue(new Error('db down'));

        await expect(loadActiveIssuesStatic('us')).resolves.toEqual({
            status: 'degraded',
        });
    });

    it('요약이 없는 행이 섞여 오면 그 행만 뺀다', async () => {
        listActivePublic.mockResolvedValue([
            unbriefedIssueRecord({ slug: 'no-brief-20261210' }),
            issueRecord(),
        ]);

        const load = await loadActiveIssuesStatic('us');

        expect(load.status === 'found' && load.value.map(i => i.slug)).toEqual([
            ISSUE_SLUG,
        ]);
    });
});

describe('loadActiveIssueSummaries', () => {
    it('읽으면 이슈 배열을 준다', async () => {
        listActivePublic.mockResolvedValue([issueRecord()]);

        await expect(loadActiveIssueSummaries('us')).resolves.toHaveLength(1);
    });

    it('없거나 읽지 못하면 빈 배열이다(띠만 빠진다)', async () => {
        listActivePublic.mockResolvedValue([]);
        await expect(loadActiveIssueSummaries('us')).resolves.toEqual([]);

        listActivePublic.mockRejectedValue(new Error('db'));
        await expect(loadActiveIssueSummaries('us')).resolves.toEqual([]);
    });
});

describe('loadPublicIssueSlugsStatic', () => {
    it('공개 슬러그를 목록 태그·24시간 수명으로 캐시한다(띠가 놓인 페이지의 주기를 끌어내리지 않는다)', async () => {
        listPublicSlugs.mockResolvedValue([ISSUE_SLUG, 'retired-20261201']);

        await expect(loadPublicIssueSlugsStatic('us')).resolves.toEqual({
            status: 'found',
            value: [ISSUE_SLUG, 'retired-20261201'],
        });
        expect(unstableCacheCalls[0]?.options).toEqual({
            revalidate: SECONDS_PER_DAY,
            tags: [MARKET_ISSUES_CACHE_TAG],
        });
    });

    it('읽으면 집합이고, 읽지 못하면 null이다(빈 집합으로 오인하지 않는다)', async () => {
        listPublicSlugs.mockResolvedValue([ISSUE_SLUG]);
        await expect(loadPublicIssueSlugSet('us')).resolves.toEqual(
            new Set([ISSUE_SLUG])
        );

        listPublicSlugs.mockRejectedValue(new Error('db'));
        await expect(loadPublicIssueSlugSet('us')).resolves.toBeNull();
    });

    it('공개 이슈가 하나도 없으면 빈 집합이다', async () => {
        listPublicSlugs.mockResolvedValue([]);

        await expect(loadPublicIssueSlugSet('us')).resolves.toEqual(new Set());
    });
});

describe('loadIssueSitemapItemsStatic', () => {
    it('색인 대상만 담고 키에 기준 날짜를 넣는다', async () => {
        listPublicSince.mockResolvedValue([
            issueRecord({ slug: 'ok-20261210' }),
            issueRecord({ slug: 'thin-20261210', outletCount: 2 }),
            unbriefedIssueRecord({ slug: 'unbriefed-20261210' }),
        ]);

        const load = await loadIssueSitemapItemsStatic('us', '2026-09-11');

        expect(load).toEqual({
            status: 'found',
            value: [
                {
                    slug: 'ok-20261210',
                    lastSeen: '2026-12-10T15:40:00.000Z',
                    modifiedAt: '2026-12-10T15:40:00.000Z',
                },
            ],
        });
        expect(unstableCacheCalls[0]?.keyParts).toContain('2026-09-11');
        // 사이트맵 목록은 자기 수명(6시간)을 유지한다.
        expect(unstableCacheCalls[0]?.options.revalidate).toBe(
            SECONDS_PER_QUARTER_DAY
        );
        expect(listPublicSince).toHaveBeenCalledWith(
            'us',
            new Date('2026-09-11T00:00:00Z'),
            500
        );
    });

    it('색인 대상이 하나도 없으면 빈 배열로 found이고 저장된다', async () => {
        listPublicSince.mockResolvedValue([issueRecord({ outletCount: 1 })]);

        await expect(
            loadIssueSitemapItemsStatic('us', '2026-09-12')
        ).resolves.toEqual({ status: 'found', value: [] });
        expect(unstableCacheCalls).toHaveLength(1);
    });
});

describe('시장별 읽기: 한국 이슈가 미국 화면에 오르지 않는다', () => {
    it('활성 이슈는 요청한 시장으로만 읽고 캐시 키에 시장이 들어 있다', async () => {
        listActivePublic.mockResolvedValue([]);

        await loadActiveIssuesStatic('kr');
        await loadActiveIssuesStatic('us');

        expect(listActivePublic.mock.calls.map(call => call[0])).toEqual([
            'kr',
            'us',
        ]);
        expect(unstableCacheCalls[0]?.keyParts).toContain('kr');
        expect(unstableCacheCalls[1]?.keyParts).toContain('us');
        expect(unstableCacheCalls[0]?.keyParts).not.toEqual(
            unstableCacheCalls[1]?.keyParts
        );
    });

    it('공개 슬러그와 사이트맵 목록도 시장을 명시해 읽고 키가 갈린다', async () => {
        listPublicSlugs.mockResolvedValue([]);
        listPublicSince.mockResolvedValue([]);

        await loadPublicIssueSlugsStatic('kr');
        await loadIssueSitemapItemsStatic('kr', '2026-12-01');

        expect(listPublicSlugs).toHaveBeenCalledWith('kr', expect.any(Number));
        expect(listPublicSince).toHaveBeenCalledWith(
            'kr',
            new Date('2026-12-01T00:00:00Z'),
            500
        );
        expect(unstableCacheCalls[0]?.keyParts).toContain('kr');
        expect(unstableCacheCalls[1]?.keyParts).toContain('kr');
    });
});

describe('loadPublicIssueListStatic', () => {
    it('한 시장의 공개 이슈를 가벼운 목록으로 읽고 시장을 붙이며 목록 태그·1시간 수명으로 캐시한다', async () => {
        listPublicSince.mockResolvedValue([
            issueRecord(),
            issueRecord({ slug: 'b-20261209', articleCount: 4 }),
        ]);

        const load = await loadPublicIssueListStatic('kr');

        expect(load.status).toBe('found');
        if (load.status !== 'found') return;
        expect(
            load.value.map(item => [item.slug, item.market, item.indexable])
        ).toEqual([
            [ISSUE_SLUG, 'kr', true],
            ['b-20261209', 'kr', false],
        ]);
        expect(load.value[0]).not.toHaveProperty('verification');
        expect(unstableCacheCalls[0]).toMatchObject({
            keyParts: ['market-issues', 'list', 'kr', '1000', 'rel-test-1'],
            options: {
                revalidate: ISSUE_LIST_CACHE_SECONDS,
                tags: [MARKET_ISSUES_CACHE_TAG],
            },
        });
        expect(listPublicSince).toHaveBeenCalledWith('kr', new Date(0), 1000);
    });

    it('시장마다 따로 읽고 캐시 키가 갈린다(한국 이슈가 미국 목록에 오르지 않는다)', async () => {
        listPublicSince.mockResolvedValue([]);

        await loadPublicIssueListStatic('us');
        await loadPublicIssueListStatic('kr');

        expect(listPublicSince.mock.calls.map(call => call[0])).toEqual([
            'us',
            'kr',
        ]);
        expect(unstableCacheCalls[0]?.keyParts).not.toEqual(
            unstableCacheCalls[1]?.keyParts
        );
    });

    it('미검증 행은 저장소가 잘못 줘도 목록에 오르지 않는다', async () => {
        listPublicSince.mockResolvedValue([unbriefedIssueRecord()]);

        await expect(loadPublicIssueListStatic('us')).resolves.toEqual({
            status: 'found',
            value: [],
        });
    });

    it('수명은 이슈 목록 페이지의 revalidate(3600)와 같다', () => {
        expect(ISSUE_LIST_CACHE_SECONDS).toBe(SECONDS_PER_HOUR);
    });

    it('DB 오류는 degraded다', async () => {
        listPublicSince.mockRejectedValue(new Error('db down'));

        await expect(loadPublicIssueListStatic('us')).resolves.toEqual({
            status: 'degraded',
        });
    });
});

describe('loadIssueMonthStatic', () => {
    it('목록의 상한과 무관하게 그 달의 범위(UTC, 처음 보도된 시각)를 직접 읽는다', async () => {
        listPublicFirstSeenBetween.mockResolvedValue([issueRecord()]);

        const load = await loadIssueMonthStatic('kr', 2026, 12);

        expect(listPublicFirstSeenBetween).toHaveBeenCalledWith(
            'kr',
            new Date('2026-12-01T00:00:00Z'),
            new Date('2027-01-01T00:00:00Z'),
            1000
        );
        expect(listPublicSince).not.toHaveBeenCalled();
        expect(load).toMatchObject({
            status: 'found',
            value: [{ slug: ISSUE_SLUG, market: 'kr' }],
        });
        expect(unstableCacheCalls[0]).toMatchObject({
            keyParts: [
                'market-issues',
                'month',
                'kr',
                '2026-12',
                '1000',
                'rel-test-1',
            ],
            options: {
                revalidate: ISSUE_LIST_CACHE_SECONDS,
                tags: [MARKET_ISSUES_CACHE_TAG],
            },
        });
    });

    it('미검증 행은 저장소가 잘못 줘도 보관함에 오르지 않는다', async () => {
        listPublicFirstSeenBetween.mockResolvedValue([unbriefedIssueRecord()]);

        await expect(loadIssueMonthStatic('us', 2026, 12)).resolves.toEqual({
            status: 'found',
            value: [],
        });
    });

    it('달과 시장이 다르면 캐시 항목이 다르다', async () => {
        listPublicFirstSeenBetween.mockResolvedValue([]);

        await loadIssueMonthStatic('us', 2026, 11);
        await loadIssueMonthStatic('us', 2026, 12);
        await loadIssueMonthStatic('kr', 2026, 12);

        const keys = unstableCacheCalls.map(call => call.keyParts.join('|'));
        expect(new Set(keys).size).toBe(3);
    });

    it('이슈가 없는 달은 빈 배열로 found이고, DB 오류는 degraded다', async () => {
        listPublicFirstSeenBetween.mockResolvedValueOnce([]);
        await expect(loadIssueMonthStatic('us', 2026, 12)).resolves.toEqual({
            status: 'found',
            value: [],
        });

        listPublicFirstSeenBetween.mockRejectedValueOnce(new Error('db down'));
        await expect(loadIssueMonthStatic('us', 2026, 11)).resolves.toEqual({
            status: 'degraded',
        });
    });
});

describe('두 시장을 합친 읽기', () => {
    const usIssue = () => issueRecord({ slug: 'us-a-20261210' });
    const krIssue = () => issueRecord({ slug: 'kr-b-20261210' });

    describe('loadAllPublicIssueListStatic', () => {
        it('미국 목록 뒤에 한국 목록을 이어 시장을 붙여 돌려준다', async () => {
            listPublicSince.mockImplementation(async (market: string) =>
                market === 'us' ? [usIssue()] : [krIssue()]
            );

            const load = await loadAllPublicIssueListStatic();

            expect(load.status).toBe('found');
            if (load.status !== 'found') return;
            expect(load.value.map(item => [item.slug, item.market])).toEqual([
                ['us-a-20261210', 'us'],
                ['kr-b-20261210', 'kr'],
            ]);
        });

        it.each(['us', 'kr'] as const)(
            '%s 읽기만 실패해도 한 시장만 빠진 목록을 내지 않고 degraded다',
            async failing => {
                listPublicSince.mockImplementation(async (market: string) => {
                    if (market === failing) throw new Error('db down');
                    return [usIssue()];
                });

                await expect(loadAllPublicIssueListStatic()).resolves.toEqual({
                    status: 'degraded',
                });
            }
        );
    });

    describe('loadAllIssueMonthStatic', () => {
        it('두 시장의 그 달 보관함을 미국 먼저 이어 돌려주고 같은 달을 읽는다', async () => {
            listPublicFirstSeenBetween.mockImplementation(
                async (market: string) =>
                    market === 'us' ? [usIssue()] : [krIssue()]
            );

            const load = await loadAllIssueMonthStatic(2026, 11);

            expect(load.status).toBe('found');
            if (load.status !== 'found') return;
            expect(load.value.map(item => [item.slug, item.market])).toEqual([
                ['us-a-20261210', 'us'],
                ['kr-b-20261210', 'kr'],
            ]);
            expect(listPublicFirstSeenBetween).toHaveBeenCalledWith(
                'kr',
                new Date('2026-11-01T00:00:00Z'),
                new Date('2026-12-01T00:00:00Z'),
                // 목록 상한(소스의 비공개 `ISSUE_LIST_LIMIT`)이다. 월별 읽기가 같은 상한을 넘기는지 값으로 못 박는다.
                1000
            );
        });

        it.each(['us', 'kr'] as const)(
            '%s 읽기만 실패해도 degraded다',
            async failing => {
                listPublicFirstSeenBetween.mockImplementation(
                    async (market: string) => {
                        if (market === failing) throw new Error('db down');
                        return [usIssue()];
                    }
                );

                await expect(
                    loadAllIssueMonthStatic(2026, 12)
                ).resolves.toEqual({ status: 'degraded' });
            }
        );
    });
});
