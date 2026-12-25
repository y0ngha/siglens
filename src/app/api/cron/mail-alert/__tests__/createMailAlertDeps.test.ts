const mocks = vi.hoisted(() => ({
    db: { marker: 'db' },
    findHoldings: vi.fn(),
    findWatchlist: vi.fn(),
    resolveMarketProfile: vi.fn(),
    loadBarsData: vi.fn(),
    fearGreedUs: vi.fn(),
    fearGreedKr: vi.fn(),
    fearGreedCrypto: vi.fn(),
    isMailAlertLaunched: vi.fn(),
    getAssetInfoStatic: vi.fn(),
    findLatestShareable: vi.fn(),
    resolveTierOnly: vi.fn(),
    refreshCloseTreasury: vi.fn(),
    fetchTreasuryGovRowBefore: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next-intl/server', () => ({ getTranslations: vi.fn() }));
vi.mock('@/app/api/cron/market-report/refreshCloseTreasury', () => ({
    refreshCloseTreasury: mocks.refreshCloseTreasury,
}));
vi.mock('@/shared/api/treasury/treasuryGovClient', () => ({
    fetchTreasuryGovRowBefore: mocks.fetchTreasuryGovRowBefore,
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: mocks.db })),
}));
vi.mock('@/entities/mail-alert/api', () => ({
    DrizzleMailAlertSubscriberRepository: vi.fn(),
    DrizzleMailAlertDeliveryRepository: vi.fn(),
    DrizzlePriceAlertRepository: vi.fn().mockImplementation(function () {
        return { marker: 'price-alerts' };
    }),
}));
vi.mock('@/entities/analysis/analysisHistoryRepository', () => ({
    DrizzleAnalysisHistoryRepository: vi.fn().mockImplementation(function () {
        return { findLatestShareable: mocks.findLatestShareable };
    }),
}));
vi.mock('@/shared/lib/byokGate', () => ({
    resolveTierOnly: mocks.resolveTierOnly,
}));
vi.mock('@/entities/signal-history/api', () => ({
    DrizzleSignalHistoryRepository: vi.fn(),
}));
vi.mock('@/entities/portfolio/api', () => ({
    DrizzlePortfolioRepository: vi.fn().mockImplementation(function () {
        return { findByUser: mocks.findHoldings };
    }),
}));
vi.mock('@/entities/watchlist/api', () => ({
    DrizzleWatchlistRepository: vi.fn().mockImplementation(function () {
        return { findByUser: mocks.findWatchlist };
    }),
}));
vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: mocks.resolveMarketProfile,
}));
vi.mock('@/entities/ticker/server/getAssetInfoStatic', () => ({
    getAssetInfoStatic: mocks.getAssetInfoStatic,
}));
vi.mock('@/entities/bars/server/loadBarsData', () => ({
    loadBarsData: mocks.loadBarsData,
}));
vi.mock('@/entities/market-fear-greed/api/marketFearGreedCache', () => ({
    getCachedMarketFearGreed: mocks.fearGreedUs,
}));
vi.mock('@/entities/market-fear-greed/api/marketFearGreedKrCache', () => ({
    getCachedMarketFearGreedKr: mocks.fearGreedKr,
}));
vi.mock('@/entities/market-fear-greed/api/marketFearGreedCryptoCache', () => ({
    getCachedMarketFearGreedCrypto: mocks.fearGreedCrypto,
}));
vi.mock('@/entities/email-report/server', () => ({
    getReportSignalLabelResolver: vi.fn(),
}));
vi.mock('@/entities/mail-alert/server/mailAlertEmailI18n', () => ({
    getMailAlertEmailTranslator: vi.fn(),
    getMailAlertDisclaimer: vi.fn(),
}));
vi.mock(
    '@/entities/mail-alert/lib/mailAlertConstants',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/mail-alert/lib/mailAlertConstants')
        >()),
        isMailAlertLaunched: mocks.isMailAlertLaunched,
    })
);

import {
    calculateIndicators,
    findExtremeZoneEntryOn,
    type Bar,
    type BarsData,
} from '@y0ngha/siglens-core';
import { marketArticleRecord } from '@/__tests__/fixtures/marketArticleFixtures';
import { loadSymbolFearGreedSources } from '@/app/api/cron/mail-alert/collectAlertSources';
import { createMailAlertBatchDeps } from '@/app/api/cron/mail-alert/createMailAlertDeps';
import type { RefreshTreasuryDeps } from '@/app/api/cron/market-report/refreshCloseTreasury';
import { DrizzlePriceAlertRepository } from '@/entities/mail-alert/api';
import { MS_PER_SECOND, SECONDS_PER_DAY } from '@/shared/config/time';
import type { KeyedEmailDispatcher } from '@/shared/email/types';

const dispatcher: KeyedEmailDispatcher = {
    sendEmail: async () => true,
    sendKeyedEmail: async () => 'accepted',
};

const FIRST_BAR_TIME = Date.UTC(2025, 5, 2) / MS_PER_SECOND;
const QUIET_BARS = 420;

/**
 * 일봉 캐시가 돌려주는 모양 그대로의 봉(`time`은 그 날 UTC 자정의 초, OHLCV)이다. 하루 ±0.6% 안팎으로 잔잔히
 * 움직이는 `QUIET_BARS`개 뒤에, `crash`면 거래량이 아홉 배로 터지며 14% 내려 저가 근처에서 마감하는 봉을 하나 더 붙인다.
 * 값은 결정적이다(난수 없음).
 */
function dailyBars(crash: boolean): Bar[] {
    const quiet = Array.from({ length: QUIET_BARS }, (_, i) => i).reduce<Bar[]>(
        (bars, i) => {
            const open = bars.at(-1)?.close ?? 100;
            const drift = Math.sin(i / 7) * 0.4 + Math.cos(i / 3) * 0.2;
            const close = Number((open * (1 + drift / 100)).toFixed(2));
            return [
                ...bars,
                {
                    time: FIRST_BAR_TIME + i * SECONDS_PER_DAY,
                    open,
                    high: Number((Math.max(open, close) * 1.004).toFixed(2)),
                    low: Number((Math.min(open, close) * 0.996).toFixed(2)),
                    close,
                    volume: 1_000_000 + (i % 5) * 50_000,
                },
            ];
        },
        []
    );
    if (!crash) return quiet;
    const last = quiet[quiet.length - 1];
    const close = Number((last.close * 0.86).toFixed(2));
    return [
        ...quiet,
        {
            time: last.time + SECONDS_PER_DAY,
            open: last.close,
            high: last.close,
            low: Number((close * 0.995).toFixed(2)),
            close,
            volume: 9_000_000,
        },
    ];
}

/** 일봉 로더(`loadBarsData`)가 돌려주는 모양: 봉과 그 봉으로 계산한 지표. */
function barsData(bars: Bar[]): BarsData {
    return { bars, indicators: calculateIndicators(bars) };
}

const dateOf = (bar: Bar): string =>
    new Date(bar.time * MS_PER_SECOND).toISOString().slice(0, 10);

describe('createMailAlertBatchDeps', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.isMailAlertLaunched.mockReturnValue(false);
    });

    describe('종목 공포 탐욕 기록(loadSymbolFearGreedHistory)', () => {
        it('종목의 일봉 캐시를 읽어 봉마다 한 점씩, 봉과 같은 날짜의 기록을 만든다', async () => {
            const bars = dailyBars(true);
            mocks.loadBarsData.mockResolvedValue(barsData(bars));
            const { sources } = createMailAlertBatchDeps('s', dispatcher);

            const history = await sources.loadSymbolFearGreedHistory?.('NVDA');

            expect(mocks.loadBarsData).toHaveBeenCalledWith('NVDA', '1Day');
            expect(history).toHaveLength(bars.length);
            expect(history?.at(-1)?.date).toBe(dateOf(bars[bars.length - 1]));
        });

        it('거래량이 터지며 급락한 날은 그 종목의 극단적 공포 진입으로 판정된다', async () => {
            const bars = dailyBars(true);
            const sessionDate = dateOf(bars[bars.length - 1]);
            mocks.loadBarsData.mockResolvedValue(barsData(bars));
            const { sources } = createMailAlertBatchDeps('s', dispatcher);

            const result = await loadSymbolFearGreedSources(sources, [
                { symbol: 'NVDA', sessionDate },
            ]);

            expect(result.notReadySymbols.size).toBe(0);
            expect(result.entries.get('NVDA')).toMatchObject({
                zone: 'EXTREME_FEAR',
                date: sessionDate,
            });
            expect(result.entries.get('NVDA')?.score).toBeLessThan(25);
        });

        it('급락이 없던 같은 종목은 극단 구간 진입이 없고, 그날 라벨이 바뀐 구간(탐욕)만 진입으로 나온다', async () => {
            const bars = dailyBars(false);
            const sessionDate = dateOf(bars[bars.length - 1]);
            mocks.loadBarsData.mockResolvedValue(barsData(bars));
            const { sources } = createMailAlertBatchDeps('s', dispatcher);
            const history = await sources.loadSymbolFearGreedHistory?.('NVDA');

            const result = await loadSymbolFearGreedSources(sources, [
                { symbol: 'NVDA', sessionDate },
            ]);

            // 기록은 그 세션까지 왔고(준비됨) 코어는 그날을 극단 구간 진입으로 보지 않는다. 마지막 세션에 라벨이 탐욕으로 바뀌어, 그 구간을
            // 고른 구독자에게는 진입이다.
            expect(result.notReadySymbols.size).toBe(0);
            expect(result.entries.get('NVDA')).toMatchObject({
                zone: 'GREED',
                date: sessionDate,
            });
            expect(
                findExtremeZoneEntryOn(history ?? [], sessionDate)
            ).toBeNull();
        });

        it('일봉이 기대 세션보다 하루 늦으면 판정하지 않고 준비되지 않은 종목으로 둔다', async () => {
            const bars = dailyBars(true);
            const nextSession = new Date(
                (bars[bars.length - 1].time + SECONDS_PER_DAY) * MS_PER_SECOND
            )
                .toISOString()
                .slice(0, 10);
            mocks.loadBarsData.mockResolvedValue(barsData(bars));
            const { sources } = createMailAlertBatchDeps('s', dispatcher);

            const result = await loadSymbolFearGreedSources(sources, [
                { symbol: 'NVDA', sessionDate: nextSession },
            ]);

            expect([...result.notReadySymbols]).toEqual(['NVDA']);
            expect(result.entries.size).toBe(0);
        });
    });

    it('공개 스위치 값과 비밀·발송기를 그대로 싣는다', () => {
        mocks.isMailAlertLaunched.mockReturnValue(true);

        const deps = createMailAlertBatchDeps('the-secret', dispatcher);

        expect(deps.launched).toBe(true);
        expect(deps.secret).toBe('the-secret');
        expect(deps.dispatcher).toBe(dispatcher);
    });

    it('가격대 알림 저장소를 같은 DB 클라이언트로 만들어 싣는다', () => {
        const deps = createMailAlertBatchDeps('s', dispatcher);

        expect(DrizzlePriceAlertRepository).toHaveBeenCalledWith(mocks.db);
        expect(deps.priceAlerts).toEqual({ marker: 'price-alerts' });
    });

    it('가격대·진입 구간 줄의 분석은 맞춤이 아닌 최신 일봉 기술적 분석에서 만든 시각과 본문만 읽는다', async () => {
        const generatedAt = new Date('2026-11-20T01:00:00Z');
        mocks.findLatestShareable.mockResolvedValue(
            new Map([
                [
                    'AAPL',
                    {
                        symbol: 'AAPL',
                        generatedAt,
                        tier: 'member',
                        result: { marker: 'result' },
                    },
                ],
            ])
        );
        const notBefore = new Date('2026-10-28T00:00:00Z');
        const deps = createMailAlertBatchDeps('s', dispatcher);

        const rows = await deps.sources.loadChangeReferences?.(
            ['AAPL', 'MSFT'],
            notBefore
        );

        expect(mocks.findLatestShareable).toHaveBeenCalledWith({
            symbols: ['AAPL', 'MSFT'],
            timeframe: '1Day',
            tab: 'technical',
            notBefore,
        });
        expect(rows).toEqual(
            new Map([['AAPL', { generatedAt, result: { marker: 'result' } }]])
        );
    });

    it('구독자의 등급은 분석 화면과 같은 resolveTierOnly로 읽는다', async () => {
        mocks.resolveTierOnly.mockResolvedValue('pro');
        const deps = createMailAlertBatchDeps('s', dispatcher);

        await expect(deps.resolveTier?.('u-1')).resolves.toBe('pro');
        expect(mocks.resolveTierOnly).toHaveBeenCalledWith('u-1');
    });

    it('비밀이 없으면 null을 그대로 넘긴다(실행이 스스로 멈춘다)', () => {
        expect(createMailAlertBatchDeps(null, dispatcher).secret).toBeNull();
    });

    it('종목 이름은 메일 리포트와 같은 종목 정보 캐시에서 영문명과 한글명을 읽는다', async () => {
        mocks.getAssetInfoStatic.mockResolvedValueOnce({
            name: 'Samsung Electronics',
            koreanName: '삼성전자',
        });
        mocks.getAssetInfoStatic.mockResolvedValueOnce(null);
        const deps = createMailAlertBatchDeps('s', dispatcher);

        await expect(deps.getSymbolNames('005930.KS')).resolves.toEqual({
            name: 'Samsung Electronics',
            koreanName: '삼성전자',
        });
        await expect(deps.getSymbolNames('ZZZZ')).resolves.toBeNull();
        expect(mocks.getAssetInfoStatic).toHaveBeenCalledWith('005930.KS');
    });

    it('보유·관심종목 조회는 각 저장소에 회원 id로 연결한다', async () => {
        mocks.findHoldings.mockResolvedValue([{ symbol: 'MSFT' }]);
        mocks.findWatchlist.mockResolvedValue([{ symbol: 'TSLA' }]);
        const deps = createMailAlertBatchDeps('s', dispatcher);

        await expect(deps.findHoldings('u-1')).resolves.toEqual([
            { symbol: 'MSFT' },
        ]);
        await expect(deps.findWatchlist('u-1')).resolves.toEqual([
            { symbol: 'TSLA' },
        ]);
        expect(mocks.findHoldings).toHaveBeenCalledWith('u-1');
        expect(mocks.findWatchlist).toHaveBeenCalledWith('u-1');
    });

    it('시장 프로필을 알림 시장으로 옮긴다: 미국·한국 주식만, 크립토는 제외', async () => {
        const deps = createMailAlertBatchDeps('s', dispatcher);
        mocks.resolveMarketProfile
            .mockResolvedValueOnce('us-equity')
            .mockResolvedValueOnce('kr-equity')
            .mockResolvedValueOnce('crypto');

        await expect(deps.resolveMarket('AAPL')).resolves.toBe('us');
        await expect(deps.resolveMarket('005930.KS')).resolves.toBe('kr');
        await expect(deps.resolveMarket('BTCUSD')).resolves.toBeNull();
    });

    it('일봉은 종목 페이지와 같은 일봉 로더에서 봉만 꺼낸다', async () => {
        mocks.loadBarsData.mockResolvedValue({
            bars: [{ time: 1 }],
            indicators: {},
        });
        const deps = createMailAlertBatchDeps('s', dispatcher);

        await expect(deps.sources.loadDailyBars('PLTR')).resolves.toEqual([
            { time: 1 },
        ]);
        expect(mocks.loadBarsData).toHaveBeenCalledWith('PLTR', '1Day');
    });

    it('마감 글 국채를 새로 고칠 때 전일 값은 재무부 표에서 새 기준일 바로 앞 행이다', async () => {
        const previousRows: unknown[] = [];
        mocks.refreshCloseTreasury.mockImplementation(
            async (refreshDeps: RefreshTreasuryDeps, article: unknown) => {
                previousRows.push(
                    await refreshDeps.loadPreviousTreasury('2026-12-09')
                );
                return { outcome: 'current', article };
            }
        );
        mocks.fetchTreasuryGovRowBefore.mockResolvedValue({
            date: '2026-12-08',
            year2: 4.1,
            year10: 4.3,
        });

        await createMailAlertBatchDeps(
            's',
            dispatcher
        ).sources.refreshMarketWrapTreasury?.(
            marketArticleRecord(),
            new Date('2026-12-09T22:05:00Z')
        );

        expect(previousRows).toEqual([
            expect.objectContaining({ asOf: '2026-12-08', year10: 4.3 }),
        ]);
        expect(mocks.fetchTreasuryGovRowBefore).toHaveBeenCalledWith(
            '2026-12-09'
        );
    });

    it('공포탐욕 판독은 시장별 허브 캐시의 기록을 읽는다', async () => {
        mocks.fearGreedUs.mockResolvedValue({ history: ['us'] });
        mocks.fearGreedKr.mockResolvedValue({ history: ['kr'] });
        mocks.fearGreedCrypto.mockResolvedValue({ history: ['crypto'] });
        const deps = createMailAlertBatchDeps('s', dispatcher);

        await expect(deps.sources.loadFearGreedHistory('us')).resolves.toEqual([
            'us',
        ]);
        await expect(deps.sources.loadFearGreedHistory('kr')).resolves.toEqual([
            'kr',
        ]);
        await expect(
            deps.sources.loadFearGreedHistory('crypto')
        ).resolves.toEqual(['crypto']);
    });
});
