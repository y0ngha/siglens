import { buildUsCloseSnapshot } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import {
    MARKET_DAILY_PATH,
    marketDailyArticlePath,
} from '@/entities/market-article/lib/articlePaths';
import { NARRATIVE_SIMILARITY_THRESHOLD } from '@/entities/market-article/lib/narrativeSimilarity';
import type {
    MarketArticleListItem,
    MarketArticleNarrative,
} from '@/entities/market-article/model';
import { MARKET_ARTICLE_MIN_NARRATIVE_CHARS } from '@/shared/config/marketArticle';
import { SITE_URL } from '@/shared/lib/seo';
import type { ComposerResult } from '../marketWrapComposer';
import {
    INDEXNOW_DELAY_MS,
    SIMILARITY_WINDOW,
    countArticleInternalLinks,
    publishMarketArticle,
    type PublishDeps,
    type PublishInput,
} from '../publishMarketArticle';
import { LONG_NARRATIVE, OTHER_NARRATIVE } from './fixtures/narratives';

const NOW = new Date('2026-12-09T21:41:07.123Z');
const TITLE = '12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승';

function composed(overrides: Partial<ComposerResult> = {}): ComposerResult {
    return {
        status: 'published',
        narrative: LONG_NARRATIVE,
        verification: {
            attempts: [{ check: { ok: true, problems: [] }, review: null }],
        },
        model: 'deepseek-v4.1-pro',
        promptVersion: 'market-wrap-1',
        ...overrides,
    };
}

function listItem(
    sessionDate: string,
    narrative: MarketArticleNarrative | null
): MarketArticleListItem {
    return {
        id: `id-${sessionDate}`,
        kind: 'close',
        market: 'us',
        slug: sessionDate,
        sessionDate,
        locale: 'ko',
        title: `${sessionDate} 마감`,
        summary: narrative?.summary ?? null,
        narrative,
        status: narrative === null ? 'data_only' : 'published',
        model: null,
        promptVersion: null,
        indexable: true,
        attempts: 1,
        publishedAt: null,
        updatedAt: '2026-12-08T21:40:00.000Z',
    };
}

/** 저장 호출의 인자. 테스트마다 새 mock이라 `kind`로 그 호출을 찾는다. */
function storedArticle(upsert: ReturnType<typeof vi.fn>) {
    return upsert.mock.calls.find(([stored]) => stored.kind === 'close')?.[0];
}

function makeDeps(upsertResult = true) {
    const upsert = vi.fn().mockResolvedValue(upsertResult);
    const revalidate = vi.fn();
    const enqueueIndexNow = vi.fn().mockResolvedValue(2);
    const deps: PublishDeps = {
        repository: { upsert },
        revalidate,
        enqueueIndexNow,
    };
    return { deps, upsert, revalidate, enqueueIndexNow };
}

function input(overrides: Partial<PublishInput> = {}): PublishInput {
    return {
        snapshot: buildUsCloseSnapshot(),
        title: TITLE,
        composed: composed(),
        attempts: 1,
        now: NOW,
        recent: [],
        alerted: false,
        ...overrides,
    };
}

describe('publishMarketArticle: 발행', () => {
    beforeEach(() => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('긴 서술은 published·indexable로 저장한다', async () => {
        const { deps, upsert } = makeDeps();

        const outcome = await publishMarketArticle(deps, input());

        expect({
            outcome: outcome.status,
            indexable: outcome.indexable,
        }).toEqual({ outcome: 'published', indexable: true });
        expect(upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                kind: 'close',
                market: 'us',
                slug: '2026-12-09',
                locale: 'ko',
                sessionDate: '2026-12-09',
                title: TITLE,
                summary: LONG_NARRATIVE.summary,
                narrative: LONG_NARRATIVE,
                status: 'published',
                indexable: true,
                attempts: 1,
                publishedAt: NOW,
                model: 'deepseek-v4.1-pro',
                promptVersion: 'market-wrap-1',
            })
        );
    });

    it('서술이 인용한 기사만 sources에 싣는다', async () => {
        const { deps, upsert } = makeDeps();
        const narrative: MarketArticleNarrative = {
            ...LONG_NARRATIVE,
            paragraphs: LONG_NARRATIVE.paragraphs.map(paragraph => ({
                ...paragraph,
                sourceIds: paragraph.sourceIds.filter(id => id === 'news-2'),
            })),
        };

        await publishMarketArticle(
            deps,
            input({ composed: composed({ narrative }) })
        );

        expect(
            storedArticle(upsert).sources.map((s: { id: string }) => s.id)
        ).toEqual(['news-2']);
    });

    it('검증 기록과 SEO 점검 결과를 verification에 남긴다', async () => {
        const { deps, upsert } = makeDeps();

        await publishMarketArticle(deps, input());

        expect(storedArticle(upsert).verification).toEqual({
            attempts: [{ check: { ok: true, problems: [] }, review: null }],
            seo: { indexable: true, reasons: [], similarity: null },
        });
    });

    it('프롬프트 버전이 있으면 verification에 따로 남긴다', async () => {
        const { deps, upsert } = makeDeps();

        await publishMarketArticle(
            deps,
            input({
                composed: composed({
                    verification: {
                        attempts: [],
                        promptVersions: { write: 'w1', review: 'r1' },
                    },
                    promptVersion: 'w1/r1',
                }),
            })
        );

        const stored = storedArticle(upsert);
        expect({
            versions: stored.verification.promptVersions,
            column: stored.promptVersion,
        }).toEqual({
            versions: { write: 'w1', review: 'r1' },
            column: 'w1/r1',
        });
    });

    it('알림을 이미 보냈다면 alerted 표식을 남긴다', async () => {
        const { deps, upsert } = makeDeps();

        await publishMarketArticle(deps, input({ alerted: true }));

        expect(storedArticle(upsert).verification.alerted).toBe(true);
    });

    it('저장 뒤 글 읽기 캐시를 그 날짜로 무효화한다', async () => {
        const { deps, revalidate } = makeDeps();

        await publishMarketArticle(deps, input());

        expect(revalidate).toHaveBeenCalledWith('2026-12-09');
    });
});

describe('publishMarketArticle: IndexNow', () => {
    beforeEach(() => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('색인 대상이면 글과 허브를 지연을 두고 대기열에 넣는다', async () => {
        const { deps, enqueueIndexNow } = makeDeps();
        const notBeforeMs = NOW.getTime() + INDEXNOW_DELAY_MS;

        await publishMarketArticle(deps, input());

        expect(enqueueIndexNow).toHaveBeenCalledWith(
            [
                {
                    url: `${SITE_URL}${marketDailyArticlePath('2026-12-09')}`,
                    notBeforeMs,
                },
                { url: `${SITE_URL}${MARKET_DAILY_PATH}`, notBeforeMs },
            ],
            NOW
        );
    });

    it('표만 낸 글은 대기열에 넣지 않는다', async () => {
        const { deps, enqueueIndexNow, revalidate } = makeDeps();

        const outcome = await publishMarketArticle(
            deps,
            input({
                composed: composed({
                    status: 'data_only',
                    narrative: null,
                    model: null,
                }),
            })
        );

        expect({
            status: outcome.status,
            indexable: outcome.indexable,
            queued: enqueueIndexNow.mock.calls.length,
            revalidated: revalidate.mock.calls.length,
        }).toEqual({
            status: 'data_only',
            indexable: false,
            queued: 0,
            revalidated: 1,
        });
    });

    it('서술이 최소 길이보다 짧으면 noindex로 발행하고 대기열에 넣지 않는다', async () => {
        const { deps, upsert, enqueueIndexNow } = makeDeps();
        const narrative: MarketArticleNarrative = {
            summary: LONG_NARRATIVE.summary,
            paragraphs: LONG_NARRATIVE.paragraphs.map(paragraph => ({
                ...paragraph,
                body: '짧은 단락이에요.',
            })),
        };

        const outcome = await publishMarketArticle(
            deps,
            input({ composed: composed({ narrative }) })
        );

        expect(MARKET_ARTICLE_MIN_NARRATIVE_CHARS).toBeGreaterThan(
            [...(narrative.summary + '짧은 단락이에요.'.repeat(3))].length
        );
        expect({
            status: outcome.status,
            indexable: outcome.indexable,
            reasons: storedArticle(upsert).verification.seo.reasons,
            queued: enqueueIndexNow.mock.calls.length,
        }).toEqual({
            status: 'published',
            indexable: false,
            reasons: ['narrative_too_short'],
            queued: 0,
        });
    });

    it('단락이 3개보다 적으면 noindex다', async () => {
        const { deps, upsert } = makeDeps();
        const narrative: MarketArticleNarrative = {
            summary: LONG_NARRATIVE.summary,
            paragraphs: LONG_NARRATIVE.paragraphs.slice(0, 2),
        };

        await publishMarketArticle(
            deps,
            input({ composed: composed({ narrative }) })
        );

        expect(storedArticle(upsert).verification.seo.reasons).toContain(
            'paragraph_count'
        );
    });

    it('직전 글과 서술이 거의 같으면 noindex이고 유사도를 기록한다', async () => {
        const { deps, upsert, enqueueIndexNow } = makeDeps();

        const outcome = await publishMarketArticle(
            deps,
            input({ recent: [listItem('2026-12-08', LONG_NARRATIVE)] })
        );

        const seo = storedArticle(upsert).verification.seo;
        expect({
            indexable: outcome.indexable,
            reasons: seo.reasons,
            atLeastThreshold: seo.similarity >= NARRATIVE_SIMILARITY_THRESHOLD,
            queued: enqueueIndexNow.mock.calls.length,
        }).toEqual({
            indexable: false,
            reasons: ['too_similar'],
            atLeastThreshold: true,
            queued: 0,
        });
    });

    it('직전 글과 충분히 다르면 색인 대상이고 유사도는 기준 미만이다', async () => {
        const { deps, upsert } = makeDeps();

        const outcome = await publishMarketArticle(
            deps,
            input({ recent: [listItem('2026-12-08', OTHER_NARRATIVE)] })
        );

        const { similarity } = storedArticle(upsert).verification.seo;
        expect({
            indexable: outcome.indexable,
            belowThreshold: similarity < NARRATIVE_SIMILARITY_THRESHOLD,
        }).toEqual({ indexable: true, belowThreshold: true });
    });

    it('같은 날이거나 더 나중 날짜의 글, 서술 없는 글은 비교하지 않는다', async () => {
        const { deps, upsert } = makeDeps();

        await publishMarketArticle(
            deps,
            input({
                recent: [
                    listItem('2026-12-09', LONG_NARRATIVE),
                    listItem('2026-12-10', LONG_NARRATIVE),
                    listItem('2026-12-07', null),
                ],
            })
        );

        expect(storedArticle(upsert).verification.seo.similarity).toBeNull();
    });

    it('직전 7편까지만 비교한다', async () => {
        const { deps, upsert } = makeDeps();
        const recent = [
            ...Array.from({ length: SIMILARITY_WINDOW }, (_, i) =>
                listItem(`2026-12-0${8 - i}`, OTHER_NARRATIVE)
            ),
            listItem('2026-11-20', LONG_NARRATIVE),
        ];

        await publishMarketArticle(deps, input({ recent }));

        expect(storedArticle(upsert).indexable).toBe(true);
    });
});

describe('publishMarketArticle: 예외 경로', () => {
    beforeEach(() => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('작성기가 published라 했는데 서술이 없으면 data_only로 낮춘다', async () => {
        const { deps, upsert } = makeDeps();

        const outcome = await publishMarketArticle(
            deps,
            input({ composed: composed({ narrative: null }) })
        );

        expect({
            status: outcome.status,
            stored: storedArticle(upsert).status,
            publishedAt: storedArticle(upsert).publishedAt,
        }).toEqual({
            status: 'data_only',
            stored: 'data_only',
            publishedAt: null,
        });
    });

    it('이미 발행된 행이 있어 쓰지 못했으면 무효화도 제출도 하지 않는다', async () => {
        const { deps, revalidate, enqueueIndexNow } = makeDeps(false);

        const outcome = await publishMarketArticle(deps, input());

        expect({
            written: outcome.written,
            revalidated: revalidate.mock.calls.length,
            queued: enqueueIndexNow.mock.calls.length,
        }).toEqual({ written: false, revalidated: 0, queued: 0 });
    });

    it('저장이 실패하면 던진다', async () => {
        const { deps, upsert } = makeDeps();
        upsert.mockRejectedValue(new Error('db down'));

        await expect(publishMarketArticle(deps, input())).rejects.toThrow(
            'db down'
        );
    });

    it('무효화가 던져도 저장된 글을 실패로 만들지 않고 제출은 계속한다', async () => {
        const { deps, revalidate, enqueueIndexNow } = makeDeps();
        revalidate.mockImplementation(() => {
            throw new Error('no request scope');
        });

        const outcome = await publishMarketArticle(deps, input());

        expect({
            written: outcome.written,
            queued: enqueueIndexNow.mock.calls.length,
        }).toEqual({ written: true, queued: 1 });
    });

    it('대기열 적재가 던져도 발행은 성공이다', async () => {
        const { deps, enqueueIndexNow } = makeDeps();
        enqueueIndexNow.mockRejectedValue(new Error('redis down'));

        const outcome = await publishMarketArticle(deps, input());

        expect(outcome.written).toBe(true);
    });
});

describe('countArticleInternalLinks', () => {
    it('경제·뉴스 링크 둘에 섹터 ETF 링크를 더한다', () => {
        expect(countArticleInternalLinks(buildUsCloseSnapshot())).toBe(
            2 + buildUsCloseSnapshot().sectors.length
        );
    });
});
