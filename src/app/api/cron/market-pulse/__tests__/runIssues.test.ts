import {
    timelineArticles,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import type { MacroSnapshotRow } from '@/entities/macro-snapshot/model';
import type {
    IssueClusterArticle,
    MarketIssueClusterSaveInput,
    MarketIssueRecord,
    MarketIssueUpsertInput,
} from '@/entities/market-issue/model';
import { MARKET_ISSUE_REACTION_INSTRUMENTS } from '@/shared/config/marketIssues';
import { runIssues } from '../runIssues';
import type { IssuesDeps } from '../types';
import { idleBriefDeps, idleBriefRepo } from './issueBriefFakes';

const MIN = 60_000;
const NOW = new Date('2026-12-10T15:00:00Z');
const at = (isoTime: string): Date => new Date(`2026-12-10T${isoTime}Z`);

let nextId = 0;
/** 2026-11-13 PPI 기사처럼 DB에서 읽은 모양: 발행처 원문, 모델이 지은 사건 키, 한국어 제목. */
function article(
    overrides: Partial<IssueClusterArticle> & { publishedAt: Date }
): IssueClusterArticle {
    nextId += 1;
    return {
        id: `news-${nextId}`,
        outlet: 'Reuters',
        titleKo: `서로 다른 기사 제목 ${nextId}번`,
        topic: 'macro_surprise',
        eventKey: null,
        ...overrides,
    };
}

/** 13:20 첫 보도 → 기준 슬롯은 12:15, 반응 끝은 14:15. */
const ppiArticles = (): IssueClusterArticle[] => [
    article({
        publishedAt: at('13:20:00'),
        outlet: 'CNBC Television',
        eventKey: 'ppi-us-2026-10',
        titleKo: '10월 도매물가 0.3% 상승, 연간 6.5%로 거의 4년 만에 최고치',
    }),
    article({
        publishedAt: at('13:40:00'),
        outlet: 'New York Post',
        eventKey: 'us-ppi-2026-11',
        titleKo: '도매 물가 전년 대비 6.5% 급등, 2022년 이후 최대 상승폭',
    }),
    article({
        publishedAt: at('14:00:00'),
        outlet: 'Schwab Network',
        eventKey: 'us-ppi-2026-11',
        titleKo: 'PPI 대체로 둔화, 엔비디아 CEO 물색 속 AI는 갈림길',
    }),
];

const slotRows = (
    instrument: string,
    priceAt: (slot: Date) => number
): MacroSnapshotRow[] =>
    Array.from({ length: 49 }, (_, i) => {
        const slotAt = new Date(
            Date.parse('2026-12-10T03:00:00Z') + i * 15 * MIN
        );
        return {
            slotAt,
            instrument,
            price: priceAt(slotAt),
            changePct: null,
            quoteAt: slotAt,
            source: 'yahoo',
        };
    });

/** ES=F가 `dropFrom` 슬롯부터 `price`로 움직이는 시계열 한 벌(나머지 지표는 비어 있다). */
function esMoves(dropFrom: string, price: number) {
    const from = at(dropFrom).getTime();
    return (instrument: string): MacroSnapshotRow[] =>
        instrument === MARKET_ISSUE_REACTION_INSTRUMENTS.index_futures
            ? slotRows(instrument, slot =>
                  slot.getTime() >= from ? price : 100
              )
            : [];
}

function issueRecord(
    overrides: Partial<MarketIssueRecord> = {}
): MarketIssueRecord {
    return {
        id: 'issue-ppi',
        slug: 'us-ppi-2026-11-20261210',
        market: 'us',
        topic: 'macro_surprise',
        eventKey: 'us-ppi-2026-11',
        titleKo: '도매 물가 급등',
        summaryKo: null,
        stage: 'start',
        status: 'published',
        scheduled: false,
        firstSeen: at('13:20:00').toISOString(),
        lastSeen: at('14:00:00').toISOString(),
        articleCount: 3,
        outletCount: 3,
        reaction: [{ metric: 'index_futures', value: -0.9 }],
        verification: {
            verdict: 'pass',
            reasons: ['reaction_over_threshold'],
            briefVerified: false,
            peak: 1,
        },
        indexable: false,
        createdAt: at('13:50:00').toISOString(),
        updatedAt: at('14:00:00').toISOString(),
        ...overrides,
    };
}

interface FakeOptions {
    enabled?: boolean;
    open?: MarketIssueRecord[];
    attached?: Record<string, IssueClusterArticle[]>;
    window?: IssueClusterArticle[];
    macro?: (instrument: string) => MacroSnapshotRow[];
    takenSlugs?: string[];
    retired?: number;
}

function makeDeps(options: FakeOptions = {}) {
    let seq = 0;
    const upserts: MarketIssueUpsertInput[] = [];
    const saves: MarketIssueClusterSaveInput[] = [];
    const deps: IssuesDeps = {
        isEnabled: vi.fn(() => options.enabled ?? true),
        repo: {
            findOpen: vi.fn(async () => options.open ?? []),
            listArticlesOfIssues: vi.fn(async (ids: readonly string[]) =>
                ids.flatMap(issueId =>
                    (options.attached?.[issueId] ?? []).map(a => ({
                        issueId,
                        article: a,
                    }))
                )
            ),
            saveClusterDecision: vi.fn(
                async (input: MarketIssueClusterSaveInput) => {
                    saves.push(input);
                    upserts.push(input.issue);
                    seq += 1;
                    const base = options.open?.find(
                        o => o.slug === input.issue.slug
                    );
                    return {
                        record: {
                            ...(base ?? issueRecord()),
                            id: base?.id ?? `created-${seq}`,
                            slug: input.issue.slug,
                        },
                        stageEventWritten: input.stageEvent !== null,
                    };
                }
            ),
            retireQuiet: vi.fn(async () => options.retired ?? 0),
            listSlugsWithPrefix: vi.fn(async () => options.takenSlugs ?? []),
            ...idleBriefRepo(),
        },
        listWindowArticles: vi.fn(async () => options.window ?? []),
        listCalendar: vi.fn(async () => []),
        readMacroRange: vi.fn(async (instrument: string) =>
            (options.macro ?? (() => []))(instrument)
        ),
        brief: idleBriefDeps(),
    };
    return { deps, upserts, saves };
}

const run = (deps: IssuesDeps, shouldStop: () => boolean = () => false) =>
    runIssues({ issues: deps }, NOW, shouldStop);

describe('runIssues', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    describe('플래그', () => {
        it('꺼져 있으면 DB도 시세도 읽지 않고 건너뛴다', async () => {
            const { deps } = makeDeps({
                enabled: false,
                window: ppiArticles(),
            });

            const result = await run(deps);

            expect(result).toEqual({ status: 'skipped', reason: 'disabled' });
            expect(deps.repo.findOpen).not.toHaveBeenCalled();
            expect(deps.listWindowArticles).not.toHaveBeenCalled();
            expect(deps.readMacroRange).not.toHaveBeenCalled();
            expect(deps.repo.retireQuiet).not.toHaveBeenCalled();
        });
    });

    describe('새 이슈', () => {
        it('매체 3곳과 지수 선물 반응이 기준을 넘으면 발행하고 시작 국면을 기록하며 기사를 잇는다', async () => {
            const window = ppiArticles();
            const { deps, upserts, saves } = makeDeps({
                window,
                macro: esMoves('13:30:00', 98.5),
            });

            const result = await run(deps);

            expect(result).toMatchObject({
                status: 'ok',
                clusters: 1,
                evaluated: 1,
                created: 1,
                stageEvents: 1,
            });
            expect(upserts).toHaveLength(1);
            expect(upserts[0]).toMatchObject({
                slug: 'us-ppi-2026-11-20261210',
                market: 'us',
                topic: 'macro_surprise',
                eventKey: 'us-ppi-2026-11',
                titleKo: window[0]?.titleKo,
                stage: 'start',
                status: 'published',
                scheduled: false,
                articleCount: 3,
                outletCount: 3,
                indexable: false,
                summaryKo: null,
                firstSeen: at('13:20:00'),
                lastSeen: at('14:00:00'),
            });
            expect(upserts[0]?.verification).toMatchObject({
                verdict: 'pass',
                briefVerified: false,
            });
            expect(upserts[0]?.verification.peak).toBeGreaterThan(1);
            expect(upserts[0]?.reaction).toEqual([
                { metric: 'index_futures', value: expect.closeTo(-1.5, 6) },
            ]);
            expect(saves[0]?.newsIds).toEqual(window.map(a => a.id));
            expect(saves[0]?.stageEvent).toEqual({
                stage: 'start',
                at: NOW,
                reaction: [
                    { metric: 'index_futures', value: expect.closeTo(-1.5, 6) },
                ],
            });
        });

        it('같은 매체의 하위 브랜드는 한 매체로 세어 통과하지 못한다', async () => {
            const window = [
                'CNBC',
                'CNBC Television',
                'CNBC International TV',
            ].map((outlet, i) =>
                article({
                    publishedAt: new Date(
                        at('13:20:00').getTime() + i * 10 * MIN
                    ),
                    outlet,
                    eventKey: 'us-ppi-2026-11',
                })
            );
            const { deps, upserts } = makeDeps({
                window,
                macro: esMoves('13:30:00', 98.5),
            });

            const result = await run(deps);

            expect(upserts).toEqual([]);
            expect(result).toMatchObject({
                status: 'ok',
                evaluated: 1,
                created: 0,
            });
        });

        it('기각된 새 묶음은 아무것도 쓰지 않는다', async () => {
            const { deps, upserts } = makeDeps({
                window: ppiArticles(),
                macro: esMoves('13:30:00', 100.1),
            });

            await run(deps);

            expect(upserts).toEqual([]);
            expect(deps.repo.saveClusterDecision).not.toHaveBeenCalled();
        });

        it('닫힌 시장의 사건은 후보로 저장하고 국면은 기록하지 않는다', async () => {
            const btcOnly = (instrument: string): MacroSnapshotRow[] =>
                instrument === MARKET_ISSUE_REACTION_INSTRUMENTS.btc
                    ? slotRows(instrument, slot =>
                          slot.getTime() >= at('13:30:00').getTime()
                              ? 100.4
                              : 100
                      )
                    : [];
            const { deps, upserts, saves } = makeDeps({
                window: ppiArticles(),
                macro: btcOnly,
            });

            const result = await run(deps);

            expect(upserts[0]).toMatchObject({
                status: 'candidate',
                stage: 'start',
            });
            expect(saves[0]?.stageEvent).toBeNull();
            expect(result).toMatchObject({ created: 1, stageEvents: 0 });
        });

        it('같은 날 같은 사건 키의 슬러그가 이미 있으면 번호를 붙인다', async () => {
            const { deps, upserts } = makeDeps({
                window: ppiArticles(),
                macro: esMoves('13:30:00', 98.5),
                takenSlugs: ['us-ppi-2026-11-20261210'],
            });

            await run(deps);

            expect(upserts[0]?.slug).toBe('us-ppi-2026-11-20261210-2');
        });

        it('같은 tick에서 만든 두 이슈의 슬러그가 겹치면 뒤의 것에 번호를 붙인다', async () => {
            // 사건 키가 대소문자만 달라 같은 슬러그가 되지만, 주제가 달라 한 묶음으로 합쳐지지는 않는다.
            const fiscal = [
                'Reuters',
                'Bloomberg Markets and Finance',
                'WSJ',
            ].map((outlet, i) =>
                article({
                    publishedAt: new Date(
                        at('13:25:00').getTime() + i * 10 * MIN
                    ),
                    outlet,
                    topic: 'fiscal',
                    eventKey: 'US-PPI-2026-11',
                    titleKo: `정부 재정 협상 관련 전혀 다른 기사 ${i}번째 보도 내용`,
                })
            );
            const { deps, upserts } = makeDeps({
                window: [...ppiArticles(), ...fiscal],
                macro: esMoves('13:30:00', 98.5),
            });

            const result = await run(deps);

            expect(result).toMatchObject({ evaluated: 2, created: 2 });
            expect(upserts.map(upsert => upsert.slug).toSorted()).toEqual([
                'us-ppi-2026-11-20261210',
                'us-ppi-2026-11-20261210-2',
            ]);
        });

        it('기사 창은 지금부터 6시간 전까지이고, 시세는 첫 보도 60분 전에서 5일을 더 거슬러 읽는다', async () => {
            const { deps } = makeDeps({
                window: ppiArticles(),
                macro: esMoves('13:30:00', 98.5),
            });

            await run(deps);

            expect(deps.listWindowArticles).toHaveBeenCalledWith(
                new Date('2026-12-10T09:00:00Z'),
                NOW
            );
            expect(deps.listCalendar).toHaveBeenCalledWith(
                '2026-12-07',
                '2026-12-10'
            );
            // 첫 보도 13:20 - 60분 - 5일
            expect(deps.readMacroRange).toHaveBeenCalledWith(
                MARKET_ISSUE_REACTION_INSTRUMENTS.index_futures,
                new Date('2026-12-05T12:20:00Z'),
                NOW
            );
        });

        it('예정된 CPI는 반응 없이도 통과하고 scheduled로 저장한다', async () => {
            const cpi = [
                article({
                    publishedAt: at('13:45:00'),
                    outlet: 'Bloomberg Markets and Finance',
                    eventKey: 'us-cpi-november-2026',
                }),
                article({
                    publishedAt: at('13:50:00'),
                    outlet: 'NYTimes',
                    eventKey: 'us-cpi-november-2026',
                }),
                article({
                    publishedAt: at('14:10:00'),
                    outlet: 'Fox Business',
                    eventKey: 'us-cpi-november-2026',
                }),
            ];
            const { deps, upserts } = makeDeps({
                window: cpi,
                macro: esMoves('13:30:00', 100.1),
            });
            vi.mocked(deps.listCalendar).mockResolvedValue([
                {
                    country: 'US',
                    dateEt: '2026-12-10 13:30:00',
                    event: 'CPI s.a (Nov)',
                },
            ]);

            await run(deps);

            expect(upserts[0]).toMatchObject({
                status: 'published',
                scheduled: true,
            });
        });

        it('캘린더 읽기가 실패해도 반응 경로로 계속 판정한다', async () => {
            const { deps, upserts } = makeDeps({
                window: ppiArticles(),
                macro: esMoves('13:30:00', 98.5),
            });
            vi.mocked(deps.listCalendar).mockRejectedValue(
                new Error('calendar down')
            );

            const result = await run(deps);

            expect(result).toMatchObject({ status: 'ok', created: 1 });
            expect(upserts).toHaveLength(1);
        });

        it('한 지표의 시세 읽기가 실패해도 나머지 지표로 판정한다', async () => {
            const { deps, upserts } = makeDeps({
                window: ppiArticles(),
                macro: esMoves('13:30:00', 98.5),
            });
            vi.mocked(deps.readMacroRange).mockImplementation(
                async (instrument: string) => {
                    if (instrument === MARKET_ISSUE_REACTION_INSTRUMENTS.gold) {
                        throw new Error('gold read failed');
                    }
                    return esMoves('13:30:00', 98.5)(instrument);
                }
            );

            await run(deps);

            expect(upserts).toHaveLength(1);
        });
    });

    describe('열린 이슈', () => {
        it('새 기사가 붙으면 저장된 슬러그로 갱신하고 새 기사만 잇는다', async () => {
            const attached = ppiArticles().slice(0, 2);
            const incoming = article({
                publishedAt: at('14:30:00'),
                outlet: 'WSJ',
                eventKey: 'us-ppi-2026-11',
            });
            const { deps, upserts, saves } = makeDeps({
                open: [issueRecord()],
                attached: { 'issue-ppi': attached },
                window: [...attached, incoming],
                macro: esMoves('13:30:00', 98.5),
            });

            const result = await run(deps);

            expect(upserts[0]?.slug).toBe('us-ppi-2026-11-20261210');
            expect(upserts[0]?.titleKo).toBe('도매 물가 급등');
            expect(upserts[0]?.firstSeen).toEqual(at('13:20:00'));
            expect(upserts[0]?.articleCount).toBe(3);
            expect(deps.repo.listSlugsWithPrefix).not.toHaveBeenCalled();
            expect(saves[0]?.newsIds).toEqual([incoming.id]);
            expect(result).toMatchObject({ created: 0 });
        });

        it('저장된 peak보다 1.5배 넘게 센 반응이면 확대를 기록하고 peak를 올린다', async () => {
            const attached = ppiArticles();
            const incoming = article({
                publishedAt: at('14:30:00'),
                outlet: 'WSJ',
                eventKey: 'us-ppi-2026-11',
            });
            const { deps, upserts, saves } = makeDeps({
                open: [issueRecord()],
                attached: { 'issue-ppi': attached },
                window: [...attached, incoming],
                macro: esMoves('13:30:00', 98.5),
            });

            const result = await run(deps);

            expect(upserts[0]).toMatchObject({
                stage: 'escalate',
                status: 'published',
            });
            expect(upserts[0]?.verification.peak).toBeGreaterThan(1.5);
            expect(saves[0]?.stageEvent).toMatchObject({
                stage: 'escalate',
                at: NOW,
            });
            expect(upserts[0]?.reaction).toEqual([
                { metric: 'index_futures', value: expect.closeTo(-1.5, 6) },
            ]);
            expect(result).toMatchObject({ stageEvents: 1 });
        });

        it('국면이 안 바뀐 판정은 국면 변경을 기록하지 않는다', async () => {
            const attached = ppiArticles();
            const incoming = article({
                publishedAt: at('14:30:00'),
                outlet: 'WSJ',
                eventKey: 'us-ppi-2026-11',
            });
            const { deps, saves } = makeDeps({
                open: [
                    issueRecord({
                        verification: {
                            verdict: 'pass',
                            reasons: [],
                            briefVerified: false,
                            peak: 1.6,
                        },
                    }),
                ],
                attached: { 'issue-ppi': attached },
                window: [...attached, incoming],
                macro: esMoves('13:30:00', 98.5),
            });

            const result = await run(deps);

            expect(saves[0]?.stageEvent).toBeNull();
            expect(result).toMatchObject({ stageEvents: 0 });
        });

        it('열린 이슈의 첫 보도 시각은 이어진 기사가 아니라 저장된 값을 쓴다', async () => {
            const attached = ppiArticles();
            const incoming = article({
                publishedAt: at('14:30:00'),
                outlet: 'WSJ',
                eventKey: 'us-ppi-2026-11',
            });
            const { deps, upserts } = makeDeps({
                open: [
                    issueRecord({ firstSeen: at('12:00:00').toISOString() }),
                ],
                attached: { 'issue-ppi': attached },
                window: [...attached, incoming],
                macro: esMoves('13:30:00', 98.5),
            });

            await run(deps);

            expect(upserts[0]?.firstSeen).toEqual(at('12:00:00'));
        });

        it('저장된 peak와 정확히 같은 강도면 반응표를 새 값으로 갱신한다', async () => {
            const attached = ppiArticles();
            const incoming = article({
                publishedAt: at('14:30:00'),
                outlet: 'WSJ',
                eventKey: 'us-ppi-2026-11',
            });
            const macro = esMoves('13:30:00', 98.5);
            const first = makeDeps({ window: attached, macro });
            await run(first.deps);
            const peak = first.upserts[0]?.verification.peak ?? 0;
            const { deps, upserts } = makeDeps({
                open: [
                    issueRecord({
                        reaction: [{ metric: 'index_futures', value: -4 }],
                        verification: {
                            verdict: 'pass',
                            reasons: [],
                            briefVerified: false,
                            peak,
                        },
                    }),
                ],
                attached: { 'issue-ppi': attached },
                window: [...attached, incoming],
                macro,
            });

            await run(deps);

            expect(upserts[0]?.reaction).toEqual([
                { metric: 'index_futures', value: expect.closeTo(-1.5, 6) },
            ]);
            expect(upserts[0]?.verification.peak).toBe(peak);
        });

        it('후보 이슈가 통과하면 저장된 peak가 더 커도 반응표는 새로 잰 값이고 peak만 유지한다', async () => {
            const attached = ppiArticles();
            const { deps, upserts } = makeDeps({
                open: [
                    issueRecord({
                        status: 'candidate',
                        reaction: [{ metric: 'index_futures', value: -4 }],
                        verification: {
                            verdict: 'candidate',
                            reasons: [],
                            briefVerified: false,
                            peak: 8,
                        },
                    }),
                ],
                attached: { 'issue-ppi': attached },
                window: attached,
                macro: esMoves('13:30:00', 98.5),
            });

            await run(deps);

            expect(upserts[0]).toMatchObject({ status: 'published' });
            expect(upserts[0]?.reaction).toEqual([
                { metric: 'index_futures', value: expect.closeTo(-1.5, 6) },
            ]);
            expect(upserts[0]?.verification.peak).toBe(8);
        });

        it('후보 이슈가 닫힌 시장에서 다시 후보로 판정되면 발행하지 않고 새 판정을 저장한다', async () => {
            const attached = ppiArticles();
            const btcOnly = (instrument: string): MacroSnapshotRow[] =>
                instrument === MARKET_ISSUE_REACTION_INSTRUMENTS.btc
                    ? slotRows(instrument, slot =>
                          slot.getTime() >= at('13:30:00').getTime()
                              ? 100.4
                              : 100
                      )
                    : [];
            const { deps, upserts, saves } = makeDeps({
                open: [
                    issueRecord({
                        status: 'candidate',
                        reaction: [],
                        verification: {
                            verdict: 'candidate',
                            reasons: [],
                            briefVerified: false,
                            peak: 0,
                        },
                    }),
                ],
                attached: { 'issue-ppi': attached },
                window: attached,
                macro: btcOnly,
            });

            await run(deps);

            expect(upserts[0]).toMatchObject({ status: 'candidate' });
            expect(upserts[0]?.reaction).toEqual([
                { metric: 'btc', value: expect.closeTo(0.4, 6) },
            ]);
            expect(saves[0]?.stageEvent).toBeNull();
        });

        it('기사가 2시간 넘게 뜸하다 다시 올라와도 기준은 첫 보도라 반응이 줄어든 것으로 읽어 완화하지 않는다', async () => {
            // 11:00~11:40에 세 매체가 보도했고 11:30에 지수 선물이 1.5% 빠졌다. 2시간 20분 뒤(14:30)에 새 기사가 한 건 온다.
            // 기준이 14:30으로 옮겨가면 그 뒤 움직임이 0이라 강도가 저장된 peak의 절반 아래로 떨어져 `ease`가 된다.
            const attached = [
                article({
                    publishedAt: at('11:00:00'),
                    outlet: 'CNBC Television',
                    eventKey: 'us-ppi-2026-11',
                }),
                article({
                    publishedAt: at('11:20:00'),
                    outlet: 'New York Post',
                    eventKey: 'us-ppi-2026-11',
                }),
                article({
                    publishedAt: at('11:40:00'),
                    outlet: 'Schwab Network',
                    eventKey: 'us-ppi-2026-11',
                }),
            ];
            const incoming = article({
                publishedAt: at('14:30:00'),
                outlet: 'WSJ',
                eventKey: 'us-ppi-2026-11',
            });
            const { deps, upserts, saves } = makeDeps({
                open: [
                    issueRecord({
                        firstSeen: at('11:00:00').toISOString(),
                        lastSeen: at('11:40:00').toISOString(),
                        verification: {
                            verdict: 'pass',
                            reasons: [],
                            briefVerified: false,
                            peak: 1.6,
                        },
                    }),
                ],
                attached: { 'issue-ppi': attached },
                window: [...attached, incoming],
                macro: esMoves('11:30:00', 98.5),
            });

            const result = await run(deps);

            expect(upserts[0]).toMatchObject({
                stage: 'start',
                firstSeen: at('11:00:00'),
            });
            expect(upserts[0]?.reaction).toEqual([
                { metric: 'index_futures', value: expect.closeTo(-1.5, 6) },
            ]);
            expect(saves[0]?.stageEvent).toBeNull();
            expect(result).toMatchObject({ evaluated: 1, stageEvents: 0 });
        });

        it('저장된 peak보다 약한 반응이 나오면 저장된 반응표를 덮지 않고 peak도 낮추지 않는다', async () => {
            const attached = ppiArticles();
            const incoming = article({
                publishedAt: at('14:30:00'),
                outlet: 'WSJ',
                eventKey: 'us-ppi-2026-11',
            });
            const storedReaction = [{ metric: 'index_futures', value: -4 }];
            const { deps, upserts } = makeDeps({
                open: [
                    issueRecord({
                        reaction: storedReaction,
                        verification: {
                            verdict: 'pass',
                            reasons: [],
                            briefVerified: false,
                            peak: 8,
                        },
                    }),
                ],
                attached: { 'issue-ppi': attached },
                window: [...attached, incoming],
                macro: esMoves('13:30:00', 98.5),
            });

            await run(deps);

            expect(upserts[0]?.reaction).toEqual(storedReaction);
            expect(upserts[0]?.verification.peak).toBe(8);
        });

        it('보도가 잠잠해져 기각돼도 발행된 이슈의 국면·판정·반응은 그대로 두고 개수만 갱신한다', async () => {
            // 옛 보도(6시간 창 밖)만 이어져 있고 지금은 한 매체뿐이다.
            const attached = ppiArticles().map((a, i) => ({
                ...a,
                publishedAt: new Date(at('03:00:00').getTime() + i * 30 * MIN),
            }));
            const stored = issueRecord({
                firstSeen: at('03:00:00').toISOString(),
            });
            const incoming = article({
                publishedAt: at('14:30:00'),
                outlet: 'WSJ',
                eventKey: 'us-ppi-2026-11',
            });
            const { deps, upserts, saves } = makeDeps({
                open: [stored],
                attached: { 'issue-ppi': attached },
                window: [incoming],
                macro: esMoves('13:30:00', 100),
            });

            await run(deps);

            expect(upserts[0]).toMatchObject({
                stage: stored.stage,
                status: 'published',
                reaction: stored.reaction,
                verification: stored.verification,
                articleCount: 4,
            });
            expect(saves[0]?.stageEvent).toBeNull();
        });

        it('새 기사가 없고 마지막 보도 뒤 2시간이 지났으면 판정하지 않는다', async () => {
            const attached = [
                article({
                    publishedAt: at('11:00:00'),
                    eventKey: 'us-ppi-2026-11',
                }),
            ];
            const { deps, upserts } = makeDeps({
                open: [issueRecord({ lastSeen: at('11:00:00').toISOString() })],
                attached: { 'issue-ppi': attached },
                window: [],
            });

            const result = await run(deps);

            expect(upserts).toEqual([]);
            expect(deps.readMacroRange).not.toHaveBeenCalled();
            expect(result).toMatchObject({
                status: 'ok',
                clusters: 1,
                evaluated: 0,
            });
        });
    });

    describe('브리프 기록 이어받기와 색인 대상 재계산', () => {
        const BRIEF_STATE = {
            rejections: 2,
            lastAttemptAt: '2026-12-10T14:10:00.000Z',
            promptVersions: null,
            problems: ['number: 3.2%'],
        };

        /** 기사 5건(매체 5곳)이 되는 입력: 이어진 4건과 새로 온 1건. */
        function fiveArticles() {
            const attached = [
                ...ppiArticles(),
                article({
                    publishedAt: at('14:10:00'),
                    outlet: 'Reuters',
                    eventKey: 'us-ppi-2026-11',
                }),
            ];
            const incoming = article({
                publishedAt: at('14:30:00'),
                outlet: 'WSJ',
                eventKey: 'us-ppi-2026-11',
            });
            return { attached, window: [...attached, incoming] };
        }

        it('판정이 검증 기록을 다시 써도 브리프 시도 기록(거절 횟수)을 잃지 않는다', async () => {
            const { attached, window } = fiveArticles();
            const { deps, upserts } = makeDeps({
                open: [
                    issueRecord({
                        verification: {
                            verdict: 'pass',
                            reasons: [],
                            briefVerified: false,
                            peak: 1,
                            brief: BRIEF_STATE,
                        },
                    }),
                ],
                attached: { 'issue-ppi': attached },
                window,
                macro: esMoves('13:30:00', 98.5),
            });

            await run(deps);

            expect(upserts[0]?.verification).toMatchObject({
                briefVerified: false,
                brief: BRIEF_STATE,
            });
        });

        it('브리프가 검증된 이슈는 기사가 5건·매체가 3곳이 되는 판정에서 색인 대상이 된다', async () => {
            const { attached, window } = fiveArticles();
            const { deps, upserts } = makeDeps({
                open: [
                    issueRecord({
                        summaryKo: '요약이에요.',
                        articleCount: 4,
                        outletCount: 4,
                        verification: {
                            verdict: 'pass',
                            reasons: [],
                            briefVerified: true,
                            peak: 1,
                        },
                    }),
                ],
                attached: { 'issue-ppi': attached },
                window,
                macro: esMoves('13:30:00', 98.5),
            });

            await run(deps);

            expect(upserts[0]).toMatchObject({
                articleCount: 5,
                indexable: true,
            });
        });

        it('SEO 점검에 걸린 이슈는 기사가 5건·매체가 3곳이 돼도 색인 대상이 되지 않는다', async () => {
            const { attached, window } = fiveArticles();
            const { deps, upserts } = makeDeps({
                open: [
                    issueRecord({
                        summaryKo: '요약이에요.',
                        articleCount: 4,
                        outletCount: 4,
                        verification: {
                            verdict: 'pass',
                            reasons: [],
                            briefVerified: true,
                            peak: 1,
                            seo: { reasons: ['too_similar'], similarity: 0.8 },
                        },
                    }),
                ],
                attached: { 'issue-ppi': attached },
                window,
                macro: esMoves('13:30:00', 98.5),
            });

            await run(deps);

            expect(upserts[0]).toMatchObject({
                articleCount: 5,
                indexable: false,
                verification: {
                    seo: { reasons: ['too_similar'], similarity: 0.8 },
                },
            });
        });

        it('브리프·해설 단계가 채운 값(한국 의미, 해설, 해설 시도)은 판정 tick이 다시 써도 잃지 않는다', async () => {
            const { attached, window } = fiveArticles();
            const explainer = {
                titleKo: '거래 시간 변경 해설',
                summaryKo: '거래소가 거래 시간을 바꿨어요.',
                sections: [
                    {
                        heading: '무엇이 바뀌나요',
                        body: '정규장 시간이 달라져요.',
                        sourceIds: ['s1'],
                    },
                ],
                sources: [
                    {
                        id: 's1',
                        publisher: '미국 증권거래위원회',
                        url: 'https://www.sec.gov/a',
                        title: '공지',
                    },
                ],
                generatedAt: '2026-12-10T12:00:00.000Z',
                model: 'deepseek-v4.1-pro',
                promptVersions: 'w1/v1',
            };
            const explainerAttempt = {
                attempts: 1,
                lastAttemptAt: '2026-12-10T12:00:00.000Z',
                outcome: 'verified' as const,
            };
            const { deps, upserts } = makeDeps({
                open: [
                    issueRecord({
                        summaryKo: '요약이에요.',
                        articleCount: 4,
                        outletCount: 4,
                        verification: {
                            verdict: 'pass',
                            reasons: [],
                            briefVerified: true,
                            peak: 1,
                            koreaImplication: '원화에 부담이 될 수 있어요.',
                            explainer,
                            explainerAttempt,
                        },
                    }),
                ],
                attached: { 'issue-ppi': attached },
                window,
                macro: esMoves('13:30:00', 98.5),
            });

            await run(deps);

            expect(upserts[0]?.verification).toMatchObject({
                koreaImplication: '원화에 부담이 될 수 있어요.',
                explainer,
                explainerAttempt,
            });
        });

        it('같은 이슈라도 기사가 4건이면 색인 대상이 아니다', async () => {
            const attached = ppiArticles();
            const incoming = article({
                publishedAt: at('14:30:00'),
                outlet: 'WSJ',
                eventKey: 'us-ppi-2026-11',
            });
            const { deps, upserts } = makeDeps({
                open: [
                    issueRecord({
                        summaryKo: '요약이에요.',
                        verification: {
                            verdict: 'pass',
                            reasons: [],
                            briefVerified: true,
                            peak: 1,
                        },
                    }),
                ],
                attached: { 'issue-ppi': attached },
                window: [...attached, incoming],
                macro: esMoves('13:30:00', 98.5),
            });

            await run(deps);

            expect(upserts[0]).toMatchObject({
                articleCount: 4,
                indexable: false,
            });
        });

        it('브리프가 없는 이슈는 기사가 충분해도 색인 대상이 아니다', async () => {
            const { attached, window } = fiveArticles();
            const { deps, upserts } = makeDeps({
                open: [issueRecord()],
                attached: { 'issue-ppi': attached },
                window,
                macro: esMoves('13:30:00', 98.5),
            });

            await run(deps);

            expect(upserts[0]).toMatchObject({
                articleCount: 5,
                indexable: false,
            });
        });
    });

    describe('브리프 단계', () => {
        it('판정 저장 뒤에 돌고 결과를 응답에 싣는다', async () => {
            const { deps } = makeDeps({
                window: ppiArticles(),
                macro: esMoves('13:30:00', 98.5),
            });
            vi.mocked(deps.repo.listNeedingBrief).mockResolvedValue([
                unbriefedIssueRecord({ slug: 'a-1', id: 'a-1' }),
            ]);
            vi.mocked(deps.repo.listIssueArticles).mockResolvedValue(
                timelineArticles(3)
            );

            const result = await run(deps);

            expect(result).toMatchObject({
                status: 'ok',
                briefs: { attempted: 1, verified: 1 },
            });
            const saveOrder =
                vi.mocked(deps.repo.saveClusterDecision).mock
                    .invocationCallOrder[0] ?? 0;
            const briefOrder =
                vi.mocked(deps.repo.listNeedingBrief).mock
                    .invocationCallOrder[0] ?? 0;
            expect(saveOrder).toBeGreaterThan(0);
            expect(briefOrder).toBeGreaterThan(saveOrder);
        });

        it('단계가 던져도 퇴장은 돌고 단계는 ok이며 briefs는 null이다', async () => {
            const { deps } = makeDeps({ retired: 2 });
            vi.mocked(deps.repo.listNeedingBrief).mockRejectedValue(
                new Error('db')
            );

            const result = await run(deps);

            expect(result).toMatchObject({
                status: 'ok',
                briefs: null,
                retired: 2,
            });
        });

        it('하드 마감이 지났으면 브리프를 시작하지 않는다', async () => {
            const { deps } = makeDeps();
            vi.mocked(deps.repo.listNeedingBrief).mockResolvedValue([
                unbriefedIssueRecord({ slug: 'a-1', id: 'a-1' }),
            ]);

            await runIssues(
                { issues: deps },
                NOW,
                () => false,
                () => true
            );

            expect(deps.brief.run).not.toHaveBeenCalled();
        });
    });

    describe('퇴장', () => {
        it('48시간 새 기사가 없는 이슈를 내리고 내린 수를 돌려준다', async () => {
            const { deps } = makeDeps({ retired: 2 });

            const result = await run(deps);

            expect(deps.repo.retireQuiet).toHaveBeenCalledWith(NOW);
            expect(result).toMatchObject({ status: 'ok', retired: 2 });
        });

        it('판정할 묶음이 없어도 퇴장은 돈다', async () => {
            const { deps } = makeDeps({ window: [], retired: 1 });

            const result = await run(deps);

            expect(deps.readMacroRange).not.toHaveBeenCalled();
            expect(result).toMatchObject({ retired: 1 });
        });

        it('이슈를 내렸으면 목록 태그를 무효화해 띠에서 내린다', async () => {
            const { deps } = makeDeps({ retired: 2 });

            await run(deps);

            expect(deps.brief.revalidateList).toHaveBeenCalledTimes(1);
        });

        it('내린 이슈가 없으면 무효화하지 않는다', async () => {
            const { deps } = makeDeps({ retired: 0 });

            await run(deps);

            expect(deps.brief.revalidateList).not.toHaveBeenCalled();
        });

        it('퇴장 쿼리가 던져도 단계는 ok이고 내린 수는 0이다', async () => {
            const { deps } = makeDeps();
            vi.mocked(deps.repo.retireQuiet).mockRejectedValue(new Error('db'));

            const result = await run(deps);

            expect(result).toMatchObject({ status: 'ok', retired: 0 });
            expect(console.error).toHaveBeenCalledWith(
                '[market-pulse] issues retire failed:',
                expect.anything()
            );
        });
    });

    describe('격리와 시간 상한', () => {
        it('한 묶음의 저장이 던져도 다른 묶음은 저장한다', async () => {
            const second = [
                article({
                    publishedAt: at('13:25:00'),
                    outlet: 'Reuters',
                    topic: 'trade_sanctions',
                    eventKey: 'us-china-trade-truce-extension-2026-12',
                    titleKo:
                        '트럼프, 미국이 중국과의 무역 휴전 연장할 것이라고 밝혀',
                }),
                article({
                    publishedAt: at('13:35:00'),
                    outlet: 'Bloomberg Markets and Finance',
                    topic: 'trade_sanctions',
                    eventKey: 'us-china-trade-truce-extension-2026-12',
                    titleKo: '미중 무역 휴전 연장 합의, 관세 인상 유예',
                }),
                article({
                    publishedAt: at('13:45:00'),
                    outlet: 'WSJ',
                    topic: 'trade_sanctions',
                    eventKey: 'us-china-trade-truce-extension-2026-12',
                    titleKo: '무역 휴전 연장에 증시 반등',
                }),
            ];
            const { deps, upserts } = makeDeps({
                window: [...ppiArticles(), ...second],
                macro: esMoves('13:30:00', 98.5),
            });
            vi.mocked(deps.repo.saveClusterDecision).mockImplementationOnce(
                async () => {
                    throw new Error('constraint violation');
                }
            );

            const result = await run(deps);

            expect(result).toMatchObject({
                status: 'ok',
                evaluated: 2,
                failedClusters: 1,
                created: 1,
            });
            expect(upserts).toHaveLength(1);
        });

        it('시간 상한에 걸리면 남은 묶음을 판정하지 않고 건너뛴 수를 알리며 퇴장은 돈다', async () => {
            const { deps, upserts } = makeDeps({
                window: ppiArticles(),
                macro: esMoves('13:30:00', 98.5),
                retired: 1,
            });

            const result = await run(deps, () => true);

            expect(upserts).toEqual([]);
            expect(result).toMatchObject({
                status: 'ok',
                evaluated: 0,
                skippedClusters: 1,
                retired: 1,
            });
        });

        it('묶음 사이에서 시간 상한이 지나면 그 뒤 묶음부터 건너뛴다', async () => {
            const other = [
                article({
                    publishedAt: at('13:25:00'),
                    topic: 'fiscal',
                    eventKey: 'us-government-shutdown-2026',
                    titleKo: '정부 셧다운 임박, 의회 예산안 협상 난항',
                }),
            ];
            const { deps } = makeDeps({
                window: [...ppiArticles(), ...other],
                macro: esMoves('13:30:00', 98.5),
            });
            const stops = [false, true];

            const result = await run(deps, () => stops.shift() ?? true);

            expect(result).toMatchObject({ evaluated: 1, skippedClusters: 1 });
        });
    });
});
