import type {
    CalendarRow,
    MarketArticleNarrative,
    MarketArticleSource,
    QuoteRow,
    UsCloseSnapshotV1,
} from '../../model';

/**
 * 2026-12-09 미국 장 마감 스냅샷 픽스처. 모양은 plan §1-1과 같고, 시세·등락률은 운영에서 오는 형태(소수 둘째 자리로
 * 반올림하기 **전**의 부동소수)를 일부러 섞었다 — 반올림 단계가 빠지면 표시 문구가 깨지는지 시험하려는 것이다.
 */

const quote = (
    symbol: string,
    nameKo: string,
    price: number,
    changePct: number
): QuoteRow => ({
    symbol,
    nameKo,
    price,
    changePct,
    asOf: '2026-12-09T21:00:00.000Z',
});

export const FIXTURE_INDICES: QuoteRow[] = [
    quote('GSPC', '미국 대형주 500', 6071.1700000000001, 0.0312000000000001),
    quote('DJI', '다우 산업지수', 44123.4, -0.2143000000000001),
    quote('IXIC', '나스닥 종합', 19902.8099999999999, 0.159999),
    quote('VIX', '공포지수', 14.6299999999999, -1.2899999999999),
    quote('RUT', '러셀 2000', 2343.5699999999997, 0.7821428571428571),
];

export const FIXTURE_SECTORS: QuoteRow[] = [
    quote('XLK', '기술', 241.8, 0.4511111111111111),
    quote('XLF', '금융', 52.43, -0.3399999999999999),
    quote('XLE', '에너지', 94.12, -0.9127450980392157),
];

export const FIXTURE_ECONOMIC_ROW: CalendarRow = {
    date: '2026-12-09T13:30:00.000Z',
    event: 'Core CPI MoM',
    nameKo: '근원 소비자물가지수(전월 대비)',
    impact: 'High',
    actual: 0.3,
    estimate: 0.28,
    previous: 0.26,
    unit: '%',
    interpretationKo: '예상보다 조금 높게 나왔어요.',
};

export const FIXTURE_SOURCES: MarketArticleSource[] = [
    {
        id: 'news-1',
        publisher: 'Reuters',
        url: 'https://example.com/news/1',
        publishedAt: '2026-12-09T20:12:00.000Z',
        titleKo: '미국 증시, 물가 지표 이후 혼조',
        summaryKo:
            '근원 물가가 예상을 소폭 웃돌았지만 지수는 큰 변동이 없었다.',
    },
    {
        id: 'news-2',
        publisher: 'CNBC',
        url: 'https://example.com/news/2',
        publishedAt: '2026-12-09T19:40:00.000Z',
        titleKo: '소형주 강세, 러셀 2000 상승',
        summaryKo: '금리 하락 기대로 소형주가 대형주보다 강했다.',
    },
];

export function buildUsCloseSnapshot(
    overrides: Partial<UsCloseSnapshotV1> = {}
): UsCloseSnapshotV1 {
    return {
        schemaVersion: 1,
        market: 'us',
        kind: 'close',
        sessionDate: '2026-12-09',
        earlyClose: false,
        collectedAt: '2026-12-09T21:24:11.482Z',
        indices: FIXTURE_INDICES,
        sectors: FIXTURE_SECTORS,
        assets: [quote('GCUSD', '금', 4021.3, 0.62)],
        treasury: {
            asOf: '2026-12-09',
            year2: 4.12,
            year10: 4.38,
            prevYear2: 4.15,
            prevYear10: 4.4,
            source: 'treasury.gov',
        },
        releasedToday: [FIXTURE_ECONOMIC_ROW],
        nextSession: {
            date: '2026-12-10',
            economic: [],
            earnings: [
                {
                    symbol: 'COST',
                    nameKo: '코스트코',
                    timing: 'amc',
                    epsEstimated: 4.95,
                },
            ],
            exDividends: [{ symbol: 'OXY', nameKo: '옥시덴탈', amount: 0.24 }],
        },
        briefing: {
            summary: '대형주는 보합, 소형주는 강세예요.',
            generatedAt: '2026-12-09T21:05:00.000Z',
            afterClose: true,
        },
        newsDigest: {
            currentDriverKo: '물가 지표와 금리 기대',
            keyEventsKo: ['근원 CPI 발표'],
        },
        news: FIXTURE_SOURCES,
        missing: [],
        ...overrides,
    };
}

export const FIXTURE_NARRATIVE: MarketArticleNarrative = {
    summary:
        '9일 미국 증시는 대형주가 보합권에서 마감했고 소형주가 상대적으로 강했어요. 근원 물가 발표 이후에도 지수 변동은 크지 않았어요.',
    paragraphs: [
        {
            topic: 'drivers',
            body: '로이터는 근원 물가가 예상을 소폭 웃돌았지만 시장 반응은 제한적이었다고 보도했어요.',
            sourceIds: ['news-1'],
        },
        {
            topic: 'sectors_stocks',
            body: '기술 섹터가 오르고 에너지 섹터가 내렸어요. 소형주 지수도 상승했어요.',
            sourceIds: ['news-2'],
        },
        {
            topic: 'next_session',
            body: '다음 거래일에는 코스트코가 장 마감 후 실적을 발표할 예정이에요.',
            sourceIds: [],
        },
    ],
};
