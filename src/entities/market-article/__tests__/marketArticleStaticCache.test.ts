const {
    getDatabaseClientMock,
    isOfflineBuildMock,
    findBySlug,
    findPreopenBySlug,
    findKrCloseBySlug,
    findKrPreopenBySlug,
    listRecent,
    listIndexableSince,
    findAdjacentIndexable,
    listByDateRange,
    listMonthCounts,
} = vi.hoisted(() => ({
    getDatabaseClientMock: vi.fn(),
    isOfflineBuildMock: vi.fn(),
    findBySlug: vi.fn(),
    findPreopenBySlug: vi.fn(),
    findKrCloseBySlug: vi.fn(),
    findKrPreopenBySlug: vi.fn(),
    listRecent: vi.fn(),
    listIndexableSince: vi.fn(),
    findAdjacentIndexable: vi.fn(),
    listByDateRange: vi.fn(),
    listMonthCounts: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: getDatabaseClientMock,
}));
vi.mock('@/shared/api/offlineBuild', () => ({
    isOfflineBuild: isOfflineBuildMock,
}));
vi.mock('@/shared/config/release', () => ({ RELEASE_ID: 'rel-test-1' }));
vi.mock('../api/marketArticleRepository', () => ({
    DrizzleMarketArticleRepository: class {
        findBySlug = findBySlug;
        findPreopenBySlug = findPreopenBySlug;
        findKrCloseBySlug = findKrCloseBySlug;
        findKrPreopenBySlug = findKrPreopenBySlug;
        listRecent = listRecent;
        listIndexableSince = listIndexableSince;
        findAdjacentIndexable = findAdjacentIndexable;
        listByDateRange = listByDateRange;
        listMonthCounts = listMonthCounts;
    },
}));
// `unstable_cache`는 Next 요청 스코프 밖에서 쓸 수 없다 — 데이터 캐시의 JSON 저장만 흉내 내 통과시키고
// 키·옵션을 단언용으로 남긴다. 안쪽 함수가 던지면 아무것도 저장되지 않고 그대로 전파된다.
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
import { MARKET_ARTICLE_SITEMAP_DAYS } from '@/shared/config/marketArticle';
import { SECONDS_PER_DAY, SECONDS_PER_HOUR } from '@/shared/config/time';
import {
    MARKET_ARTICLE_CACHE_TAG,
    MARKET_ARTICLE_LIST_LIMIT,
    loadIndexableArticleEntriesStatic,
    loadIndexableKrArticleEntriesStatic,
    loadIndexableKrPreopenEntriesStatic,
    loadIndexablePreopenEntriesStatic,
    loadKrMarketArticleStatic,
    loadKrMarketPreopenArticleStatic,
    loadAdjacentArticlesStatic,
    loadLatestArticleLinkStatic,
    loadLatestIndexableKrArticleStatic,
    loadMarketArticleStatic,
    loadMonthArticlesStatic,
    loadMonthCountsStatic,
    loadMarketPreopenArticleStatic,
    loadRecentKrArticlesStatic,
    loadRecentKrPreopenArticlesStatic,
    loadRecentMarketArticlesStatic,
    loadRecentPreopenArticlesStatic,
    marketArticleDateTag,
    marketPreopenDateTag,
    revalidateMarketArticle,
} from '../api/marketArticleStaticCache';
import type {
    KrCloseArticleRecord,
    KrPreopenArticleRecord,
    MarketArticleListItem,
    MarketArticleRecord,
    PreopenArticleRecord,
} from '../model';
import {
    KR_LONG_NARRATIVE,
    buildKrCloseSnapshot,
    buildKrPreopenSnapshot,
} from './fixtures/krSnapshots';
import {
    FIXTURE_NARRATIVE,
    FIXTURE_SOURCES,
    buildUsCloseSnapshot,
} from './fixtures/usCloseSnapshot';
import {
    FIXTURE_PREOPEN_NARRATIVE,
    buildUsPreopenSnapshot,
} from './fixtures/usPreopenSnapshot';

const RECORD: MarketArticleRecord = {
    id: '7d9f3c52-3b8f-4a4e-8c0e-2f6a1b9d4e10',
    kind: 'close',
    market: 'us',
    slug: '2026-12-09',
    sessionDate: '2026-12-09',
    locale: 'ko',
    title: '12월 9일 미국 증시 마감',
    summary: FIXTURE_NARRATIVE.summary,
    narrative: FIXTURE_NARRATIVE,
    data: buildUsCloseSnapshot(),
    sources: FIXTURE_SOURCES,
    status: 'published',
    verification: { attempts: [] },
    model: 'deepseek-v4.1-pro',
    promptVersion: 'market-wrap-1',
    indexable: true,
    attempts: 1,
    publishedAt: '2026-12-09T21:41:07.123Z',
    createdAt: '2026-12-09T21:40:00.000Z',
    updatedAt: '2026-12-09T21:41:07.500Z',
};

const LIST_ITEM: MarketArticleListItem = {
    id: RECORD.id,
    kind: 'close',
    market: 'us',
    slug: '2026-12-09',
    sessionDate: '2026-12-09',
    locale: 'ko',
    title: RECORD.title,
    summary: RECORD.summary,
    narrative: RECORD.narrative,
    status: 'published',
    model: RECORD.model,
    promptVersion: RECORD.promptVersion,
    indexable: true,
    attempts: 1,
    publishedAt: RECORD.publishedAt,
    updatedAt: RECORD.updatedAt,
};

let errorLog: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
    vi.clearAllMocks();
    unstableCacheCalls.length = 0;
    isOfflineBuildMock.mockReturnValue(false);
    getDatabaseClientMock.mockReturnValue({ db: {} });
    errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
    errorLog.mockRestore();
});

describe('marketArticleDateTag', () => {
    it('전체 태그 뒤에 시장과 날짜를 붙인다', () => {
        expect(MARKET_ARTICLE_CACHE_TAG).toBe('market-article');
        expect(marketArticleDateTag('2026-12-09')).toBe(
            'market-article:us:2026-12-09'
        );
    });
});

describe('marketPreopenDateTag', () => {
    it('같은 날짜의 마감 글 태그와 갈린다', () => {
        expect(marketPreopenDateTag('2026-12-10')).toBe(
            'market-article:us:2026-12-10:preopen'
        );
        expect(marketPreopenDateTag('2026-12-10')).not.toBe(
            marketArticleDateTag('2026-12-10')
        );
    });
});

describe('revalidateMarketArticle', () => {
    it('장 시작 전 글은 전체 태그와 장 시작 전 날짜 태그를 만료시키고 마감 글 태그는 건드리지 않는다', () => {
        revalidateMarketArticle('2026-12-10', 'preopen');
        expect(revalidateTagMock.mock.calls).toEqual([
            ['market-article', 'max'],
            ['market-article:us:2026-12-10:preopen', 'max'],
        ]);
    });

    it('전체 태그와 그 날짜 태그를 함께 만료시킨다', () => {
        revalidateMarketArticle('2026-12-09');
        expect(revalidateTagMock.mock.calls).toEqual([
            ['market-article', 'max'],
            ['market-article:us:2026-12-09', 'max'],
        ]);
    });
});

describe('loadMarketArticleStatic', () => {
    it.each(['abc', '2026-02-30', '2026-11-30', '2999-01-01'])(
        '잘못된 날짜 %j은 DB 없이 missing이다',
        async value => {
            await expect(loadMarketArticleStatic(value)).resolves.toEqual({
                status: 'missing',
            });
            expect(getDatabaseClientMock).not.toHaveBeenCalled();
            expect(unstableCacheCalls).toHaveLength(0);
        }
    );

    it('글을 찾으면 found로 돌려주고 한국어 미국 장 마감 키로 조회한다', async () => {
        findBySlug.mockResolvedValue(RECORD);
        await expect(loadMarketArticleStatic('2026-12-09')).resolves.toEqual({
            status: 'found',
            value: RECORD,
        });
        expect(findBySlug).toHaveBeenCalledWith({
            kind: 'close',
            market: 'us',
            slug: '2026-12-09',
            locale: 'ko',
        });
    });

    it('키에 릴리스 ID와 날짜를, 태그에 전체·날짜별 태그를, TTL에 24시간을 쓴다', async () => {
        findBySlug.mockResolvedValue(RECORD);
        await loadMarketArticleStatic('2026-12-08');
        const call = unstableCacheCalls[0];
        expect(call?.keyParts).toEqual([
            'market-article',
            'close',
            'us',
            'ko',
            '2026-12-08',
            'rel-test-1',
        ]);
        expect(call?.options.tags).toEqual([
            'market-article',
            'market-article:us:2026-12-08',
        ]);
        expect(call?.options.revalidate).toBe(SECONDS_PER_DAY);
    });

    it('글이 없으면 missing이다(DB 오류 로그도 없다)', async () => {
        findBySlug.mockResolvedValue(null);
        await expect(loadMarketArticleStatic('2026-12-07')).resolves.toEqual({
            status: 'missing',
        });
        expect(errorLog).not.toHaveBeenCalled();
    });

    it('DB 오류는 missing이 아니라 degraded다(404로 굳지 않게)', async () => {
        findBySlug.mockRejectedValue(new Error('connection reset'));
        await expect(loadMarketArticleStatic('2026-12-06')).resolves.toEqual({
            status: 'degraded',
        });
        expect(errorLog).toHaveBeenCalledTimes(1);
    });

    it('깨진 행(읽기 중 던짐)도 degraded다', async () => {
        findBySlug.mockRejectedValue(new Error('market_articles 행이 깨졌다'));
        await expect(loadMarketArticleStatic('2026-12-05')).resolves.toEqual({
            status: 'degraded',
        });
    });

    it('오프라인 빌드에서는 DB에 닿지 않고 degraded다', async () => {
        isOfflineBuildMock.mockReturnValue(true);
        await expect(loadMarketArticleStatic('2026-12-04')).resolves.toEqual({
            status: 'degraded',
        });
        expect(getDatabaseClientMock).not.toHaveBeenCalled();
        expect(unstableCacheCalls).toHaveLength(0);
    });
});

describe('loadRecentMarketArticlesStatic', () => {
    it('허브 목록 개수는 사이트맵 창(일)보다 작지 않다(세션은 하루 한 편이라 창 안의 글이 모두 목록에 든다)', () => {
        expect(MARKET_ARTICLE_LIST_LIMIT).toBeGreaterThanOrEqual(
            MARKET_ARTICLE_SITEMAP_DAYS
        );
    });

    it('목록을 찾으면 found로 돌려주고 TTL은 1시간·태그는 전체 태그뿐이다', async () => {
        listRecent.mockResolvedValue([LIST_ITEM]);
        await expect(loadRecentMarketArticlesStatic(60)).resolves.toEqual({
            status: 'found',
            value: [LIST_ITEM],
        });
        expect(listRecent).toHaveBeenCalledWith(60);
        const call = unstableCacheCalls[0];
        expect(call?.options.revalidate).toBe(SECONDS_PER_HOUR);
        expect(call?.options.tags).toEqual(['market-article']);
        expect(call?.keyParts).toEqual([
            'market-article',
            'recent',
            'close',
            'us',
            'ko',
            '60',
            'rel-test-1',
        ]);
    });

    it('limit이 다르면 키가 다르다', async () => {
        listRecent.mockResolvedValue([LIST_ITEM]);
        await loadRecentMarketArticlesStatic(7);
        await loadRecentMarketArticlesStatic(30);
        expect(unstableCacheCalls[0]?.keyParts).not.toEqual(
            unstableCacheCalls[1]?.keyParts
        );
    });

    it('글이 하나도 없으면 missing이다', async () => {
        listRecent.mockResolvedValue([]);
        await expect(loadRecentMarketArticlesStatic(61)).resolves.toEqual({
            status: 'missing',
        });
    });

    it('DB 오류는 degraded다', async () => {
        listRecent.mockRejectedValue(new Error('relation does not exist'));
        await expect(loadRecentMarketArticlesStatic(62)).resolves.toEqual({
            status: 'degraded',
        });
    });

    it('오프라인 빌드에서는 degraded다', async () => {
        isOfflineBuildMock.mockReturnValue(true);
        await expect(loadRecentMarketArticlesStatic(63)).resolves.toEqual({
            status: 'degraded',
        });
        expect(listRecent).not.toHaveBeenCalled();
    });
});

describe('loadIndexableArticleEntriesStatic', () => {
    const ENTRY = {
        slug: '2026-12-09',
        sessionDate: '2026-12-09',
        publishedAt: '2026-12-09T21:41:07.123Z',
        updatedAt: '2026-12-09T21:41:07.500Z',
    };

    it('색인 대상 목록을 found로 돌려주고 TTL 1시간·전체 태그·날짜가 든 키를 쓴다', async () => {
        listIndexableSince.mockResolvedValue([ENTRY]);
        await expect(
            loadIndexableArticleEntriesStatic('2026-10-11')
        ).resolves.toEqual({ status: 'found', value: [ENTRY] });
        expect(listIndexableSince).toHaveBeenCalledWith('2026-10-11');
        const call = unstableCacheCalls[0];
        expect(call?.options.revalidate).toBe(SECONDS_PER_HOUR);
        expect(call?.options.tags).toEqual(['market-article']);
        expect(call?.keyParts).toEqual([
            'market-article',
            'indexable',
            'close',
            'us',
            'ko',
            '2026-10-11',
            'rel-test-1',
        ]);
    });

    it('하나도 없으면 missing이고 DB 오류는 degraded다', async () => {
        listIndexableSince.mockResolvedValueOnce([]);
        await expect(
            loadIndexableArticleEntriesStatic('2026-10-12')
        ).resolves.toEqual({ status: 'missing' });
        listIndexableSince.mockRejectedValueOnce(new Error('connection reset'));
        await expect(
            loadIndexableArticleEntriesStatic('2026-10-13')
        ).resolves.toEqual({ status: 'degraded' });
    });
});

const PREOPEN_RECORD: PreopenArticleRecord = {
    ...RECORD,
    kind: 'preopen',
    slug: '2026-12-10',
    sessionDate: '2026-12-10',
    title: '12월 10일 미국 증시 개장 전',
    narrative: FIXTURE_PREOPEN_NARRATIVE,
    data: buildUsPreopenSnapshot(),
};

describe('loadMarketPreopenArticleStatic', () => {
    it('글을 찾으면 found로 돌려주고 한국어 미국 장 시작 전 키로 조회한다', async () => {
        findPreopenBySlug.mockResolvedValue(PREOPEN_RECORD);

        await expect(
            loadMarketPreopenArticleStatic('2026-12-10')
        ).resolves.toEqual({ status: 'found', value: PREOPEN_RECORD });
        expect(findPreopenBySlug).toHaveBeenCalledWith({
            market: 'us',
            slug: '2026-12-10',
            locale: 'ko',
        });
        // 마감 글을 읽는 경로는 건드리지 않는다.
        expect(findBySlug).not.toHaveBeenCalled();
    });

    it('키는 preopen 종류를 담고 태그는 전체·장 시작 전 날짜 태그, TTL은 24시간이다', async () => {
        findPreopenBySlug.mockResolvedValue(PREOPEN_RECORD);

        await loadMarketPreopenArticleStatic('2026-12-08');

        const call = unstableCacheCalls[0];
        expect(call?.keyParts).toEqual([
            'market-article',
            'preopen',
            'us',
            'ko',
            '2026-12-08',
            'rel-test-1',
        ]);
        expect(call?.options.tags).toEqual([
            'market-article',
            'market-article:us:2026-12-08:preopen',
        ]);
        expect(call?.options.revalidate).toBe(SECONDS_PER_DAY);
    });

    it.each(['abc', '2026-02-30', '2026-11-30', '2999-01-01'])(
        '잘못된 날짜 %j은 DB 없이 missing이다',
        async value => {
            await expect(
                loadMarketPreopenArticleStatic(value)
            ).resolves.toEqual({ status: 'missing' });
            expect(getDatabaseClientMock).not.toHaveBeenCalled();
        }
    );

    it('글이 없으면 missing, DB 오류는 degraded, 오프라인 빌드는 DB 없이 degraded다', async () => {
        findPreopenBySlug.mockResolvedValueOnce(null);
        await expect(
            loadMarketPreopenArticleStatic('2026-12-07')
        ).resolves.toEqual({ status: 'missing' });
        expect(errorLog).not.toHaveBeenCalled();

        findPreopenBySlug.mockRejectedValueOnce(new Error('connection reset'));
        await expect(
            loadMarketPreopenArticleStatic('2026-12-06')
        ).resolves.toEqual({ status: 'degraded' });

        getDatabaseClientMock.mockClear();
        isOfflineBuildMock.mockReturnValue(true);
        await expect(
            loadMarketPreopenArticleStatic('2026-12-05')
        ).resolves.toEqual({ status: 'degraded' });
        expect(getDatabaseClientMock).not.toHaveBeenCalled();
    });
});

describe('loadRecentPreopenArticlesStatic', () => {
    it('장 시작 전 범위로 목록을 읽고 키·TTL·태그가 마감 글 목록과 갈린다', async () => {
        listRecent.mockResolvedValue([{ ...LIST_ITEM, kind: 'preopen' }]);

        await expect(
            loadRecentPreopenArticlesStatic(60)
        ).resolves.toMatchObject({
            status: 'found',
        });

        expect(listRecent).toHaveBeenCalledWith(60, {
            kind: 'preopen',
            market: 'us',
            locale: 'ko',
        });
        const call = unstableCacheCalls[0];
        expect(call?.keyParts).toEqual([
            'market-article',
            'recent',
            'preopen',
            'us',
            'ko',
            '60',
            'rel-test-1',
        ]);
        expect(call?.options.revalidate).toBe(SECONDS_PER_HOUR);
        expect(call?.options.tags).toEqual(['market-article']);
    });

    it('글이 하나도 없으면 missing, DB 오류는 degraded다', async () => {
        listRecent.mockResolvedValueOnce([]);
        await expect(loadRecentPreopenArticlesStatic(61)).resolves.toEqual({
            status: 'missing',
        });
        listRecent.mockRejectedValueOnce(new Error('relation does not exist'));
        await expect(loadRecentPreopenArticlesStatic(62)).resolves.toEqual({
            status: 'degraded',
        });
    });
});

describe('loadIndexablePreopenEntriesStatic', () => {
    const ENTRY = {
        kind: 'preopen' as const,
        slug: '2026-12-10',
        sessionDate: '2026-12-10',
        publishedAt: '2026-12-10T13:21:00.000Z',
        updatedAt: '2026-12-10T13:21:30.000Z',
    };

    it('장 시작 전 범위로 색인 대상 목록을 읽고 키에 종류와 날짜가 든다', async () => {
        listIndexableSince.mockResolvedValue([ENTRY]);

        await expect(
            loadIndexablePreopenEntriesStatic('2026-10-11')
        ).resolves.toEqual({ status: 'found', value: [ENTRY] });

        expect(listIndexableSince).toHaveBeenCalledWith('2026-10-11', {
            kind: 'preopen',
            market: 'us',
            locale: 'ko',
        });
        expect(unstableCacheCalls[0]?.keyParts).toEqual([
            'market-article',
            'indexable',
            'preopen',
            'us',
            'ko',
            '2026-10-11',
            'rel-test-1',
        ]);
    });

    it('하나도 없으면 missing이고 DB 오류는 degraded다', async () => {
        listIndexableSince.mockResolvedValueOnce([]);
        await expect(
            loadIndexablePreopenEntriesStatic('2026-10-12')
        ).resolves.toEqual({ status: 'missing' });
        listIndexableSince.mockRejectedValueOnce(new Error('connection reset'));
        await expect(
            loadIndexablePreopenEntriesStatic('2026-10-13')
        ).resolves.toEqual({ status: 'degraded' });
    });
});

describe('loadLatestArticleLinkStatic', () => {
    it('가장 최근 색인 대상 글의 주소·제목·요약만 돌려주고 /economy·/news와 같은 24시간 TTL을 쓴다', async () => {
        listRecent.mockResolvedValue([LIST_ITEM]);

        await expect(loadLatestArticleLinkStatic()).resolves.toEqual({
            slug: '2026-12-09',
            title: RECORD.title,
            summary: RECORD.summary,
        });
        expect(listRecent).toHaveBeenCalledWith(MARKET_ARTICLE_LIST_LIMIT, {
            kind: 'close',
            market: 'us',
            locale: 'ko',
        });
        const call = unstableCacheCalls[0];
        // 목록 캐시(1시간)를 읽으면 24시간 페이지의 재생성 주기가 끌려 내려간다.
        expect(call?.options.revalidate).toBe(SECONDS_PER_DAY);
        expect(call?.options.tags).toEqual(['market-article']);
        expect(call?.keyParts).toEqual([
            'market-article',
            'latest-link',
            'close',
            'us',
            'ko',
            'rel-test-1',
        ]);
    });

    it('한국(/economy/kr)은 한국 마감 글을 읽고 미국과 다른 캐시 키를 쓴다', async () => {
        listRecent.mockResolvedValue([LIST_ITEM]);

        await expect(loadLatestArticleLinkStatic('kr')).resolves.toEqual({
            slug: '2026-12-09',
            title: RECORD.title,
            summary: RECORD.summary,
        });
        expect(listRecent).toHaveBeenCalledWith(MARKET_ARTICLE_LIST_LIMIT, {
            kind: 'close',
            market: 'kr',
            locale: 'ko',
        });
        expect(unstableCacheCalls[0]?.options.revalidate).toBe(SECONDS_PER_DAY);
        expect(unstableCacheCalls[0]?.keyParts).toEqual([
            'market-article',
            'latest-link',
            'close',
            'kr',
            'ko',
            'rel-test-1',
        ]);
    });

    it('표만 있는 글(색인 대상이 아님)은 건너뛰고 그 앞의 색인 대상 글을 가리킨다', async () => {
        listRecent.mockResolvedValue([
            {
                ...LIST_ITEM,
                slug: '2026-12-10',
                status: 'data_only',
                indexable: false,
            },
            LIST_ITEM,
        ]);

        const link = await loadLatestArticleLinkStatic();

        expect(link?.slug).toBe('2026-12-09');
    });

    it.each([
        [
            '색인 대상 글이 하나도 없다',
            () =>
                listRecent.mockResolvedValue([
                    { ...LIST_ITEM, status: 'data_only', indexable: false },
                ]),
        ],
        ['글이 하나도 없다', () => listRecent.mockResolvedValue([])],
        ['DB 오류다', () => listRecent.mockRejectedValue(new Error('down'))],
        ['오프라인 빌드다', () => isOfflineBuildMock.mockReturnValue(true)],
    ])('%s: null이라 링크 자리가 없다', async (_name, arrange) => {
        arrange();

        await expect(loadLatestArticleLinkStatic()).resolves.toBeNull();
    });
});

describe('한국 글 태그', () => {
    it('한국 마감 글 태그는 시장이 kr로 갈린다', () => {
        expect(marketArticleDateTag('2026-12-11', 'kr')).toBe(
            'market-article:kr:2026-12-11'
        );
    });

    it('한국 개장 전 글 태그는 한국 마감 글·미국 개장 전 글과 모두 갈린다', () => {
        const tags = [
            marketPreopenDateTag('2026-12-11', 'kr'),
            marketArticleDateTag('2026-12-11', 'kr'),
            marketPreopenDateTag('2026-12-11'),
        ];

        expect(tags).toEqual([
            'market-article:kr:2026-12-11:preopen',
            'market-article:kr:2026-12-11',
            'market-article:us:2026-12-11:preopen',
        ]);
    });

    it('한국 마감 글을 발행하면 전체 태그와 한국 날짜 태그만 만료시킨다', () => {
        revalidateMarketArticle('2026-12-11', 'close', 'kr');

        expect(revalidateTagMock.mock.calls).toEqual([
            ['market-article', 'max'],
            ['market-article:kr:2026-12-11', 'max'],
        ]);
    });

    it('한국 개장 전 글을 발행하면 한국 개장 전 날짜 태그를 만료시킨다', () => {
        revalidateMarketArticle('2026-12-11', 'preopen', 'kr');

        expect(revalidateTagMock.mock.calls).toEqual([
            ['market-article', 'max'],
            ['market-article:kr:2026-12-11:preopen', 'max'],
        ]);
    });
});

const KR_RECORD: KrCloseArticleRecord = {
    ...RECORD,
    market: 'kr',
    slug: '2026-12-11',
    sessionDate: '2026-12-11',
    title: '12월 11일 코스피 마감',
    summary: KR_LONG_NARRATIVE.summary,
    narrative: KR_LONG_NARRATIVE,
    data: buildKrCloseSnapshot(),
};

const KR_PREOPEN_RECORD: KrPreopenArticleRecord = {
    ...KR_RECORD,
    kind: 'preopen',
    title: '12월 11일 코스피 개장 전',
    data: buildKrPreopenSnapshot(),
};

describe('loadKrMarketArticleStatic', () => {
    it.each(['abc', '2026-02-30', '2026-11-30', '2999-01-01'])(
        '잘못된 날짜 %j은 DB 없이 missing이다',
        async value => {
            await expect(loadKrMarketArticleStatic(value)).resolves.toEqual({
                status: 'missing',
            });
            expect(getDatabaseClientMock).not.toHaveBeenCalled();
        }
    );

    it('글을 찾으면 found로 돌려주고 한국 마감 글 읽기로 조회한다', async () => {
        findKrCloseBySlug.mockResolvedValue(KR_RECORD);

        await expect(loadKrMarketArticleStatic('2026-12-10')).resolves.toEqual({
            status: 'found',
            value: KR_RECORD,
        });
        expect(findKrCloseBySlug).toHaveBeenCalledWith('2026-12-10');
    });

    it('키와 태그에 시장 kr, TTL에 24시간을 쓰고 미국 글 키와 겹치지 않는다', async () => {
        findKrCloseBySlug.mockResolvedValue(KR_RECORD);

        await loadKrMarketArticleStatic('2026-12-08');

        expect(unstableCacheCalls[0]).toEqual({
            keyParts: [
                'market-article',
                'close',
                'kr',
                'ko',
                '2026-12-08',
                'rel-test-1',
            ],
            options: {
                revalidate: SECONDS_PER_DAY,
                tags: ['market-article', 'market-article:kr:2026-12-08'],
            },
        });
    });

    it('한국 날짜로 오늘을 잰다: 한국 오전(UTC로는 전날)에도 그날 글을 읽는다', async () => {
        vi.useFakeTimers({
            toFake: ['Date'],
            now: new Date('2026-12-10T23:30:00Z'),
        });
        try {
            findKrCloseBySlug.mockResolvedValue(KR_RECORD);

            await expect(
                loadKrMarketArticleStatic('2026-12-11')
            ).resolves.toMatchObject({ status: 'found' });
        } finally {
            vi.useRealTimers();
        }
    });

    it('글이 없으면 missing, DB 오류는 degraded다', async () => {
        findKrCloseBySlug.mockResolvedValueOnce(null);
        await expect(loadKrMarketArticleStatic('2026-12-07')).resolves.toEqual({
            status: 'missing',
        });
        findKrCloseBySlug.mockRejectedValueOnce(new Error('reset'));
        await expect(loadKrMarketArticleStatic('2026-12-06')).resolves.toEqual({
            status: 'degraded',
        });
    });

    it('오프라인 빌드에서는 DB에 닿지 않고 degraded다', async () => {
        isOfflineBuildMock.mockReturnValue(true);

        await expect(loadKrMarketArticleStatic('2026-12-04')).resolves.toEqual({
            status: 'degraded',
        });
        expect(getDatabaseClientMock).not.toHaveBeenCalled();
    });
});

describe('loadKrMarketPreopenArticleStatic', () => {
    it('글을 찾으면 found로 돌려주고 한국 개장 전 글 읽기로 조회한다', async () => {
        findKrPreopenBySlug.mockResolvedValue(KR_PREOPEN_RECORD);

        await expect(
            loadKrMarketPreopenArticleStatic('2026-12-10')
        ).resolves.toEqual({ status: 'found', value: KR_PREOPEN_RECORD });
        expect(findKrPreopenBySlug).toHaveBeenCalledWith('2026-12-10');
    });

    it('키와 태그가 한국 마감 글과 갈린다', async () => {
        findKrPreopenBySlug.mockResolvedValue(KR_PREOPEN_RECORD);

        await loadKrMarketPreopenArticleStatic('2026-12-08');

        expect(unstableCacheCalls[0]).toEqual({
            keyParts: [
                'market-article',
                'preopen',
                'kr',
                'ko',
                '2026-12-08',
                'rel-test-1',
            ],
            options: {
                revalidate: SECONDS_PER_DAY,
                tags: [
                    'market-article',
                    'market-article:kr:2026-12-08:preopen',
                ],
            },
        });
    });

    it('잘못된 날짜는 DB 없이 missing이다', async () => {
        await expect(
            loadKrMarketPreopenArticleStatic('2026-02-30')
        ).resolves.toEqual({ status: 'missing' });
        expect(getDatabaseClientMock).not.toHaveBeenCalled();
    });
});

describe('loadRecentKrArticlesStatic', () => {
    const KR_LIST_ITEM: MarketArticleListItem = {
        ...LIST_ITEM,
        market: 'kr',
        slug: '2026-12-11',
        sessionDate: '2026-12-11',
    };

    it('한국 마감 범위로 목록을 읽고 키가 미국 목록과 갈린다', async () => {
        listRecent.mockResolvedValue([KR_LIST_ITEM]);

        await expect(loadRecentKrArticlesStatic(60)).resolves.toMatchObject({
            status: 'found',
        });

        expect({
            scope: listRecent.mock.calls.find(([limit]) => limit === 60)?.[1],
            keyParts: unstableCacheCalls[0]?.keyParts,
            revalidate: unstableCacheCalls[0]?.options.revalidate,
        }).toEqual({
            scope: { kind: 'close', market: 'kr', locale: 'ko' },
            keyParts: [
                'market-article',
                'recent',
                'close',
                'kr',
                'ko',
                '60',
                'rel-test-1',
            ],
            revalidate: SECONDS_PER_HOUR,
        });
    });

    it('한국 개장 전 목록은 개장 전 범위로 읽는다', async () => {
        listRecent.mockResolvedValue([{ ...KR_LIST_ITEM, kind: 'preopen' }]);

        await loadRecentKrPreopenArticlesStatic(60);

        expect(
            listRecent.mock.calls.find(([limit]) => limit === 60)?.[1]
        ).toEqual({ kind: 'preopen', market: 'kr', locale: 'ko' });
    });

    it('글이 하나도 없으면 missing, DB 오류는 degraded다', async () => {
        listRecent.mockResolvedValueOnce([]);
        await expect(loadRecentKrArticlesStatic(61)).resolves.toEqual({
            status: 'missing',
        });
        listRecent.mockRejectedValueOnce(new Error('relation does not exist'));
        await expect(loadRecentKrArticlesStatic(62)).resolves.toEqual({
            status: 'degraded',
        });
    });
});

describe('loadLatestIndexableKrArticleStatic', () => {
    const KR_ITEM: MarketArticleListItem = {
        ...LIST_ITEM,
        market: 'kr',
        slug: '2026-12-18',
        sessionDate: '2026-12-18',
    };

    it('한국 마감 목록에서 표만 있는 글을 건너뛰고 가장 최근 색인 대상 글을 고른다', async () => {
        listRecent.mockResolvedValue([
            {
                ...KR_ITEM,
                slug: '2026-12-19',
                status: 'data_only',
                indexable: false,
            },
            KR_ITEM,
        ]);

        await expect(loadLatestIndexableKrArticleStatic()).resolves.toEqual(
            KR_ITEM
        );
        expect(
            listRecent.mock.calls.find(
                ([limit]) => limit === MARKET_ARTICLE_LIST_LIMIT
            )?.[1]
        ).toEqual({ kind: 'close', market: 'kr', locale: 'ko' });
    });

    it.each([
        [
            '색인 대상 글이 없다',
            () =>
                listRecent.mockResolvedValue([
                    { ...KR_ITEM, status: 'data_only', indexable: false },
                ]),
        ],
        ['글이 하나도 없다', () => listRecent.mockResolvedValue([])],
        ['DB 오류다', () => listRecent.mockRejectedValue(new Error('down'))],
    ])('%s: null이라 카드 자리가 없다', async (_name, arrange) => {
        arrange();

        await expect(loadLatestIndexableKrArticleStatic()).resolves.toBeNull();
    });
});

describe('loadIndexableKrArticleEntriesStatic', () => {
    const ENTRY = {
        kind: 'close' as const,
        market: 'kr' as const,
        slug: '2026-12-11',
        sessionDate: '2026-12-11',
        publishedAt: '2026-12-11T06:56:07.123Z',
        updatedAt: '2026-12-11T06:56:07.500Z',
    };

    it('한국 마감 범위로 색인 대상 글을 읽고 키에 시장이 들어간다', async () => {
        listIndexableSince.mockResolvedValue([ENTRY]);

        await expect(
            loadIndexableKrArticleEntriesStatic('2026-10-12')
        ).resolves.toEqual({ status: 'found', value: [ENTRY] });

        expect({
            args: listIndexableSince.mock.calls.find(
                ([since]) => since === '2026-10-12'
            ),
            keyParts: unstableCacheCalls[0]?.keyParts,
        }).toEqual({
            args: ['2026-10-12', { kind: 'close', market: 'kr', locale: 'ko' }],
            keyParts: [
                'market-article',
                'indexable',
                'close',
                'kr',
                'ko',
                '2026-10-12',
                'rel-test-1',
            ],
        });
    });

    it('한국 개장 전 목록은 개장 전 범위로 읽는다', async () => {
        listIndexableSince.mockResolvedValue([{ ...ENTRY, kind: 'preopen' }]);

        await loadIndexableKrPreopenEntriesStatic('2026-10-13');

        expect(
            listIndexableSince.mock.calls.find(
                ([since]) => since === '2026-10-13'
            )?.[1]
        ).toEqual({ kind: 'preopen', market: 'kr', locale: 'ko' });
    });

    it('색인 대상이 하나도 없으면 missing이다', async () => {
        listIndexableSince.mockResolvedValue([]);

        await expect(
            loadIndexableKrArticleEntriesStatic('2026-10-14')
        ).resolves.toEqual({ status: 'missing' });
    });
});

describe('loadAdjacentArticlesStatic', () => {
    const SCOPE = { kind: 'close', market: 'us', locale: 'ko' } as const;
    const ADJACENT = {
        previous: {
            kind: 'close' as const,
            market: 'us' as const,
            slug: '2026-12-08',
            sessionDate: '2026-12-08',
        },
        next: null,
    };

    it('범위와 날짜로 이웃을 읽고 글 페이지와 같은 24시간 TTL·전체 태그를 쓴다', async () => {
        findAdjacentIndexable.mockResolvedValue(ADJACENT);

        await expect(
            loadAdjacentArticlesStatic(SCOPE, '2026-12-09')
        ).resolves.toEqual({ status: 'found', value: ADJACENT });

        expect(findAdjacentIndexable).toHaveBeenCalledWith(SCOPE, '2026-12-09');
        expect(unstableCacheCalls[0]).toEqual({
            keyParts: [
                'market-article',
                'adjacent',
                'close',
                'us',
                'ko',
                '2026-12-09',
                'rel-test-1',
            ],
            options: {
                revalidate: SECONDS_PER_DAY,
                tags: [MARKET_ARTICLE_CACHE_TAG],
            },
        });
    });

    it('이웃이 하나도 없어도 found다(링크 없음이라는 값이다)', async () => {
        findAdjacentIndexable.mockResolvedValue({ previous: null, next: null });

        await expect(
            loadAdjacentArticlesStatic(SCOPE, '2026-12-10')
        ).resolves.toEqual({
            status: 'found',
            value: { previous: null, next: null },
        });
    });

    it('종류와 시장이 다르면 다른 캐시 키다', async () => {
        findAdjacentIndexable.mockResolvedValue(ADJACENT);

        await loadAdjacentArticlesStatic(
            { kind: 'preopen', market: 'kr', locale: 'ko' },
            '2026-12-11'
        );

        expect(unstableCacheCalls[0]?.keyParts).toContain('preopen');
        expect(unstableCacheCalls[0]?.keyParts).toContain('kr');
    });

    it('DB 오류는 degraded이고 오프라인 빌드는 DB를 읽지 않는다', async () => {
        findAdjacentIndexable.mockRejectedValue(new Error('db down'));
        await expect(
            loadAdjacentArticlesStatic(SCOPE, '2026-12-12')
        ).resolves.toEqual({ status: 'degraded' });

        isOfflineBuildMock.mockReturnValue(true);
        findAdjacentIndexable.mockClear();
        await expect(
            loadAdjacentArticlesStatic(SCOPE, '2026-12-13')
        ).resolves.toEqual({ status: 'degraded' });
        expect(findAdjacentIndexable).not.toHaveBeenCalled();
    });
});

describe('loadMonthArticlesStatic', () => {
    it('그 달의 범위(다음 달 첫날 미포함)로 읽고 키에 시장과 달이 들어간다', async () => {
        listByDateRange.mockResolvedValue([LIST_ITEM]);

        await expect(loadMonthArticlesStatic('us', 2026, 12)).resolves.toEqual({
            status: 'found',
            value: [LIST_ITEM],
        });

        expect(listByDateRange).toHaveBeenCalledWith(
            'us',
            '2026-12-01',
            '2027-01-01'
        );
        expect(unstableCacheCalls[0]).toEqual({
            keyParts: [
                'market-article',
                'month',
                'us',
                'ko',
                '2026-12',
                'rel-test-1',
            ],
            options: {
                revalidate: SECONDS_PER_HOUR,
                tags: [MARKET_ARTICLE_CACHE_TAG],
            },
        });
    });

    it('글이 하나도 없는 달은 missing이다', async () => {
        listByDateRange.mockResolvedValue([]);

        await expect(loadMonthArticlesStatic('kr', 2027, 3)).resolves.toEqual({
            status: 'missing',
        });
    });

    it('DB 오류는 degraded다', async () => {
        listByDateRange.mockRejectedValue(new Error('db down'));

        await expect(loadMonthArticlesStatic('us', 2027, 4)).resolves.toEqual({
            status: 'degraded',
        });
    });
});

describe('loadMonthCountsStatic', () => {
    it('시장별 달 목록을 읽고 1시간 TTL이다', async () => {
        const counts = [
            {
                month: '2026-12',
                total: 3,
                indexable: 2,
                lastChangedAt: '2026-12-11T00:00:00.000Z',
            },
        ];
        listMonthCounts.mockResolvedValue(counts);

        await expect(loadMonthCountsStatic('kr')).resolves.toEqual({
            status: 'found',
            value: counts,
        });

        expect(listMonthCounts).toHaveBeenCalledWith('kr');
        expect(unstableCacheCalls[0]?.keyParts).toEqual([
            'market-article',
            'month-counts',
            'kr',
            'ko',
            'rel-test-1',
        ]);
        expect(unstableCacheCalls[0]?.options.revalidate).toBe(
            SECONDS_PER_HOUR
        );
    });

    it('글이 하나도 없으면 missing이다', async () => {
        listMonthCounts.mockResolvedValue([]);

        await expect(loadMonthCountsStatic('us')).resolves.toEqual({
            status: 'missing',
        });
    });
});
