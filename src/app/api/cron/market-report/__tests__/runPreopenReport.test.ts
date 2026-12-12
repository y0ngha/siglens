import { buildUsCloseSnapshot } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import {
    FIXTURE_PREOPEN_NARRATIVE,
    buildUsPreopenSnapshot,
} from '@/entities/market-article/__tests__/fixtures/usPreopenSnapshot';
import type {
    MarketArticleListItem,
    PreopenArticleRecord,
} from '@/entities/market-article/model';
import type { ComposerResult } from '../marketWrapComposer';
import { dataOnlyComposer } from '../marketWrapComposer';
import { runMarketReport, type MarketReportDeps } from '../runMarketReport';

const TITLE = '12월 10일 미국 증시 개장 전: S&P 500 선물 0.30% 상승';
/** 수요일 8:20 ET(EST) — 개장 90분 전 창 안이다. */
const PREOPEN_NOW = new Date('2026-12-10T13:20:00Z');
/** 같은 날 두 번째 tick(8:50 ET). */
const SECOND_TICK = new Date('2026-12-10T13:50:00Z');
const CLOSE_NOW = new Date('2026-12-09T21:30:00Z');
const live = (): boolean => false;

const PUBLISHED: ComposerResult = {
    status: 'published',
    narrative: FIXTURE_PREOPEN_NARRATIVE,
    verification: {
        attempts: [{ check: { ok: true, problems: [] }, review: null }],
        promptVersions: { write: '2026-12-11.1', review: '2026-12-11.1' },
    },
    model: 'deepseek-v4.1-pro',
    promptVersion: '2026-12-11.1/2026-12-11.1',
};

const DATA_ONLY_ATTEMPTED: ComposerResult = {
    status: 'data_only',
    narrative: null,
    verification: {
        attempts: [{ check: { ok: false, problems: [] }, review: null }],
    },
    model: 'deepseek-v4.1-pro',
    promptVersion: '2026-12-11.1/2026-12-11.1',
};

function existingRecord(
    status: PreopenArticleRecord['status'],
    attempts: number,
    alerted = false
): PreopenArticleRecord {
    return {
        id: 'id-1',
        kind: 'preopen',
        market: 'us',
        slug: '2026-12-10',
        sessionDate: '2026-12-10',
        locale: 'ko',
        title: TITLE,
        summary: null,
        narrative: null,
        data: buildUsPreopenSnapshot(),
        sources: [],
        status,
        verification: { attempts: [], ...(alerted ? { alerted: true } : {}) },
        model: null,
        promptVersion: null,
        indexable: false,
        attempts,
        publishedAt: null,
        createdAt: '2026-12-10T13:20:00.000Z',
        updatedAt: '2026-12-10T13:20:00.000Z',
    };
}

function listItem(
    sessionDate: string,
    status: MarketArticleListItem['status'],
    model: string | null
): MarketArticleListItem {
    return {
        id: `id-${sessionDate}`,
        kind: 'preopen',
        market: 'us',
        slug: sessionDate,
        sessionDate,
        locale: 'ko',
        title: `${sessionDate} 개장 전`,
        summary: null,
        narrative: null,
        status,
        model,
        promptVersion: null,
        indexable: false,
        attempts: 1,
        publishedAt: null,
        updatedAt: '2026-12-09T13:25:00.000Z',
    };
}

interface Setup {
    existing?: PreopenArticleRecord | null;
    recent?: MarketArticleListItem[];
    composer?: MarketReportDeps['composer'];
    withPreopen?: boolean;
}

function setup({
    existing = null,
    recent = [],
    composer = vi.fn(async () => PUBLISHED),
    withPreopen = true,
}: Setup = {}) {
    const findBySlug = vi.fn().mockResolvedValue(null);
    const findPreopenBySlug = vi.fn().mockResolvedValue(existing);
    const listRecent = vi.fn().mockResolvedValue(recent);
    const upsert = vi.fn().mockResolvedValue(true);
    const collect = vi.fn().mockResolvedValue(buildUsCloseSnapshot());
    const collectPreopen = vi.fn().mockResolvedValue(buildUsPreopenSnapshot());
    const buildTitle = vi.fn().mockResolvedValue('12월 9일 미국 증시 마감');
    const buildPreopenTitle = vi.fn().mockResolvedValue(TITLE);
    const revalidate = vi.fn();
    const revalidatePreopen = vi.fn();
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
        ...(withPreopen
            ? {
                  preopen: {
                      repository: { findPreopenBySlug },
                      collect: collectPreopen,
                      buildTitle: buildPreopenTitle,
                      revalidate: revalidatePreopen,
                  },
              }
            : {}),
    };
    return {
        deps,
        findBySlug,
        findPreopenBySlug,
        listRecent,
        upsert,
        collect,
        collectPreopen,
        buildPreopenTitle,
        revalidate,
        revalidatePreopen,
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

describe('runMarketReport: 장 시작 전 글 선택', () => {
    it('창 안의 tick에서 장 시작 전 deps가 있으면 장 마감 글 경로를 건드리지 않는다', async () => {
        const s = setup();

        const result = await runMarketReport(s.deps, {
            now: PREOPEN_NOW,
            isDeadlineReached: live,
        });

        expect(result).toMatchObject({
            article: 'preopen',
            sessionDate: '2026-12-10',
        });
        expect(s.findBySlug).not.toHaveBeenCalled();
        expect(s.collect).not.toHaveBeenCalled();
    });

    it('장 시작 전 deps가 없으면(스위치 꺼짐) 같은 tick은 기존대로 마감 글 이른 시각으로 끝난다', async () => {
        const s = setup({ withPreopen: false });

        const result = await runMarketReport(s.deps, {
            now: PREOPEN_NOW,
            isDeadlineReached: live,
        });

        expect(result).toEqual({ skipped: 'too_early' });
        expect(s.collectPreopen).not.toHaveBeenCalled();
    });

    it('창 밖(개장 90분 전보다 이르거나 창이 끝난 뒤)이면 장 시작 전 글을 읽지도 만들지도 않는다', async () => {
        const s = setup();

        const early = await runMarketReport(s.deps, {
            now: new Date('2026-12-10T12:50:00Z'),
            isDeadlineReached: live,
        });
        const late = await runMarketReport(s.deps, {
            now: new Date('2026-12-10T14:20:00Z'),
            isDeadlineReached: live,
        });

        expect([early, late]).toEqual([
            { skipped: 'too_early' },
            { skipped: 'too_early' },
        ]);
        expect(s.findPreopenBySlug).not.toHaveBeenCalled();
    });

    it('휴장일(크리스마스)에는 창 시각이어도 아무것도 하지 않는다', async () => {
        const s = setup();

        const result = await runMarketReport(s.deps, {
            now: new Date('2026-12-25T13:20:00Z'),
            isDeadlineReached: live,
        });

        expect(result).toEqual({ skipped: 'holiday' });
        expect(s.findPreopenBySlug).not.toHaveBeenCalled();
    });

    it('마감 글 tick은 장 시작 전 deps가 있어도 마감 글을 만든다', async () => {
        const s = setup();

        const result = await runMarketReport(s.deps, {
            now: CLOSE_NOW,
            isDeadlineReached: live,
        });

        expect(result).toMatchObject({ sessionDate: '2026-12-09' });
        expect(result).not.toHaveProperty('article');
        expect(s.collect).toHaveBeenCalledTimes(1);
        expect(s.collectPreopen).not.toHaveBeenCalled();
    });

    it('서머타임(EDT)에도 같은 8:20 ET에 장 시작 전 글을 만든다(12:20 UTC)', async () => {
        const s = setup();

        const result = await runMarketReport(s.deps, {
            now: new Date('2026-07-15T12:20:00Z'),
            isDeadlineReached: live,
        });

        expect(result).toMatchObject({ article: 'preopen' });
        expect(s.collectPreopen).toHaveBeenCalledWith(
            expect.objectContaining({ sessionDate: '2026-07-15' })
        );
    });
});

describe('runMarketReport: 장 시작 전 글 게이트(날짜·종류당 한 번)', () => {
    it('읽는 키는 preopen 종류의 ET 세션 날짜다', async () => {
        const s = setup();

        await runMarketReport(s.deps, {
            now: PREOPEN_NOW,
            isDeadlineReached: live,
        });

        expect(s.findPreopenBySlug).toHaveBeenCalledWith({
            market: 'us',
            slug: '2026-12-10',
            locale: 'ko',
        });
    });

    it.each(['published', 'data_only'] as const)(
        '이미 %s인 글이 있으면 수집도 작성도 하지 않는다(두 번째 tick)',
        async status => {
            const s = setup({ existing: existingRecord(status, 1) });

            const result = await runMarketReport(s.deps, {
                now: SECOND_TICK,
                isDeadlineReached: live,
            });

            expect(result).toEqual({ article: 'preopen', skipped: 'exists' });
            expect(s.collectPreopen).not.toHaveBeenCalled();
            expect(s.composer).not.toHaveBeenCalled();
            expect(s.upsert).not.toHaveBeenCalled();
        }
    );

    it('시도 상한에 닿은 실패는 더 시도하지 않는다', async () => {
        const s = setup({ existing: existingRecord('failed', 2) });

        const result = await runMarketReport(s.deps, {
            now: SECOND_TICK,
            isDeadlineReached: live,
        });

        expect(result).toEqual({ article: 'preopen', skipped: 'exhausted' });
        expect(s.collectPreopen).not.toHaveBeenCalled();
    });

    it('실패했던 글은 시도 수를 이어 다시 시도한다', async () => {
        const s = setup({ existing: existingRecord('failed', 1) });

        const result = await runMarketReport(s.deps, {
            now: SECOND_TICK,
            isDeadlineReached: live,
        });

        expect(result).toMatchObject({ outcome: 'published', attempts: 2 });
    });

    it('같은 날짜의 마감 글이 있어도 장 시작 전 글 게이트는 장 시작 전 행만 본다', async () => {
        const s = setup();
        s.findBySlug.mockResolvedValue({ status: 'published', attempts: 1 });

        const result = await runMarketReport(s.deps, {
            now: PREOPEN_NOW,
            isDeadlineReached: live,
        });

        expect(result).toMatchObject({ outcome: 'published' });
    });
});

describe('runMarketReport: 장 시작 전 글 발행', () => {
    it('수집은 세션 날짜와 반장일 여부, 지금 시각을 받는다', async () => {
        const s = setup();

        await runMarketReport(s.deps, {
            now: new Date('2026-11-27T13:20:00Z'),
            isDeadlineReached: live,
        });

        expect(s.collectPreopen).toHaveBeenCalledWith({
            sessionDate: '2026-11-27',
            earlyClose: true,
            now: new Date('2026-11-27T13:20:00Z'),
        });
    });

    it('작성기에는 장 시작 전 입력(session preopen)을 넘긴다', async () => {
        const s = setup();

        await runMarketReport(s.deps, {
            now: PREOPEN_NOW,
            isDeadlineReached: live,
        });

        expect(s.composer).toHaveBeenCalledWith(
            expect.objectContaining({
                session: 'preopen',
                dateLabel: '12월 10일',
            })
        );
    });

    it('데드라인 신호가 있으면 작성기에 그대로 넘긴다', async () => {
        const s = setup();
        const signal = AbortSignal.timeout(60_000);

        await runMarketReport(s.deps, {
            now: PREOPEN_NOW,
            isDeadlineReached: live,
            deadlineSignal: signal,
        });

        expect(s.composer).toHaveBeenCalledWith(expect.anything(), { signal });
    });

    it('검증을 통과한 서술은 preopen 종류로 published·indexable 저장하고 장 시작 전 캐시를 무효화하고 제출한다', async () => {
        const s = setup();

        const result = await runMarketReport(s.deps, {
            now: PREOPEN_NOW,
            isDeadlineReached: live,
        });

        expect(result).toEqual({
            article: 'preopen',
            sessionDate: '2026-12-10',
            outcome: 'published',
            indexable: true,
            attempts: 1,
        });
        expect(s.upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                kind: 'preopen',
                market: 'us',
                slug: '2026-12-10',
                sessionDate: '2026-12-10',
                title: TITLE,
                status: 'published',
                indexable: true,
                narrative: FIXTURE_PREOPEN_NARRATIVE,
                promptVersion: '2026-12-11.1/2026-12-11.1',
            })
        );
        // 장 시작 전 태그만 무효화하고 마감 글 태그는 건드리지 않는다.
        expect(s.revalidatePreopen).toHaveBeenCalledWith('2026-12-10');
        expect(s.revalidate).not.toHaveBeenCalled();
        expect(s.enqueueIndexNow).toHaveBeenCalledWith(
            [
                expect.objectContaining({
                    url: 'https://siglens.io/market/daily/us/2026-12-10/preopen',
                }),
                expect.objectContaining({
                    url: 'https://siglens.io/market/daily/us',
                }),
            ],
            PREOPEN_NOW
        );
    });

    it('유사도는 직전 장 시작 전 글들과 비교하도록 장 시작 전 범위로 읽는다', async () => {
        const s = setup();

        await runMarketReport(s.deps, {
            now: PREOPEN_NOW,
            isDeadlineReached: live,
        });

        expect(s.listRecent).toHaveBeenCalledWith(
            8,
            { kind: 'preopen', market: 'us', locale: 'ko' },
            { includeScheduled: true }
        );
    });

    it('표만 내는 작성기는 data_only로 저장하고 제출하지 않는다', async () => {
        const s = setup({ composer: dataOnlyComposer });

        const result = await runMarketReport(s.deps, {
            now: PREOPEN_NOW,
            isDeadlineReached: live,
        });

        expect(result).toMatchObject({
            outcome: 'data_only',
            indexable: false,
        });
        expect(s.enqueueIndexNow).not.toHaveBeenCalled();
        expect(s.notify).not.toHaveBeenCalled();
    });

    it('서술을 시도하고도 이틀 연속 표만 나가면 장 시작 전 글이라고 밝혀 한 번 알린다', async () => {
        const s = setup({
            composer: vi.fn(async () => DATA_ONLY_ATTEMPTED),
            recent: [listItem('2026-12-09', 'data_only', 'deepseek-v4.1-pro')],
        });

        await runMarketReport(s.deps, {
            now: PREOPEN_NOW,
            isDeadlineReached: live,
        });

        expect(s.notify).toHaveBeenCalledTimes(1);
        expect(s.notify).toHaveBeenCalledWith(
            expect.objectContaining({
                text: expect.stringContaining('미국 장 시작 전 글'),
            })
        );
        expect(s.upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                verification: expect.objectContaining({ alerted: true }),
            })
        );
    });
});

describe('runMarketReport: 장 시작 전 글 실패', () => {
    it('수집이 던지면 행도 알림도 없이 던진다(창 안의 다음 tick이 다시 시도한다)', async () => {
        const s = setup();
        s.collectPreopen.mockRejectedValue(new Error('futures down'));

        await expect(
            runMarketReport(s.deps, {
                now: PREOPEN_NOW,
                isDeadlineReached: live,
            })
        ).rejects.toThrow('futures down');

        expect(s.upsert).not.toHaveBeenCalled();
        expect(s.notify).not.toHaveBeenCalled();
    });

    it('작성이 던지면 failed 행을 남기고 한 번 알리고 다시 던진다', async () => {
        const s = setup({
            composer: vi.fn(async () => {
                throw new Error('provider down');
            }),
        });

        await expect(
            runMarketReport(s.deps, {
                now: PREOPEN_NOW,
                isDeadlineReached: live,
            })
        ).rejects.toThrow('provider down');

        expect(s.upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                kind: 'preopen',
                slug: '2026-12-10',
                status: 'failed',
                attempts: 1,
                indexable: false,
                verification: expect.objectContaining({ alerted: true }),
            })
        );
        expect(s.notify).toHaveBeenCalledWith(
            expect.objectContaining({
                subject: expect.stringContaining('시장 글을 만들다 실패했어요'),
                text: expect.stringContaining('미국 장 시작 전 글'),
            })
        );
    });

    it('이미 알린 실패는 다시 알리지 않는다', async () => {
        const s = setup({
            existing: existingRecord('failed', 1, true),
            composer: vi.fn(async () => {
                throw new Error('provider down');
            }),
        });

        await expect(
            runMarketReport(s.deps, {
                now: SECOND_TICK,
                isDeadlineReached: live,
            })
        ).rejects.toThrow();

        expect(s.notify).not.toHaveBeenCalled();
        expect(s.upsert).toHaveBeenCalledWith(
            expect.objectContaining({
                attempts: 2,
                verification: expect.objectContaining({ alerted: true }),
            })
        );
    });

    it('제목 만들기가 던져도 날짜를 제목으로 failed 행을 남긴다', async () => {
        const s = setup({
            composer: vi.fn(async () => {
                throw new Error('provider down');
            }),
        });
        s.buildPreopenTitle.mockRejectedValue(new Error('i18n down'));

        await expect(
            runMarketReport(s.deps, {
                now: PREOPEN_NOW,
                isDeadlineReached: live,
            })
        ).rejects.toThrow('provider down');

        expect(s.upsert).toHaveBeenCalledWith(
            expect.objectContaining({ title: '2026-12-10', status: 'failed' })
        );
    });

    it('failed 행을 못 써도 처음 오류를 그대로 던진다', async () => {
        const s = setup({
            composer: vi.fn(async () => {
                throw new Error('provider down');
            }),
        });
        s.upsert.mockRejectedValue(new Error('db down'));

        await expect(
            runMarketReport(s.deps, {
                now: PREOPEN_NOW,
                isDeadlineReached: live,
            })
        ).rejects.toThrow('provider down');
    });

    it('마감 시간을 넘겼으면 작성하지 않고 failed로 남긴다', async () => {
        const s = setup();

        await expect(
            runMarketReport(s.deps, {
                now: PREOPEN_NOW,
                isDeadlineReached: () => true,
            })
        ).rejects.toThrow('deadline reached');

        expect(s.composer).not.toHaveBeenCalled();
        expect(s.upsert).toHaveBeenCalledWith(
            expect.objectContaining({ status: 'failed', kind: 'preopen' })
        );
    });
});
