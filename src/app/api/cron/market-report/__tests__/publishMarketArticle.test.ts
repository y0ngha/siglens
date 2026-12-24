import {
    KR_LONG_NARRATIVE,
    buildKrCloseSnapshot,
    buildKrPreopenSnapshot,
} from '@/entities/market-article/__tests__/fixtures/krSnapshots';
import { buildUsCloseSnapshot } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import {
    FIXTURE_PREOPEN_NARRATIVE,
    buildUsPreopenSnapshot,
} from '@/entities/market-article/__tests__/fixtures/usPreopenSnapshot';
import {
    marketDailyMarketHubPath,
    marketDailyArticlePath,
} from '@/entities/market-article/lib/articlePaths';
import type {
    MarketArticleListItem,
    MarketArticleNarrative,
} from '@/entities/market-article/model';
import { MARKET_ARTICLE_MIN_NARRATIVE_CHARS } from '@/shared/config/marketArticle';
import { SITE_URL } from '@/shared/lib/seo';
import { NARRATIVE_SIMILARITY_THRESHOLD } from '@/shared/lib/textSimilarity';
import type { ComposerResult } from '../marketWrapComposer';
import {
    CROSS_KIND_WINDOW_MS,
    INDEXNOW_DELAY_MS,
    SIMILARITY_WINDOW,
    countArticleInternalLinks,
    countKrArticleInternalLinks,
    countKrPreopenInternalLinks,
    countPreopenInternalLinks,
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
    const notify = vi.fn().mockResolvedValue(true);
    const deps: PublishDeps = {
        repository: { upsert },
        revalidate,
        enqueueIndexNow,
        notify,
    };
    return { deps, upsert, revalidate, enqueueIndexNow, notify };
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
            seo: {
                indexable: true,
                reasons: [],
                similarity: null,
                crossKindSimilarity: null,
            },
        });
    });

    it('문장을 빼고 낸 글이면 그 기록을 verification에 남긴다', async () => {
        const { deps, upsert } = makeDeps();
        const trimmed = { attempt: 3, removed: ['금리는 내렸어요.'] };

        await publishMarketArticle(
            deps,
            input({
                composed: composed({ verification: { attempts: [], trimmed } }),
            })
        );

        expect(storedArticle(upsert).verification.trimmed).toEqual(trimmed);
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
                {
                    url: `${SITE_URL}${marketDailyMarketHubPath('us')}`,
                    notBeforeMs,
                },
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

describe('publishMarketArticle: 다른 종류 글과의 근접 중복', () => {
    beforeEach(() => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    /** 한국 개장 전 글처럼 종류·시장이 다른 최근 글. 발행 시각이 `hoursAgo`시간 전이다. */
    function otherKind(
        narrative: MarketArticleNarrative | null,
        hoursAgo: number,
        overrides: Partial<MarketArticleListItem> = {}
    ): MarketArticleListItem {
        return {
            ...listItem('2026-12-09', narrative),
            kind: 'preopen',
            market: 'kr',
            slug: '2026-12-09',
            publishedAt: new Date(
                NOW.getTime() - hoursAgo * 3_600_000
            ).toISOString(),
            ...overrides,
        };
    }

    function depsWith(recent: MarketArticleListItem[]) {
        const made = makeDeps();
        const listRecentAcrossKinds = vi.fn().mockResolvedValue(recent);
        return {
            ...made,
            listRecentAcrossKinds,
            deps: { ...made.deps, listRecentAcrossKinds } satisfies PublishDeps,
        };
    }

    it('36시간 전부터 지금까지를 창으로 읽는다', async () => {
        const { deps, listRecentAcrossKinds } = depsWith([]);

        await publishMarketArticle(deps, input());

        expect(listRecentAcrossKinds).toHaveBeenCalledWith(
            new Date(NOW.getTime() - CROSS_KIND_WINDOW_MS)
        );
        expect(CROSS_KIND_WINDOW_MS).toBe(36 * 3_600_000);
    });

    it('다른 종류 글과 서술이 거의 같으면 noindex이고 유사도를 기록한다', async () => {
        const { deps, upsert, enqueueIndexNow } = depsWith([
            otherKind(LONG_NARRATIVE, 8),
        ]);

        const outcome = await publishMarketArticle(deps, input());

        expect(outcome.indexable).toBe(false);
        expect(outcome.seo.reasons).toEqual(['too_similar_cross_kind']);
        expect(outcome.seo.crossKindSimilarity).toBeGreaterThanOrEqual(
            NARRATIVE_SIMILARITY_THRESHOLD
        );
        expect(storedArticle(upsert).verification.seo).toMatchObject({
            indexable: false,
            reasons: ['too_similar_cross_kind'],
            similarity: null,
        });
        expect(enqueueIndexNow).not.toHaveBeenCalled();
    });

    it('다른 종류 글과 충분히 다르면 색인 대상이다', async () => {
        const { deps } = depsWith([otherKind(OTHER_NARRATIVE, 8)]);

        const outcome = await publishMarketArticle(deps, input());

        expect(outcome.indexable).toBe(true);
        expect(outcome.seo.crossKindSimilarity).toBeLessThan(
            NARRATIVE_SIMILARITY_THRESHOLD
        );
    });

    it('같은 종류·같은 시장 글은 이 점검에서 비교하지 않는다(직전 글 점검 몫이다)', async () => {
        const { deps } = depsWith([
            otherKind(LONG_NARRATIVE, 8, { kind: 'close', market: 'us' }),
        ]);

        const outcome = await publishMarketArticle(deps, input());

        expect(outcome.seo.crossKindSimilarity).toBeNull();
        expect(outcome.indexable).toBe(true);
    });

    it.each([
        ['종류만 다르고 시장은 같은', { kind: 'preopen', market: 'us' }],
        ['시장만 다르고 종류는 같은', { kind: 'close', market: 'kr' }],
    ] as const)('%s 글도 비교한다', async (_label, overrides) => {
        const { deps } = depsWith([otherKind(LONG_NARRATIVE, 8, overrides)]);

        const outcome = await publishMarketArticle(deps, input());

        expect(outcome.seo.reasons).toEqual(['too_similar_cross_kind']);
        expect(outcome.seo.crossKindSimilarity).toBeGreaterThanOrEqual(
            NARRATIVE_SIMILARITY_THRESHOLD
        );
    });

    it('창의 앞 끝(정확히 36시간 전)에 발행된 글은 비교하고 1ms 앞선 글은 비교하지 않는다', async () => {
        const edge = otherKind(LONG_NARRATIVE, 0, {
            publishedAt: new Date(
                NOW.getTime() - CROSS_KIND_WINDOW_MS
            ).toISOString(),
        });
        const justBefore = otherKind(LONG_NARRATIVE, 0, {
            publishedAt: new Date(
                NOW.getTime() - CROSS_KIND_WINDOW_MS - 1
            ).toISOString(),
        });

        const atEdge = await publishMarketArticle(
            depsWith([edge]).deps,
            input()
        );
        const beforeEdge = await publishMarketArticle(
            depsWith([justBefore]).deps,
            input()
        );

        expect(atEdge.seo.crossKindSimilarity).not.toBeNull();
        expect(beforeEdge.seo.crossKindSimilarity).toBeNull();
    });

    it('창의 뒤 끝(지금 정각)에 발행된 글은 비교하고 1ms 뒤의 글은 비교하지 않는다', async () => {
        const atNow = otherKind(LONG_NARRATIVE, 0);
        const afterNow = otherKind(LONG_NARRATIVE, 0, {
            publishedAt: new Date(NOW.getTime() + 1).toISOString(),
        });

        const atEdge = await publishMarketArticle(
            depsWith([atNow]).deps,
            input()
        );
        const afterEdge = await publishMarketArticle(
            depsWith([afterNow]).deps,
            input()
        );

        expect(atEdge.seo.crossKindSimilarity).not.toBeNull();
        expect(afterEdge.seo.crossKindSimilarity).toBeNull();
    });

    it('창 밖(36시간보다 오래됨)이거나 발행 시각이 없거나 서술이 없는 글은 비교하지 않는다', async () => {
        const { deps } = depsWith([
            otherKind(LONG_NARRATIVE, 37),
            otherKind(LONG_NARRATIVE, 2, { publishedAt: null }),
            otherKind(null, 2),
        ]);

        const outcome = await publishMarketArticle(deps, input());

        expect(outcome.seo.crossKindSimilarity).toBeNull();
        expect(outcome.indexable).toBe(true);
    });

    it('서술이 없는 다른 종류 글이 섞여 있어도 서술이 있는 글과의 유사도는 구한다', async () => {
        const { deps } = depsWith([
            otherKind(null, 2),
            otherKind(LONG_NARRATIVE, 8),
        ]);

        const outcome = await publishMarketArticle(deps, input());

        expect(outcome.seo.crossKindSimilarity).toBe(1);
        expect(outcome.seo.reasons).toEqual(['too_similar_cross_kind']);
    });

    it('읽기가 던져도 점검만 건너뛰고 발행은 성공이다', async () => {
        const made = makeDeps();
        const deps: PublishDeps = {
            ...made.deps,
            listRecentAcrossKinds: vi.fn().mockRejectedValue(new Error('db')),
        };

        const outcome = await publishMarketArticle(deps, input());

        expect(outcome.written).toBe(true);
        expect(outcome.indexable).toBe(true);
        expect(outcome.seo.crossKindSimilarity).toBeNull();
    });

    it('읽는 함수가 없으면 점검을 건너뛴다', async () => {
        const { deps } = makeDeps();

        const outcome = await publishMarketArticle(deps, input());

        expect(outcome.seo.crossKindSimilarity).toBeNull();
        // 없는 함수를 부르다 던져 잡힌 것이 아니라 호출 전에 건너뛴다.
        expect(console.error).not.toHaveBeenCalled();
    });

    it('서술이 없는 글(표만)은 다른 종류 글을 읽지도 않는다', async () => {
        const { deps, listRecentAcrossKinds } = depsWith([
            otherKind(LONG_NARRATIVE, 8),
        ]);

        await publishMarketArticle(
            deps,
            input({
                composed: composed({ status: 'data_only', narrative: null }),
            })
        );

        expect(listRecentAcrossKinds).not.toHaveBeenCalled();
    });

    it('운영자 알림에 다른 종류 글과의 유사도를 싣는다', async () => {
        const { deps, notify } = depsWith([
            otherKind(LONG_NARRATIVE, 8),
            otherKind(OTHER_NARRATIVE, 4),
        ]);

        const outcome = await publishMarketArticle(deps, input());

        const mail = notify.mock.calls.find(([message]) =>
            message.subject.includes('검색에 노출하지 않고')
        )?.[0];
        expect(mail.text).toContain(
            '걸린 점검: 같은 날 다른 종류 글과 너무 비슷함'
        );
        // 가장 닮은 글의 백분율(0~100)이다: 같은 서술이라 100이다.
        expect(outcome.seo.crossKindSimilarity).toBe(1);
        expect(mail.text).toContain(
            '같은 시기 다른 종류 글과는 100% 닮았어요.'
        );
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

describe('publishMarketArticle: 내부 링크 수는 글 종류·시장별 계산을 쓴다', () => {
    const KR_TITLE =
        '12월 11일 코스피 마감: 코스피 1.20% 상승, 코스닥 0.80% 하락';
    const KR_NOW = new Date('2026-12-11T06:56:07.123Z');

    const reasonsOf = (upsert: ReturnType<typeof vi.fn>, market: string) =>
        upsert.mock.calls.find(([stored]) => stored.market === market)?.[0]
            .verification.seo.reasons;

    it('미국 마감 글은 섹터 링크가 없으면 내부 링크 2개라 internal_links로 noindex다', async () => {
        const { deps, upsert } = makeDeps();

        await publishMarketArticle(
            deps,
            input({ snapshot: buildUsCloseSnapshot({ sectors: [] }) })
        );

        expect(reasonsOf(upsert, 'us')).toEqual([
            'no_tables',
            'internal_links',
        ]);
    });

    it('한국 마감 글은 섹터가 없어도 고정 링크 3개라 internal_links가 아니다(표가 없는 이유만 남는다)', async () => {
        const { deps, upsert } = makeDeps();

        await publishMarketArticle(deps, {
            snapshot: buildKrCloseSnapshot({ sectors: [] }),
            title: KR_TITLE,
            composed: composed({ narrative: KR_LONG_NARRATIVE }),
            attempts: 1,
            now: KR_NOW,
            recent: [],
            alerted: false,
        });

        expect(reasonsOf(upsert, 'kr')).toEqual(['no_tables']);
    });
});

describe('countArticleInternalLinks', () => {
    it('경제·뉴스 링크 둘에 섹터 ETF 링크를 더한다', () => {
        expect(countArticleInternalLinks(buildUsCloseSnapshot())).toBe(
            2 + buildUsCloseSnapshot().sectors.length
        );
    });
});

describe('countPreopenInternalLinks', () => {
    it('본문 끝 세 링크에 전 거래일 마감 글 링크가 있으면 하나 더한다', () => {
        expect(countPreopenInternalLinks(buildUsPreopenSnapshot())).toBe(4);
        expect(
            countPreopenInternalLinks(
                buildUsPreopenSnapshot({ previousClose: null })
            )
        ).toBe(3);
    });
});

describe('publishMarketArticle: 장 시작 전 글', () => {
    const PREOPEN_NOW = new Date('2026-12-10T13:21:07.123Z');
    const PREOPEN_TITLE =
        '12월 10일 미국 증시 개장 전: S&P 500 선물 0.30% 상승';

    function preopenInput(overrides: Partial<PublishInput> = {}): PublishInput {
        return {
            snapshot: buildUsPreopenSnapshot(),
            title: PREOPEN_TITLE,
            composed: composed({ narrative: FIXTURE_PREOPEN_NARRATIVE }),
            attempts: 1,
            now: PREOPEN_NOW,
            recent: [],
            alerted: false,
            ...overrides,
        };
    }

    beforeEach(() => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('짧은 판(2단락)도 preopen 종류로 published·indexable 저장한다', async () => {
        const { deps, upsert } = makeDeps();

        const outcome = await publishMarketArticle(deps, preopenInput());

        expect({
            status: outcome.status,
            indexable: outcome.indexable,
            reasons: outcome.seo.reasons,
        }).toEqual({ status: 'published', indexable: true, reasons: [] });
        expect(upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                kind: 'preopen',
                market: 'us',
                slug: '2026-12-10',
                locale: 'ko',
                sessionDate: '2026-12-10',
                title: PREOPEN_TITLE,
                narrative: FIXTURE_PREOPEN_NARRATIVE,
                status: 'published',
                indexable: true,
                publishedAt: PREOPEN_NOW,
            })
        );
    });

    it('같은 서술이 마감 글이라면 단락이 모자라 색인하지 않는다(종류마다 기준이 다르다)', async () => {
        const { deps } = makeDeps();

        const outcome = await publishMarketArticle(
            deps,
            input({
                composed: composed({ narrative: FIXTURE_PREOPEN_NARRATIVE }),
            })
        );

        expect(outcome.indexable).toBe(false);
        expect(outcome.seo.reasons).toContain('paragraph_count');
    });

    it('선물 표가 비면 색인하지 않는다', async () => {
        const { deps } = makeDeps();

        const outcome = await publishMarketArticle(
            deps,
            preopenInput({ snapshot: buildUsPreopenSnapshot({ futures: [] }) })
        );

        expect(outcome.indexable).toBe(false);
        expect(outcome.seo.reasons).toContain('no_tables');
    });

    it('인용한 기사만 sources에 싣는다', async () => {
        const { deps, upsert } = makeDeps();

        await publishMarketArticle(deps, preopenInput());

        expect(upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                sources: [expect.objectContaining({ id: 'news-1' })],
            })
        );
    });

    it('직전 장 시작 전 글과 서술이 같으면 발행하되 색인하지 않는다', async () => {
        const { deps } = makeDeps();

        const outcome = await publishMarketArticle(
            deps,
            preopenInput({
                recent: [
                    {
                        ...listItem('2026-12-09', FIXTURE_PREOPEN_NARRATIVE),
                        kind: 'preopen',
                    },
                ],
            })
        );

        expect(outcome.status).toBe('published');
        expect(outcome.indexable).toBe(false);
        expect(outcome.seo.reasons).toContain('too_similar');
    });

    it('발행 뒤 태그를 무효화하고 /preopen 주소와 허브를 IndexNow 대기열에 넣는다', async () => {
        const { deps, revalidate, enqueueIndexNow } = makeDeps();

        await publishMarketArticle(deps, preopenInput());

        expect(revalidate).toHaveBeenCalledWith('2026-12-10');
        expect(enqueueIndexNow).toHaveBeenCalledWith(
            [
                {
                    url: `${SITE_URL}/market/daily/us/2026-12-10/preopen`,
                    notBeforeMs: PREOPEN_NOW.getTime() + INDEXNOW_DELAY_MS,
                },
                {
                    url: `${SITE_URL}${marketDailyMarketHubPath('us')}`,
                    notBeforeMs: PREOPEN_NOW.getTime() + INDEXNOW_DELAY_MS,
                },
            ],
            PREOPEN_NOW
        );
    });

    it('이미 발행된 행이 있어 쓰지 못하면 무효화·제출을 하지 않는다', async () => {
        const { deps, revalidate, enqueueIndexNow } = makeDeps(false);

        const outcome = await publishMarketArticle(deps, preopenInput());

        expect(outcome.written).toBe(false);
        expect(revalidate).not.toHaveBeenCalled();
        expect(enqueueIndexNow).not.toHaveBeenCalled();
    });

    it('서술이 없으면 data_only로 낮추고 색인하지 않는다', async () => {
        const { deps, upsert } = makeDeps();

        const outcome = await publishMarketArticle(
            deps,
            preopenInput({
                composed: composed({
                    status: 'data_only',
                    narrative: null,
                    model: null,
                }),
            })
        );

        expect(outcome).toMatchObject({
            status: 'data_only',
            indexable: false,
        });
        expect(upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                kind: 'preopen',
                status: 'data_only',
                publishedAt: null,
            })
        );
    });
});

describe('publishMarketArticle: seo_noindex 알림', () => {
    beforeEach(() => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('발행했지만 색인하지 않는 글은 이유와 유사도를 담아 한 번 알린다', async () => {
        const { deps, notify } = makeDeps();

        await publishMarketArticle(
            deps,
            input({ recent: [listItem('2026-12-08', LONG_NARRATIVE)] })
        );

        expect(notify).toHaveBeenCalledTimes(1);
        const mail = notify.mock.calls.find(([message]) =>
            message.subject.includes('검색에 노출하지 않고')
        )?.[0];
        expect(mail.text).toContain('걸린 점검: 직전 글과 너무 비슷함');
        expect(mail.text).toMatch(/직전 글과 서술이 \d+% 닮았어요/);
        expect(mail.text).toContain('미국 장 마감 글');
        // 다른 종류 글과 견주지 못했으면 그 문장을 붙이지 않는다.
        expect(mail.text).not.toContain('다른 종류 글과는');
    });

    it('비교할 직전 글이 없으면 그 사실을 적는다', async () => {
        const { deps, notify } = makeDeps();
        const narrative: MarketArticleNarrative = {
            summary: LONG_NARRATIVE.summary,
            paragraphs: LONG_NARRATIVE.paragraphs.slice(0, 2),
        };

        await publishMarketArticle(
            deps,
            input({ composed: composed({ narrative }) })
        );

        expect(notify).toHaveBeenCalledWith(
            expect.objectContaining({
                text: expect.stringContaining('비교할 직전 글이 없어요'),
            })
        );
    });

    it('색인 대상 글에는 알리지 않는다', async () => {
        const { deps, notify } = makeDeps();

        await publishMarketArticle(deps, input());

        expect(notify).not.toHaveBeenCalled();
    });

    it('표만 낸 글(data_only)은 seo_noindex로 알리지 않는다', async () => {
        const { deps, notify } = makeDeps();

        await publishMarketArticle(
            deps,
            input({
                composed: composed({
                    status: 'data_only',
                    narrative: null,
                    model: null,
                }),
            })
        );

        expect(notify).not.toHaveBeenCalled();
    });

    it('쓰지 못했으면(이미 발행된 행) 알리지 않는다', async () => {
        const { deps, notify } = makeDeps(false);

        await publishMarketArticle(
            deps,
            input({ recent: [listItem('2026-12-08', LONG_NARRATIVE)] })
        );

        expect(notify).not.toHaveBeenCalled();
    });

    it('알림이 던져도 발행 결과는 그대로다', async () => {
        const { deps, notify } = makeDeps();
        notify.mockRejectedValue(new Error('smtp down'));

        const outcome = await publishMarketArticle(
            deps,
            input({ recent: [listItem('2026-12-08', LONG_NARRATIVE)] })
        );

        expect(outcome).toMatchObject({ written: true, indexable: false });
    });

    it('장 시작 전 글이면 그 글이라고 밝힌다', async () => {
        const { deps, notify } = makeDeps();
        const base = buildUsPreopenSnapshot();

        await publishMarketArticle(deps, {
            snapshot: { ...base, futures: [] },
            title: '12월 10일 미국 증시 장 시작 전: 선물 보합 출발',
            composed: composed({ narrative: FIXTURE_PREOPEN_NARRATIVE }),
            attempts: 1,
            now: NOW,
            recent: [],
            alerted: false,
        });

        expect(notify).toHaveBeenCalledWith(
            expect.objectContaining({
                text: expect.stringMatching(/미국 장 시작 전 글[\s\S]*표 없음/),
            })
        );
    });
});

describe('countKrArticleInternalLinks', () => {
    it('/market/kr, /economy/kr, /news 셋에 간밤 미국 장 글 링크가 있으면 하나 더다(한국 섹터 ETF는 링크가 없다)', () => {
        expect({
            withOvernight: countKrArticleInternalLinks(buildKrCloseSnapshot()),
            without: countKrArticleInternalLinks(
                buildKrCloseSnapshot({ usOvernight: null })
            ),
        }).toEqual({ withOvernight: 4, without: 3 });
    });
});

describe('countKrPreopenInternalLinks', () => {
    it('세 링크에 간밤 미국 장 글과 전 거래일 마감 글이 각각 있으면 하나씩 더한다', () => {
        expect({
            both: countKrPreopenInternalLinks(buildKrPreopenSnapshot()),
            noPrevious: countKrPreopenInternalLinks(
                buildKrPreopenSnapshot({ previousClose: null })
            ),
            neither: countKrPreopenInternalLinks(
                buildKrPreopenSnapshot({
                    previousClose: null,
                    usOvernight: null,
                })
            ),
        }).toEqual({ both: 5, noPrevious: 4, neither: 3 });
    });
});

describe('publishMarketArticle: 한국 글', () => {
    const KR_TITLE =
        '12월 11일 코스피 마감: 코스피 1.20% 상승, 코스닥 0.80% 하락';
    const KR_NOW = new Date('2026-12-11T06:56:07.123Z');

    function krInput(overrides: Partial<PublishInput> = {}): PublishInput {
        return {
            snapshot: buildKrCloseSnapshot(),
            title: KR_TITLE,
            composed: composed({ narrative: KR_LONG_NARRATIVE }),
            attempts: 1,
            now: KR_NOW,
            recent: [],
            alerted: false,
            ...overrides,
        };
    }

    beforeEach(() => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('한국 마감 글은 시장 kr·한국 세션 날짜 키로 저장하고 색인 대상이다', async () => {
        const { deps, upsert } = makeDeps();

        const outcome = await publishMarketArticle(deps, krInput());

        expect({
            outcome: [outcome.status, outcome.indexable],
            row: upsert.mock.calls.find(
                ([stored]) => stored.market === 'kr'
            )?.[0],
        }).toEqual({
            outcome: ['published', true],
            row: expect.objectContaining({
                kind: 'close',
                market: 'kr',
                slug: '2026-12-11',
                locale: 'ko',
                sessionDate: '2026-12-11',
                indexable: true,
            }),
        });
    });

    it('한국 개장 전 글은 개장 전 종류로 저장한다', async () => {
        const { deps, upsert } = makeDeps();

        await publishMarketArticle(
            deps,
            krInput({ snapshot: buildKrPreopenSnapshot() })
        );

        expect(
            upsert.mock.calls.find(([stored]) => stored.market === 'kr')?.[0]
        ).toMatchObject({ kind: 'preopen', market: 'kr', indexable: true });
    });

    it('색인 대상이면 IndexNow에 한국 글 주소와 허브를 올린다', async () => {
        const { deps, enqueueIndexNow } = makeDeps();

        await publishMarketArticle(deps, krInput());

        const [entries] = enqueueIndexNow.mock.calls.find(([list]) =>
            Array.isArray(list)
        ) ?? [[]];
        expect(entries.map((entry: { url: string }) => entry.url)).toEqual([
            `${SITE_URL}/market/daily/kr/2026-12-11`,
            `${SITE_URL}${marketDailyMarketHubPath('kr')}`,
        ]);
    });

    it('한국 개장 전 글은 /preopen 한국 주소를 올린다', async () => {
        const { deps, enqueueIndexNow } = makeDeps();

        await publishMarketArticle(
            deps,
            krInput({ snapshot: buildKrPreopenSnapshot() })
        );

        const [entries] = enqueueIndexNow.mock.calls.find(([list]) =>
            Array.isArray(list)
        ) ?? [[]];
        expect(entries[0]).toMatchObject({
            url: `${SITE_URL}/market/daily/kr/2026-12-11/preopen`,
        });
    });

    it('SEO 점검에 걸리면 noindex로 발행하고 알림에 한국 글이라고 쓴다', async () => {
        const { deps, notify } = makeDeps();

        const outcome = await publishMarketArticle(
            deps,
            krInput({
                composed: composed({ narrative: LONG_NARRATIVE }),
                title: '짧',
            })
        );

        expect({
            indexable: outcome.indexable,
            text: notify.mock.calls.find(([mail]) => mail.text)?.[0].text,
        }).toEqual({
            indexable: false,
            text: expect.stringContaining('한국 장 마감 글'),
        });
    });

    it('서술이 같은 한국 글끼리 유사도를 본다(직전 한국 글 서술과 같으면 too_similar)', async () => {
        const { deps } = makeDeps();
        const previous: MarketArticleListItem = {
            ...listItem('2026-12-10', KR_LONG_NARRATIVE),
            market: 'kr',
        };

        const outcome = await publishMarketArticle(
            deps,
            krInput({ recent: [previous] })
        );

        expect(outcome.seo.reasons).toContain('too_similar');
    });

    it('이미 발행된 행이 있어 쓰지 못하면 written가 false이고 알림·색인도 하지 않는다', async () => {
        const { deps, enqueueIndexNow, revalidate } = makeDeps(false);

        const outcome = await publishMarketArticle(deps, krInput());

        expect({
            written: outcome.written,
            revalidated: revalidate.mock.calls.length,
            indexed: enqueueIndexNow.mock.calls.length,
        }).toEqual({ written: false, revalidated: 0, indexed: 0 });
    });

    it('저장 뒤 태그 무효화는 그 날짜로 부른다', async () => {
        const { deps, revalidate } = makeDeps();

        await publishMarketArticle(deps, krInput());

        expect(revalidate).toHaveBeenCalledWith('2026-12-11');
    });
});
