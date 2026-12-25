import { buildUsCloseSnapshot } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import type {
    MarketArticleListItem,
    MarketArticleNarrative,
    MarketArticleRecord,
} from '@/entities/market-article/model';
import type { ComposerResult } from '../marketWrapComposer';
import { dataOnlyComposer } from '../marketWrapComposer';
import { SIMILARITY_WINDOW } from '../publishMarketArticle';
import { runMarketReport, type MarketReportDeps } from '../runMarketReport';
import { LONG_NARRATIVE } from './fixtures/narratives';

const TITLE = '12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승';
/** 수요일 16:45 ET(EST). 마감 + 45분이라 쓴다. */
const GO_NOW = new Date('2026-12-09T21:45:00Z');
const FINAL_TICK_NOW = new Date('2026-12-09T22:55:00Z');
const live = (): boolean => false;

function record(
    status: MarketArticleRecord['status'],
    attempts: number,
    alerted = false
): MarketArticleRecord {
    return {
        id: 'id-1',
        kind: 'close',
        market: 'us',
        slug: '2026-12-09',
        sessionDate: '2026-12-09',
        locale: 'ko',
        title: TITLE,
        summary: null,
        narrative: null,
        data: buildUsCloseSnapshot(),
        sources: [],
        status,
        verification: { attempts: [], ...(alerted ? { alerted: true } : {}) },
        model: null,
        promptVersion: null,
        indexable: false,
        attempts,
        publishedAt: null,
        createdAt: '2026-12-09T21:25:00.000Z',
        updatedAt: '2026-12-09T21:25:00.000Z',
    };
}

function listItem(
    sessionDate: string,
    status: MarketArticleListItem['status'],
    model: string | null,
    narrative: MarketArticleNarrative | null = null
): MarketArticleListItem {
    return {
        id: `id-${sessionDate}`,
        kind: 'close',
        market: 'us',
        slug: sessionDate,
        sessionDate,
        locale: 'ko',
        title: `${sessionDate} 마감`,
        summary: null,
        narrative,
        status,
        model,
        promptVersion: null,
        indexable: false,
        attempts: 1,
        publishedAt: null,
        updatedAt: '2026-12-08T21:40:00.000Z',
    };
}

const DEEPSEEK_DATA_ONLY: ComposerResult = {
    status: 'data_only',
    narrative: null,
    verification: {
        attempts: [{ check: { ok: false, problems: [] }, review: null }],
    },
    model: 'deepseek-v4.1-pro',
    promptVersion: 'market-wrap-1',
};

const PUBLISHED: ComposerResult = {
    status: 'published',
    narrative: LONG_NARRATIVE,
    verification: {
        attempts: [{ check: { ok: true, problems: [] }, review: null }],
    },
    model: 'deepseek-v4.1-pro',
    promptVersion: 'market-wrap-1',
};

/** 저장 호출의 인자. 테스트마다 새 mock이라 `kind`로 그 호출을 찾는다. */
function storedRow(upsert: ReturnType<typeof vi.fn>) {
    return upsert.mock.calls.find(([row]) => row.kind === 'close')?.[0];
}

function failedRow(upsert: ReturnType<typeof vi.fn>) {
    return upsert.mock.calls.find(([row]) => row.status === 'failed')?.[0];
}

function sentMail(notify: ReturnType<typeof vi.fn>) {
    return notify.mock.calls.find(([mail]) => mail.subject !== undefined)?.[0];
}

interface Setup {
    existing?: MarketArticleRecord | null;
    recent?: MarketArticleListItem[];
    composer?: MarketReportDeps['composer'];
}

function setup({
    existing = null,
    recent = [],
    composer = dataOnlyComposer,
}: Setup = {}) {
    const findBySlug = vi.fn().mockResolvedValue(existing);
    const listRecent = vi.fn().mockResolvedValue(recent);
    const upsert = vi.fn().mockResolvedValue(true);
    const collect = vi.fn().mockResolvedValue(buildUsCloseSnapshot());
    const buildTitle = vi.fn().mockResolvedValue(TITLE);
    const revalidate = vi.fn();
    const enqueueIndexNow = vi.fn().mockResolvedValue(2);
    const notify = vi.fn().mockResolvedValue(true);
    const composerSpy = vi.fn(composer);
    const deps: MarketReportDeps = {
        repository: { findBySlug, listRecent, upsert },
        collect,
        buildTitle,
        composer: composerSpy,
        revalidate,
        enqueueIndexNow,
        notify,
    };
    return {
        deps,
        findBySlug,
        listRecent,
        upsert,
        collect,
        buildTitle,
        revalidate,
        enqueueIndexNow,
        notify,
        composer: composerSpy,
    };
}

beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe('runMarketReport: 게이트', () => {
    it('휴장일에는 DB도 수집도 하지 않고 끝난다', async () => {
        const s = setup();

        const result = await runMarketReport(s.deps, {
            now: new Date('2026-12-25T21:30:00Z'),
            isDeadlineReached: live,
        });

        expect({
            result,
            reads: s.findBySlug.mock.calls.length,
            collected: s.collect.mock.calls.length,
        }).toEqual({ result: { skipped: 'holiday' }, reads: 0, collected: 0 });
    });

    it('마감 + 40분 전에는 DB를 읽지 않고 끝난다', async () => {
        const s = setup();

        const result = await runMarketReport(s.deps, {
            now: new Date('2026-12-09T21:39:00Z'),
            isDeadlineReached: live,
        });

        expect({ result, reads: s.findBySlug.mock.calls.length }).toEqual({
            result: { skipped: 'too_early' },
            reads: 0,
        });
    });

    it('이미 발행된 세션은 수집하지 않는다', async () => {
        const s = setup({ existing: record('published', 1) });

        const result = await runMarketReport(s.deps, {
            now: GO_NOW,
            isDeadlineReached: live,
        });

        expect({ result, collected: s.collect.mock.calls.length }).toEqual({
            result: { skipped: 'exists' },
            collected: 0,
        });
    });

    it('시도 상한에 닿은 실패는 더 시도하지 않는다', async () => {
        const s = setup({ existing: record('failed', 2) });

        const result = await runMarketReport(s.deps, {
            now: GO_NOW,
            isDeadlineReached: live,
        });

        expect({ result, collected: s.collect.mock.calls.length }).toEqual({
            result: { skipped: 'exhausted' },
            collected: 0,
        });
    });

    it('읽은 행은 ET 세션 날짜 키로 찾는다', async () => {
        const s = setup();

        await runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live });

        expect(s.findBySlug).toHaveBeenCalledWith({
            kind: 'close',
            market: 'us',
            slug: '2026-12-09',
            locale: 'ko',
        });
    });
});

describe('runMarketReport: 표만 내는 작성기(S4)', () => {
    it('data_only로 저장하고 캐시를 무효화하며 제출하지 않는다', async () => {
        const s = setup();

        const result = await runMarketReport(s.deps, {
            now: GO_NOW,
            isDeadlineReached: live,
        });

        expect({
            result,
            stored: storedRow(s.upsert),
            revalidated: s.revalidate.mock.calls,
            queued: s.enqueueIndexNow.mock.calls.length,
            alerts: s.notify.mock.calls.length,
        }).toEqual({
            result: {
                sessionDate: '2026-12-09',
                outcome: 'data_only',
                indexable: false,
                attempts: 1,
            },
            stored: expect.objectContaining({
                slug: '2026-12-09',
                title: TITLE,
                status: 'data_only',
                narrative: null,
                model: null,
                attempts: 1,
                indexable: false,
                publishedAt: null,
            }),
            revalidated: [['2026-12-09']],
            queued: 0,
            alerts: 0,
        });
    });

    it('작성기에는 스냅샷을 표시용 입력으로 바꿔 넘긴다', async () => {
        const s = setup();

        await runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live });

        expect(s.composer).toHaveBeenCalledWith(
            expect.objectContaining({
                dateLabel: '12월 9일',
                nextSession: expect.objectContaining({
                    dateLabel: '12월 10일',
                }),
            })
        );
    });

    it('데드라인 신호가 있으면 작성기에 그대로 넘긴다', async () => {
        const s = setup();
        const deadlineSignal = new AbortController().signal;

        await runMarketReport(s.deps, {
            now: GO_NOW,
            isDeadlineReached: live,
            deadlineSignal,
        });

        expect(s.composer).toHaveBeenCalledWith(expect.anything(), {
            signal: deadlineSignal,
        });
    });

    it('데드라인 신호로 작성이 끊기면 failed 행을 남기고 다시 던진다', async () => {
        const controller = new AbortController();
        const abortError = new DOMException('aborted', 'AbortError');
        const s = setup({
            composer: (_input, options) =>
                new Promise((_resolve, reject) => {
                    options?.signal?.addEventListener('abort', () =>
                        reject(abortError)
                    );
                    controller.abort();
                }),
        });

        await expect(
            runMarketReport(s.deps, {
                now: GO_NOW,
                isDeadlineReached: live,
                deadlineSignal: controller.signal,
            })
        ).rejects.toBe(abortError);

        expect(failedRow(s.upsert)).toEqual(
            expect.objectContaining({ status: 'failed', attempts: 1 })
        );
    });

    it.each([
        ['21:55(따라잡기)에는 실패한 글을 다시 쓰지 않는다', '21:55', false],
        ['22:20에는 다시 쓴다', '22:20', true],
        ['22:55(마지막)에는 다시 쓴다', '22:55', true],
    ])('%s', async (_label, time, retried) => {
        const s = setup({ existing: record('failed', 1) });

        const result = await runMarketReport(s.deps, {
            now: new Date(`2026-12-09T${time}:00Z`),
            isDeadlineReached: live,
        });

        expect(s.collect).toHaveBeenCalledTimes(retried ? 1 : 0);
        expect(result).toMatchObject(
            retried ? { attempts: 2 } : { skipped: 'retry_later' }
        );
    });

    it('21:55에도 행이 없는 세션은 쓴다', async () => {
        const s = setup();

        const result = await runMarketReport(s.deps, {
            now: new Date('2026-12-09T21:55:00Z'),
            isDeadlineReached: live,
        });

        expect(result).toMatchObject({
            sessionDate: '2026-12-09',
            attempts: 1,
        });
    });

    it('수집에는 세션 날짜와 마감 시각을 넘긴다', async () => {
        const s = setup();

        await runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live });

        expect(s.collect).toHaveBeenCalledWith({
            sessionDate: '2026-12-09',
            earlyClose: false,
            closeAtMs: Date.parse('2026-12-09T21:00:00Z'),
            now: GO_NOW,
            waitForOfficialClose: true,
        });
    });

    it('22시(UTC) tick의 수집은 공식 종가를 더 기다리지 않는다', async () => {
        const s = setup();

        await runMarketReport(s.deps, {
            now: new Date('2026-12-09T22:20:00Z'),
            isDeadlineReached: live,
        });

        expect(s.collect).toHaveBeenCalledWith(
            expect.objectContaining({ waitForOfficialClose: false })
        );
    });

    it('직전 글은 유사도 창보다 하나 많이 읽는다', async () => {
        const s = setup();

        await runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live });

        expect(s.listRecent).toHaveBeenCalledWith(
            SIMILARITY_WINDOW + 1,
            expect.objectContaining({ kind: 'close', market: 'us' }),
            { includeScheduled: true }
        );
    });
});

describe('runMarketReport: 서술이 있는 작성기(S5)', () => {
    it('검증을 통과한 서술은 published·indexable로 저장하고 제출한다', async () => {
        const s = setup({ composer: async () => PUBLISHED });

        const result = await runMarketReport(s.deps, {
            now: GO_NOW,
            isDeadlineReached: live,
        });

        expect({
            result,
            queued: s.enqueueIndexNow.mock.calls.length,
        }).toEqual({
            result: {
                sessionDate: '2026-12-09',
                outcome: 'published',
                indexable: true,
                attempts: 1,
            },
            queued: 1,
        });
    });

    it('직전 글과 같은 서술은 발행하되 색인하지 않는다', async () => {
        const s = setup({
            composer: async () => PUBLISHED,
            recent: [listItem('2026-12-08', 'published', 'm', LONG_NARRATIVE)],
        });

        const result = await runMarketReport(s.deps, {
            now: GO_NOW,
            isDeadlineReached: live,
        });

        expect({
            outcome: result,
            queued: s.enqueueIndexNow.mock.calls.length,
        }).toMatchObject({
            outcome: { outcome: 'published', indexable: false },
            queued: 0,
        });
    });

    it('실패했던 세션을 다시 시도하면 시도 수가 이어진다', async () => {
        const s = setup({ existing: record('failed', 1) });

        const result = await runMarketReport(s.deps, {
            now: GO_NOW,
            isDeadlineReached: live,
        });

        expect({
            result,
            storedAttempts: storedRow(s.upsert).attempts,
        }).toMatchObject({ result: { attempts: 2 }, storedAttempts: 2 });
    });
});

describe('runMarketReport: 연속 data_only 알림', () => {
    it('서술을 시도하고도 이틀 연속 표만 나가면 한 번 알리고 표식을 남긴다', async () => {
        const s = setup({
            composer: async () => DEEPSEEK_DATA_ONLY,
            recent: [listItem('2026-12-08', 'data_only', 'deepseek-v4.1-pro')],
        });

        await runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live });

        expect({
            subject: sentMail(s.notify).subject,
            alerted: storedRow(s.upsert).verification.alerted,
        }).toEqual({
            subject: '[siglens] 2026-12-09 표만 나간 날이 이틀 이어졌어요',
            alerted: true,
        });
    });

    it('이미 알린 세션이면 다시 알리지 않고 표식은 유지한다', async () => {
        const s = setup({
            existing: record('failed', 1, true),
            composer: async () => DEEPSEEK_DATA_ONLY,
            recent: [listItem('2026-12-08', 'data_only', 'deepseek-v4.1-pro')],
        });

        await runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live });

        expect({
            mails: s.notify.mock.calls.length,
            alerted: storedRow(s.upsert).verification.alerted,
        }).toEqual({ mails: 0, alerted: true });
    });

    it('직전 세션이 발행됐으면 알리지 않는다', async () => {
        const s = setup({
            composer: async () => DEEPSEEK_DATA_ONLY,
            recent: [listItem('2026-12-08', 'published', 'deepseek-v4.1-pro')],
        });

        await runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live });

        expect(s.notify).not.toHaveBeenCalled();
    });

    it('직전 세션의 표만 나간 글이 서술을 시도하지 않은 것(model 없음)이면 알리지 않는다', async () => {
        const s = setup({
            composer: async () => DEEPSEEK_DATA_ONLY,
            recent: [listItem('2026-12-08', 'data_only', null)],
        });

        await runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live });

        expect(s.notify).not.toHaveBeenCalled();
    });

    it('표 전용 작성기(S4)의 data_only는 이틀 이어져도 알리지 않는다', async () => {
        const s = setup({
            recent: [listItem('2026-12-08', 'data_only', 'deepseek-v4.1-pro')],
        });

        await runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live });

        expect(s.notify).not.toHaveBeenCalled();
    });

    it('직전 세션보다 뒤 날짜의 글은 직전으로 보지 않는다', async () => {
        const s = setup({
            composer: async () => DEEPSEEK_DATA_ONLY,
            recent: [
                listItem('2026-12-10', 'data_only', 'deepseek-v4.1-pro'),
                listItem('2026-12-08', 'published', 'deepseek-v4.1-pro'),
            ],
        });

        await runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live });

        expect(s.notify).not.toHaveBeenCalled();
    });
});

describe('runMarketReport: 작성·저장 실패', () => {
    it('작성이 던지면 failed 행을 남기고 다시 던진다', async () => {
        const error = new Error('provider outage');
        const s = setup({
            composer: async () => {
                throw error;
            },
        });

        await expect(
            runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live })
        ).rejects.toBe(error);

        expect(s.upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: '2026-12-09',
                title: TITLE,
                status: 'failed',
                narrative: null,
                attempts: 1,
                indexable: false,
                publishedAt: null,
                data: buildUsCloseSnapshot(),
            })
        );
    });

    it('제목 만들기가 던져도 날짜를 제목으로 failed 행을 남긴다', async () => {
        const error = new Error('translator missing');
        const s = setup();
        s.buildTitle.mockRejectedValue(error);

        await expect(
            runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live })
        ).rejects.toBe(error);

        expect(s.upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: '2026-12-09',
                title: '2026-12-09',
                status: 'failed',
                attempts: 1,
            })
        );
    });

    it('첫 실패는 한 번 알리고 failed 행에 표식을 남긴다', async () => {
        const s = setup({
            composer: async () => {
                throw new Error('provider outage');
            },
        });

        await runMarketReport(s.deps, {
            now: GO_NOW,
            isDeadlineReached: live,
        }).catch(() => undefined);

        expect({
            subject: sentMail(s.notify).subject,
            alerted: storedRow(s.upsert).verification.alerted,
        }).toEqual({
            subject: '[siglens] 2026-12-09 시장 글을 만들다 실패했어요',
            alerted: true,
        });
    });

    it('재시도가 또 실패해도 이미 알렸으면 다시 알리지 않는다', async () => {
        const s = setup({
            existing: record('failed', 1, true),
            composer: async () => {
                throw new Error('provider outage');
            },
        });

        await runMarketReport(s.deps, {
            now: GO_NOW,
            isDeadlineReached: live,
        }).catch(() => undefined);

        expect({
            mails: s.notify.mock.calls.length,
            attempts: storedRow(s.upsert).attempts,
            alerted: storedRow(s.upsert).verification.alerted,
        }).toEqual({ mails: 0, attempts: 2, alerted: true });
    });

    it('메일이 나가지 않았으면(수신 주소 없음) 표식을 남기지 않는다', async () => {
        const s = setup({
            composer: async () => {
                throw new Error('provider outage');
            },
        });
        s.notify.mockResolvedValue(false);

        await runMarketReport(s.deps, {
            now: GO_NOW,
            isDeadlineReached: live,
        }).catch(() => undefined);

        expect(storedRow(s.upsert).verification).toEqual({
            attempts: [],
        });
    });

    it('failed 행을 못 써도 처음 오류를 그대로 던진다', async () => {
        const error = new Error('provider outage');
        const s = setup({
            composer: async () => {
                throw error;
            },
        });
        s.upsert.mockRejectedValue(new Error('db down'));

        await expect(
            runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live })
        ).rejects.toBe(error);
    });

    it('저장이 던져도 failed 행을 남기려 한다', async () => {
        const s = setup();
        s.upsert.mockRejectedValueOnce(new Error('db down'));

        await expect(
            runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live })
        ).rejects.toThrow('db down');

        expect(failedRow(s.upsert)?.status).toBe('failed');
    });

    it('마감 시간을 넘겼으면 작성하지 않고 failed로 남긴다', async () => {
        const s = setup();

        await expect(
            runMarketReport(s.deps, {
                now: GO_NOW,
                isDeadlineReached: () => true,
            })
        ).rejects.toThrow('deadline reached');

        expect({
            composed: s.composer.mock.calls.length,
            status: storedRow(s.upsert).status,
        }).toEqual({ composed: 0, status: 'failed' });
    });
});

describe('runMarketReport: 수집 실패', () => {
    const collectError = new Error('quotes unavailable');

    it('중간 tick의 수집 실패는 행도 알림도 없이 던진다', async () => {
        const s = setup();
        s.collect.mockRejectedValue(collectError);

        await expect(
            runMarketReport(s.deps, { now: GO_NOW, isDeadlineReached: live })
        ).rejects.toBe(collectError);

        expect({
            writes: s.upsert.mock.calls.length,
            mails: s.notify.mock.calls.length,
        }).toEqual({ writes: 0, mails: 0 });
    });

    it('마지막 tick까지 행이 없으면 알린다', async () => {
        const s = setup();
        s.collect.mockRejectedValue(collectError);

        await runMarketReport(s.deps, {
            now: FINAL_TICK_NOW,
            isDeadlineReached: live,
        }).catch(() => undefined);

        expect(sentMail(s.notify).subject).toBe(
            '[siglens] 2026-12-09 시장 글이 아직 없어요'
        );
    });

    it('마지막 tick이라도 failed 행이 이미 있으면 행 없음 알림은 보내지 않는다', async () => {
        const s = setup({ existing: record('failed', 1, true) });
        s.collect.mockRejectedValue(collectError);

        await runMarketReport(s.deps, {
            now: FINAL_TICK_NOW,
            isDeadlineReached: live,
        }).catch(() => undefined);

        expect(s.notify).not.toHaveBeenCalled();
    });

    it('마지막 tick에 수집이 성공하면 행 없음 알림은 없다', async () => {
        const s = setup();

        await runMarketReport(s.deps, {
            now: FINAL_TICK_NOW,
            isDeadlineReached: live,
        });

        expect(s.notify).not.toHaveBeenCalled();
    });
});
