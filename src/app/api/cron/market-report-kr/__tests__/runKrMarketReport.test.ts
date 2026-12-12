import {
    buildKrCloseSnapshot,
    buildKrPreopenSnapshot,
    KR_LONG_NARRATIVE,
} from '@/entities/market-article/__tests__/fixtures/krSnapshots';
import type {
    KrCloseArticleRecord,
    KrPreopenArticleRecord,
    MarketArticleListItem,
} from '@/entities/market-article/model';
import type {
    ComposerResult,
    MarketWrapComposer,
} from '../../market-report/marketWrapComposer';
import { dataOnlyComposer } from '../../market-report/marketWrapComposer';
import { SIMILARITY_WINDOW } from '../../market-report/publishMarketArticle';
import { KR_MAX_ATTEMPTS } from '../krSessionGate';
import {
    runKrMarketReport,
    type KrMarketReportDeps,
} from '../runKrMarketReport';

const CLOSE_TITLE =
    '12월 11일 코스피 마감: 코스피 1.20% 상승, 코스닥 0.80% 하락';
const PREOPEN_TITLE =
    '12월 11일 코스피 개장 전: 간밤 S&P 500 보합, 나스닥 0.16% 상승';
/** 금요일 15:55 KST. 마감 + 25분이다. */
const CLOSE_NOW = new Date('2026-12-11T06:55:00Z');
/** 마지막 마감 글 tick(17:50 KST). */
const FINAL_TICK_NOW = new Date('2026-12-11T08:50:00Z');
/** 금요일 08:05 KST. */
const PREOPEN_NOW = new Date('2026-12-10T23:05:00Z');
const live = (): boolean => false;

const PUBLISHED: ComposerResult = {
    status: 'published',
    narrative: KR_LONG_NARRATIVE,
    verification: {
        attempts: [{ check: { ok: true, problems: [] }, review: null }],
    },
    model: 'deepseek-v4.1-pro',
    promptVersion: 'kr-1/kr-r1',
};

const DEEPSEEK_DATA_ONLY: ComposerResult = {
    status: 'data_only',
    narrative: null,
    verification: {
        attempts: [{ check: { ok: false, problems: [] }, review: null }],
    },
    model: 'deepseek-v4.1-pro',
    promptVersion: 'kr-1/kr-r1',
};

function closeRecord(
    status: KrCloseArticleRecord['status'],
    attempts: number,
    alerted = false
): KrCloseArticleRecord {
    return {
        id: 'id-1',
        kind: 'close',
        market: 'kr',
        slug: '2026-12-11',
        sessionDate: '2026-12-11',
        locale: 'ko',
        title: CLOSE_TITLE,
        summary: null,
        narrative: null,
        data: buildKrCloseSnapshot(),
        sources: [],
        status,
        verification: { attempts: [], ...(alerted ? { alerted: true } : {}) },
        model: null,
        promptVersion: null,
        indexable: false,
        attempts,
        publishedAt: null,
        createdAt: '2026-12-11T06:51:00.000Z',
        updatedAt: '2026-12-11T06:51:00.000Z',
    };
}

function preopenRecord(
    status: KrPreopenArticleRecord['status'],
    attempts: number
): KrPreopenArticleRecord {
    return {
        ...closeRecord(status, attempts),
        kind: 'preopen',
        title: PREOPEN_TITLE,
        data: buildKrPreopenSnapshot(),
    };
}

function listItem(
    sessionDate: string,
    status: MarketArticleListItem['status'],
    model: string | null
): MarketArticleListItem {
    return {
        id: `id-${sessionDate}`,
        kind: 'close',
        market: 'kr',
        slug: sessionDate,
        sessionDate,
        locale: 'ko',
        title: `${sessionDate} 마감`,
        summary: null,
        narrative: null,
        status,
        model,
        promptVersion: null,
        indexable: false,
        attempts: 1,
        publishedAt: null,
        updatedAt: '2026-12-10T07:00:00.000Z',
    };
}

interface Setup {
    existingClose?: KrCloseArticleRecord | null;
    existingPreopen?: KrPreopenArticleRecord | null;
    recent?: MarketArticleListItem[];
    composer?: MarketWrapComposer;
}

function setup({
    existingClose = null,
    existingPreopen = null,
    recent = [],
    composer = dataOnlyComposer,
}: Setup = {}) {
    const findKrCloseBySlug = vi.fn().mockResolvedValue(existingClose);
    const findKrPreopenBySlug = vi.fn().mockResolvedValue(existingPreopen);
    const listRecent = vi.fn().mockResolvedValue(recent);
    const upsert = vi.fn().mockResolvedValue(true);
    const collectClose = vi.fn().mockResolvedValue(buildKrCloseSnapshot());
    const collectPreopen = vi.fn().mockResolvedValue(buildKrPreopenSnapshot());
    const revalidate = vi.fn();
    const enqueueIndexNow = vi.fn().mockResolvedValue(2);
    const notify = vi.fn().mockResolvedValue(true);
    const composerSpy = vi.fn(composer);
    const deps: KrMarketReportDeps = {
        repository: {
            findKrCloseBySlug,
            findKrPreopenBySlug,
            listRecent,
            upsert,
        },
        collectClose,
        collectPreopen,
        buildCloseTitle: vi.fn().mockResolvedValue(CLOSE_TITLE),
        buildPreopenTitle: vi.fn().mockResolvedValue(PREOPEN_TITLE),
        composer: composerSpy,
        revalidate,
        enqueueIndexNow,
        notify,
    };
    return {
        deps,
        findKrCloseBySlug,
        findKrPreopenBySlug,
        listRecent,
        upsert,
        collectClose,
        collectPreopen,
        revalidate,
        enqueueIndexNow,
        notify,
        composerSpy,
    };
}

const options = (now: Date) => ({ now, isDeadlineReached: live });

/** 저장 호출 중 그 종류의 행. 호출 순서가 아니라 내용으로 찾는다. */
function stored(upsert: ReturnType<typeof vi.fn>, status: string) {
    return upsert.mock.calls.find(([row]) => row.status === status)?.[0];
}

describe('runKrMarketReport', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    describe('게이트', () => {
        it('주말에는 DB도 읽지 않고 끝낸다', async () => {
            const ctx = setup();

            const result = await runKrMarketReport(
                ctx.deps,
                options(new Date('2026-12-12T06:55:00Z'))
            );

            expect({
                result,
                closeRead: ctx.findKrCloseBySlug.mock.calls.length,
                collected: ctx.collectClose.mock.calls.length,
            }).toEqual({
                result: { skipped: 'weekend' },
                closeRead: 0,
                collected: 0,
            });
        });

        it('휴장일에는 아무것도 하지 않는다', async () => {
            const ctx = setup();

            const result = await runKrMarketReport(
                ctx.deps,
                options(new Date('2026-12-25T06:55:00Z'))
            );

            expect(result).toEqual({ skipped: 'holiday' });
        });

        it('장이 열려 있는 동안에는 글을 쓰지 않는다', async () => {
            const ctx = setup();

            const result = await runKrMarketReport(
                ctx.deps,
                options(new Date('2026-12-11T03:00:00Z'))
            );

            expect(result).toEqual({ skipped: 'session_started' });
        });

        it('이미 발행된 마감 글이 있으면 수집하지 않는다', async () => {
            const ctx = setup({ existingClose: closeRecord('published', 1) });

            const result = await runKrMarketReport(
                ctx.deps,
                options(CLOSE_NOW)
            );

            expect({
                result,
                collected: ctx.collectClose.mock.calls.length,
            }).toEqual({ result: { skipped: 'exists' }, collected: 0 });
        });

        it('실패가 시도 상한에 닿은 마감 글은 포기한다', async () => {
            const ctx = setup({ existingClose: closeRecord('failed', 2) });

            const result = await runKrMarketReport(
                ctx.deps,
                options(CLOSE_NOW)
            );

            expect(result).toEqual({ skipped: 'exhausted' });
        });

        it('이미 있는 개장 전 글은 건너뛴다', async () => {
            const ctx = setup({
                existingPreopen: preopenRecord('data_only', 1),
            });

            const result = await runKrMarketReport(
                ctx.deps,
                options(PREOPEN_NOW)
            );

            expect({
                result,
                collected: ctx.collectPreopen.mock.calls.length,
            }).toEqual({ result: { skipped: 'exists' }, collected: 0 });
        });
    });

    describe('장 마감 글', () => {
        it('서술이 통과하면 한국 시장 키로 발행하고 색인 대상이다', async () => {
            const ctx = setup({ composer: async () => PUBLISHED });

            const result = await runKrMarketReport(
                ctx.deps,
                options(CLOSE_NOW)
            );

            expect({
                result,
                row: {
                    kind: stored(ctx.upsert, 'published')?.kind,
                    market: stored(ctx.upsert, 'published')?.market,
                    slug: stored(ctx.upsert, 'published')?.slug,
                    locale: stored(ctx.upsert, 'published')?.locale,
                    indexable: stored(ctx.upsert, 'published')?.indexable,
                },
            }).toEqual({
                result: {
                    article: 'close',
                    sessionDate: '2026-12-11',
                    outcome: 'published',
                    indexable: true,
                    attempts: 1,
                },
                row: {
                    kind: 'close',
                    market: 'kr',
                    slug: '2026-12-11',
                    locale: 'ko',
                    indexable: true,
                },
            });
        });

        it('작성기에는 한국 시장 입력을 넘긴다', async () => {
            const ctx = setup({ composer: async () => PUBLISHED });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect(ctx.composerSpy).toHaveBeenCalledWith(
                expect.objectContaining({
                    market: 'kr',
                    dateLabel: '12월 11일',
                })
            );
        });

        it('발행하면 한국 마감 글 태그를 무효화한다', async () => {
            const ctx = setup({ composer: async () => PUBLISHED });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect(ctx.revalidate).toHaveBeenCalledWith('2026-12-11', 'close');
        });

        it('색인 대상이면 한국 글 주소와 허브를 IndexNow에 올린다', async () => {
            const ctx = setup({ composer: async () => PUBLISHED });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            const [entries] = ctx.enqueueIndexNow.mock.calls.find(([list]) =>
                Array.isArray(list)
            ) ?? [[]];
            expect(entries.map((entry: { url: string }) => entry.url)).toEqual([
                'https://siglens.io/market/daily/kr/2026-12-11',
                'https://siglens.io/market/daily/kr',
            ]);
        });

        it('서술 없이 표만 나가면 data_only이고 색인하지 않는다', async () => {
            const ctx = setup();

            const result = await runKrMarketReport(
                ctx.deps,
                options(CLOSE_NOW)
            );

            expect(result).toMatchObject({
                outcome: 'data_only',
                indexable: false,
            });
        });

        it('실패한 행은 다시 시도하고 시도 수를 올린다', async () => {
            const ctx = setup({
                existingClose: closeRecord('failed', 1),
                composer: async () => PUBLISHED,
            });

            const result = await runKrMarketReport(
                ctx.deps,
                options(CLOSE_NOW)
            );

            expect(result).toMatchObject({ outcome: 'published', attempts: 2 });
        });

        it('직전 한국 글들과 서술을 견주려고 한국 마감 글 목록을 읽는다', async () => {
            const ctx = setup({ composer: async () => PUBLISHED });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect(ctx.listRecent).toHaveBeenCalledWith(
                SIMILARITY_WINDOW + 1,
                { kind: 'close', market: 'kr', locale: 'ko' },
                { includeScheduled: true }
            );
        });

        it('서술을 시도하고도 표만 나간 날이 이틀 이어지면 한 번 알린다', async () => {
            const ctx = setup({
                composer: async () => DEEPSEEK_DATA_ONLY,
                recent: [
                    listItem('2026-12-10', 'data_only', 'deepseek-v4.1-pro'),
                ],
            });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect(ctx.notify).toHaveBeenCalledWith(
                expect.objectContaining({
                    subject: expect.stringContaining('표만 나간 날이 이틀'),
                    text: expect.stringContaining('한국 장 마감 글'),
                })
            );
        });

        it('표만 나간 날이 이어져도 서술을 시도하지 않은 글(model null)은 세지 않는다', async () => {
            const ctx = setup({
                recent: [listItem('2026-12-10', 'data_only', null)],
            });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect(ctx.notify).not.toHaveBeenCalled();
        });
    });

    describe('이틀 연속 표만 나간 알림의 판정', () => {
        const attempted = (sessionDate: string) =>
            listItem(sessionDate, 'data_only', 'deepseek-v4.1-pro');

        it('직전 세션 날짜를 알림 본문에 싣는다(같은 날·더 나중 글은 건너뛰고 더 앞선 글을 고른다)', async () => {
            const ctx = setup({
                composer: async () => DEEPSEEK_DATA_ONLY,
                recent: [
                    listItem('2026-12-11', 'published', 'deepseek-v4.1-pro'),
                    attempted('2026-12-09'),
                ],
            });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect(ctx.notify).toHaveBeenCalledWith(
                expect.objectContaining({
                    text: expect.stringContaining('직전 세션(2026-12-09)'),
                })
            );
        });

        it.each([
            ['같은 날짜', '2026-12-11'],
            ['더 나중 날짜', '2026-12-12'],
        ])(
            '%s의 글은 직전 세션이 아니라 알리지 않는다',
            async (_label, date) => {
                const ctx = setup({
                    composer: async () => DEEPSEEK_DATA_ONLY,
                    recent: [attempted(date)],
                });

                await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

                expect(ctx.notify).not.toHaveBeenCalled();
            }
        );

        it('직전 세션이 없으면 알리지 않고 data_only로 발행한다', async () => {
            const ctx = setup({
                composer: async () => DEEPSEEK_DATA_ONLY,
                recent: [],
            });

            const result = await runKrMarketReport(
                ctx.deps,
                options(CLOSE_NOW)
            );

            expect({
                outcome: 'outcome' in result ? result.outcome : undefined,
                notified: ctx.notify.mock.calls.length,
            }).toEqual({ outcome: 'data_only', notified: 0 });
        });

        it('이번 글이 서술을 시도하지 않았으면(model null) 직전이 표만 나갔어도 알리지 않는다', async () => {
            const ctx = setup({
                composer: dataOnlyComposer,
                recent: [attempted('2026-12-10')],
            });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect(ctx.notify).not.toHaveBeenCalled();
        });

        it('직전 글이 서술을 시도하지 않았으면(model null) 이번에 시도하고도 표만 나가도 알리지 않는다', async () => {
            const ctx = setup({
                composer: async () => DEEPSEEK_DATA_ONLY,
                recent: [listItem('2026-12-10', 'data_only', null)],
            });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect(ctx.notify).not.toHaveBeenCalled();
        });

        it('이번 글이 발행됐으면 직전이 표만 나갔어도 알리지 않는다', async () => {
            const ctx = setup({
                composer: async () => PUBLISHED,
                recent: [attempted('2026-12-10')],
            });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect(ctx.notify).not.toHaveBeenCalled();
        });

        it('이미 알린 세션이면 다시 알리지 않고 알림 표식은 그대로 남긴다', async () => {
            const ctx = setup({
                existingClose: closeRecord('failed', 1, true),
                composer: async () => DEEPSEEK_DATA_ONLY,
                recent: [attempted('2026-12-10')],
            });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect({
                notified: ctx.notify.mock.calls.length,
                alerted: stored(ctx.upsert, 'data_only')?.verification.alerted,
            }).toEqual({ notified: 0, alerted: true });
        });
    });

    describe('알림 표식(verification.alerted)', () => {
        it('이틀 연속 알림이 나갔으면 저장 행에 표식을 남긴다', async () => {
            const ctx = setup({
                composer: async () => DEEPSEEK_DATA_ONLY,
                recent: [
                    listItem('2026-12-10', 'data_only', 'deepseek-v4.1-pro'),
                ],
            });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect(stored(ctx.upsert, 'data_only')?.verification.alerted).toBe(
                true
            );
        });

        it('알림이 나가지 않았고 이전에도 없으면 표식이 없다', async () => {
            const ctx = setup({ composer: async () => PUBLISHED });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect(
                stored(ctx.upsert, 'published')?.verification
            ).not.toHaveProperty('alerted');
        });

        it('알림 메일이 수락되지 않았으면 표식을 남기지 않는다(다음 tick이 다시 알린다)', async () => {
            const ctx = setup({
                composer: async () => DEEPSEEK_DATA_ONLY,
                recent: [
                    listItem('2026-12-10', 'data_only', 'deepseek-v4.1-pro'),
                ],
            });
            ctx.notify.mockResolvedValue(false);

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect(
                stored(ctx.upsert, 'data_only')?.verification
            ).not.toHaveProperty('alerted');
        });

        it('이미 알린 세션은 알림 없이 발행해도 표식을 유지한다', async () => {
            const ctx = setup({
                existingClose: closeRecord('failed', 1, true),
                composer: async () => PUBLISHED,
            });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect(stored(ctx.upsert, 'published')?.verification.alerted).toBe(
                true
            );
        });
    });

    describe('작성기에 넘기는 마감 신호', () => {
        it('데드라인 신호가 있으면 작성기에 그 신호를 넘긴다', async () => {
            const ctx = setup({ composer: async () => PUBLISHED });
            const deadline = new AbortController();

            await runKrMarketReport(ctx.deps, {
                ...options(CLOSE_NOW),
                deadlineSignal: deadline.signal,
            });

            expect(ctx.composerSpy).toHaveBeenCalledWith(expect.anything(), {
                signal: deadline.signal,
            });
        });

        it('데드라인 신호가 없으면 입력만 넘긴다', async () => {
            const ctx = setup({ composer: async () => PUBLISHED });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW));

            expect(ctx.composerSpy.mock.calls.map(call => call.length)).toEqual(
                [1]
            );
        });
    });

    describe('실패', () => {
        it('수집이 던지면 행을 남기지 않고 던진다(다음 tick이 다시 시도한다)', async () => {
            const ctx = setup();
            ctx.collectClose.mockRejectedValue(new Error('no quotes'));

            await expect(
                runKrMarketReport(ctx.deps, options(CLOSE_NOW))
            ).rejects.toThrow('no quotes');
            expect(ctx.upsert).not.toHaveBeenCalled();
        });

        it('마지막 tick까지 수집이 실패하면 행이 없다고 한 번 알린다', async () => {
            const ctx = setup();
            ctx.collectClose.mockRejectedValue(new Error('no quotes'));

            await runKrMarketReport(ctx.deps, options(FINAL_TICK_NOW)).catch(
                () => undefined
            );

            expect(ctx.notify).toHaveBeenCalledWith(
                expect.objectContaining({
                    subject: expect.stringContaining('시장 글이 아직 없어요'),
                })
            );
        });

        it('마지막이 아닌 tick의 수집 실패는 알리지 않는다', async () => {
            const ctx = setup();
            ctx.collectClose.mockRejectedValue(new Error('no quotes'));

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW)).catch(
                () => undefined
            );

            expect(ctx.notify).not.toHaveBeenCalled();
        });

        it('작성이 던지면 failed 행을 남기고 다시 던진다', async () => {
            const ctx = setup({
                composer: async () => {
                    throw new Error('provider 503');
                },
            });

            await expect(
                runKrMarketReport(ctx.deps, options(CLOSE_NOW))
            ).rejects.toThrow('provider 503');
            expect(stored(ctx.upsert, 'failed')).toMatchObject({
                kind: 'close',
                market: 'kr',
                slug: '2026-12-11',
                title: CLOSE_TITLE,
                attempts: 1,
                indexable: false,
            });
        });

        it('작성이 던지면 운영자에게 한 번 알리고 failed 행에 알림 표식을 남긴다', async () => {
            const ctx = setup({
                composer: async () => {
                    throw new Error('provider 503');
                },
            });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW)).catch(
                () => undefined
            );

            expect({
                subject: ctx.notify.mock.calls.find(([m]) => m.subject)?.[0]
                    .subject,
                alerted: stored(ctx.upsert, 'failed')?.verification.alerted,
            }).toEqual({
                subject: '[siglens] 2026-12-11 시장 글을 만들다 실패했어요',
                alerted: true,
            });
        });

        it('이미 알린 세션의 재시도 실패는 다시 알리지 않는다', async () => {
            const ctx = setup({
                existingClose: closeRecord('failed', 1, true),
                composer: async () => {
                    throw new Error('provider 503');
                },
            });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW)).catch(
                () => undefined
            );

            expect(ctx.notify).not.toHaveBeenCalled();
        });

        it('실패 알림 본문에 시도 횟수와 오류 이름을 싣는다', async () => {
            const ctx = setup({
                composer: async () => {
                    throw new TypeError('provider 503');
                },
            });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW)).catch(
                () => undefined
            );

            expect(ctx.notify).toHaveBeenCalledWith(
                expect.objectContaining({
                    text: expect.stringContaining(
                        `시도 1/${KR_MAX_ATTEMPTS}: TypeError`
                    ),
                })
            );
        });

        it('Error가 아닌 값이 던져지면 오류 이름 자리에 값의 타입을 싣는다', async () => {
            const ctx = setup({
                composer: async () => {
                    throw 'boom';
                },
            });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW)).catch(
                () => undefined
            );

            expect(ctx.notify).toHaveBeenCalledWith(
                expect.objectContaining({
                    text: expect.stringContaining(
                        `시도 1/${KR_MAX_ATTEMPTS}: string`
                    ),
                })
            );
        });

        it('알림 메일이 수락되지 않으면 failed 행에 알림 표식을 남기지 않는다', async () => {
            const ctx = setup({
                composer: async () => {
                    throw new Error('provider 503');
                },
            });
            ctx.notify.mockResolvedValue(false);

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW)).catch(
                () => undefined
            );

            expect(stored(ctx.upsert, 'failed')?.verification).toEqual({
                attempts: [],
            });
        });

        it('이미 알린 세션의 재시도 실패는 failed 행의 알림 표식을 유지한다', async () => {
            const ctx = setup({
                existingClose: closeRecord('failed', 1, true),
                composer: async () => {
                    throw new Error('provider 503');
                },
            });

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW)).catch(
                () => undefined
            );

            expect(stored(ctx.upsert, 'failed')?.verification).toEqual({
                attempts: [],
                alerted: true,
            });
        });

        it('이미 failed 행이 있으면 마지막 tick의 수집 실패도 행이 없다고 알리지 않는다', async () => {
            const ctx = setup({ existingClose: closeRecord('failed', 1) });
            ctx.collectClose.mockRejectedValue(new Error('no quotes'));

            await runKrMarketReport(ctx.deps, options(FINAL_TICK_NOW)).catch(
                () => undefined
            );

            expect(ctx.notify).not.toHaveBeenCalled();
        });

        it('마지막 tick의 행 없음 알림 본문에 오류 이름을 싣는다', async () => {
            const ctx = setup();
            ctx.collectClose.mockRejectedValue(new RangeError('no quotes'));

            await runKrMarketReport(ctx.deps, options(FINAL_TICK_NOW)).catch(
                () => undefined
            );

            expect(ctx.notify).toHaveBeenCalledWith(
                expect.objectContaining({
                    text: expect.stringContaining('수집 실패: RangeError'),
                })
            );
        });

        it('failed 행 쓰기가 실패하면 그 사실을 오류 로그로 남긴다', async () => {
            const ctx = setup({
                composer: async () => {
                    throw new Error('provider 503');
                },
            });
            ctx.upsert.mockRejectedValue(new Error('db down'));

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW)).catch(
                () => undefined
            );

            expect(console.error).toHaveBeenCalledWith(
                expect.stringContaining('failed row not saved'),
                expect.anything()
            );
        });

        it('failed 행 쓰기가 실패해도 원래 오류를 가리지 않는다', async () => {
            const ctx = setup({
                composer: async () => {
                    throw new Error('provider 503');
                },
            });
            ctx.upsert.mockRejectedValue(new Error('db down'));

            await expect(
                runKrMarketReport(ctx.deps, options(CLOSE_NOW))
            ).rejects.toThrow('provider 503');
        });

        it('데드라인이 지났으면 작성하지 않고 failed로 남긴다', async () => {
            const ctx = setup({ composer: async () => PUBLISHED });

            await expect(
                runKrMarketReport(ctx.deps, {
                    now: CLOSE_NOW,
                    isDeadlineReached: () => true,
                })
            ).rejects.toThrow('deadline reached');
            expect(ctx.composerSpy).not.toHaveBeenCalled();
        });

        it('제목 만들기가 실패해도 failed 행에는 날짜가 제목으로 남는다', async () => {
            const ctx = setup();
            vi.mocked(ctx.deps.buildCloseTitle).mockRejectedValue(
                new Error('i18n')
            );

            await runKrMarketReport(ctx.deps, options(CLOSE_NOW)).catch(
                () => undefined
            );

            expect(stored(ctx.upsert, 'failed')?.title).toBe('2026-12-11');
        });
    });

    describe('장 시작 전 글', () => {
        it('서술이 통과하면 한국 개장 전 글로 발행한다', async () => {
            const ctx = setup({ composer: async () => PUBLISHED });

            const result = await runKrMarketReport(
                ctx.deps,
                options(PREOPEN_NOW)
            );

            expect({
                result,
                row: {
                    kind: stored(ctx.upsert, 'published')?.kind,
                    market: stored(ctx.upsert, 'published')?.market,
                    slug: stored(ctx.upsert, 'published')?.slug,
                },
            }).toEqual({
                result: {
                    article: 'preopen',
                    sessionDate: '2026-12-11',
                    outcome: 'published',
                    indexable: true,
                    attempts: 1,
                },
                row: { kind: 'preopen', market: 'kr', slug: '2026-12-11' },
            });
        });

        it('작성기에는 한국 개장 전 입력을 넘긴다', async () => {
            const ctx = setup({ composer: async () => PUBLISHED });

            await runKrMarketReport(ctx.deps, options(PREOPEN_NOW));

            expect(ctx.composerSpy).toHaveBeenCalledWith(
                expect.objectContaining({ session: 'preopen', market: 'kr' })
            );
        });

        it('발행하면 개장 전 글 태그를 무효화하고 개장 전 주소를 IndexNow에 올린다', async () => {
            const ctx = setup({ composer: async () => PUBLISHED });

            await runKrMarketReport(ctx.deps, options(PREOPEN_NOW));

            expect({
                revalidated: ctx.revalidate.mock.calls.find(
                    ([, kind]) => kind === 'preopen'
                ),
                urls: (
                    ctx.enqueueIndexNow.mock.calls.find(([list]) =>
                        Array.isArray(list)
                    )?.[0] ?? []
                ).map((entry: { url: string }) => entry.url),
            }).toEqual({
                revalidated: ['2026-12-11', 'preopen'],
                urls: [
                    'https://siglens.io/market/daily/kr/2026-12-11/preopen',
                    'https://siglens.io/market/daily/kr',
                ],
            });
        });

        it('실패가 시도 상한에 닿은 개장 전 글은 포기한다', async () => {
            const ctx = setup({
                existingPreopen: preopenRecord('failed', KR_MAX_ATTEMPTS),
            });

            const result = await runKrMarketReport(
                ctx.deps,
                options(PREOPEN_NOW)
            );

            expect({
                result,
                collected: ctx.collectPreopen.mock.calls.length,
            }).toEqual({ result: { skipped: 'exhausted' }, collected: 0 });
        });

        it('개장 전 글의 수집이 던지면 마감 글이 아니라 마감 알림 없이 던진다', async () => {
            const ctx = setup();
            ctx.collectPreopen.mockRejectedValue(new Error('no inputs'));

            await expect(
                runKrMarketReport(ctx.deps, options(PREOPEN_NOW))
            ).rejects.toThrow('no inputs');
            expect(ctx.notify).not.toHaveBeenCalled();
        });

        it('작성이 던지면 개장 전 failed 행을 남긴다', async () => {
            const ctx = setup({
                composer: async () => {
                    throw new Error('provider 503');
                },
            });

            await runKrMarketReport(ctx.deps, options(PREOPEN_NOW)).catch(
                () => undefined
            );

            expect(stored(ctx.upsert, 'failed')).toMatchObject({
                kind: 'preopen',
                market: 'kr',
                title: PREOPEN_TITLE,
            });
        });

        it('개장 전 글을 다시 시도하면 실패 알림에 한국 장 시작 전 글이라고 쓴다', async () => {
            const ctx = setup({
                existingPreopen: preopenRecord('failed', 1),
                composer: async () => {
                    throw new Error('provider 503');
                },
            });

            await runKrMarketReport(ctx.deps, options(PREOPEN_NOW)).catch(
                () => undefined
            );

            expect(ctx.notify).toHaveBeenCalledWith(
                expect.objectContaining({
                    text: expect.stringContaining('한국 장 시작 전 글'),
                })
            );
        });
    });
});
