// 1. vi.mock 선언 — Vitest가 정적 import 전에 호이스팅한다.

const { cacheOptions, staleEntries } = vi.hoisted(() => ({
    /** 이번 테스트에서 `unstable_cache`가 받은 옵션(호출 순서대로). */
    cacheOptions: [] as unknown[],
    /** 만료됐지만 남아 있는 옛 항목(키 → 값). Next는 콜백이 던지면 이 값을 돌려준다. */
    staleEntries: new Map<string, unknown>(),
}));

vi.mock('next/cache', () => ({
    unstable_cache: (
        fn: () => Promise<unknown>,
        keys: string[],
        opts: unknown
    ) => {
        cacheOptions.push(opts);
        return async () => {
            try {
                return await fn();
            } catch (error) {
                const key = keys.join('|');
                if (staleEntries.has(key)) return staleEntries.get(key);
                throw error;
            }
        };
    },
}));

const { mockPeekMarketNewsDigestCache, mockMarkSsrMiss, mockReadLatest } =
    vi.hoisted(() => ({
        mockPeekMarketNewsDigestCache: vi.fn(),
        mockMarkSsrMiss: vi.fn(),
        mockReadLatest: vi.fn(),
    }));

vi.mock('@/entities/market-news/api/marketNewsDigestCooldown', () => ({
    readLatestMarketNewsDigest: mockReadLatest,
}));

vi.mock('@/shared/cache/ssrMissMarker', () => ({
    markSsrMiss: mockMarkSsrMiss,
}));

vi.mock('@y0ngha/siglens-core', async orig => ({
    ...(await orig()),
    peekMarketNewsDigestCache: mockPeekMarketNewsDigestCache,
}));

const { FIXTURE_ROW, mockGetMarketNewsList } = vi.hoisted(() => {
    const row = {
        id: 'm1',
        symbol: '__NEWS_CRYPTO__',
        source: 'CoinWire',
        url: 'https://x/btc',
        publishedAt: '2026-06-15T10:00:00.000Z',
        titleEn: 'BTC ETF inflows',
        titleKo: 'BTC ETF 유입',
        bodyEn: 'body text',
        bodyKo: null,
        summaryKo: '유입',
        sentiment: 'bullish',
        category: 'macro',
        priceImpact: 'high',
        tickers: ['BTCUSD'],
        analyzedAt: new Date(),
    };
    return {
        FIXTURE_ROW: row,
        mockGetMarketNewsList: vi.fn(async () => [row]),
    };
});
vi.mock('@/entities/market-news/api/marketNewsRepository', () => ({
    getMarketNewsList: mockGetMarketNewsList,
}));

// isEnrichedRow / toEnrichedNewsItem / selectAggregateNewsItems — pass-through,
// identical to submitMarketNewsDigestAction.test.ts: this file tests the peek's
// options parity with the run path, not the row → EnrichedNewsItem mapping.
vi.mock('@/entities/news-article/lib/newsEnrichment', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/entities/news-article/lib/newsEnrichment')
    >()),
    isEnrichedRow: vi.fn(() => true),
    toEnrichedNewsItem: vi.fn((row: unknown) => row),
}));
vi.mock(
    '@/entities/news-article/lib/newsAnalysisSelection',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/news-article/lib/newsAnalysisSelection')
        >()),
        selectAggregateNewsItems: vi.fn((items: unknown[]) => items),
    })
);

import type { NewsAnalysisResponse } from '@y0ngha/siglens-core';
// 2. 정적 import — vi.mock 선언 이후에 배치한다.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SECONDS_PER_HALF_DAY } from '@/shared/config/time';
import { peekMarketNewsDigestStatic } from '../api/marketNewsDigestStaticCache';
import { DEFAULT_DIGEST_MODEL_ID } from '../lib/marketNewsConstants';

const DIGEST_RESULT: NewsAnalysisResponse = {
    currentDriverKo: '흐름',
    keyEventsKo: [],
    upcomingEventsKo: [],
    overallSentiment: 'bullish',
};

describe('peekMarketNewsDigestStatic', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockGetMarketNewsList.mockResolvedValue([FIXTURE_ROW]);
        mockReadLatest.mockResolvedValue(null);
        cacheOptions.length = 0;
        staleEntries.clear();
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('(Happy) 캐시 hit → digest 그대로 반환', async () => {
        mockPeekMarketNewsDigestCache.mockResolvedValue(DIGEST_RESULT);

        const result = await peekMarketNewsDigestStatic('crypto', 'ko');

        expect(result).toEqual({
            digest: DIGEST_RESULT,
            fallback: false,
            generatedAt: null,
        });
    });

    it('(Happy) unstable_cache opts: revalidate=SECONDS_PER_HALF_DAY, tags=[market-news:digest:crypto]', async () => {
        mockPeekMarketNewsDigestCache.mockResolvedValue(DIGEST_RESULT);

        await peekMarketNewsDigestStatic('crypto', 'ko');

        expect(cacheOptions).toEqual([
            {
                revalidate: SECONDS_PER_HALF_DAY,
                tags: ['market-news:digest:crypto'],
            },
        ]);
    });

    it.each([
        ['기사 구성이 바뀌어 캐시가 miss', null],
        [
            '캐시에 남은 결과의 본문이 비었으',
            { ...DIGEST_RESULT, currentDriverKo: '' },
        ],
    ])(
        '(Happy) %s면 마지막 생성본을 fallback으로 표시해 돌려준다',
        async (_label, cached) => {
            mockPeekMarketNewsDigestCache.mockResolvedValue(cached);
            mockReadLatest.mockResolvedValue({
                digest: DIGEST_RESULT,
                generatedAt: '2026-12-09T21:05:00.000Z',
            });

            await expect(
                peekMarketNewsDigestStatic('crypto', 'en')
            ).resolves.toEqual({
                digest: DIGEST_RESULT,
                fallback: true,
                generatedAt: '2026-12-09T21:05:00.000Z',
            });
            expect(mockReadLatest).toHaveBeenCalledWith('crypto', 'en');
            // 본문이 있는 렌더라 miss 표시를 남기지 않는다 — 남기면 프리웜이 tick마다 태그를 턴다.
            expect(mockMarkSsrMiss).not.toHaveBeenCalled();
        }
    );

    it('(Worst) 옛 항목이 남아 있어도 지금 구성이 miss면 그것을 지금 글로 내보내지 않는다', async () => {
        const old = { ...DIGEST_RESULT, currentDriverKo: '어제 글' };
        // 배포 전 형식(본문만)과 지금 형식의 옛 항목이 모두 남아 있다.
        staleEntries.set('market-news-digest-peek-static|crypto|ko', old);
        staleEntries.set('market-news-digest-peek-static:v2|crypto|ko', {
            digest: old,
            fallback: false,
            generatedAt: null,
        });
        mockPeekMarketNewsDigestCache.mockResolvedValue(null);
        mockReadLatest.mockResolvedValue({
            digest: DIGEST_RESULT,
            generatedAt: '2026-12-09T21:05:00.000Z',
        });

        await expect(
            peekMarketNewsDigestStatic('crypto', 'ko')
        ).resolves.toEqual({
            digest: DIGEST_RESULT,
            fallback: true,
            generatedAt: '2026-12-09T21:05:00.000Z',
        });
        expect(mockMarkSsrMiss).not.toHaveBeenCalled();
    });

    it('(Worst) 옛 항목만 남고 지금 글도 마지막 생성본도 없으면 null이고 miss를 한 번 표시한다', async () => {
        staleEntries.set('market-news-digest-peek-static:v2|crypto|ko', {
            digest: DIGEST_RESULT,
            fallback: false,
            generatedAt: null,
        });
        mockPeekMarketNewsDigestCache.mockResolvedValue(null);

        await expect(
            peekMarketNewsDigestStatic('crypto', 'ko')
        ).resolves.toBeNull();
        expect(mockMarkSsrMiss.mock.calls).toEqual([
            ['market-news:digest:crypto'],
        ]);
    });

    it.each([
        ['같은 글이면 그 생성 시각을 쓴다', { ...DIGEST_RESULT }, true],
        [
            '다른 글이면 시각을 모른다(null)',
            { ...DIGEST_RESULT, currentDriverKo: '다른 글' },
            false,
        ],
    ])(
        '(Happy) 지금 구성의 글이 마지막 생성본과 %s',
        async (_label, saved, known) => {
            mockPeekMarketNewsDigestCache.mockResolvedValue(DIGEST_RESULT);
            mockReadLatest.mockResolvedValue({
                digest: saved,
                generatedAt: '2026-12-09T21:05:00.000Z',
            });

            await expect(
                peekMarketNewsDigestStatic('crypto', 'ko')
            ).resolves.toEqual({
                digest: DIGEST_RESULT,
                fallback: false,
                generatedAt: known ? '2026-12-09T21:05:00.000Z' : null,
            });
        }
    );

    it('(Worst) 캐시도 마지막 생성본도 없으면 null 반환', async () => {
        mockPeekMarketNewsDigestCache.mockResolvedValue(null);

        const result = await peekMarketNewsDigestStatic('crypto', 'ko');

        expect(result).toBeNull();
        // null은 캐시하지 않고 대신 SSR miss를 표시한다 — 허브 프리웜이 값을 확인하면 턴다.
        expect(mockMarkSsrMiss).toHaveBeenCalledTimes(1);
        expect(mockMarkSsrMiss).toHaveBeenCalledWith(
            'market-news:digest:crypto'
        );
    });

    describe.each(['en', 'ja', 'zh'] as const)(
        '프리웜이 굽지 않는 로케일(%s)은 빈 렌더를 표시하지 않는다',
        locale => {
            it('캐시도 마지막 생성본도 없을 때', async () => {
                mockPeekMarketNewsDigestCache.mockResolvedValue(null);

                await expect(
                    peekMarketNewsDigestStatic('crypto', locale)
                ).resolves.toBeNull();
                expect(mockMarkSsrMiss).not.toHaveBeenCalled();
            });

            it('만료된 옛 항목만 남았을 때', async () => {
                staleEntries.set(
                    `market-news-digest-peek-static:v2|crypto|${locale}`,
                    {
                        digest: DIGEST_RESULT,
                        fallback: false,
                        generatedAt: null,
                    }
                );
                mockPeekMarketNewsDigestCache.mockResolvedValue(null);

                await expect(
                    peekMarketNewsDigestStatic('crypto', locale)
                ).resolves.toBeNull();
                expect(mockMarkSsrMiss).not.toHaveBeenCalled();
            });
        }
    );

    it('(Happy) 캐시 hit면 SSR miss를 표시하지 않는다', async () => {
        mockPeekMarketNewsDigestCache.mockResolvedValue(DIGEST_RESULT);

        await peekMarketNewsDigestStatic('crypto', 'ko');

        expect(mockMarkSsrMiss).not.toHaveBeenCalled();
    });

    it('(Worst) 내부에서 throw해도 null을 반환하고 로그를 남긴다 (침묵 스왈로 금지)', async () => {
        const consoleErrorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});
        mockGetMarketNewsList.mockRejectedValue(new Error('DB down'));

        const result = await peekMarketNewsDigestStatic('crypto', 'ko');

        expect(result).toBeNull();
        expect(consoleErrorSpy).toHaveBeenCalledWith(
            '[cacheNonNull] unexpected cache error:',
            expect.any(Error)
        );
        expect(mockMarkSsrMiss).toHaveBeenCalledWith(
            'market-news:digest:crypto'
        );
    });

    /**
     * run path(`submitMarketNewsDigestAction`)와 정확히 같은 key-participating
     * 옵션을 넘겨야 한다 — core `peekMarketNewsDigestCache`는 이 필드들로
     * 캐시 키를 만들어서, 하나라도 다르면 아무도 쓴 적 없는 키를 읽어 영원히
     * miss한다(core JSDoc 경고). `categoryLabel`/`skipEnqueueIfMiss`/`signal`은
     * 키에 안 들어가므로 여기서 만들지 않는다.
     */
    it('(Happy) run path와 동일한 key-participating 옵션으로 core를 호출한다', async () => {
        mockPeekMarketNewsDigestCache.mockResolvedValue(null);

        await peekMarketNewsDigestStatic('crypto', 'ko');

        // toEnrichedMarketNewsItem's row→shape mapping drops `tickers` (not
        // part of isEnrichedRow's parameter shape) before the mocked
        // toEnrichedNewsItem pass-through, so the expected `news` entry
        // excludes it too.
        const { tickers: _tickers, ...shapedFixtureRow } = FIXTURE_ROW;
        expect(mockPeekMarketNewsDigestCache).toHaveBeenCalledWith({
            category: 'crypto',
            locale: 'ko',
            modelId: DEFAULT_DIGEST_MODEL_ID,
            news: [shapedFixtureRow],
            reasoning: false,
        });
    });

    it('(Happy) 카테고리별로 다른 sentinel을 조회한다', async () => {
        mockPeekMarketNewsDigestCache.mockResolvedValue(null);

        await peekMarketNewsDigestStatic('stock', 'ko');

        expect(mockGetMarketNewsList).toHaveBeenCalledWith('__NEWS_STOCK__');
    });
});
