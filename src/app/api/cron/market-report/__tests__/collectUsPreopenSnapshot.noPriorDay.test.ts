import type { EconomicCalendarEventWithAnalysis } from '@/entities/economy/model';
import type { MarketNewsRow } from '@/entities/market-news/model';
import {
    collectUsPreopenSnapshot,
    type PreopenCollectDeps,
    type PreopenCollectInput,
} from '../collectUsPreopenSnapshot';

/** 전 거래일을 탐색 상한 안에서 못 찾는 상황(휴장이 길게 이어진 때)을 만든다. */
vi.mock('@/shared/api/market/usSessionClock', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/api/market/usSessionClock')
    >()),
    previousTradingEtDay: () => null,
}));

const INPUT: PreopenCollectInput = {
    sessionDate: '2026-12-10',
    earlyClose: false,
    now: new Date('2026-12-10T13:20:11.482Z'),
};

const WALLER_SPEECH_YESTERDAY: EconomicCalendarEventWithAnalysis = {
    date: '2026-12-09 15:00:00',
    event: 'Fed Waller Speech',
    impact: 'Medium',
    actual: null,
    estimate: null,
    previous: null,
    unit: '',
    sentiment: null,
    summaryKo: null,
    interpretationKo: null,
    analyzedAt: null,
};

const WALLER_ROW: MarketNewsRow = {
    id: '00000000-0000-4000-8000-000000000009',
    publishedAt: '2026-12-10T10:00:00Z',
    titleEn: 'Fed Waller says rates can fall',
    titleKo: '헤드라인',
    sentiment: 'neutral',
    category: 'macro',
    bodyKo: null,
    summaryKo: '월러 이사가 금리를 말했어요.',
    priceImpact: 'low',
    url: 'https://example.com/news/9',
    source: 'Reuters',
    bodyEn: null,
    symbol: '__NEWS_GENERAL__',
    tickers: [],
    analyzedAt: new Date('2026-12-10T12:40:00Z'),
};

const FUTURES = new Map(
    ['ES=F', 'NQ=F', 'YM=F', 'RTY=F'].map(symbol => [
        symbol,
        { price: 100, changePct: 0.1, timeIso: '2026-12-10T13:12:00.000Z' },
    ])
);

function makeDeps(
    overrides: Partial<PreopenCollectDeps> = {}
): PreopenCollectDeps {
    return {
        ingestGeneralNews: vi.fn().mockResolvedValue({ status: 'done' }),
        getFuturesQuotes: vi.fn().mockResolvedValue(FUTURES),
        getPremarketQuotes: vi.fn().mockResolvedValue(new Map()),
        readPreviousClose: vi.fn().mockResolvedValue(null),
        getCalendar: vi.fn().mockResolvedValue([WALLER_SPEECH_YESTERDAY]),
        resolveEventLabels: vi.fn().mockResolvedValue({}),
        loadScheduleCalendar: vi.fn().mockResolvedValue({
            date: '2026-12-10',
            earnings: [],
            exDividends: [],
        }),
        listGeneralNews: vi.fn().mockResolvedValue([WALLER_ROW]),
        readExpectations: vi.fn().mockResolvedValue(null),
        findPreviousClose: vi.fn().mockResolvedValue(null),
        readActiveIssues: vi.fn().mockResolvedValue([]),
        ...overrides,
    };
}

describe('collectUsPreopenSnapshot: 전 거래일을 못 찾을 때', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('밤사이 실적을 읽지 않고 못 모은 항목으로도 적지 않는다', async () => {
        const readEarningsOutcomes = vi.fn().mockResolvedValue([]);

        const snapshot = await collectUsPreopenSnapshot(
            INPUT,
            makeDeps({ readEarningsOutcomes })
        );

        expect(readEarningsOutcomes).not.toHaveBeenCalled();
        expect('overnightEarnings' in snapshot).toBe(false);
        expect(snapshot.missing).not.toContain('overnightEarnings');
    });

    it('전 거래일 일정을 모르니 발언 대상은 오늘 일정과 고정 인물뿐이다', async () => {
        const snapshot = await collectUsPreopenSnapshot(INPUT, makeDeps());

        expect('remarks' in snapshot).toBe(false);
    });
});
