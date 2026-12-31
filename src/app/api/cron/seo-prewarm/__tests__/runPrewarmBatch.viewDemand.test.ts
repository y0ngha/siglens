/**
 * 조회 기반 캐던스(`QUIET_CADENCE_TABS`)의 배치 배선 가드.
 *
 * 경계 계산은 `freshness.test.ts`, 활성 집합 선별은 `viewDemand.test.ts`가 고정한다. 이 파일은 그
 * 결과가 stale 판정·처리 직전 검사·기아 감시에 실제로 쓰이는가만 본다. 달력은
 * `vi.setSystemTime`, 경과 시간은 주입한 `PrewarmClock`으로 고정한다.
 */
const {
    mockGetInFlightMarker,
    mockIsSkipped,
    mockMarkSkipped,
    mockClearInFlight,
    mockMarkInFlight,
    mockAddFmpBudget,
    mockGetFmpBudgetUsed,
    mockAdvanceRotationCursor,
    mockUpsert,
    mockFindGeneratedAtMap,
    mockGetAssetInfoResilient,
    mockGetFmpErrorStatus,
    mockPrewarmTechnical,
    mockPrewarmFundamental,
    mockBuildPrewarmUniverse,
    mockLoadViewDemand,
    mockIsTransientlySkipped,
    mockPrewarmNews,
    mockPrewarmOverall,
    mockRevalidateTag,
} = vi.hoisted(() => ({
    mockGetInFlightMarker: vi.fn(),
    mockIsSkipped: vi.fn(),
    mockMarkSkipped: vi.fn(),
    mockClearInFlight: vi.fn(),
    mockMarkInFlight: vi.fn(),
    mockAddFmpBudget: vi.fn(),
    mockGetFmpBudgetUsed: vi.fn(),
    mockAdvanceRotationCursor: vi.fn(),
    mockUpsert: vi.fn(),
    mockFindGeneratedAtMap: vi.fn(),
    mockGetAssetInfoResilient: vi.fn(),
    mockGetFmpErrorStatus: vi.fn(),
    mockPrewarmTechnical: vi.fn(),
    mockPrewarmFundamental: vi.fn(),
    mockBuildPrewarmUniverse: vi.fn(),
    mockLoadViewDemand: vi.fn(),
    mockIsTransientlySkipped: vi.fn(),
    mockPrewarmNews: vi.fn(),
    mockPrewarmOverall: vi.fn(),
    mockRevalidateTag: vi.fn(),
}));

vi.mock('../fundamentalStamps', () => ({
    // 실제 단계는 FMP·DB·Redis를 친다 — 이 스위트는 그 단계를 보지 않는다(TESTING.md#TE-2).
    refreshFundamentalStamps: vi.fn(async () => ({ checked: 0, recorded: 0 })),
}));
vi.mock('../financialsStamps', () => ({
    refreshFinancialsStamps: vi.fn(async () => ({ checked: 0, recorded: 0 })),
}));
vi.mock('../viewDemand', () => ({
    // 집계 읽기는 DB를 친다 — 활성 집합은 테스트가 직접 주입한다(`selectViewDemand` 자체는 viewDemand.test.ts).
    loadViewDemand: mockLoadViewDemand,
}));
vi.mock('../hubs', () => ({
    // 이 함수는 LLM·Redis를 실제로 친다. 목하지 않으면 이 파일의 모든
    // `runPrewarmBatch()` 호출이 그 경로를 타고, 전역 fetch 스텁이 **우연히**
    // 막아 주는 상태에 의존하게 된다(TESTING.md#TE-2).
    runHubPrewarm: vi.fn().mockResolvedValue({
        attempted: 0,
        generated: 0,
        alreadyFresh: 0,
        noData: 0,
        keyMismatch: 0,
        failed: 0,
        skippedByDeadline: 0,
        skippedByCooldown: 0,
        generatedUrls: [],
    }),
}));

vi.mock('../lock', () => ({
    markInFlight: mockMarkInFlight,
    getInFlightMarker: mockGetInFlightMarker,
    isSkipped: mockIsSkipped,
    markSkipped: mockMarkSkipped,
    clearInFlight: mockClearInFlight,
    addFmpBudget: mockAddFmpBudget,
    getFmpBudgetUsed: mockGetFmpBudgetUsed,
    advanceRotationCursor: mockAdvanceRotationCursor,
    isTransientlySkipped: mockIsTransientlySkipped,
    prewarmUnitKey: (symbol: string, tab: string) =>
        `${symbol.toUpperCase()}:${tab}`,
    loadStructurallyUnavailable: vi.fn().mockResolvedValue(new Set<string>()),
    markStructurallyUnavailable: vi.fn(),
    clearStructurallyUnavailable: vi.fn(),
    TRANSIENT_SKIP_TTL_SECONDS: 1800,
    LOCK_TTL_SECONDS: 900,
}));

vi.mock('next/cache', () => ({ revalidateTag: mockRevalidateTag }));

vi.mock('@/entities/seo-snapshot/api', () => ({
    DrizzleSeoSnapshotRepository: vi.fn().mockImplementation(function () {
        return {
            upsert: mockUpsert,
            findGeneratedAtMap: mockFindGeneratedAtMap,
        };
    }),
}));

vi.mock('@/entities/seo-snapshot/lib/applicability', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/entities/seo-snapshot/lib/applicability')
    >()),
    buildPrewarmUniverse: mockBuildPrewarmUniverse,
}));

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {}, sql: {} }),
}));

vi.mock('@/entities/ticker/server/getAssetInfoResilient', () => ({
    getAssetInfoResilient: mockGetAssetInfoResilient,
}));

vi.mock('@/shared/api/fmp/fmpUserMessage', () => ({
    getFmpErrorStatus: mockGetFmpErrorStatus,
    translateFmpError: vi.fn().mockReturnValue(null),
}));

vi.mock('@/entities/analysis/api', () => ({
    prewarmTechnical: mockPrewarmTechnical,
    prewarmOverall: mockPrewarmOverall,
    prewarmFundamental: mockPrewarmFundamental,
    prewarmFinancials: vi.fn(),
    prewarmCongress: vi.fn(),
    prewarmPollOverall: vi.fn(),
    prewarmPollFundamental: vi.fn(),
    prewarmPollFinancials: vi.fn(),
    prewarmPollCongress: vi.fn(),
}));

vi.mock('@/entities/news-article/api', () => ({
    DrizzleNewsRepository: class {},
}));
vi.mock('@/entities/news-article/server/prewarmNews', () => ({
    prewarmNews: mockPrewarmNews,
}));

vi.mock('@/entities/options-chain/api', () => ({
    prewarmOptions: vi.fn(),
    prewarmPollOptions: vi.fn(),
}));

import { MS_PER_DAY } from '@/shared/config/time';
import { runPrewarmBatch, type PrewarmClock } from '../runPrewarmBatch';

function key(symbol: string, tab: string): string {
    return `${symbol}:${tab}`;
}

// 2026-11-20(금) 22:00 UTC — EST 정규 마감(21:00 UTC)+정착 버퍼 30분이 지나 그 날 마감이 경계다.
const NOW_FRI = new Date('2026-11-20T22:00:00.000Z');
// 2026-11-21(토) 00:30 UTC. 예전 주 2회 주기의 토요일 앵커(00:00 UTC)를 막 지난 시각. 시장은 닫혀 있다.
const NOW_SAT = new Date('2026-11-21T00:30:00.000Z');
// 수요일에 만든 행. 5일이 되는 11-23(월) 05:00 UTC까지 주 1회 기준으로 fresh, 일별 마감 기준으로는 stale이다.
const GEN_WED = new Date('2026-11-18T05:00:00.000Z');
// 금요일 마감 경계 이후에 만든 행 — 어느 주기로도 fresh.
const GEN_FRI_AFTER_CLOSE = new Date('2026-11-20T21:30:00.000Z');

const ANY_TAB_PROSE = {
    summary: '기술적 분석 요약 문단입니다.',
    currentDriverKo: '뉴스 동인 문단입니다.',
    headlineKo: '종합 분석 헤드라인입니다.',
} as const;

interface ClockState {
    nowMs: number;
    sleeps: number;
    /** 이 번째 `sleep` 호출부터 즉시 만료한다(유닛 타임아웃 재현). 0이면 만료하지 않는다. */
    timeoutFromSleep: number;
}

function makeClock(state: ClockState): PrewarmClock {
    return {
        now: () => state.nowMs,
        sleep: () => {
            state.sleeps += 1;
            const expired =
                state.timeoutFromSleep > 0 &&
                state.sleeps >= state.timeoutFromSleep;
            return expired ? Promise.resolve() : new Promise<void>(() => {});
        },
    };
}

function newClockState(): ClockState {
    return { nowMs: 1_000_000, sleeps: 0, timeoutFromSleep: 0 };
}

function setUniverse(symbols: readonly string[]): void {
    mockBuildPrewarmUniverse.mockReturnValue(
        symbols.map(symbol => ({ symbol, tabs: ['technical', 'news'] }))
    );
}

function setDemand(active: readonly string[] | null): void {
    mockLoadViewDemand.mockResolvedValue({
        active: active === null ? null : new Set(active),
    });
}

function setGenerated(symbols: readonly string[], generatedAt: Date): void {
    mockFindGeneratedAtMap.mockResolvedValue(
        new Map(
            symbols.flatMap(symbol => [
                [key(symbol, 'technical'), generatedAt] as const,
                [key(symbol, 'news'), generatedAt] as const,
            ])
        )
    );
}

function calledSymbols(mock: { mock: { calls: unknown[][] } }): unknown[] {
    return mock.mock.calls.map(([symbol]) => symbol);
}

function loggedMessages(spy: { mock: { calls: unknown[][] } }): string[] {
    return spy.mock.calls.map(([message]) => String(message));
}

describe('조회 기반 캐던스 배선', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers();
        vi.setSystemTime(NOW_FRI);

        mockGetInFlightMarker.mockResolvedValue({
            present: false,
            jobId: null,
        });
        mockIsSkipped.mockResolvedValue(false);
        mockAddFmpBudget.mockResolvedValue(0);
        mockGetFmpBudgetUsed.mockResolvedValue(0);
        mockAdvanceRotationCursor.mockResolvedValue(0);
        mockGetFmpErrorStatus.mockReturnValue(null);
        mockGetAssetInfoResilient.mockImplementation(
            async (symbol: string) => ({
                assetInfo: {
                    symbol,
                    name: `${symbol} Inc.`,
                    fmpSymbol: undefined,
                },
                degraded: false,
            })
        );
        mockPrewarmTechnical.mockResolvedValue({
            status: 'cached',
            result: ANY_TAB_PROSE,
        });
        mockPrewarmNews.mockResolvedValue({
            status: 'cached',
            result: ANY_TAB_PROSE,
        });
        mockPrewarmOverall.mockResolvedValue({
            status: 'done',
            result: ANY_TAB_PROSE,
        });
        mockIsTransientlySkipped.mockResolvedValue(false);
        setUniverse(['QUIET', 'ACTIVE']);
        setDemand(['ACTIVE']);
        setGenerated(['QUIET', 'ACTIVE'], GEN_WED);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    describe('주기', () => {
        it('조용한 심볼은 5일이 안 된 행이면 pending이 아니고, 활성 심볼은 마감 뒤 pending이다', async () => {
            await runPrewarmBatch(makeClock(newClockState()));

            expect(calledSymbols(mockPrewarmTechnical)).toEqual(['ACTIVE']);
            expect(calledSymbols(mockPrewarmNews)).toEqual(['ACTIVE']);
        });

        it('조용한 심볼은 주 중에 두 번째로 다시 만들지 않는다(예전 토요일 앵커)', async () => {
            vi.setSystemTime(NOW_SAT);

            await runPrewarmBatch(makeClock(newClockState()));

            expect(calledSymbols(mockPrewarmNews)).toEqual(['ACTIVE']);
        });

        it('조용한 심볼도 행이 5일을 넘으면 pending이 된다', async () => {
            vi.setSystemTime(new Date('2026-11-23T05:00:00.001Z'));

            await runPrewarmBatch(makeClock(newClockState()));

            expect(calledSymbols(mockPrewarmTechnical)).toContain('QUIET');
            expect(calledSymbols(mockPrewarmNews)).toContain('QUIET');
        });

        it('다른 탭 때문에 선택된 조용한 심볼도 처리 직전 검사에서 같은 경계를 쓴다 — fresh한 technical은 건드리지 않는다', async () => {
            mockBuildPrewarmUniverse.mockReturnValue([
                { symbol: 'QUIET', tabs: ['technical', 'fundamental'] },
            ]);
            mockFindGeneratedAtMap.mockResolvedValue(
                new Map([
                    [key('QUIET', 'technical'), GEN_WED],
                    [
                        key('QUIET', 'fundamental'),
                        new Date('2026-11-01T00:00:00.000Z'),
                    ],
                ])
            );
            mockPrewarmFundamental.mockResolvedValue({
                status: 'cached',
                result: ANY_TAB_PROSE,
            });

            await runPrewarmBatch(makeClock(newClockState()));

            expect(mockPrewarmFundamental).toHaveBeenCalledTimes(1);
            expect(mockPrewarmTechnical).not.toHaveBeenCalled();
        });

        it('집계를 못 읽으면(active=null) 조용한 심볼도 매 세션 돈다', async () => {
            setDemand(null);

            await runPrewarmBatch(makeClock(newClockState()));

            expect(calledSymbols(mockPrewarmTechnical)).toEqual(
                expect.arrayContaining(['QUIET', 'ACTIVE'])
            );
            expect(calledSymbols(mockPrewarmNews)).toEqual(
                expect.arrayContaining(['QUIET', 'ACTIVE'])
            );
        });

        it('마감 뒤에 이미 만든 행은 활성이어도 fresh다 — 조용해졌다 활성이 돼도 뒤집히지 않는다', async () => {
            setGenerated(['QUIET', 'ACTIVE'], GEN_FRI_AFTER_CLOSE);

            await runPrewarmBatch(makeClock(newClockState()));

            expect(mockPrewarmTechnical).not.toHaveBeenCalled();
            expect(mockPrewarmNews).not.toHaveBeenCalled();
        });
    });

    describe('카운트', () => {
        it('활성·조용한 심볼 수를 싣는다', async () => {
            setUniverse(['A1', 'Q1', 'Q2']);
            setDemand(['A1']);
            setGenerated(['A1', 'Q1', 'Q2'], GEN_WED);

            const counts = await runPrewarmBatch(makeClock(newClockState()));

            expect(counts.activeSymbols).toBe(1);
            expect(counts.quietSymbols).toBe(2);
        });

        it('집계를 모르면 activeSymbols는 null이고 quietSymbols는 0이다', async () => {
            setDemand(null);

            const counts = await runPrewarmBatch(makeClock(newClockState()));

            expect(counts.activeSymbols).toBeNull();
            expect(counts.quietSymbols).toBe(0);
        });
    });

    describe('기아 감시', () => {
        // 갱신 차례(5일) 뒤 하루가 지나도록 옛 행이면 밀린 것으로 본다 — 색인 절벽(7일)까지 하루가 남은 때다.
        const DUE_AT_MS = GEN_WED.getTime() + 5 * MS_PER_DAY;
        const warningsAt = async (nowMs: number): Promise<string[]> => {
            vi.setSystemTime(new Date(nowMs));
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

            await runPrewarmBatch(makeClock(newClockState()));

            return loggedMessages(warn).filter(m =>
                m.includes('starvation watch')
            );
        };

        beforeEach(() => {
            setUniverse(['QUIET']);
            setGenerated(['QUIET'], GEN_WED);
            setDemand(['SOMEONE_ELSE']);
        });

        it('갱신 차례가 되고 하루까지는 조용한 심볼을 기아로 찍지 않는다', async () => {
            await expect(warningsAt(DUE_AT_MS + MS_PER_DAY)).resolves.toEqual(
                []
            );
        });

        it('하루를 넘기면 찍는다', async () => {
            await expect(
                warningsAt(DUE_AT_MS + MS_PER_DAY + 1)
            ).resolves.toEqual([expect.stringContaining('QUIET(144h)')]);
        });

        it('이틀 넘게 묵은 활성(또는 집계 불명) 심볼은 종전대로 기아로 찍는다', async () => {
            setDemand(null);

            await expect(warningsAt(NOW_SAT.getTime())).resolves.toEqual([
                expect.stringContaining('QUIET(67h)'),
            ]);
        });
    });

    describe('장중 미룸', () => {
        // 행이 5일을 넘긴 날. KRX(09:00~15:30 KST = 00:00~06:30 UTC)가 열려 있는 동안 국내 종목은 미룬다.
        const KR = '005930.KS';

        beforeEach(() => {
            setUniverse([KR]);
            setDemand(['SOMEONE_ELSE']);
            mockFindGeneratedAtMap.mockResolvedValue(
                new Map([
                    [
                        key(KR, 'technical'),
                        new Date('2026-11-11T08:00:00.000Z'),
                    ],
                    [key(KR, 'news'), new Date('2026-11-11T08:00:00.000Z')],
                ])
            );
        });

        it('조용한 국내 종목은 KRX 장중에는 미루고, 장이 닫힌 뒤 창에서 집는다', async () => {
            vi.setSystemTime(new Date('2026-11-18T03:00:00.000Z'));
            await runPrewarmBatch(makeClock(newClockState()));
            expect(mockPrewarmTechnical).not.toHaveBeenCalled();

            vi.setSystemTime(new Date('2026-11-18T10:30:00.000Z'));
            await runPrewarmBatch(makeClock(newClockState()));

            expect(mockPrewarmTechnical).toHaveBeenCalledWith(
                KR,
                expect.any(String),
                undefined,
                false
            );
        });
    });
});
