import type {
    CalendarRow,
    MarketArticleNarrative,
    MarketArticleSource,
    QuoteRow,
    UsCloseSnapshotV1,
    UsCloseSnapshotV2,
    UsCloseSnapshotV3,
    SnapshotActiveIssue,
    SnapshotExpectations,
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

const withSameTime = (row: QuoteRow, pct: number): QuoteRow => ({
    ...row,
    vsPrevSameTimePct: pct,
});

/** v2 자산 표: 금(+같은 시각 대비)과 `macro_snapshots`에서 온 새 자산 여섯 개(운영 형태의 반올림 전 부동소수 포함). */
export const FIXTURE_V2_ASSETS: QuoteRow[] = [
    withSameTime(quote('GCUSD', '금', 4021.3, 0.62), 0.53),
    withSameTime(quote('^NDX', '나스닥 100', 21500.5, 0.16), 0.4696),
    withSameTime(quote('CL=F', 'WTI', 58.2, -1.4), -1.3559322033898304),
    withSameTime(quote('NG=F', '천연가스', 3.45, 2.1), 4.55),
    // 같은 시각 비교 값이 없는 행(전 거래일 슬롯 결측).
    quote('DX-Y.NYB', '달러 인덱스', 104.25, 0.1),
    withSameTime(quote('KRW=X', '원/달러', 1432.5, -0.2), -0.52),
    withSameTime(quote('BTCUSD', '비트코인', 101250.75, 1.8), 1.25),
];

/** 스냅샷 v2 픽스처: v1과 같은 값에 지수·자산의 같은 시각 대비가 붙고 자산이 늘었다. */
export function buildUsCloseSnapshotV2(
    overrides: Partial<UsCloseSnapshotV2> = {}
): UsCloseSnapshotV2 {
    const v1 = buildUsCloseSnapshot();
    return {
        ...v1,
        schemaVersion: 2,
        indices: [
            withSameTime(FIXTURE_INDICES[0], 0.35),
            ...FIXTURE_INDICES.slice(1),
        ],
        assets: FIXTURE_V2_ASSETS,
        ...overrides,
    };
}

/** 스냅샷 v3 픽스처에 싣는 시장 기대: 다음 FOMC 선물·예측시장 줄과 CPI 예측시장 줄. */
export const FIXTURE_EXPECTATIONS: SnapshotExpectations = {
    asOf: '2026-12-09T21:00:00.000Z',
    rows: [
        {
            meaning: { kind: 'fomc', date: '2027-01-27' },
            sourceKind: 'futures',
            reflection: 'largely',
            outcomes: [
                { label: { kind: 'fed', steps: -1, over: false }, pct: 20 },
                { label: { kind: 'fed', steps: 0, over: false }, pct: 80 },
            ],
            asOf: '2026-12-09T21:00:00.000Z',
        },
        {
            meaning: { kind: 'fomc', date: '2027-01-27' },
            sourceKind: 'prediction_market',
            reflection: null,
            outcomes: [
                { label: { kind: 'fed', steps: -1, over: false }, pct: 15 },
                { label: { kind: 'fed', steps: 0, over: false }, pct: 85 },
            ],
            asOf: '2026-12-09T21:00:00.000Z',
        },
        {
            meaning: { kind: 'macro', series: 'cpi', period: '2026-11' },
            sourceKind: 'prediction_market',
            reflection: null,
            outcomes: [
                {
                    label: {
                        kind: 'bounds',
                        lower: 0.2,
                        upper: 0.3,
                        unit: '%',
                    },
                    pct: 55,
                },
                {
                    label: {
                        kind: 'bounds',
                        lower: 0.3,
                        upper: null,
                        unit: '%',
                    },
                    pct: 30,
                },
            ],
            asOf: '2026-12-09T21:00:00.000Z',
        },
    ],
};

/** 글에 박제된 활성 이슈 픽스처(3건). */
export const FIXTURE_ACTIVE_ISSUES: SnapshotActiveIssue[] = [
    {
        slug: 'fomc-rate-decision-20261209',
        title: '연준 금리 결정을 앞두고 시장이 숨을 죽이고 있어요',
        summary: '연준이 이번 주 금리를 동결할지 시장이 지켜보고 있어요.',
        topic: 'monetary_policy',
        firstSeenAt: '2026-12-08T13:00:00.000Z',
    },
    {
        slug: 'us-cpi-surprise-20261209',
        title: '근원 물가가 예상을 웃돌았어요',
        summary: '11월 근원 소비자물가가 시장 예상보다 높게 나왔어요.',
        topic: 'macro_surprise',
        firstSeenAt: '2026-12-09T13:30:00.000Z',
    },
    {
        slug: 'megacap-earnings-20261208',
        title: '대형 기술주 실적이 시장을 끌고 있어요',
        summary: '대형 기술주의 실적 기대가 지수를 받치고 있어요.',
        topic: 'megacap',
        firstSeenAt: '2026-12-08T20:00:00.000Z',
    },
];

/** 스냅샷 v3 픽스처: v2와 같은 값에 글 쓰는 시점의 시장 기대가 붙는다. */
export function buildUsCloseSnapshotV3(
    overrides: Partial<UsCloseSnapshotV3> = {}
): UsCloseSnapshotV3 {
    const { schemaVersion: _version, ...v2 } = buildUsCloseSnapshotV2();
    return {
        ...v2,
        schemaVersion: 3,
        expectations: FIXTURE_EXPECTATIONS,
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
