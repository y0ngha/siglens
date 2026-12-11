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
import {
    MARKET_ISSUE_KR_MIN_STEP_MS,
    MARKET_ISSUE_REACTION_INSTRUMENTS,
} from '@/shared/config/marketIssues';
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
    priceAt: (slot: Date) => number,
    startIso = '2026-12-10T03:00:00Z'
): MacroSnapshotRow[] =>
    Array.from({ length: 49 }, (_, i) => {
        const slotAt = new Date(Date.parse(startIso) + i * 15 * MIN);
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
    krEnabled?: boolean;
    open?: MarketIssueRecord[];
    krOpen?: MarketIssueRecord[];
    krWindow?: IssueClusterArticle[];
    krFindOpenThrows?: boolean;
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
        isKrEnabled: vi.fn(() => options.krEnabled ?? false),
        repo: {
            findOpen: vi.fn(async (market: string) => {
                if (market === 'kr') {
                    if (options.krFindOpenThrows) throw new Error('kr db down');
                    return options.krOpen ?? [];
                }
                return options.open ?? [];
            }),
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
                    const base = [
                        ...(options.open ?? []),
                        ...(options.krOpen ?? []),
                    ].find(o => o.slug === input.issue.slug);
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
        listWindowArticles: vi.fn(async (market: string) =>
            market === 'kr' ? (options.krWindow ?? []) : (options.window ?? [])
        ),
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
                'us',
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

    describe('색인 여부가 바뀐 이슈의 IndexNow', () => {
        const attached = ppiArticles().slice(0, 2);
        const incoming = article({
            publishedAt: at('14:30:00'),
            outlet: 'WSJ',
            eventKey: 'us-ppi-2026-11',
        });
        const URL = 'https://siglens.io/market/issues/us-ppi-2026-11-20261210';

        /** 브리프가 검증돼 공개된 이슈. 저장 결과의 `indexable`이 이번 판정이 정한 값이다. */
        const publicIssue = (indexable: boolean): MarketIssueRecord =>
            issueRecord({
                summaryKo: '10월 도매물가가 크게 올랐어요.',
                indexable,
                verification: {
                    verdict: 'pass',
                    reasons: ['reaction_over_threshold'],
                    briefVerified: true,
                    peak: 1,
                },
            });

        function setup(before: MarketIssueRecord, after: MarketIssueRecord) {
            const made = makeDeps({
                open: [before],
                attached: { 'issue-ppi': attached },
                window: [...attached, incoming],
                macro: esMoves('13:30:00', 98.5),
            });
            vi.mocked(made.deps.repo.saveClusterDecision).mockImplementation(
                async () => ({ record: after, stageEventWritten: false })
            );
            return made;
        }

        it('noindex이던 공개 이슈가 기준을 채워 색인 대상이 되면 주소를 표준 지연으로 대기열에 넣는다', async () => {
            const { deps } = setup(publicIssue(false), publicIssue(true));

            await run(deps);

            expect(deps.brief.enqueueIndexNow).toHaveBeenCalledTimes(1);
            expect(deps.brief.enqueueIndexNow).toHaveBeenCalledWith(
                [
                    {
                        url: URL,
                        notBeforeMs: NOW.getTime() + 15 * MIN,
                    },
                ],
                NOW
            );
        });

        it('색인 대상에서 빠지는 변화도 알린다(검색엔진이 다시 보고 noindex를 반영하게)', async () => {
            const { deps } = setup(publicIssue(true), publicIssue(false));

            await run(deps);

            expect(deps.brief.enqueueIndexNow).toHaveBeenCalledTimes(1);
        });

        it('색인 여부가 그대로면 알리지 않는다', async () => {
            const { deps } = setup(publicIssue(true), publicIssue(true));

            await run(deps);

            expect(deps.brief.enqueueIndexNow).not.toHaveBeenCalled();
        });

        it('브리프가 검증되지 않은 이슈는 페이지가 404라 알리지 않는다', async () => {
            const { deps } = setup(
                issueRecord({ indexable: false }),
                issueRecord({ indexable: true })
            );

            await run(deps);

            expect(deps.brief.enqueueIndexNow).not.toHaveBeenCalled();
        });

        it('대기열 적재가 던져도 판정 단계는 성공한다', async () => {
            const { deps } = setup(publicIssue(false), publicIssue(true));
            vi.mocked(deps.brief.enqueueIndexNow).mockRejectedValue(
                new Error('redis down')
            );

            const result = await run(deps);

            expect(result).toMatchObject({ status: 'ok', failedClusters: 0 });
        });
    });

    describe('퇴장', () => {
        it('48시간 새 기사가 없는 이슈를 내리고 내린 수를 돌려준다', async () => {
            const { deps } = makeDeps({ retired: 2 });

            const result = await run(deps);

            expect(deps.repo.retireQuiet).toHaveBeenCalledWith('us', NOW);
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
                '[market-pulse] issues retire failed (us):',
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
    describe('한국 시장', () => {
        /** 12월 10일 KST 오전 장중에 같은 사건을 다룬 한국 기사 3건(UTC 02:00~02:20). */
        const krArticles = (): IssueClusterArticle[] => [
            article({
                publishedAt: at('02:00:00'),
                outlet: '한국경제',
                topic: 'financial_system',
                eventKey: 'kr-short-selling-ban-2026-12',
                titleKo: '금융당국 공매도 전면 재개 연기 검토',
            }),
            article({
                publishedAt: at('02:10:00'),
                outlet: '매일경제',
                topic: 'financial_system',
                eventKey: 'kr-short-selling-ban-2026-12',
                titleKo: '공매도 재개 늦추나 당국 막판 고심',
            }),
            article({
                publishedAt: at('02:20:00'),
                outlet: '연합뉴스',
                topic: 'financial_system',
                eventKey: 'kr-short-selling-ban-2026-12',
                titleKo: '당국 공매도 재개 시점 재검토 착수',
            }),
        ];

        const krNow = new Date('2026-12-10T03:30:00Z');

        /** 코스피가 `dropFrom`부터 `price`로 움직이는 시계열(코스피·코스닥만 있다). */
        function kospiMoves(dropFrom: string, price: number) {
            const from = at(dropFrom).getTime();
            return (instrument: string): MacroSnapshotRow[] =>
                instrument === MARKET_ISSUE_REACTION_INSTRUMENTS.kospi
                    ? slotRows(
                          instrument,
                          slot => (slot.getTime() >= from ? price : 100),
                          '2026-12-09T23:00:00Z'
                      )
                    : [];
        }

        const runKr = (deps: IssuesDeps) =>
            runIssues({ issues: deps }, krNow, () => false);

        it('한국 스위치가 꺼져 있으면 한국 묶기·판정을 하지 않고 kr은 null이다', async () => {
            const { deps } = makeDeps({ krWindow: krArticles() });

            const result = await runKr(deps);

            expect(result).toMatchObject({ status: 'ok', kr: null });
            expect(deps.listWindowArticles).not.toHaveBeenCalledWith(
                'kr',
                expect.anything(),
                expect.anything()
            );
            expect(deps.repo.findOpen).not.toHaveBeenCalledWith(
                'kr',
                expect.anything()
            );
        });

        it('켜지면 한국 일반 피드 기사를 한국 시장으로 판정해 market kr 이슈를 만든다', async () => {
            const { deps, upserts } = makeDeps({
                krEnabled: true,
                krWindow: krArticles(),
                macro: kospiMoves('02:30:00', 98.5),
            });

            const result = await runKr(deps);

            expect(result).toMatchObject({
                status: 'ok',
                // 미국 쪽 수치는 한국 결과가 섞이지 않는다.
                clusters: 0,
                created: 0,
                kr: { clusters: 1, evaluated: 1, created: 1, stageEvents: 1 },
            });
            expect(upserts).toHaveLength(1);
            expect(upserts[0]).toMatchObject({
                market: 'kr',
                topic: 'financial_system',
                status: 'published',
                outletCount: 3,
            });
            expect(upserts[0]?.reaction).toEqual([
                { metric: 'kospi', value: expect.closeTo(-1.5, 6) },
            ]);
            expect(deps.repo.findOpen).toHaveBeenCalledWith('kr', krNow);
            expect(deps.listWindowArticles).toHaveBeenCalledWith(
                'kr',
                expect.any(Date),
                krNow
            );
        });

        it('보도 60분 전 이전 슬롯이 없으면(장 시작 갭) 첫 슬롯의 전일 대비 등락률로 역산한 전일 종가부터 반응을 잰다', async () => {
            const { deps, upserts } = makeDeps({
                krEnabled: true,
                krWindow: krArticles(),
                // 첫 슬롯 01:15Z는 보도(02:00Z) 60분 전(01:00Z) 이후라 기준 슬롯이 없다. 95(-5%) → 전일 종가 100, 60분 뒤 90.
                macro: instrument =>
                    instrument === MARKET_ISSUE_REACTION_INSTRUMENTS.kospi
                        ? slotRows(
                              instrument,
                              slot =>
                                  slot.getTime() >= at('02:30:00').getTime()
                                      ? 90
                                      : 95,
                              '2026-12-10T01:15:00Z'
                          ).map((row, index) => ({
                              ...row,
                              changePct: index === 0 ? -5 : null,
                          }))
                        : [],
            });

            await runKr(deps);

            expect(upserts[0]?.reaction).toEqual([
                { metric: 'kospi', value: expect.closeTo(-10, 6) },
            ]);
        });

        it('한국 시계열은 한국 지표(코스피·코스닥·원화·글로벌)만 읽고 S&P 선물은 읽지 않는다', async () => {
            const { deps } = makeDeps({
                krEnabled: true,
                krWindow: krArticles(),
            });

            await runKr(deps);

            const read = vi
                .mocked(deps.readMacroRange)
                .mock.calls.map(call => call[0]);
            expect(read).toContain(MARKET_ISSUE_REACTION_INSTRUMENTS.kospi);
            expect(read).toContain(MARKET_ISSUE_REACTION_INSTRUMENTS.kosdaq);
            expect(read).toContain(MARKET_ISSUE_REACTION_INSTRUMENTS.usdkrw);
            expect(read).not.toContain(
                MARKET_ISSUE_REACTION_INSTRUMENTS.index_futures
            );
        });

        describe('core 묶기 규칙(48시간 합류 상한·합치기)', () => {
            const staleKrIssue = (): MarketIssueRecord =>
                issueRecord({
                    id: 'kr-old',
                    slug: 'kr-short-selling-ban-2026-12-20261206',
                    market: 'kr',
                    topic: 'financial_system',
                    eventKey: 'kr-short-selling-ban-2026-12',
                    firstSeen: '2026-12-06T02:00:00.000Z',
                    lastSeen: '2026-12-10T01:50:00.000Z',
                });

            it('한국은 market kr을 넘겨 48시간 넘게 앞서 시작한 이슈에 새 기사를 잇지 않는다', async () => {
                const { deps } = makeDeps({
                    krEnabled: true,
                    krOpen: [staleKrIssue()],
                    attached: {
                        'kr-old': [
                            article({
                                publishedAt: new Date(
                                    '2026-12-06T02:00:00.000Z'
                                ),
                                topic: 'financial_system',
                                eventKey: 'kr-short-selling-ban-2026-12',
                            }),
                        ],
                    },
                    krWindow: krArticles(),
                });

                const result = await runKr(deps);

                // 열린 이슈 묶음 하나 + 새 묶음 하나.
                expect(result).toMatchObject({ kr: { clusters: 2 } });
            });

            it('미국은 market을 넘기지 않아 같은 입력이 예전처럼 열린 이슈에 이어진다', async () => {
                const { deps } = makeDeps({
                    window: ppiArticles().slice(1),
                    open: [
                        issueRecord({
                            firstSeen: '2026-12-06T13:00:00.000Z',
                        }),
                    ],
                    attached: {
                        'issue-ppi': [
                            article({
                                publishedAt: new Date(
                                    '2026-12-06T13:00:00.000Z'
                                ),
                                eventKey: 'us-ppi-2026-11',
                            }),
                        ],
                    },
                });

                const result = await run(deps);

                expect(result).toMatchObject({ clusters: 1 });
            });

            it('새 한국 기사가 합치기 단계로 저장된 이슈에 접히면 묶음 하나로 그 이슈에 이어진다', async () => {
                const sidecarArticle = (
                    publishedAt: string,
                    titleKo: string,
                    eventKey: string | null
                ): IssueClusterArticle =>
                    article({
                        publishedAt: at(publishedAt),
                        topic: 'market_structure',
                        titleKo,
                        eventKey,
                    });
                const stored = [
                    sidecarArticle(
                        '01:00:00',
                        '삼성전자 노조 파업 결의 임박',
                        'kr-x'
                    ),
                    sidecarArticle(
                        '01:10:00',
                        '코스닥 매도 사이드카 발동…장중 5% 가까이 급락',
                        'kr-x'
                    ),
                    sidecarArticle(
                        '01:15:00',
                        '코스피 매도 사이드카 발동, 외국인 선물 투매',
                        'kr-x'
                    ),
                ];
                const fresh = [
                    sidecarArticle(
                        '01:20:00',
                        '코스닥 급락에 매도 사이드카 발동 외국인 선물 투매',
                        null
                    ),
                    sidecarArticle(
                        '01:30:00',
                        '코스닥 장중 급락, 매도 사이드카 발동 5% 가까이',
                        null
                    ),
                ];
                const { deps, saves } = makeDeps({
                    krEnabled: true,
                    krOpen: [
                        issueRecord({
                            id: 'kr-sidecar',
                            slug: 'kr-x-20261210',
                            market: 'kr',
                            topic: 'market_structure',
                            eventKey: 'kr-x',
                            firstSeen: at('01:00:00').toISOString(),
                            lastSeen: at('01:15:00').toISOString(),
                        }),
                    ],
                    attached: { 'kr-sidecar': stored },
                    krWindow: [...stored, ...fresh],
                });

                const result = await runKr(deps);

                // 합치기가 없으면 새 기사 둘이 따로 새 묶음이 되어 clusters가 2다. 48시간 상한 경로(clusters 2)와 갈린다.
                expect(result).toMatchObject({
                    kr: { clusters: 1, failedClusters: 0 },
                });
                expect(saves).toHaveLength(1);
                expect(saves[0]?.issue.slug).toBe('kr-x-20261210');
                expect(saves[0]?.newsIds).toEqual(fresh.map(a => a.id));
            });

            it('저장된 한국 이슈 둘이 같은 사건이면 합치지 않고 로그만 남긴다', async () => {
                const info = vi
                    .spyOn(console, 'info')
                    .mockImplementation(() => {});
                const sidecarArticle = (
                    publishedAt: string,
                    titleKo: string
                ): IssueClusterArticle =>
                    article({
                        publishedAt: at(publishedAt),
                        topic: 'market_structure',
                        titleKo,
                    });
                const record = (id: string): MarketIssueRecord =>
                    issueRecord({
                        id,
                        slug: `kr-sidecar-${id}`,
                        market: 'kr',
                        topic: 'market_structure',
                        eventKey: null,
                        firstSeen: at('01:00:00').toISOString(),
                        lastSeen: at('02:00:00').toISOString(),
                    });
                const { deps } = makeDeps({
                    krEnabled: true,
                    krOpen: [record('kr-a'), record('kr-b')],
                    attached: {
                        'kr-a': [
                            sidecarArticle(
                                '01:00:00',
                                '코스닥 매도 사이드카 발동…장중 5% 가까이 급락'
                            ),
                            sidecarArticle(
                                '01:10:00',
                                '코스피 매도 사이드카 발동, 외국인 선물 투매'
                            ),
                        ],
                        'kr-b': [
                            sidecarArticle(
                                '01:20:00',
                                '코스닥 급락에 매도 사이드카 발동 외국인 선물 투매'
                            ),
                            sidecarArticle(
                                '01:30:00',
                                '코스닥 장중 급락, 매도 사이드카 발동 5% 가까이'
                            ),
                        ],
                    },
                });

                const result = await runKr(deps);

                expect(result).toMatchObject({ kr: { clusters: 2 } });
                expect(info).toHaveBeenCalledExactlyOnceWith(
                    expect.stringContaining('1 group(s): kr-a+kr-b')
                );
            });
        });

        it('미국 기사와 한국 기사는 각자 자기 시장 피드에서만 읽는다(서로 섞이지 않는다)', async () => {
            const { deps, upserts } = makeDeps({
                krEnabled: true,
                window: ppiArticles(),
                krWindow: krArticles(),
                macro: instrument =>
                    instrument ===
                    MARKET_ISSUE_REACTION_INSTRUMENTS.index_futures
                        ? esMoves('13:30:00', 98.5)(instrument)
                        : [],
            });

            await run(deps);

            const markets = vi
                .mocked(deps.listWindowArticles)
                .mock.calls.map(call => call[0]);
            expect(markets).toEqual(['us', 'kr']);
            expect(upserts.map(upsert => upsert.market)).toEqual(['us']);
        });

        it('한국 단계가 던져도 미국 결과·브리프·퇴장은 그대로이고 kr은 null이다', async () => {
            const { deps, upserts } = makeDeps({
                krEnabled: true,
                krFindOpenThrows: true,
                window: ppiArticles(),
                macro: esMoves('13:30:00', 98.5),
                retired: 1,
            });

            const result = await run(deps);

            expect(result).toMatchObject({
                status: 'ok',
                created: 1,
                kr: null,
                retired: 1,
            });
            expect(upserts).toHaveLength(1);
            expect(console.error).toHaveBeenCalledWith(
                '[market-pulse] issues kr pass failed:',
                expect.anything()
            );
        });

        it('미국 단계가 던져도 error를 남기고 한국 단계·브리프·퇴장은 돈다', async () => {
            const { deps } = makeDeps({
                krEnabled: true,
                krWindow: krArticles(),
                macro: kospiMoves('02:30:00', 95),
                retired: 1,
            });
            vi.mocked(deps.repo.findOpen).mockImplementation(
                async (market: string) => {
                    if (market === 'us') throw new Error('us db down');
                    return [];
                }
            );

            const result = await runKr(deps);

            expect(result).toMatchObject({
                status: 'ok',
                clusters: 0,
                created: 0,
                kr: { clusters: 1 },
                retired: 1,
            });
            expect(result.status === 'ok' && result.error).toEqual(
                expect.any(String)
            );
            expect(deps.repo.listNeedingBrief).toHaveBeenCalledWith(
                'kr',
                expect.any(Number),
                krNow
            );
            expect(console.error).toHaveBeenCalledWith(
                '[market-pulse] issues us pass failed:',
                expect.anything()
            );
        });

        it('미국이 공용 시간 상한을 다 써도 한국은 최소 몫만큼 판정한다', async () => {
            const { deps, upserts } = makeDeps({
                krEnabled: true,
                krWindow: krArticles(),
                macro: kospiMoves('02:30:00', 95),
            });

            const result = await runIssues({ issues: deps }, krNow, () => true);

            expect(result).toMatchObject({
                kr: { evaluated: 1, skippedClusters: 0 },
            });
            expect(upserts.filter(u => u.market === 'kr')).toHaveLength(1);
        });

        it('하드 마감이 지났으면 한국 최소 몫도 쓰지 않고 건너뛴다', async () => {
            const { deps, upserts } = makeDeps({
                krEnabled: true,
                krWindow: krArticles(),
                macro: kospiMoves('02:30:00', 95),
            });

            const result = await runIssues(
                { issues: deps },
                krNow,
                () => true,
                () => true
            );

            expect(result).toMatchObject({
                kr: { evaluated: 0, skippedClusters: 1 },
            });
            expect(upserts).toHaveLength(0);
        });

        describe('한국 최소 몫이 끝나는 시각', () => {
            beforeEach(() => {
                vi.useFakeTimers({ toFake: ['Date'], now: NOW });
            });
            afterEach(() => {
                vi.useRealTimers();
            });

            /** 한국 묶음 둘. 첫 저장이 `elapsedMs`를 쓰고 난 뒤 둘째 묶음을 시작할지가 갈린다. */
            async function runWithFirstSaveTaking(
                elapsedMs: number,
                shouldStop: () => boolean = () => true
            ) {
                const { deps } = makeDeps({
                    krEnabled: true,
                    krWindow: [
                        ...krArticles(),
                        article({
                            publishedAt: at('02:05:00'),
                            outlet: '한국경제',
                            topic: 'fiscal',
                            eventKey: 'kr-supplementary-budget-2026-12',
                            titleKo: '정부 추경 편성 가닥, 국회 협상 착수',
                        }),
                    ],
                    macro: kospiMoves('02:30:00', 95),
                });
                const saveClusterDecision = deps.repo.saveClusterDecision;
                let first = true;
                deps.repo.saveClusterDecision = vi.fn(async input => {
                    if (first) {
                        first = false;
                        vi.setSystemTime(Date.now() + elapsedMs);
                    }
                    return saveClusterDecision(input);
                });
                return runIssues({ issues: deps }, krNow, shouldStop);
            }

            it('최소 몫이 정확히 다 지난 시각이면 다음 묶음을 건너뛴다', async () => {
                const result = await runWithFirstSaveTaking(
                    MARKET_ISSUE_KR_MIN_STEP_MS
                );

                expect(result).toMatchObject({
                    kr: { evaluated: 1, skippedClusters: 1 },
                });
            });

            it('공용 시간 상한 전이면 한국 최소 몫이 지나도 다음 묶음을 판정한다', async () => {
                const result = await runWithFirstSaveTaking(
                    MARKET_ISSUE_KR_MIN_STEP_MS,
                    () => false
                );

                expect(result).toMatchObject({
                    kr: { evaluated: 2, skippedClusters: 0 },
                });
            });

            it('최소 몫이 1ms 남았으면 다음 묶음도 판정한다', async () => {
                const result = await runWithFirstSaveTaking(
                    MARKET_ISSUE_KR_MIN_STEP_MS - 1
                );

                expect(result).toMatchObject({
                    kr: { evaluated: 2, skippedClusters: 0 },
                });
            });
        });

        it('한국에서만 내린 이슈가 있어도 목록 태그를 무효화한다', async () => {
            const { deps } = makeDeps({ krEnabled: true });
            vi.mocked(deps.repo.retireQuiet).mockImplementation(
                async (market: string) => (market === 'kr' ? 2 : 0)
            );

            const result = await run(deps);

            expect(result).toMatchObject({ retired: 0, kr: { retired: 2 } });
            expect(deps.brief.revalidateList).toHaveBeenCalledTimes(1);
        });

        it('한국 스위치가 꺼져도 한국 이슈의 퇴장은 돈다(켰다 끈 이슈가 띠에 남지 않는다)', async () => {
            const { deps } = makeDeps({ krEnabled: false, retired: 1 });

            await run(deps);

            expect(deps.repo.retireQuiet).toHaveBeenCalledWith('us', NOW);
            expect(deps.repo.retireQuiet).toHaveBeenCalledWith('kr', NOW);
        });

        it('두 시장에서 내린 이슈가 있어도 목록 태그는 한 번만 무효화한다', async () => {
            const { deps } = makeDeps({ krEnabled: true, retired: 1 });

            await run(deps);

            expect(deps.brief.revalidateList).toHaveBeenCalledTimes(1);
        });

        it('브리프 후보를 시장마다 명시해 읽는다(한국 켜짐: us와 kr)', async () => {
            const { deps } = makeDeps({ krEnabled: true });

            await run(deps);

            const markets = vi
                .mocked(deps.repo.listNeedingBrief)
                .mock.calls.map(call => call[0]);
            expect(markets).toEqual(['us', 'kr']);
        });

        it('한국 켜짐이 아니면 브리프 후보는 미국만 읽는다', async () => {
            const { deps } = makeDeps({ krEnabled: false });

            await run(deps);

            const markets = vi
                .mocked(deps.repo.listNeedingBrief)
                .mock.calls.map(call => call[0]);
            expect(markets).toEqual(['us']);
        });
    });
});
