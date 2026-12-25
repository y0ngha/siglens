vi.mock('server-only', () => ({}));

const mocks = vi.hoisted(() => ({ getYahooChartQuotes: vi.fn() }));

vi.mock('@/shared/api/yahoo/yahooChartQuote', () => ({
    getYahooChartQuotes: mocks.getYahooChartQuotes,
}));

import type { MarketSummaryData } from '@y0ngha/siglens-core';
import {
    closedUsSession,
    overlayOfficialClose,
} from '../api/officialSummaryClose';

const at = (iso: string): Date => new Date(iso);
const ms = (iso: string): number => Date.parse(iso);

describe('closedUsSession', () => {
    it('장중에는 없다(개장 정각과 마감 1분 전)', () => {
        expect([
            closedUsSession('us', at('2026-12-09T14:30:00Z')),
            closedUsSession('us', at('2026-12-09T20:59:00Z')),
        ]).toEqual([null, null]);
    });

    it('마감부터 40분까지는 공식값이 되기까지 남은 초를 낸다', () => {
        expect([
            closedUsSession('us', at('2026-12-09T21:00:00Z')),
            closedUsSession('us', at('2026-12-09T21:39:59Z')),
            closedUsSession('us', at('2026-12-09T21:40:00Z')),
        ]).toEqual([
            {
                closeAtMs: ms('2026-12-09T21:00:00Z'),
                secondsUntilOfficial: 2400,
            },
            { closeAtMs: ms('2026-12-09T21:00:00Z'), secondsUntilOfficial: 1 },
            { closeAtMs: ms('2026-12-09T21:00:00Z') },
        ]);
    });

    it('주말·휴장일·개장 전에는 직전 거래일의 마감이다', () => {
        expect(
            [
                '2026-12-12T18:00:00Z',
                '2026-12-14T13:00:00Z',
                '2026-12-25T18:00:00Z',
            ].map(iso => closedUsSession('us', at(iso))?.closeAtMs)
        ).toEqual([
            ms('2026-12-11T21:00:00Z'),
            ms('2026-12-11T21:00:00Z'),
            ms('2026-12-24T18:00:00Z'),
        ]);
    });

    it('반장일은 13:00 ET 마감이다', () => {
        expect(closedUsSession('us', at('2026-11-27T18:10:00Z'))).toEqual({
            closeAtMs: ms('2026-11-27T18:00:00Z'),
            secondsUntilOfficial: 1800,
        });
    });

    it('미국이 아닌 대시보드는 없다', () => {
        expect([
            closedUsSession('kr', at('2026-12-12T18:00:00Z')),
            closedUsSession('crypto', at('2026-12-12T18:00:00Z')),
        ]).toEqual([null, null]);
    });
});

const SUMMARY: MarketSummaryData = {
    indices: [
        {
            symbol: 'GSPC',
            fmpSymbol: '^GSPC',
            displayName: 'S&P 500',
            koreanName: 'S&P 500',
            price: 6000,
            changesPercentage: 0.5,
        },
        {
            symbol: 'IXIC',
            fmpSymbol: '^IXIC',
            displayName: 'NASDAQ',
            koreanName: '나스닥',
            price: 20000,
            changesPercentage: 0.5,
        },
    ],
    sectors: [
        {
            symbol: 'XLK',
            sectorName: 'Technology',
            koreanName: '기술',
            price: 200,
            changesPercentage: 1,
        },
    ],
};

const CLOSE_AT_MS = ms('2026-12-09T21:00:00Z');
const NOW = at('2026-12-09T23:00:00Z');
const timeIso = '2026-12-09T21:30:00.000Z';

describe('overlayOfficialClose', () => {
    beforeEach(() => {
        mocks.getYahooChartQuotes.mockReset();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('지수와 섹터 행의 가격·등락률을 공식 종가로 덮는다', async () => {
        mocks.getYahooChartQuotes.mockResolvedValue(
            new Map([
                ['^GSPC', { price: 6003, changePct: 0.55, timeIso }],
                ['^IXIC', { price: 20000, changePct: 0.5, timeIso }],
                ['XLK', { price: 201, changePct: 1.5, timeIso }],
            ])
        );

        const result = await overlayOfficialClose(SUMMARY, CLOSE_AT_MS, NOW);

        expect(mocks.getYahooChartQuotes).toHaveBeenCalledWith(
            ['^GSPC', '^IXIC', 'XLK'],
            NOW
        );
        expect(result.settled).toBe(true);
        expect(result.summary.indices[0]).toMatchObject({
            price: 6003,
            changesPercentage: 0.55,
        });
        expect(result.summary.sectors[0]).toMatchObject({
            price: 201,
            changesPercentage: 1.5,
        });
    });

    it('모두 확인되면 로그를 남기지 않는다', async () => {
        const warn = vi.spyOn(console, 'warn');
        mocks.getYahooChartQuotes.mockResolvedValue(
            new Map([
                ['^GSPC', { price: 6000, changePct: 0.5, timeIso }],
                ['^IXIC', { price: 20000, changePct: 0.5, timeIso }],
                ['XLK', { price: 200, changePct: 1, timeIso }],
            ])
        );

        await overlayOfficialClose(SUMMARY, CLOSE_AT_MS, NOW);

        expect(warn).not.toHaveBeenCalled();
    });

    it.each([
        ['하나만 확인 못 해도', null],
        ['하나만 어긋나도', { price: 25000, changePct: 0.5, timeIso }],
    ])('지수 %s 확정이 아니다', async (_label, nasdaq) => {
        mocks.getYahooChartQuotes.mockResolvedValue(
            new Map([
                ['^GSPC', { price: 6000, changePct: 0.5, timeIso }],
                ['^IXIC', nasdaq],
            ])
        );

        const result = await overlayOfficialClose(SUMMARY, CLOSE_AT_MS, NOW);

        expect(result.settled).toBe(false);
    });

    it('확인 못 한 행과 어긋난 행은 FMP 값을 남기고 심볼을 한 줄로 적는다', async () => {
        const warn = vi.spyOn(console, 'warn');
        mocks.getYahooChartQuotes.mockResolvedValue(
            new Map([['^IXIC', { price: 25000, changePct: 0.5, timeIso }]])
        );

        const result = await overlayOfficialClose(SUMMARY, CLOSE_AT_MS, NOW);

        expect(result).toEqual({ summary: SUMMARY, settled: false });
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledWith(
            '[market-summary] official close not applied, keeping FMP: ^GSPC, XLK, ^IXIC fmp 20000 yahoo 25000'
        );
    });

    it('Yahoo를 못 읽으면 FMP 요약 그대로다', async () => {
        mocks.getYahooChartQuotes.mockRejectedValue(new Error('yahoo'));

        expect(await overlayOfficialClose(SUMMARY, CLOSE_AT_MS, NOW)).toEqual({
            summary: SUMMARY,
            settled: false,
        });
    });

    it('4초가 되기 전에 온 답은 쓴다', async () => {
        vi.useFakeTimers();
        const answer = Promise.withResolvers<Map<string, unknown>>();
        mocks.getYahooChartQuotes.mockReturnValue(answer.promise);

        const pending = overlayOfficialClose(SUMMARY, CLOSE_AT_MS, NOW);
        await vi.advanceTimersByTimeAsync(3_900);
        answer.resolve(
            new Map([['^GSPC', { price: 6003, changePct: 0.55, timeIso }]])
        );

        expect((await pending).summary.indices[0].price).toBe(6003);
    });

    it('Yahoo가 4초 안에 답하지 않으면 기다리지 않고 FMP 요약을 쓴다', async () => {
        vi.useFakeTimers();
        mocks.getYahooChartQuotes.mockReturnValue(new Promise(() => {}));

        const pending = overlayOfficialClose(SUMMARY, CLOSE_AT_MS, NOW);
        await vi.advanceTimersByTimeAsync(4_000);

        await expect(pending).resolves.toEqual({
            summary: SUMMARY,
            settled: false,
        });
    });

    it('섹터만 못 덮었으면 지수는 공식 종가다', async () => {
        mocks.getYahooChartQuotes.mockResolvedValue(
            new Map([
                ['^GSPC', { price: 6000, changePct: 0.5, timeIso }],
                ['^IXIC', { price: 20000, changePct: 0.5, timeIso }],
            ])
        );

        const result = await overlayOfficialClose(SUMMARY, CLOSE_AT_MS, NOW);

        expect(result.settled).toBe(true);
    });
});
