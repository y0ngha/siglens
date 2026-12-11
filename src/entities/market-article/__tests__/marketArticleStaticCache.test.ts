const {
    getDatabaseClientMock,
    isOfflineBuildMock,
    findBySlug,
    findPreopenBySlug,
    listRecent,
    listIndexableSince,
} = vi.hoisted(() => ({
    getDatabaseClientMock: vi.fn(),
    isOfflineBuildMock: vi.fn(),
    findBySlug: vi.fn(),
    findPreopenBySlug: vi.fn(),
    listRecent: vi.fn(),
    listIndexableSince: vi.fn(),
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
        listRecent = listRecent;
        listIndexableSince = listIndexableSince;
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
    loadIndexablePreopenEntriesStatic,
    loadLatestArticleLinkStatic,
    loadMarketArticleStatic,
    loadMarketPreopenArticleStatic,
    loadRecentMarketArticlesStatic,
    loadRecentPreopenArticlesStatic,
    marketArticleDateTag,
    marketPreopenDateTag,
    revalidateMarketArticle,
} from '../api/marketArticleStaticCache';
import type {
    MarketArticleListItem,
    MarketArticleRecord,
    PreopenArticleRecord,
} from '../model';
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
        expect(listRecent).toHaveBeenCalledWith(MARKET_ARTICLE_LIST_LIMIT);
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
