import {
    timelineArticles,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import type { ExpectationSourceGroup } from '@/entities/market-expectations/model';
import {
    MACRO_FMP_INSTRUMENTS,
    MACRO_SNAPSHOT_RETENTION_MS,
    MACRO_YAHOO_INSTRUMENTS,
} from '@/shared/config/macroPulse';
import { runMarketPulse } from '../runMarketPulse';
import type {
    ExpectationsDeps,
    IssuesDeps,
    MarketPulseDeps,
    PulseQuote,
    NewsAnalyzeBudget,
    PulseQuotes,
    SnapshotFailureTracker,
} from '../types';
import { idleBriefDeps, idleBriefRepo } from './issueBriefFakes';

// 목요일 오후 — 피크 밖. 12:20은 슬롯 12:15에 속한다.
const OFF_PEAK = new Date('2026-12-10T12:20:00Z');
const PEAK = new Date('2026-12-10T02:20:00Z');
// 매시 첫 tick(분 < 15)이라 stock·crypto·forex도 보강한다.
const HOURLY_TICK = new Date('2026-12-10T12:05:00Z');

const quote: PulseQuote = { price: 10, changePct: 1, quoteAt: null };
const all = (symbols: readonly string[]): PulseQuotes =>
    new Map(symbols.map((s): [string, PulseQuote] => [s, quote]));

const OK_INGEST = {
    status: 'ok',
    fetched: 1,
    changed: 1,
    analyzed: 1,
    pending: 0,
    enriched: 1,
} as const;

function memoryTracker(): SnapshotFailureTracker {
    let count = 0;
    let claimed = false;
    return {
        recordSuccess: async () => {
            count = 0;
        },
        recordFailure: async () => ++count,
        claimDailyAlert: async () => !claimed && (claimed = true),
        releaseDailyAlert: async () => {
            claimed = false;
        },
    };
}

/** 하루 보강 카운터의 메모리 구현. `used`가 상한(800)에 닿으면 보강을 막는다. */
function memoryBudget(
    initial = 0
): NewsAnalyzeBudget & { total: () => number } {
    let used = initial;
    let krUsed = 0;
    return {
        used: async (_now, scope) => (scope === 'kr' ? krUsed : used),
        record: async (_now, count, scope) => {
            used += count;
            if (scope === 'kr') krUsed += count;
        },
        total: () => used,
    };
}

function disabledExpectations(): ExpectationsDeps {
    return {
        isEnabled: () => false,
        load: vi.fn(async () => ({
            items: [],
            statuses: [],
            freshZqRaw: null,
        })),
        cache: {
            readLatest: vi.fn(async () => null),
            writeLatest: vi.fn(async () => true),
            writeZqRaw: vi.fn(async () => true),
        },
        repo: {
            upsertDailySnapshot: vi.fn(async () => 0),
            listGroupsWrittenOn: vi.fn(
                async (): Promise<ReadonlySet<ExpectationSourceGroup>> =>
                    new Set()
            ),
            listPendingOutcomeCandidates: vi.fn(async () => []),
            recordOutcome: vi.fn(async () => true),
        },
        health: {
            read: vi.fn(async () => ({ lastOkAt: null, failingSince: null })),
            write: vi.fn(async () => {}),
        },
        alertSlot: {
            claim: vi.fn(async () => true),
            release: vi.fn(async () => {}),
        },
        bucketStore: {
            read: vi.fn(async () => null),
            write: vi.fn(async () => {}),
        },
        revalidateIfBucketChanged: vi.fn(() => false),
        announcedSince: vi.fn(async () => []),
        readMacroRange: vi.fn(async () => []),
    };
}

function disabledIssues(): IssuesDeps {
    return {
        isEnabled: vi.fn(() => false),
        isKrEnabled: vi.fn(() => false),
        repo: {
            findOpen: vi.fn(async () => []),
            listArticlesOfIssues: vi.fn(async () => []),
            saveClusterDecision: vi.fn(),
            retireQuiet: vi.fn(async () => 0),
            listSlugsWithPrefix: vi.fn(async () => []),
            ...idleBriefRepo(),
        },
        listWindowArticles: vi.fn(async () => []),
        listCalendar: vi.fn(async () => []),
        readMacroRange: vi.fn(async () => []),
        brief: idleBriefDeps(),
    };
}

function disabledWatchdog(): MarketPulseDeps['closeWatchdog'] {
    return {
        isEnabled: () => false,
        hasCloseRow: vi.fn(async () => true),
        claimAlert: vi.fn(async () => true),
        releaseAlert: vi.fn(async () => {}),
    };
}

function idleIssueOdds(): MarketPulseDeps['issueOdds'] {
    return {
        listActive: vi.fn(async () => []),
        readEventOdds: vi.fn(async () => []),
        store: {
            read: vi.fn(async () => null),
            write: vi.fn(async () => true),
            touch: vi.fn(async () => true),
        },
        revalidate: vi.fn(),
    };
}

function makeDeps(overrides: Partial<MarketPulseDeps> = {}): MarketPulseDeps {
    return {
        fetchFmpQuotes: vi.fn(async () => all(MACRO_FMP_INSTRUMENTS)),
        fetchYahooQuotes: vi.fn(async () => all(MACRO_YAHOO_INSTRUMENTS)),
        snapshots: {
            insertSlot: vi.fn(async rows => rows.length),
            pruneBefore: vi.fn(async () => 5),
        },
        ingestNews: vi.fn(async () => OK_INGEST),
        isNewsEnabled: () => true,
        newsBudget: memoryBudget(),
        markNewsIngested: vi.fn(async () => {}),
        failureTracker: memoryTracker(),
        notify: vi.fn(async () => true),
        // 기본은 꺼짐 — 시장 기대 단계는 `runExpectations.test.ts`가 자세히 본다.
        expectations: disabledExpectations(),
        // 기본은 꺼짐 — 주요 이슈 단계는 `runIssues.test.ts`가 자세히 본다.
        issues: disabledIssues(),
        // 기본은 꺼짐 — 장 마감 감시는 `runCloseWatchdog.test.ts`가 자세히 본다.
        closeWatchdog: disabledWatchdog(),
        // 이슈 단계가 꺼져 있으면 이 단계도 건너뛴다 — 자세한 동작은 `runIssueOdds.test.ts`가 본다.
        issueOdds: idleIssueOdds(),
        ...overrides,
    };
}

const run = (deps: MarketPulseDeps, now = OFF_PEAK, deadline = false) =>
    runMarketPulse(deps, { now, isDeadlineReached: () => deadline });

describe('runMarketPulse: 장 마감 감시 단계', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('마감 60분 뒤 tick에 글 행이 없으면 감시가 알리고 결과에 싣는다', async () => {
        const deps = makeDeps({
            closeWatchdog: {
                isEnabled: () => true,
                hasCloseRow: vi.fn(async () => false),
                claimAlert: vi.fn(async () => true),
                releaseAlert: vi.fn(async () => {}),
            },
        });

        const result = await run(deps, new Date('2026-12-10T22:05:00Z'));

        expect(result.watchdog).toEqual({
            status: 'ok',
            sessionDate: '2026-12-10',
            alerted: true,
        });
    });

    it('거시 스냅샷 바로 뒤, 시장 기대·뉴스·이슈보다 앞에서 돈다', async () => {
        const order: string[] = [];
        const expectations = disabledExpectations();
        expectations.isEnabled = () => true;
        vi.mocked(expectations.load).mockImplementation(async () => {
            order.push('expectations');
            return { items: [], statuses: [], freshZqRaw: null };
        });
        const issues = disabledIssues();
        issues.isEnabled = () => true;
        vi.mocked(issues.repo.findOpen).mockImplementation(async () => {
            order.push('issues');
            return [];
        });
        const base = makeDeps();
        const deps = makeDeps({
            expectations,
            issues,
            snapshots: {
                ...base.snapshots,
                insertSlot: vi.fn(async rows => {
                    order.push('snapshot');
                    return rows.length;
                }),
            },
            ingestNews: vi.fn(async () => {
                order.push('news');
                return OK_INGEST;
            }),
            closeWatchdog: {
                isEnabled: () => true,
                hasCloseRow: vi.fn(async () => {
                    order.push('watchdog');
                    return true;
                }),
                claimAlert: vi.fn(async () => true),
                releaseAlert: vi.fn(async () => {}),
            },
        });

        await run(deps, new Date('2026-12-10T22:05:00Z'));

        expect(order.slice(0, 2)).toEqual(['snapshot', 'watchdog']);
        expect(order).toEqual(
            expect.arrayContaining(['expectations', 'news', 'issues'])
        );
    });

    it('감시가 던져도 prune 같은 뒤 단계는 돈다', async () => {
        const deps = makeDeps({
            closeWatchdog: {
                isEnabled: () => true,
                hasCloseRow: vi.fn(async () => {
                    throw new Error('db');
                }),
                claimAlert: vi.fn(async () => true),
                releaseAlert: vi.fn(async () => {}),
            },
        });

        const result = await run(deps, new Date('2026-12-10T22:05:00Z'));

        expect(result.watchdog.status).toBe('failed');
        expect(result.prune.status).toBe('skipped');
    });
});

describe('runMarketPulse', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    describe('스냅샷 단계', () => {
        it('지표 전부를 현재 슬롯 시작 시각으로 저장한다', async () => {
            const deps = makeDeps();

            const result = await run(deps);

            const slotAt = new Date('2026-12-10T12:15:00Z');
            const expectedCount =
                MACRO_FMP_INSTRUMENTS.length + MACRO_YAHOO_INSTRUMENTS.length;
            expect(deps.snapshots.insertSlot).toHaveBeenCalledWith(
                expect.arrayContaining([
                    expect.objectContaining({ instrument: '^GSPC', slotAt }),
                    expect.objectContaining({ instrument: 'KRW=X', slotAt }),
                ])
            );
            expect(result.slotAt).toBe('2026-12-10T12:15:00.000Z');
            expect(result.snapshot).toEqual({
                status: 'ok',
                written: expectedCount,
                fetched: expectedCount,
                missing: [],
                emptySources: [],
            });
        });

        it('일부 지표를 못 받아도 나머지를 저장하고 missing으로 알린다', async () => {
            const fmp = new Map(all(MACRO_FMP_INSTRUMENTS));
            fmp.set('^VIX', null);
            const deps = makeDeps({ fetchFmpQuotes: vi.fn(async () => fmp) });

            const result = await run(deps);

            expect(result.snapshot).toMatchObject({
                status: 'ok',
                missing: ['^VIX'],
            });
        });

        it('시세를 하나도 못 받으면 저장하지 않고 실패로 보고한다', async () => {
            const deps = makeDeps({
                fetchFmpQuotes: vi.fn(async () => new Map()),
                fetchYahooQuotes: vi.fn(async () => new Map()),
            });

            const result = await run(deps);

            expect(deps.snapshots.insertSlot).not.toHaveBeenCalled();
            expect(result.snapshot).toEqual({
                status: 'failed',
                error: 'no quotes fetched from fmp, yahoo',
            });
        });
    });

    describe('단계 격리', () => {
        it('스냅샷이 던져도 뉴스와 정리는 돈다', async () => {
            const deps = makeDeps({
                fetchFmpQuotes: vi.fn(async () => {
                    throw new Error('fmp down');
                }),
            });

            const result = await run(deps, new Date('2026-12-10T18:05:00Z'));

            expect(result.snapshot).toEqual({
                status: 'failed',
                error: 'fmp down',
            });
            expect(deps.ingestNews).toHaveBeenCalledTimes(4);
            expect(deps.snapshots.pruneBefore).toHaveBeenCalledTimes(1);
            expect(result.news.status).toBe('ok');
            expect(result.prune.status).toBe('ok');
        });

        it('뉴스 카테고리 하나가 던져도 나머지 카테고리와 정리는 돈다', async () => {
            const deps = makeDeps({
                ingestNews: vi.fn(async category => {
                    if (category === 'stock') throw new Error('feed down');
                    return OK_INGEST;
                }),
            });

            const result = await run(deps, new Date('2026-12-10T18:05:00Z'));

            expect(deps.ingestNews).toHaveBeenCalledTimes(4);
            expect(result.news).toEqual({
                status: 'ok',
                categories: {
                    general: { status: 'ok', analyzeLimit: 4 },
                    stock: { status: 'failed', error: 'feed down' },
                    crypto: { status: 'ok', analyzeLimit: 8 },
                    forex: { status: 'ok', analyzeLimit: 8 },
                },
            });
            expect(result.prune.status).toBe('ok');
        });

        it('정리가 던져도 응답은 실패로 싣고 던지지 않는다', async () => {
            const deps = makeDeps({
                snapshots: {
                    insertSlot: vi.fn(async rows => rows.length),
                    pruneBefore: vi.fn(async () => {
                        throw new Error('db down');
                    }),
                },
            });

            const result = await run(deps, new Date('2026-12-10T18:00:00Z'));

            expect(result.prune).toEqual({
                status: 'failed',
                error: 'db down',
            });
            expect(result.snapshot.status).toBe('ok');
        });

        it('단계 실패 로그는 [market-pulse] 접두를 쓰고 `run failed` 문구는 쓰지 않는다', async () => {
            const deps = makeDeps({
                fetchFmpQuotes: vi.fn(async () => {
                    throw new Error('x');
                }),
            });

            await run(deps);

            expect(console.error).toHaveBeenCalledWith(
                '[market-pulse] snapshot step failed:',
                'x'
            );
            expect(
                vi
                    .mocked(console.error)
                    .mock.calls.some(c => String(c[0]).includes('run failed'))
            ).toBe(false);
        });
    });

    describe('뉴스 단계', () => {
        it('피크 밖 매시 첫 tick에는 general 4건, 나머지 셋은 8건씩 보강하며 적재한다', async () => {
            const deps = makeDeps();

            await run(deps, HOURLY_TICK);

            expect(vi.mocked(deps.ingestNews).mock.calls).toEqual([
                ['general', 4],
                ['stock', 8],
                ['crypto', 8],
                ['forex', 8],
            ]);
        });

        it('매시 첫 tick이 아니면 general만 보강하고 나머지는 적재만 한다', async () => {
            const deps = makeDeps();

            await run(deps, OFF_PEAK);

            expect(vi.mocked(deps.ingestNews).mock.calls).toEqual([
                ['general', 4],
                ['stock', 0],
                ['crypto', 0],
                ['forex', 0],
            ]);
        });

        it('피크에는 general 2건, 나머지는 0건(적재만)으로 부른다', async () => {
            const deps = makeDeps();

            await run(deps, PEAK);

            expect(vi.mocked(deps.ingestNews).mock.calls).toEqual([
                ['general', 2],
                ['stock', 0],
                ['crypto', 0],
                ['forex', 0],
            ]);
        });

        it('한국 단계가 꺼져 있으면 한국 뉴스는 적재하지 않는다(seo-prewarm이 맡는다)', async () => {
            const deps = makeDeps();

            await run(deps, OFF_PEAK);

            expect(
                vi.mocked(deps.ingestNews).mock.calls.map(call => call[0])
            ).not.toContain('kr');
        });

        it('한국 단계가 켜지면 FMP 네 개 뒤에 한국 뉴스를 매 tick 보강하며 적재한다', async () => {
            const deps = makeDeps();
            vi.mocked(deps.issues.isKrEnabled).mockReturnValue(true);

            await run(deps, OFF_PEAK);

            expect(vi.mocked(deps.ingestNews).mock.calls).toEqual([
                ['general', 4],
                ['stock', 0],
                ['crypto', 0],
                ['forex', 0],
                ['kr', 3],
            ]);
        });

        it('피크에도 한국 뉴스는 2건 보강한다(한국 장중이 피크와 겹친다)', async () => {
            const deps = makeDeps();
            vi.mocked(deps.issues.isKrEnabled).mockReturnValue(true);

            await run(deps, PEAK);

            expect(deps.ingestNews).toHaveBeenLastCalledWith('kr', 2);
        });

        it('한국 뉴스 적재가 끝나면 seo-prewarm이 읽는 신선도 표식을 남기고 하루 카운터에 더한다', async () => {
            const newsBudget = memoryBudget();
            const deps = makeDeps({ newsBudget });
            vi.mocked(deps.issues.isKrEnabled).mockReturnValue(true);
            vi.mocked(deps.ingestNews).mockImplementation(async category => ({
                status: 'ok',
                fetched: 10,
                changed: 1,
                analyzed: category === 'kr' ? 3 : 0,
                pending: 0,
                enriched: 10,
            }));

            await run(deps, OFF_PEAK);

            expect(deps.markNewsIngested).toHaveBeenCalledWith('kr');
            expect(newsBudget.total()).toBe(3);
        });

        it('카운터에는 한국 보강만 한국 몫으로 더하고 다른 카테고리는 범위 없이 더한다', async () => {
            const record = vi.fn(async () => {});
            const deps = makeDeps({
                newsBudget: { used: async () => 0, record },
            });
            vi.mocked(deps.issues.isKrEnabled).mockReturnValue(true);
            vi.mocked(deps.ingestNews).mockImplementation(async category => ({
                status: 'ok',
                fetched: 10,
                changed: 1,
                analyzed: category === 'kr' ? 3 : 5,
                pending: 0,
                enriched: 10,
            }));

            await run(deps, OFF_PEAK);

            expect(record).toHaveBeenCalledWith(expect.any(Date), 3, 'kr');
            expect(record).toHaveBeenCalledWith(expect.any(Date), 5, undefined);
            expect(record).not.toHaveBeenCalledWith(
                expect.any(Date),
                3,
                undefined
            );
            expect(record).not.toHaveBeenCalledWith(expect.any(Date), 5, 'kr');
        });

        it('한국 뉴스는 자기 하루 몫(200)에 닿으면 전체 상한이 남아도 보강하지 않는다', async () => {
            const newsBudget = memoryBudget();
            await newsBudget.record(OFF_PEAK, 200, 'kr');
            const deps = makeDeps({ newsBudget });
            vi.mocked(deps.issues.isKrEnabled).mockReturnValue(true);

            await run(deps, OFF_PEAK);

            expect(deps.ingestNews).toHaveBeenLastCalledWith('kr', 0);
            expect(deps.ingestNews).toHaveBeenCalledWith('general', 4);
        });

        it('전체 사용량이 미국 예약분(400)을 침범하게 되면 한국은 멈추고 미국은 그대로 보강한다', async () => {
            const deps = makeDeps({ newsBudget: memoryBudget(400) });
            vi.mocked(deps.issues.isKrEnabled).mockReturnValue(true);

            await run(deps, OFF_PEAK);

            expect(deps.ingestNews).toHaveBeenLastCalledWith('kr', 0);
            expect(deps.ingestNews).toHaveBeenCalledWith('general', 4);
        });

        it('보강한 기사 수를 하루 카운터에 더한다', async () => {
            const newsBudget = memoryBudget();
            const deps = makeDeps({
                newsBudget,
                ingestNews: vi.fn(async () => ({ ...OK_INGEST, analyzed: 3 })),
            });

            await run(deps, HOURLY_TICK);

            expect(newsBudget.total()).toBe(12);
        });

        it('하루 상한(800)에 닿으면 적재는 계속하되 보강은 0건이다', async () => {
            const deps = makeDeps({ newsBudget: memoryBudget(800) });

            const result = await run(deps, HOURLY_TICK);

            expect(vi.mocked(deps.ingestNews).mock.calls).toEqual([
                ['general', 0],
                ['stock', 0],
                ['crypto', 0],
                ['forex', 0],
            ]);
            expect(result.news.status).toBe('ok');
        });

        it('남은 몫이 tick 한도보다 작으면 남은 만큼만 보강한다', async () => {
            const deps = makeDeps({ newsBudget: memoryBudget(797) });

            await run(deps, OFF_PEAK);

            expect(deps.ingestNews).toHaveBeenCalledWith('general', 3);
        });

        it('Redis가 없어 카운터가 0이면 tick 한도만 적용된다', async () => {
            const deps = makeDeps({
                newsBudget: { used: async () => 0, record: async () => {} },
            });

            await run(deps, HOURLY_TICK);

            expect(deps.ingestNews).toHaveBeenCalledWith('stock', 8);
        });

        it('한도가 0인 카테고리는 하루 카운터를 읽지 않는다', async () => {
            const used = vi.fn(async () => 0);
            const deps = makeDeps({
                newsBudget: { used, record: async () => {} },
            });

            await run(deps, PEAK);

            // general만 읽는다(stock·crypto·forex는 피크라 0).
            expect(used).toHaveBeenCalledTimes(1);
        });

        it('적재가 끝난 카테고리는 seo-prewarm이 읽는 신선도 표식을 남긴다', async () => {
            const deps = makeDeps();

            await run(deps, OFF_PEAK);

            expect(
                vi.mocked(deps.markNewsIngested).mock.calls.map(c => c[0])
            ).toEqual(['general', 'stock', 'crypto', 'forex']);
        });

        it('적재가 실패하거나 최근 적재로 건너뛴 카테고리는 표식을 남기지 않는다', async () => {
            const deps = makeDeps({
                ingestNews: vi.fn(async category => {
                    if (category === 'general') throw new Error('x');
                    if (category === 'stock')
                        return { status: 'recently-fetched' } as const;
                    if (category === 'crypto')
                        return { status: 'fetch-failed' } as const;
                    return OK_INGEST;
                }),
            });

            await run(deps, OFF_PEAK);

            expect(
                vi.mocked(deps.markNewsIngested).mock.calls.map(c => c[0])
            ).toEqual(['forex']);
        });

        it('MARKET_PULSE_NEWS_ENABLED가 꺼지면 뉴스를 건너뛰고 나머지는 돈다', async () => {
            const deps = makeDeps({ isNewsEnabled: () => false });

            const result = await run(deps);

            expect(deps.ingestNews).not.toHaveBeenCalled();
            expect(result.news).toEqual({
                status: 'skipped',
                reason: 'disabled',
            });
            expect(result.snapshot.status).toBe('ok');
        });

        it('마감이 지났으면 뉴스 카테고리를 새로 시작하지 않지만 스냅샷은 저장한다', async () => {
            const deps = makeDeps();

            const result = await run(deps, OFF_PEAK, true);

            expect(deps.ingestNews).not.toHaveBeenCalled();
            expect(result.snapshot.status).toBe('ok');
            expect(result.news).toMatchObject({
                status: 'ok',
                categories: {
                    general: { status: 'skipped', reason: 'deadline' },
                },
            });
        });

        it('진행 중 마감이 지나면 남은 카테고리만 건너뛴다', async () => {
            const deps = makeDeps();
            let checks = 0;

            await runMarketPulse(deps, {
                now: OFF_PEAK,
                isDeadlineReached: () => ++checks > 2,
            });

            expect(
                vi.mocked(deps.ingestNews).mock.calls.map(c => c[0])
            ).toEqual(['general', 'stock']);
        });
    });

    describe('정리 단계', () => {
        it('18:00 tick에서 보관 기간이 지난 슬롯을 지운다', async () => {
            const deps = makeDeps();
            const now = new Date('2026-12-10T18:00:00Z');

            const result = await run(deps, now);

            expect(deps.snapshots.pruneBefore).toHaveBeenCalledWith(
                new Date(now.getTime() - MACRO_SNAPSHOT_RETENTION_MS)
            );
            expect(result.prune).toEqual({ status: 'ok', deleted: 5 });
        });

        it.each([
            ['2026-12-10T17:59:00Z', false],
            ['2026-12-10T18:00:00Z', true],
            ['2026-12-10T18:14:59Z', true],
            ['2026-12-10T18:15:00Z', false],
            ['2026-12-10T19:00:00Z', false],
        ])('%s에 정리하는지: %s', async (iso, pruned) => {
            const deps = makeDeps();

            await run(deps, new Date(iso));

            expect(deps.snapshots.pruneBefore).toHaveBeenCalledTimes(
                pruned ? 1 : 0
            );
        });

        it('정리 시각이 아니면 지우지 않는다', async () => {
            const deps = makeDeps();

            const result = await run(deps, OFF_PEAK);

            expect(deps.snapshots.pruneBefore).not.toHaveBeenCalled();
            expect(result.prune).toEqual({
                status: 'skipped',
                reason: 'not-prune-tick',
            });
        });

        it('하루 네 번의 15분 tick 중 18시대에는 정확히 한 번만 정리한다', async () => {
            const deps = makeDeps();
            const ticks = ['18:00', '18:15', '18:30', '18:45'];

            for (const t of ticks)
                await run(deps, new Date(`2026-12-10T${t}:00Z`));

            expect(deps.snapshots.pruneBefore).toHaveBeenCalledTimes(1);
        });
    });

    describe('연속 실패 알림', () => {
        const failing = () =>
            makeDeps({
                fetchFmpQuotes: vi.fn(async () => new Map()),
                fetchYahooQuotes: vi.fn(async () => new Map()),
            });

        const yahooOutage = () =>
            makeDeps({ fetchYahooQuotes: vi.fn(async () => new Map()) });

        it('스냅샷이 4번 연속 실패하면 운영자 메일이 한 번 가고 같은 날 더는 가지 않는다', async () => {
            const deps = failing();

            for (let i = 0; i < 3; i += 1) await run(deps);
            expect(deps.notify).not.toHaveBeenCalled();

            for (let i = 0; i < 4; i += 1) await run(deps);

            expect(deps.notify).toHaveBeenCalledTimes(1);
        });

        it('Yahoo가 통째로 비고 FMP만 저장돼도 실패 tick이라 4번째에 소스 이름을 담아 알린다', async () => {
            const deps = yahooOutage();

            const results = [];
            for (let i = 0; i < 4; i += 1) results.push(await run(deps));

            expect(results[0]?.snapshot).toMatchObject({
                status: 'ok',
                emptySources: ['yahoo'],
            });
            expect(deps.snapshots.insertSlot).toHaveBeenCalledTimes(4);
            expect(deps.notify).toHaveBeenCalledTimes(1);
            expect(deps.notify).toHaveBeenCalledWith(
                expect.objectContaining({
                    text: expect.stringContaining('yahoo'),
                })
            );
        });

        it('FMP가 통째로 비어도 실패 tick으로 센다', async () => {
            const deps = makeDeps({
                fetchFmpQuotes: vi.fn(async () => new Map()),
            });

            const result = await run(deps);

            expect(result.snapshot).toMatchObject({ emptySources: ['fmp'] });
            for (let i = 0; i < 3; i += 1) await run(deps);
            expect(deps.notify).toHaveBeenCalledWith(
                expect.objectContaining({
                    text: expect.stringContaining('fmp'),
                })
            );
        });

        it('일부 지표만 비는 부분 실패는 성공이라 몇 번을 반복해도 알리지 않는다', async () => {
            const fmp = new Map(all(MACRO_FMP_INSTRUMENTS));
            fmp.set('^VIX', null);
            const yahoo = new Map(all(MACRO_YAHOO_INSTRUMENTS));
            yahoo.set('NG=F', null);
            const deps = makeDeps({
                fetchFmpQuotes: vi.fn(async () => fmp),
                fetchYahooQuotes: vi.fn(async () => yahoo),
            });

            for (let i = 0; i < 6; i += 1) await run(deps);

            expect(deps.notify).not.toHaveBeenCalled();
        });

        it('Yahoo 장애 중 한 번 정상으로 돌아오면 연속 횟수가 초기화된다', async () => {
            const bad = yahooOutage();
            const good = makeDeps({ failureTracker: bad.failureTracker });

            for (let i = 0; i < 3; i += 1) await run(bad);
            await run(good);
            for (let i = 0; i < 3; i += 1) await run(bad);

            expect(bad.notify).not.toHaveBeenCalled();
        });

        it('메일이 수락되지 않으면 같은 날 다음 tick이 다시 시도한다', async () => {
            const deps = makeDeps({
                fetchFmpQuotes: vi.fn(async () => new Map()),
                fetchYahooQuotes: vi.fn(async () => new Map()),
                notify: vi
                    .fn()
                    .mockResolvedValueOnce(false)
                    .mockResolvedValueOnce(true),
            });

            for (let i = 0; i < 5; i += 1) await run(deps);

            expect(deps.notify).toHaveBeenCalledTimes(2);
        });

        it('중간에 성공이 끼면 4번이 모이지 않는다', async () => {
            const bad = failing();
            const good = makeDeps({ failureTracker: bad.failureTracker });

            for (let i = 0; i < 3; i += 1) await run(bad);
            await run(good);
            for (let i = 0; i < 3; i += 1) await run(bad);

            expect(bad.notify).not.toHaveBeenCalled();
        });
    });

    describe('시장 기대 단계', () => {
        it('꺼져 있으면 건너뛰고 나머지 단계는 그대로 돈다', async () => {
            const deps = makeDeps();

            const result = await run(deps, HOURLY_TICK);

            expect(result.expectations).toEqual({
                status: 'skipped',
                reason: 'disabled',
            });
            expect(deps.expectations.load).not.toHaveBeenCalled();
            expect(result.snapshot.status).toBe('ok');
        });

        it('켜져 있으면 시간당 tick에서 수집한다', async () => {
            const expectations = disabledExpectations();
            expectations.isEnabled = () => true;
            const deps = makeDeps({ expectations });

            const result = await run(deps, HOURLY_TICK);

            expect(expectations.load).toHaveBeenCalledTimes(1);
            expect(result.expectations.status).toBe('ok');
        });

        it('단계가 던져도 정리 단계는 돈다', async () => {
            const expectations = disabledExpectations();
            expectations.isEnabled = () => {
                throw new Error('flag exploded');
            };
            const deps = makeDeps({ expectations });
            const now = new Date('2026-12-10T18:00:00Z');

            const result = await run(deps, now);

            expect(result.expectations).toEqual({
                status: 'failed',
                error: 'flag exploded',
            });
            expect(result.prune).toEqual({ status: 'ok', deleted: 5 });
        });

        it('소프트 마감이 지나도 시간당 수집은 돈다', async () => {
            const expectations = disabledExpectations();
            expectations.isEnabled = () => true;
            const deps = makeDeps({ expectations });

            const result = await run(deps, HOURLY_TICK, true);

            expect(expectations.load).toHaveBeenCalledTimes(1);
            expect(result.expectations.status).toBe('ok');
        });

        it('하드 마감이 지났으면 새 수집을 시작하지 않는다', async () => {
            const expectations = disabledExpectations();
            expectations.isEnabled = () => true;
            const deps = makeDeps({ expectations });

            const result = await runMarketPulse(deps, {
                now: HOURLY_TICK,
                isDeadlineReached: () => true,
                isHardDeadlineReached: () => true,
            });

            expect(expectations.load).not.toHaveBeenCalled();
            expect(result.expectations).toEqual({
                status: 'skipped',
                reason: 'deadline',
            });
        });

        it('뉴스보다 먼저 돈다', async () => {
            const order: string[] = [];
            const expectations = disabledExpectations();
            expectations.isEnabled = () => true;
            vi.mocked(expectations.load).mockImplementation(async () => {
                order.push('expectations');
                return { items: [], statuses: [], freshZqRaw: null };
            });
            const deps = makeDeps({
                expectations,
                ingestNews: vi.fn(async () => {
                    order.push('news');
                    return OK_INGEST;
                }),
            });

            await run(deps, HOURLY_TICK);

            expect(order[0]).toBe('expectations');
            expect(order).toContain('news');
        });
    });
    describe('주요 이슈 단계', () => {
        it('기본(꺼짐)이면 건너뛰고 DB도 읽지 않으며 나머지 단계는 그대로 돈다', async () => {
            const deps = makeDeps();

            const result = await run(deps);

            expect(result.issues).toEqual({
                status: 'skipped',
                reason: 'disabled',
            });
            expect(deps.issues.repo.findOpen).not.toHaveBeenCalled();
            expect(result.news.status).toBe('ok');
        });

        it('켜져 있으면 매 tick 돌고 결과를 응답에 싣는다', async () => {
            const issues = disabledIssues();
            issues.isEnabled = () => true;
            vi.mocked(issues.repo.retireQuiet).mockResolvedValue(3);
            const deps = makeDeps({ issues });

            const result = await run(deps);

            expect(issues.repo.findOpen).toHaveBeenCalledTimes(1);
            expect(result.issues).toMatchObject({ status: 'ok', retired: 3 });
        });

        it('뉴스 적재 뒤에 돈다', async () => {
            const order: string[] = [];
            const issues = disabledIssues();
            issues.isEnabled = () => true;
            vi.mocked(issues.repo.findOpen).mockImplementation(async () => {
                order.push('issues');
                return [];
            });
            const deps = makeDeps({
                issues,
                ingestNews: vi.fn(async () => {
                    order.push('news');
                    return OK_INGEST;
                }),
            });

            await run(deps);

            expect(order.at(-1)).toBe('issues');
            expect(order).toContain('news');
        });

        it('단계가 던져도 응답은 실패로 싣고 정리 단계는 돈다', async () => {
            const issues = disabledIssues();
            issues.isEnabled = () => {
                throw new Error('issues flag exploded');
            };
            const deps = makeDeps({ issues });
            const now = new Date('2026-12-10T18:00:00Z');

            const result = await run(deps, now);

            expect(result.issues).toEqual({
                status: 'failed',
                error: 'issues flag exploded',
            });
            expect(result.prune).toEqual({ status: 'ok', deleted: 5 });
            expect(result.news.status).toBe('ok');
        });

        it('미국 이슈 판정이 던져도 단계는 ok이고 error를 남기며 이미 끝난 스냅샷·뉴스 결과는 그대로다', async () => {
            const issues = disabledIssues();
            issues.isEnabled = () => true;
            vi.mocked(issues.repo.findOpen).mockRejectedValue(
                new Error('db down')
            );
            const deps = makeDeps({ issues });

            const result = await run(deps);

            expect(result.issues).toMatchObject({
                status: 'ok',
                error: 'db down',
                created: 0,
            });
            expect(result.snapshot.status).toBe('ok');
            expect(result.news.status).toBe('ok');
        });

        it('하드 마감이 지났으면 시작하지 않는다', async () => {
            const issues = disabledIssues();
            issues.isEnabled = () => true;
            const deps = makeDeps({ issues });

            const result = await runMarketPulse(deps, {
                now: OFF_PEAK,
                isDeadlineReached: () => false,
                isHardDeadlineReached: () => true,
            });

            expect(issues.repo.findOpen).not.toHaveBeenCalled();
            expect(result.issues).toEqual({
                status: 'skipped',
                reason: 'deadline',
            });
        });

        describe('락 만료 앞의 브리프 호출', () => {
            const withNeeding = () => {
                const issues = disabledIssues();
                issues.isEnabled = () => true;
                vi.mocked(issues.repo.listNeedingBrief).mockResolvedValue([
                    unbriefedIssueRecord(),
                ]);
                vi.mocked(issues.repo.listIssueArticles).mockResolvedValue(
                    timelineArticles(3)
                );
                return issues;
            };
            const startedAt = Date.now();
            const safeUntil = startedAt + 810_000;

            afterEach(() => vi.useRealTimers());

            it('브리프 상한(360초)이 락 안전 시각을 넘는 시각(진입 450초 초과)이면 모델을 부르지 않는다', async () => {
                vi.useFakeTimers({ now: startedAt + 450_001 });
                const issues = withNeeding();

                await runMarketPulse(makeDeps({ issues }), {
                    now: OFF_PEAK,
                    isDeadlineReached: () => false,
                    leaseSafeUntilMs: safeUntil,
                });

                expect(issues.brief.run).not.toHaveBeenCalled();
            });

            it('진입 450초 정각이면 호출을 시작한다', async () => {
                vi.useFakeTimers({ now: startedAt + 450_000 });
                const issues = withNeeding();

                await runMarketPulse(makeDeps({ issues }), {
                    now: OFF_PEAK,
                    isDeadlineReached: () => false,
                    leaseSafeUntilMs: safeUntil,
                });

                expect(issues.brief.run).toHaveBeenCalledTimes(1);
            });
        });

        it('소프트 마감이 지나도 돈다(마감은 새 뉴스 카테고리만 막는다)', async () => {
            const issues = disabledIssues();
            issues.isEnabled = () => true;
            const deps = makeDeps({ issues });

            const result = await run(deps, OFF_PEAK, true);

            expect(issues.repo.findOpen).toHaveBeenCalledTimes(1);
            expect(result.issues.status).toBe('ok');
        });

        it('MARKET_PULSE_NEWS_ENABLED가 꺼져 뉴스를 건너뛰어도 이슈 단계는 켜져 있으면 돈다', async () => {
            const issues = disabledIssues();
            issues.isEnabled = () => true;
            const deps = makeDeps({ issues, isNewsEnabled: () => false });

            const result = await run(deps);

            expect(result.news).toEqual({
                status: 'skipped',
                reason: 'disabled',
            });
            expect(result.issues.status).toBe('ok');
        });
    });
    describe('사건 확률 이음 단계', () => {
        it('이슈 단계가 꺼져 있으면 건너뛴다', async () => {
            const deps = makeDeps();

            const result = await run(deps);

            expect(result.issueOdds).toEqual({
                status: 'skipped',
                reason: 'issues-disabled',
            });
            expect(deps.issueOdds.listActive).not.toHaveBeenCalled();
        });

        it('이슈 단계가 켜져 있으면 이슈 단계 뒤에 돌아 활성 이슈를 맞춘다', async () => {
            const order: string[] = [];
            const issues = disabledIssues();
            issues.isEnabled = () => true;
            vi.mocked(issues.repo.findOpen).mockImplementation(async () => {
                order.push('issues');
                return [];
            });
            const issueOdds = idleIssueOdds();
            vi.mocked(issueOdds.listActive).mockImplementation(async () => {
                order.push('issueOdds');
                return [];
            });
            const deps = makeDeps({ issues, issueOdds });

            const result = await run(deps);

            expect(order.slice(-2)).toEqual(['issues', 'issueOdds']);
            expect(result.issueOdds).toEqual({
                status: 'ok',
                issues: 0,
                updated: 0,
                failed: 0,
            });
        });

        it('하드 마감이 지났으면 시작하지 않는다', async () => {
            const issues = disabledIssues();
            issues.isEnabled = () => true;
            const deps = makeDeps({ issues });

            const result = await runMarketPulse(deps, {
                now: OFF_PEAK,
                isDeadlineReached: () => false,
                isHardDeadlineReached: () => true,
            });

            expect(result.issueOdds).toEqual({
                status: 'skipped',
                reason: 'deadline',
            });
        });

        it('이 단계가 던져도 정리 단계는 돈다', async () => {
            vi.spyOn(console, 'error').mockImplementation(() => {});
            const issues = disabledIssues();
            issues.isEnabled = vi
                .fn()
                .mockReturnValueOnce(false)
                .mockImplementation(() => {
                    throw new Error('flag exploded');
                });
            const deps = makeDeps({ issues });
            const now = new Date('2026-12-10T18:00:00Z');

            const result = await run(deps, now);

            expect(result.issueOdds).toEqual({
                status: 'failed',
                error: 'flag exploded',
            });
            expect(result.prune).toEqual({ status: 'ok', deleted: 5 });
        });
    });
});
