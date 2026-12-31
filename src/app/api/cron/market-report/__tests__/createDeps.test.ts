const mocks = vi.hoisted(() => ({
    getTranslations: vi.fn(),
    getMarketSummary: vi.fn(),
    collectUsCloseSnapshot: vi.fn(),
    ingestMarketNewsCategory: vi.fn(),
    isIndexNowEnabled: vi.fn(),
    enqueueIndexNow: vi.fn(),
    getQuote: vi.fn(),
    getBars: vi.fn(),
    findPreviousPublished: vi.fn(),
    getMarketNewsList: vi.fn(),
    readFreshCalendar: vi.fn(),
    resolveIndicatorLabels: vi.fn(),
    readLatestMarketNewsDigest: vi.fn(),
    regenerateMarketNewsDigest: vi.fn(),
    readLatestMarketBriefing: vi.fn(),
    getFreshTreasuryRates: vi.fn(),
    collectUsPreopenSnapshot: vi.fn(),
    getYahooChartQuotes: vi.fn(),
    loadNextSessionCalendar: vi.fn(),
    revalidateMarketArticle: vi.fn(),
    loadPremarketQuotes: vi.fn(),
    loadAfterHoursChangePct: vi.fn(),
    loadEarningsOutcomes: vi.fn(),
    fetchTreasuryGovCurve: vi.fn(),
    fetchTreasuryGovRowBefore: vi.fn(),
    getYahooMacroQuotes: vi.fn(),
    getYahooMacroDailyCloses: vi.fn(),
    fetchFredSeries: vi.fn(),
    listFedRemarkRows: vi.fn(),
}));

vi.mock('next-intl/server', () => ({
    getTranslations: mocks.getTranslations,
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    getMarketSummary: mocks.getMarketSummary,
}));
vi.mock('@/app/api/cron/market-report/collectUsCloseSnapshot', () => ({
    collectUsCloseSnapshot: mocks.collectUsCloseSnapshot,
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: { marker: 'db' } }),
}));
vi.mock('@/entities/market-article/api/marketArticleRepository', () => ({
    DrizzleMarketArticleRepository: function () {
        return { findPreviousPublished: mocks.findPreviousPublished };
    },
}));
vi.mock('@/app/api/cron/market-report/collectUsPreopenSnapshot', () => ({
    collectUsPreopenSnapshot: mocks.collectUsPreopenSnapshot,
}));
vi.mock('@/entities/extended-hours/server/loadPremarketQuotes', () => ({
    loadPremarketQuotes: mocks.loadPremarketQuotes,
    loadAfterHoursChangePct: mocks.loadAfterHoursChangePct,
}));
vi.mock('@/entities/market-calendar/api/loadEarningsOutcomes', () => ({
    loadEarningsOutcomes: mocks.loadEarningsOutcomes,
}));
vi.mock('@/shared/api/yahoo/yahooChartQuote', () => ({
    getYahooChartQuotes: mocks.getYahooChartQuotes,
}));
vi.mock('@/entities/market-article/api/marketArticleStaticCache', () => ({
    revalidateMarketArticle: mocks.revalidateMarketArticle,
}));
vi.mock('@/entities/market-calendar/api/loadNextSessionCalendar', () => ({
    loadNextSessionCalendar: mocks.loadNextSessionCalendar,
}));
vi.mock('@/entities/market-news/api/ingestMarketNewsCategory', () => ({
    ingestMarketNewsCategory: mocks.ingestMarketNewsCategory,
}));
vi.mock('@/entities/market-news/api/regenerateMarketNewsDigest', () => ({
    regenerateMarketNewsDigest: mocks.regenerateMarketNewsDigest,
}));
vi.mock('@/entities/market-news/api/marketNewsDigestCooldown', () => ({
    readLatestMarketNewsDigest: mocks.readLatestMarketNewsDigest,
}));
vi.mock('@/entities/market-news/api/marketNewsRepository', () => ({
    getMarketNewsList: mocks.getMarketNewsList,
}));
vi.mock('@/entities/market-summary/api/latestMarketBriefing', () => ({
    readLatestMarketBriefing: mocks.readLatestMarketBriefing,
}));
vi.mock('@/shared/api/treasury/treasuryGovClient', () => ({
    fetchTreasuryGovCurve: mocks.fetchTreasuryGovCurve,
    fetchTreasuryGovRowBefore: mocks.fetchTreasuryGovRowBefore,
}));
vi.mock('@/shared/api/yahoo/yahooMacroSource', () => ({
    getYahooMacroQuotes: mocks.getYahooMacroQuotes,
    getYahooMacroDailyCloses: mocks.getYahooMacroDailyCloses,
}));
vi.mock('@/shared/api/fred/fredClient', () => ({
    fetchFredSeries: mocks.fetchFredSeries,
}));
vi.mock('@/app/api/cron/market-report/fedRemarkRows', () => ({
    listFedRemarkRows: mocks.listFedRemarkRows,
}));
vi.mock('@/entities/economy/api/treasuryRatesCache', () => ({
    getFreshTreasuryRates: mocks.getFreshTreasuryRates,
}));
vi.mock('@/entities/economy/api/readFreshCalendar', () => ({
    readFreshCalendar: mocks.readFreshCalendar,
}));
vi.mock('@/entities/economy/api/resolveIndicatorLabels', () => ({
    resolveIndicatorLabels: mocks.resolveIndicatorLabels,
}));
vi.mock('@/shared/api/indexNow', () => ({
    isIndexNowEnabled: mocks.isIndexNowEnabled,
}));
vi.mock('@/shared/api/indexNowQueue', () => ({
    enqueueIndexNow: mocks.enqueueIndexNow,
}));
vi.mock('@/shared/api/market/getMarketDataProvider', () => ({
    marketDataProviderFor: () => ({
        getQuote: mocks.getQuote,
        getBars: mocks.getBars,
    }),
}));
vi.mock('@/shared/email/operatorNotifier', () => ({
    notifyOperator: vi.fn(),
}));

import { coreMarketWrapComposer } from '@/app/api/cron/market-report/coreMarketWrapComposer';
import { createMarketReportDeps } from '@/app/api/cron/market-report/createDeps';
import { dataOnlyComposer } from '@/app/api/cron/market-report/marketWrapComposer';
import { buildUsCloseSnapshot } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { buildUsPreopenSnapshot } from '@/entities/market-article/__tests__/fixtures/usPreopenSnapshot';
import type { QuoteRow } from '@/entities/market-article/model';
import { RUSSELL_2000 } from '@/shared/config/dashboard-tickers';
import { US_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import { GOLD_SYMBOL } from '@/shared/config/marketArticle';

const NOW = new Date('2026-12-09T21:30:00Z');
const COLLECT_INPUT = {
    sessionDate: '2026-12-09',
    earlyClose: false,
    closeAtMs: Date.parse('2026-12-09T21:00:00Z'),
    now: NOW,
    waitForOfficialClose: true,
};

function collectDeps() {
    createMarketReportDeps().collect(COLLECT_INPUT);
    return mocks.collectUsCloseSnapshot.mock.calls.find(
        ([input]) => input === COLLECT_INPUT
    )?.[1];
}

describe('createMarketReportDeps', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.collectUsCloseSnapshot.mockResolvedValue(buildUsCloseSnapshot());
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('기본은 core 서술 작성기다', () => {
        vi.stubEnv('MARKET_REPORT_NARRATIVE_ENABLED', undefined);

        expect(createMarketReportDeps().composer).toBe(coreMarketWrapComposer);
    });

    it.each(['false', '0', 'off', 'no'])(
        '서술 킬 스위치가 %j면 LLM을 부르지 않는 표 전용 작성기다',
        value => {
            vi.stubEnv('MARKET_REPORT_NARRATIVE_ENABLED', value);

            expect(createMarketReportDeps().composer).toBe(dataOnlyComposer);
        }
    );

    it('서술 킬 스위치는 만들 때마다 읽는다', () => {
        vi.stubEnv('MARKET_REPORT_NARRATIVE_ENABLED', 'false');
        const off = createMarketReportDeps().composer;
        vi.stubEnv('MARKET_REPORT_NARRATIVE_ENABLED', 'true');
        const on = createMarketReportDeps().composer;

        expect({ off, on }).toEqual({
            off: dataOnlyComposer,
            on: coreMarketWrapComposer,
        });
    });

    it('수집에는 입력을 그대로 넘긴다', () => {
        createMarketReportDeps().collect(COLLECT_INPUT);

        expect(mocks.collectUsCloseSnapshot).toHaveBeenCalledWith(
            COLLECT_INPUT,
            expect.any(Object)
        );
    });

    it('다이제스트는 일반 뉴스의 마지막 생성본을 읽고, 새로 만들 때는 상한 신호를 건다', async () => {
        const deps = collectDeps();

        await deps.readDigest();
        await deps.regenerateDigest();

        expect(mocks.readLatestMarketNewsDigest).toHaveBeenCalledWith(
            'general',
            'ko'
        );
        expect(mocks.regenerateMarketNewsDigest).toHaveBeenCalledWith(
            'general',
            'ko',
            expect.any(AbortSignal)
        );
    });

    it('시세는 대시보드 지수에 러셀 2000을 더하고 섹터 ETF 전부로 부른다', async () => {
        const deps = collectDeps();

        await deps.getMarketSummary();

        expect(mocks.getMarketSummary).toHaveBeenCalledWith(
            expect.objectContaining({ getQuote: mocks.getQuote }),
            [...US_DASHBOARD_SCOPE.indices, RUSSELL_2000],
            [...US_DASHBOARD_SCOPE.sectorEtfs]
        );
    });

    it('금 시세는 공급자에 직접 묻는다', async () => {
        const deps = collectDeps();

        await deps.getQuote(GOLD_SYMBOL);

        expect(mocks.getQuote).toHaveBeenCalledWith('GCUSD');
    });

    it('대형주 등락은 마감 시각 이후 체결됐거나 체결 시각을 모르는 시세만 싣고, 던진 종목은 그 행만 뺀다', async () => {
        const closeSec = COLLECT_INPUT.closeAtMs / 1000;
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        mocks.getQuote.mockImplementation(async (symbol: string) => {
            if (symbol === 'NVDA') throw new Error('timeout');
            if (symbol === 'AMZN') {
                // 체결 시각이 없는 시세는 싣는다(한국 쪽은 반대로 뺀다).
                return {
                    symbol,
                    name: symbol,
                    price: 230.1,
                    changesPercentage: -0.4,
                };
            }
            if (symbol !== 'AAPL' && symbol !== 'MSFT') return null;
            return {
                symbol,
                name: symbol,
                price: 182.4,
                changesPercentage: 1.24,
                // 마이크로소프트는 마감 전 시세라 빠진다.
                timestamp: symbol === 'AAPL' ? closeSec : closeSec - 3_600,
            };
        });
        const deps = collectDeps();

        const rows: QuoteRow[] | undefined = await deps?.getStockMoves?.();

        expect(rows?.map(row => row.symbol)).toEqual(['AAPL', 'AMZN']);
        expect(mocks.getQuote).toHaveBeenCalledWith('NVDA');
        warn.mockRestore();
        mocks.getQuote.mockReset();
    });

    describe('실적 반응 시세 출처', () => {
        const CLOSE_AT_MS = Date.parse('2026-12-09T21:00:00Z');
        const request = (mode: 'close' | 'preopen') => ({
            slices: [],
            mode,
            now: NOW,
            closeAtMs: CLOSE_AT_MS,
        });

        /** `readEarningsOutcomes`가 실적 로더에 넘긴 시세 출처를 꺼낸다. */
        async function readersFor(
            collect: { readEarningsOutcomes(r: unknown): Promise<unknown> },
            mode: 'close' | 'preopen'
        ) {
            const outcomes = [{ symbol: 'ORCL' }];
            mocks.loadEarningsOutcomes.mockResolvedValue(outcomes);
            const req = request(mode);

            const result = await collect.readEarningsOutcomes(req);

            const call = mocks.loadEarningsOutcomes.mock.calls.find(
                ([slices]) => slices === req.slices
            );
            expect(result).toBe(outcomes);
            expect(call?.[1]).toBe(mode);
            return call?.[2];
        }

        it('정규장 등락률은 마감 뒤 시세만 읽는다', async () => {
            const readers = await readersFor(collectDeps(), 'close');
            mocks.getQuote.mockResolvedValueOnce({
                price: 100,
                changesPercentage: 3.2,
                timestamp: CLOSE_AT_MS / 1000 + 60,
            });
            mocks.getQuote.mockResolvedValueOnce({
                price: 100,
                changesPercentage: 9,
                timestamp: CLOSE_AT_MS / 1000 - 60,
            });

            const fresh = await readers.regularChangePct('ORCL');
            const stale = await readers.regularChangePct('ORCL');

            expect({ fresh, stale }).toEqual({ fresh: 3.2, stale: null });
        });

        it('발표일 시가 갭은 발표일 이레 전부터의 일봉에서 읽는다', async () => {
            const T = Date.parse('2026-12-08T00:00:00Z') / 1000;
            mocks.getBars.mockResolvedValue([
                { time: T, open: 99, close: 100 },
                { time: T + 86_400, open: 103, close: 104 },
            ]);
            const readers = await readersFor(collectDeps(), 'close');

            const gap = await readers.openGapPct('AZO', '2026-12-09');

            expect(mocks.getBars).toHaveBeenCalledWith({
                symbol: 'AZO',
                timeframe: '1Day',
                from: '2026-12-02T00:00:00Z',
            });
            expect(gap).toBeCloseTo(3, 10);
        });

        it('마감 글의 확장 등락률은 마감 뒤 애프터마켓 시세로 읽는다', async () => {
            const afterHours = new Map([['ORCL', 2.5]]);
            mocks.loadAfterHoursChangePct.mockResolvedValue(afterHours);
            const readers = await readersFor(collectDeps(), 'close');

            const result = await readers.extendedChangePct(['ORCL']);

            expect(mocks.loadAfterHoursChangePct).toHaveBeenCalledWith(
                ['ORCL'],
                NOW
            );
            expect(mocks.loadPremarketQuotes).not.toHaveBeenCalled();
            expect(result).toBe(afterHours);
        });

        it('장 시작 전 글의 확장 등락률은 프리마켓 시세로 읽고 못 읽은 심볼은 null이다', async () => {
            mocks.loadPremarketQuotes.mockResolvedValue(
                new Map([
                    [
                        'ORCL',
                        {
                            price: 140,
                            changePct: -3,
                            tradedAt: '2026-12-09T13:15:00.000Z',
                        },
                    ],
                ])
            );
            const readers = await readersFor(collectDeps(), 'preopen');

            const result = await readers.extendedChangePct(['ORCL', 'ADBE']);

            expect(mocks.loadPremarketQuotes).toHaveBeenCalledWith(
                ['ORCL', 'ADBE'],
                NOW
            );
            expect(mocks.loadAfterHoursChangePct).not.toHaveBeenCalled();
            expect([...result]).toEqual([
                ['ORCL', -3],
                ['ADBE', null],
            ]);
        });
    });

    it('일반 뉴스를 먼저 적재할 때 분석 상한 8건과 로그 접두를 쓴다', async () => {
        const deps = collectDeps();

        await deps.ingestGeneralNews();

        expect(mocks.ingestMarketNewsCategory).toHaveBeenCalledWith('general', {
            analyzeLimit: 8,
            logLabel: 'market-report',
        });
    });

    it('뉴스 목록은 일반 뉴스 센티널 버킷에서 읽는다', async () => {
        const deps = collectDeps();

        await deps.listGeneralNews();

        expect(mocks.getMarketNewsList).toHaveBeenCalledWith(
            '__NEWS_GENERAL__'
        );
    });

    it('연준 공식 발언은 연준 RSS 행으로 읽는다', async () => {
        mocks.listFedRemarkRows.mockResolvedValue([{ id: 'fed-1' }]);
        const deps = collectDeps();

        expect(await deps.listFedRemarks()).toEqual([{ id: 'fed-1' }]);
    });

    it('캘린더는 미국·한국어로 읽는다', async () => {
        const deps = collectDeps();

        await deps.getCalendar('2026-12-09');

        expect(mocks.readFreshCalendar).toHaveBeenCalledWith(
            '2026-12-09',
            'US',
            'market-report'
        );
    });

    it('국채는 수집 시각 기준으로 읽는다', async () => {
        const deps = collectDeps();

        await deps.getTreasury();

        expect(mocks.getFreshTreasuryRates).toHaveBeenCalledWith(NOW);
    });

    it('국채 곡선 양끝은 재무부 CSV를 수집 시각 기준으로 읽어 스냅샷 모양으로 옮긴다', async () => {
        mocks.fetchTreasuryGovCurve.mockResolvedValue({
            date: '2026-12-08',
            month3: 3.92,
            year30: 4.71,
            prevMonth3: null,
            prevYear30: 4.7,
        });
        const deps = collectDeps();

        expect(await deps.getTreasuryCurve()).toEqual({
            asOf: '2026-12-08',
            month3: 3.92,
            year30: 4.71,
            prevMonth3: null,
            prevYear30: 4.7,
        });
        expect(mocks.fetchTreasuryGovCurve).toHaveBeenCalledWith(NOW);
    });

    it('재무부 CSV에 쓸 행이 없으면 곡선도 없다', async () => {
        mocks.fetchTreasuryGovCurve.mockResolvedValue(null);
        const deps = collectDeps();

        expect(await deps.getTreasuryCurve()).toBeNull();
    });

    it('실질금리·기대인플레이션은 FRED 두 시리즈를 세션 날짜 14일 앞부터 읽는다', async () => {
        mocks.fetchFredSeries.mockImplementation(async (id: string) => ({
            ok: true,
            data: {
                id,
                observations: [{ date: '2026-12-08', value: 1.85 }],
                latest: { date: '2026-12-08', value: 1.85 },
            },
        }));
        const deps = collectDeps();

        const linked = await deps.loadInflationLinked('2026-12-09');

        expect({ linked, calls: mocks.fetchFredSeries.mock.calls }).toEqual({
            linked: {
                real10: { asOf: '2026-12-08', value: 1.85, previous: null },
                breakeven10: {
                    asOf: '2026-12-08',
                    value: 1.85,
                    previous: null,
                },
            },
            calls: [
                ['DFII10', '2026-11-25'],
                ['T10YIE', '2026-11-25'],
            ],
        });
    });

    it('VIX 기간구조는 9일물·3개월물을 야후 시세로 수집 시각 기준으로 반올림 없이 읽는다', async () => {
        const quotes = new Map([['^VIX9D', null]]);
        mocks.getYahooChartQuotes.mockResolvedValue(quotes);
        const deps = collectDeps();

        const result = await deps.getVolatilityTerm(NOW);

        expect(result).toBe(quotes);
        expect(mocks.getYahooChartQuotes).toHaveBeenCalledWith(
            ['^VIX9D', '^VIX3M'],
            NOW
        );
    });

    it('공식 종가는 야후 차트 시세로 수집 시각 기준으로 읽는다', async () => {
        const quotes = new Map();
        mocks.getYahooChartQuotes.mockResolvedValue(quotes);
        const deps = collectDeps();

        expect(await deps.getOfficialQuotes(['^GSPC', 'XLK'])).toBe(quotes);
        expect(mocks.getYahooChartQuotes).toHaveBeenCalledWith(
            ['^GSPC', 'XLK'],
            NOW
        );
    });

    it('직전 국채는 재무부 표에서 새 기준일 바로 앞 행을 읽는다', async () => {
        mocks.fetchTreasuryGovRowBefore.mockResolvedValue({
            date: '2026-12-08',
            year2: 4.1,
            year10: 4.3,
        });
        const deps = collectDeps();

        expect(await deps.loadPreviousTreasury('2026-12-09')).toEqual({
            asOf: '2026-12-08',
            year2: 4.1,
            year10: 4.3,
            prevYear2: null,
            prevYear10: null,
            source: 'us-treasury',
        });
        expect(mocks.fetchTreasuryGovRowBefore).toHaveBeenCalledWith(
            '2026-12-09'
        );
        expect(mocks.findPreviousPublished).not.toHaveBeenCalled();
    });

    it.each([
        ['던지면', () => Promise.reject(new Error('gov'))],
        ['행이 없으면', () => Promise.resolve(null)],
    ])(
        '재무부 표가 %s 직전 발행 글 값을 바로 앞 거래일 것일 때만 쓴다',
        async (_label, official) => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
            mocks.fetchTreasuryGovRowBefore.mockImplementation(official);
            const stored = (asOf: string) => ({
                data: {
                    treasury: {
                        ...buildUsCloseSnapshot().treasury,
                        asOf,
                    },
                },
            });
            const deps = collectDeps();

            mocks.findPreviousPublished.mockResolvedValue(stored('2026-12-08'));
            const adjacent = await deps.loadPreviousTreasury('2026-12-09');
            mocks.findPreviousPublished.mockResolvedValue(stored('2026-12-07'));
            const older = await deps.loadPreviousTreasury('2026-12-09');
            mocks.findPreviousPublished.mockResolvedValue(null);
            const none = await deps.loadPreviousTreasury('2026-12-09');

            expect([adjacent?.asOf, older, none]).toEqual([
                '2026-12-08',
                null,
                null,
            ]);
            expect(mocks.findPreviousPublished).toHaveBeenCalledWith(
                '2026-12-09'
            );
            warn.mockRestore();
        }
    );

    describe('당일 등락률 검산용 직전 일봉', () => {
        const DAILY = {
            timeZone: 'America/New_York',
            rows: [
                { date: '2026-12-08', close: 58, high: null, low: null },
                { date: '2026-12-09', close: 59, high: null, low: null },
            ],
        };

        it('지수류는 자기 일봉에서 세션 날짜 앞의 마지막 봉을 읽는다', async () => {
            mocks.getYahooMacroDailyCloses.mockResolvedValue(DAILY);
            const deps = collectDeps();

            expect(
                await deps.readPreviousClose('^NDX', '2026-12-09')
            ).toMatchObject({ date: '2026-12-08', close: 58 });
            expect(mocks.getYahooMacroDailyCloses).toHaveBeenCalledWith('^NDX');
            expect(mocks.getYahooMacroQuotes).not.toHaveBeenCalled();
        });

        it('연속 선물은 지금 가리키는 월물의 일봉을 읽는다', async () => {
            mocks.getYahooMacroQuotes.mockResolvedValue(
                new Map([['CL=F', { contractSymbol: 'CLF27.NYM' }]])
            );
            mocks.getYahooMacroDailyCloses.mockResolvedValue(DAILY);
            const deps = collectDeps();

            await deps.readPreviousClose('CL=F', '2026-12-09');

            expect(mocks.getYahooMacroQuotes).toHaveBeenCalledWith(['CL=F']);
            expect(mocks.getYahooMacroDailyCloses).toHaveBeenCalledWith(
                'CLF27.NYM'
            );
        });

        it('금은 Yahoo 금 선물의 등락률을 읽고, 못 읽으면 null이다', async () => {
            const quote = { price: 3646.7, changePct: 0.78, timeIso: null };
            const deps = collectDeps();
            mocks.getYahooChartQuotes.mockResolvedValueOnce(
                new Map([['GC=F', quote]])
            );
            const read = await deps.readGoldDayChange();
            mocks.getYahooChartQuotes.mockResolvedValueOnce(
                new Map([['GC=F', null]])
            );
            const failed = await deps.readGoldDayChange();

            expect([read, failed]).toEqual([0.78, null]);
            expect(mocks.getYahooChartQuotes).toHaveBeenCalledWith(
                ['GC=F'],
                NOW
            );
        });

        it('월물을 모르면 일봉을 읽지 않고 null이고, 읽기가 던져도 null이다', async () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
            mocks.getYahooMacroQuotes.mockResolvedValue(new Map());
            const deps = collectDeps();

            const noContract = await deps.readPreviousClose(
                'NG=F',
                '2026-12-09'
            );
            mocks.getYahooMacroDailyCloses.mockRejectedValue(new Error('y'));
            const failed = await deps.readPreviousClose('^NDX', '2026-12-09');

            expect([noContract, failed]).toEqual([null, null]);
            expect(mocks.getYahooMacroDailyCloses).toHaveBeenCalledTimes(1);
            warn.mockRestore();
        });
    });

    it('제목은 한국어 제목 네임스페이스의 번역으로 만든다', async () => {
        const messages: Record<string, string> = {
            close: '마감',
            closeWithOne: '마감 {index}',
            closeWithTwo: '{date} 마감: {first}, {second}',
            date: '{month}월 {day}일',
            down: '{pct}% 하락',
            flat: '보합',
            indexChange: '{name} {change}',
            indexNdx: '나스닥',
            indexSpx: 'S&P 500',
            up: '{pct}% 상승',
        };
        mocks.getTranslations.mockResolvedValue(
            (key: string, values: Record<string, string | number> = {}) =>
                Object.entries(values).reduce(
                    (text, [name, value]) =>
                        text.replace(`{${name}}`, String(value)),
                    messages[key]
                )
        );

        const title = await createMarketReportDeps().buildTitle(
            buildUsCloseSnapshot()
        );

        expect(title).toBe('12월 9일 마감: S&P 500 보합, 나스닥 0.16% 상승');
        expect(mocks.getTranslations).toHaveBeenCalledWith({
            locale: 'ko',
            namespace: 'entities.market-article.title',
        });
    });

    it('IndexNow는 운영 호스트에서만 대기열에 넣는다', async () => {
        const entries = [
            { url: 'https://siglens.io/market/daily', notBeforeMs: 1 },
        ];
        mocks.isIndexNowEnabled.mockReturnValue(false);
        const off = await createMarketReportDeps().enqueueIndexNow(
            entries,
            NOW
        );
        mocks.isIndexNowEnabled.mockReturnValue(true);
        mocks.enqueueIndexNow.mockResolvedValue(1);
        const on = await createMarketReportDeps().enqueueIndexNow(entries, NOW);

        expect({
            off,
            on,
            enqueued: mocks.enqueueIndexNow.mock.calls,
        }).toEqual({ off: 0, on: 1, enqueued: [[entries, NOW]] });
    });

    describe('장 시작 전 글(MARKET_PREOPEN_ENABLED)', () => {
        const PREOPEN_INPUT = {
            sessionDate: '2026-12-10',
            earlyClose: false,
            now: new Date('2026-12-10T13:20:00Z'),
        };

        function preopenDeps() {
            const preopen = createMarketReportDeps().preopen;
            if (preopen === undefined) throw new Error('preopen not wired');
            return preopen;
        }

        function preopenCollectDeps() {
            preopenDeps().collect(PREOPEN_INPUT);
            return mocks.collectUsPreopenSnapshot.mock.calls.find(
                ([input]) => input === PREOPEN_INPUT
            )?.[1];
        }

        it.each([undefined, '', 'false', '0', 'off', 'no', 'enabled'])(
            '스위치가 %j면 장 시작 전 deps를 엮지 않는다(기본 꺼짐)',
            value => {
                vi.stubEnv('MARKET_PREOPEN_ENABLED', value);

                expect(createMarketReportDeps().preopen).toBeUndefined();
            }
        );

        it.each(['true', '1', 'on', 'yes', ' TRUE '])(
            '스위치가 %j면 장 시작 전 deps를 엮는다',
            value => {
                vi.stubEnv('MARKET_PREOPEN_ENABLED', value);

                expect(createMarketReportDeps().preopen).toBeDefined();
            }
        );

        it('스위치는 만들 때마다 읽는다', () => {
            vi.stubEnv('MARKET_PREOPEN_ENABLED', 'true');
            const on = createMarketReportDeps().preopen;
            vi.stubEnv('MARKET_PREOPEN_ENABLED', 'false');
            const off = createMarketReportDeps().preopen;

            expect({ on: on !== undefined, off }).toEqual({
                on: true,
                off: undefined,
            });
        });

        it('수집에는 입력을 그대로 넘긴다', () => {
            vi.stubEnv('MARKET_PREOPEN_ENABLED', 'true');
            mocks.collectUsPreopenSnapshot.mockResolvedValue({});

            preopenDeps().collect(PREOPEN_INPUT);

            expect(mocks.collectUsPreopenSnapshot).toHaveBeenCalledWith(
                PREOPEN_INPUT,
                expect.any(Object)
            );
        });

        it('선물 시세는 야후 차트 시세로 읽고 못 읽은 심볼은 null로 채운다', async () => {
            vi.stubEnv('MARKET_PREOPEN_ENABLED', 'true');
            const quote = {
                price: 6080.25,
                changePct: 0.3,
                timeIso: '2026-12-10T13:12:00.000Z',
            };
            mocks.getYahooChartQuotes.mockResolvedValue(
                new Map([['ES=F', quote]])
            );
            const deps = preopenCollectDeps();

            const quotes = await deps.getFuturesQuotes(
                ['ES=F', 'YM=F'],
                PREOPEN_INPUT.now
            );

            expect(mocks.getYahooChartQuotes).toHaveBeenCalledWith(
                ['ES=F', 'YM=F'],
                PREOPEN_INPUT.now
            );
            expect([...quotes]).toEqual([
                ['ES=F', quote],
                ['YM=F', null],
            ]);
        });

        it('프리마켓 시세는 확장 시세 entity의 프리마켓 조회로 읽는다', async () => {
            vi.stubEnv('MARKET_PREOPEN_ENABLED', 'true');
            const quotes = new Map([
                [
                    'NVDA',
                    {
                        price: 140,
                        changePct: -3,
                        tradedAt: '2026-12-10T13:15:00.000Z',
                    },
                ],
            ]);
            mocks.loadPremarketQuotes.mockResolvedValue(quotes);
            const deps = preopenCollectDeps();

            const result = await deps.getPremarketQuotes(
                ['NVDA'],
                PREOPEN_INPUT.now
            );

            expect(mocks.loadPremarketQuotes).toHaveBeenCalledWith(
                ['NVDA'],
                PREOPEN_INPUT.now
            );
            expect(result).toBe(quotes);
        });

        it('밤사이 실적 결과는 실적 로더에 요청의 일정·모드와 시세 출처를 넘겨 읽는다', async () => {
            vi.stubEnv('MARKET_PREOPEN_ENABLED', 'true');
            const outcomes = [{ symbol: 'ORCL' }];
            mocks.loadEarningsOutcomes.mockResolvedValue(outcomes);
            const deps = preopenCollectDeps();
            const request = {
                slices: [],
                mode: 'preopen',
                now: PREOPEN_INPUT.now,
            };

            const result = await deps.readEarningsOutcomes(request);

            expect(result).toBe(outcomes);
            expect(mocks.loadEarningsOutcomes).toHaveBeenCalledWith(
                request.slices,
                'preopen',
                expect.objectContaining({
                    regularChangePct: expect.any(Function),
                    extendedChangePct: expect.any(Function),
                    openGapPct: expect.any(Function),
                })
            );
        });

        it('오늘 일정은 다음 거래일 일정과 같은 조회로, 캘린더는 미국·한국어로 읽는다', async () => {
            vi.stubEnv('MARKET_PREOPEN_ENABLED', 'true');
            mocks.readFreshCalendar.mockResolvedValue([]);
            const deps = preopenCollectDeps();

            await deps.getCalendar('2026-12-10');

            expect(deps.loadScheduleCalendar).toBe(
                mocks.loadNextSessionCalendar
            );
            expect(mocks.readFreshCalendar).toHaveBeenCalledWith(
                '2026-12-10',
                'US',
                'market-report'
            );
        });

        it('뉴스는 일반 뉴스 센티널 버킷에서 읽고 적재는 분석 상한 8건에 마감 글과 같은 로그 접두를 쓴다', async () => {
            vi.stubEnv('MARKET_PREOPEN_ENABLED', 'true');
            mocks.ingestMarketNewsCategory.mockResolvedValue({});
            mocks.getMarketNewsList.mockResolvedValue([]);
            const deps = preopenCollectDeps();

            await deps.ingestGeneralNews();
            await deps.listGeneralNews();

            expect(mocks.ingestMarketNewsCategory).toHaveBeenCalledWith(
                'general',
                { analyzeLimit: 8, logLabel: 'market-report' }
            );
            expect(mocks.getMarketNewsList).toHaveBeenCalledWith(
                '__NEWS_GENERAL__'
            );
        });

        it('연준 공식 발언은 마감 글과 같은 연준 RSS 행으로 읽는다', async () => {
            vi.stubEnv('MARKET_PREOPEN_ENABLED', 'true');
            mocks.listFedRemarkRows.mockResolvedValue([{ id: 'fed-1' }]);
            const deps = preopenCollectDeps();

            expect(await deps.listFedRemarks()).toEqual([{ id: 'fed-1' }]);
        });

        it('전 거래일 마감 글은 직전 발행 마감 글의 날짜·제목·경로로 옮긴다', async () => {
            vi.stubEnv('MARKET_PREOPEN_ENABLED', 'true');
            mocks.findPreviousPublished.mockResolvedValue({
                slug: '2026-12-09',
                title: '12월 9일 미국 증시 마감',
                data: buildUsCloseSnapshot(),
            });
            const deps = preopenCollectDeps();

            const previous = await deps.findPreviousClose('2026-12-10');

            expect(previous).toEqual({
                sessionDate: '2026-12-09',
                title: '12월 9일 미국 증시 마감',
                path: '/market/daily/us/2026-12-09',
            });
            expect(mocks.findPreviousPublished).toHaveBeenCalledWith(
                '2026-12-10'
            );
        });

        it('직전 마감 글이 없으면 null이다', async () => {
            vi.stubEnv('MARKET_PREOPEN_ENABLED', 'true');
            mocks.findPreviousPublished.mockResolvedValue(null);
            const deps = preopenCollectDeps();

            expect(await deps.findPreviousClose('2026-12-10')).toBeNull();
        });

        it('제목은 같은 제목 네임스페이스의 번역으로 만든다', async () => {
            vi.stubEnv('MARKET_PREOPEN_ENABLED', 'true');
            const messages: Record<string, string> = {
                preopen: '{date} 개장 전',
                preopenWithOne: '{date} 개장 전: {index}',
                preopenWithTwo: '{date} 개장 전: {first}, {second}',
                date: '{month}월 {day}일',
                down: '{pct}% 하락',
                flat: '보합',
                up: '{pct}% 상승',
                indexChange: '{name} {change}',
                futuresSpx: 'S&P 500 선물',
                futuresNdx: '나스닥 100 선물',
            };
            mocks.getTranslations.mockResolvedValue(
                (key: string, values: Record<string, string | number> = {}) =>
                    Object.entries(values).reduce(
                        (text, [name, value]) =>
                            text.replace(`{${name}}`, String(value)),
                        messages[key]
                    )
            );

            const title = await preopenDeps().buildTitle(
                buildUsPreopenSnapshot({
                    futures: [
                        {
                            symbol: 'ES=F',
                            nameKo: 'S&P 500 선물',
                            price: 6080,
                            changePct: 0.3012345,
                            asOf: null,
                        },
                    ],
                })
            );

            expect(title).toBe('12월 10일 개장 전: S&P 500 선물 0.30% 상승');
            expect(mocks.getTranslations).toHaveBeenCalledWith({
                locale: 'ko',
                namespace: 'entities.market-article.title',
            });
        });

        it('발행 뒤 무효화는 장 시작 전 태그다', () => {
            vi.stubEnv('MARKET_PREOPEN_ENABLED', 'true');

            preopenDeps().revalidate('2026-12-10');

            expect(mocks.revalidateMarketArticle).toHaveBeenCalledWith(
                '2026-12-10',
                'preopen'
            );
        });
    });
});
