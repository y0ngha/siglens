// 1. All vi.mock(...) calls — hoisted by Vitest before any static import
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: {} })),
}));
vi.mock('@/shared/api/e2eEnv', () => ({ isE2E: vi.fn(() => false) }));
vi.mock('@/shared/api/naver/naverArticleBody', () => ({
    fetchNaverArticleBody: vi.fn(async () => null),
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    runNewsCardAnalysis: vi.fn(),
}));
vi.mock('@/entities/market-news/api/marketNewsRepository', () => ({
    DrizzleMarketNewsRepository: vi.fn(),
}));
vi.mock('../api/marketNewsRefreshFlags', () => ({
    isRecentlyFetched: vi.fn(),
    markFetched: vi.fn(),
}));
vi.mock('../api/getMarketNewsClient', () => ({
    getMarketNewsClient: vi.fn(),
}));

import * as core from '@y0ngha/siglens-core';
import { revalidateTag } from 'next/cache';
// 2. Static imports
import { inspect } from 'node:util';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as articleBodyModule from '@/shared/api/naver/naverArticleBody';
import * as clientModule from '../api/getMarketNewsClient';
import { ingestMarketNewsCategory } from '../api/ingestMarketNewsCategory';
import * as flagsModule from '../api/marketNewsRefreshFlags';
import * as repoModule from '../api/marketNewsRepository';

function makeItem(id: string) {
    return {
        id,
        symbol: '__NEWS_FOREX__',
        source: 'FxWire',
        url: `https://x/${id}`,
        publishedAt: '2026-09-30T10:00:00.000Z',
        titleEn: `Headline ${id}`,
        bodyEn: 'body',
        tickers: [] as string[],
    };
}

const DONE = {
    status: 'done' as const,
    result: {
        titleKo: '달러 강세',
        bodyKo: null,
        summaryKo: '요약',
        sentiment: 'bullish' as const,
        category: 'macro' as const,
        priceImpact: 'high' as const,
    },
};

let attachAnalysis: ReturnType<typeof vi.fn>;

function setupFeed(
    items: (ReturnType<typeof makeItem> & {
        bodyTruncated?: boolean;
        articleBodyUrl?: string;
    })[],
    analyzed: string[] = []
) {
    vi.mocked(clientModule.getMarketNewsClient).mockReturnValue({
        fetchCategoryNews: vi.fn(async () => items),
    } as never);
    attachAnalysis = vi.fn(async () => undefined);
    vi.mocked(repoModule.DrizzleMarketNewsRepository).mockImplementation(
        function (this: unknown) {
            Object.assign(this as object, {
                upsertMarketNewsItem: vi.fn(async () => true),
                attachAnalysis,
                listAnalyzedIds: vi.fn(async () => new Set(analyzed)),
            });
            return this;
        } as never
    );
}

describe('ingestMarketNewsCategory', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(flagsModule.isRecentlyFetched).mockResolvedValue(false);
        vi.mocked(flagsModule.markFetched).mockResolvedValue(undefined);
        vi.mocked(core.runNewsCardAnalysis).mockResolvedValue(DONE as never);
    });

    it('analyzeLimit만큼만 보강한다 — 나머지는 다음 적재 때 후보로 남는다', async () => {
        setupFeed(['a', 'b', 'c', 'd', 'e'].map(makeItem));

        const result = await ingestMarketNewsCategory('forex', {
            analyzeLimit: 2,
            logLabel: 'test',
        });

        expect(core.runNewsCardAnalysis).toHaveBeenCalledTimes(2);
        expect(result).toEqual({
            status: 'ok',
            fetched: 5,
            changed: 5,
            analyzed: 2,
            pending: 3,
            enriched: 2,
        });
    });

    it('analyzeLimit이 없으면 미보강 기사 전부를 보강한다(방문자 경로)', async () => {
        setupFeed(['a', 'b', 'c'].map(makeItem), ['b']);

        const result = await ingestMarketNewsCategory('forex', {
            logLabel: 'test',
        });

        expect(core.runNewsCardAnalysis).toHaveBeenCalledTimes(2);
        // 창 안에 이미 보강된 1건(b) + 이번에 보강한 2건.
        expect(result).toMatchObject({
            status: 'ok',
            analyzed: 2,
            pending: 0,
            enriched: 3,
        });
    });

    it('행 변경과 보강 저장 뒤에 목록 태그를 각각 턴다', async () => {
        setupFeed([makeItem('a')]);

        await ingestMarketNewsCategory('forex', { logLabel: 'test' });

        expect(revalidateTag).toHaveBeenCalledTimes(2);
        expect(revalidateTag).toHaveBeenCalledWith(
            'market-news:__NEWS_FOREX__',
            'max'
        );
    });

    it('보강 저장 DB 오류의 바인딩 값을 로그에 싣지 않고 실패는 analyzed에서 뺀다', async () => {
        setupFeed([makeItem('a')]);
        attachAnalysis.mockRejectedValue(
            Object.assign(
                new Error('Failed query: update ... params: 비밀 요약 본문'),
                { cause: { code: '57014' } }
            )
        );
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);

        const result = await ingestMarketNewsCategory('forex', {
            logLabel: 'test',
        });

        expect(result).toMatchObject({ status: 'ok', analyzed: 0 });
        expect(errorSpy).toHaveBeenCalledWith('[test] attachAnalysis failed', {
            name: 'Error',
            code: '57014',
        });
        // Error의 message는 JSON.stringify에 안 잡히므로 inspect로 펼쳐 확인한다.
        expect(inspect(errorSpy.mock.calls, { depth: 6 })).not.toContain(
            '비밀'
        );
        errorSpy.mockRestore();
    });

    it('빈 분석은 저장하지 않고 analyzed로 세지 않는다', async () => {
        setupFeed([makeItem('a')]);
        vi.mocked(core.runNewsCardAnalysis).mockResolvedValue({
            ...DONE,
            result: { ...DONE.result, titleKo: ' ', summaryKo: '' },
        } as never);
        const warnSpy = vi
            .spyOn(console, 'warn')
            .mockImplementation(() => undefined);

        const result = await ingestMarketNewsCategory('forex', {
            logLabel: 'test',
        });

        expect(attachAnalysis).not.toHaveBeenCalled();
        expect(result).toMatchObject({ status: 'ok', analyzed: 0 });
        // 행 변경 무효화 한 번만 — 보강 저장이 없으니 두 번째는 없다.
        expect(revalidateTag).toHaveBeenCalledTimes(1);
        warnSpy.mockRestore();
    });

    it('10분 플래그가 서 있으면 피드를 부르지 않고 recently-fetched를 돌려준다', async () => {
        vi.mocked(flagsModule.isRecentlyFetched).mockResolvedValue(true);

        const result = await ingestMarketNewsCategory('forex', {
            logLabel: 'test',
        });

        expect(result).toEqual({ status: 'recently-fetched' });
        expect(clientModule.getMarketNewsClient).not.toHaveBeenCalled();
    });

    it('피드가 실패하면 fetch-failed를 돌려준다(던지지 않는다)', async () => {
        vi.mocked(clientModule.getMarketNewsClient).mockReturnValue({
            fetchCategoryNews: vi.fn(async () => {
                throw new Error('402');
            }),
        } as never);
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);

        const result = await ingestMarketNewsCategory('forex', {
            logLabel: 'test',
        });

        expect(result).toEqual({ status: 'fetch-failed' });
        errorSpy.mockRestore();
    });

    it('upsert 실패 행은 오류 메시지(바인딩 값) 없이 이름만 로그에 남기고 계속 진행한다', async () => {
        vi.mocked(clientModule.getMarketNewsClient).mockReturnValue({
            fetchCategoryNews: vi.fn(async () => ['a', 'b', 'c'].map(makeItem)),
        } as never);
        vi.mocked(repoModule.DrizzleMarketNewsRepository).mockImplementation(
            function (this: unknown) {
                Object.assign(this as object, {
                    upsertMarketNewsItem: vi
                        .fn()
                        .mockRejectedValueOnce(
                            new Error('Failed query: bound param secret-body')
                        )
                        .mockResolvedValue(true),
                    attachAnalysis: vi.fn(async () => undefined),
                    listAnalyzedIds: vi.fn(async () => new Set<string>()),
                });
                return this;
            } as never
        );
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);

        const result = await ingestMarketNewsCategory('forex', {
            logLabel: 'test',
        });

        expect(result).toMatchObject({ status: 'ok', analyzed: 2 });
        expect(errorSpy).toHaveBeenCalledWith('[test] upsert failed', {
            name: 'Error',
            code: undefined,
        });
        expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(
            'secret-body'
        );
        errorSpy.mockRestore();
    });

    describe('네이버 기사 페이지 본문', () => {
        const ARTICLE_URL =
            'https://n.news.naver.com/mnews/article/055/0001234567';
        const SNIPPET =
            '코스피가 장중 5,300선을 넘었다가 오후 들어 상승폭을 줄여…';
        const FULL_BODY =
            '코스피가 올랐습니다.\n기관만 1조원 넘게 순매수하며 지수를 끌어올렸습니다.';

        function naverItem(
            overrides: { bodyTruncated?: boolean; articleBodyUrl?: string } = {}
        ) {
            return {
                ...makeItem('kr-1'),
                symbol: '__NEWS_KR__',
                source: 'Naver News',
                bodyEn: SNIPPET,
                bodyTruncated: true,
                articleBodyUrl: ARTICLE_URL,
                ...overrides,
            };
        }

        it('잘린 조각 대신 읽어 온 본문으로 요약하고, 저장하는 bodyKo는 조각으로 둔다', async () => {
            vi.mocked(
                articleBodyModule.fetchNaverArticleBody
            ).mockResolvedValue({
                text: FULL_BODY,
                truncated: false,
            });
            setupFeed([naverItem()]);

            await ingestMarketNewsCategory('kr', { logLabel: 'test' });

            expect(
                articleBodyModule.fetchNaverArticleBody
            ).toHaveBeenCalledWith(ARTICLE_URL);
            expect(core.runNewsCardAnalysis).toHaveBeenCalledWith({
                item: expect.objectContaining({
                    bodyEn: FULL_BODY,
                    bodyTruncated: false,
                }),
            });
            expect(attachAnalysis).toHaveBeenCalledWith(
                'kr-1',
                expect.objectContaining({ bodyKo: SNIPPET, summaryKo: '요약' }),
                expect.any(Date)
            );
        });

        it('상한에서 잘린 본문은 잘렸다고 알린다', async () => {
            vi.mocked(
                articleBodyModule.fetchNaverArticleBody
            ).mockResolvedValue({
                text: FULL_BODY,
                truncated: true,
            });
            setupFeed([naverItem()]);

            await ingestMarketNewsCategory('kr', { logLabel: 'test' });

            expect(core.runNewsCardAnalysis).toHaveBeenCalledWith({
                item: expect.objectContaining({
                    bodyEn: FULL_BODY,
                    bodyTruncated: true,
                }),
            });
        });

        it('본문을 못 읽으면 조각으로 요약하고 분석 결과를 그대로 저장한다', async () => {
            vi.mocked(
                articleBodyModule.fetchNaverArticleBody
            ).mockResolvedValue(null);
            setupFeed([naverItem()]);

            await ingestMarketNewsCategory('kr', { logLabel: 'test' });

            expect(core.runNewsCardAnalysis).toHaveBeenCalledWith({
                item: expect.objectContaining({ bodyEn: SNIPPET }),
            });
            expect(attachAnalysis).toHaveBeenCalledWith(
                'kr-1',
                DONE.result,
                expect.any(Date)
            );
        });

        it('기사 페이지 주소가 없거나 본문이 잘리지 않았으면 읽지 않는다', async () => {
            setupFeed([
                naverItem({ articleBodyUrl: undefined }),
                { ...naverItem({ bodyTruncated: false }), id: 'kr-2' },
            ]);

            await ingestMarketNewsCategory('kr', { logLabel: 'test' });

            expect(
                articleBodyModule.fetchNaverArticleBody
            ).not.toHaveBeenCalled();
            expect(core.runNewsCardAnalysis).toHaveBeenCalledTimes(2);
        });
    });
});
