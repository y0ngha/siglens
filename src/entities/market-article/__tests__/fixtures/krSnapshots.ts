import type {
    CalendarRow,
    KrCloseSnapshotV1,
    KrInvestorFlowRow,
    KrPreopenSnapshotV1,
    MarketArticleNarrative,
    MarketArticleSource,
    QuoteRow,
    SnapshotUsOvernight,
} from '../../model';

/**
 * 2026-12-11(금) 한국 장 마감·개장 전 스냅샷 픽스처. 시세·등락률은 운영에서 오는 형태(소수 둘째 자리로 반올림하기 **전** 값은
 * 수집 단계가 이미 반올림한 뒤라 여기서는 반올림된 값)를 쓴다.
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
    asOf: '2026-12-11T06:30:00.000Z',
});

export const KR_FIXTURE_INDICES: QuoteRow[] = [
    quote('KS11', '코스피', 2543.21, 1.2),
    quote('KQ11', '코스닥', 812.34, -0.8),
];

export const KR_FIXTURE_FX: QuoteRow[] = [
    quote('USDKRW', '원/달러', 1452.3, 0.31),
];

export const KR_FIXTURE_SECTORS: QuoteRow[] = [
    quote('091160.KS', '반도체', 41250, 2.15),
    quote('091170.KS', '은행', 15320, -0.62),
    quote('305720.KS', '2차전지', 9840, 0.1),
];

/** 2026-12-11 코스피·코스닥 투자자별 순매수(억원). */
export const KR_FIXTURE_FLOWS: KrInvestorFlowRow[] = [
    {
        market: 'kospi',
        sessionDate: '2026-12-11',
        foreignNet: -17931,
        institutionNet: -4418,
        individualNet: 16843,
    },
    {
        market: 'kosdaq',
        sessionDate: '2026-12-11',
        foreignNet: 512,
        institutionNet: -230,
        individualNet: -310,
    },
];

/** 정규장 마지막 체결(15:45 KST)의 코스피 200 선물. */
export const KR_FIXTURE_FUTURES: QuoteRow[] = [
    {
        symbol: 'KS200FUT',
        nameKo: '코스피 200 선물',
        price: 773.8,
        changePct: -5.52,
        asOf: '2026-12-11T06:45:00.000Z',
    },
];

export const KR_FIXTURE_US_OVERNIGHT: SnapshotUsOvernight = {
    sessionDate: '2026-12-10',
    title: '12월 10일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승',
    path: '/market/daily/us/2026-12-10',
    rows: [
        quote('GSPC', '미국 대형주 500', 6071.17, 0.03),
        quote('IXIC', '나스닥 종합', 19902.81, 0.16),
        quote('DJI', '다우 산업지수', 44123.4, -0.21),
    ],
};

export const KR_FIXTURE_ECONOMIC_ROW: CalendarRow = {
    date: '2026-12-11T00:00:00.000Z',
    event: 'Unemployment Rate',
    nameKo: '실업률',
    impact: 'Medium',
    actual: 2.6,
    estimate: 2.7,
    previous: 2.7,
    unit: '%',
    interpretationKo: '예상보다 낮게 나왔어요.',
};

export const KR_FIXTURE_NEXT_ROW: CalendarRow = {
    date: '2026-12-14T00:30:00.000Z',
    event: 'Trade Balance',
    nameKo: '무역수지',
    impact: 'High',
    actual: null,
    estimate: 55,
    previous: 48,
    unit: '억 달러',
    interpretationKo: null,
};

export const KR_FIXTURE_SOURCES: MarketArticleSource[] = [
    {
        id: 'news-1',
        publisher: '연합뉴스',
        url: 'https://example.com/kr-1',
        publishedAt: '2026-12-11T05:10:00.000Z',
        titleKo: '코스피, 외국인 매수에 상승 마감',
        summaryKo: '코스피가 반도체 업종 강세에 힘입어 올랐다고 전했어요.',
    },
    {
        id: 'news-2',
        publisher: '한국경제',
        url: 'https://example.com/kr-2',
        publishedAt: '2026-12-11T04:40:00.000Z',
        titleKo: '코스닥은 바이오 약세에 하락',
        summaryKo: '코스닥이 바이오 업종 부진에 내렸다고 보도했어요.',
    },
];

export function buildKrCloseSnapshot(
    overrides: Partial<KrCloseSnapshotV1> = {}
): KrCloseSnapshotV1 {
    return {
        schemaVersion: 1,
        market: 'kr',
        kind: 'close',
        sessionDate: '2026-12-11',
        collectedAt: '2026-12-11T06:55:00.000Z',
        indices: KR_FIXTURE_INDICES,
        fx: KR_FIXTURE_FX,
        sectors: KR_FIXTURE_SECTORS,
        usOvernight: KR_FIXTURE_US_OVERNIGHT,
        releasedToday: [KR_FIXTURE_ECONOMIC_ROW],
        nextSession: { date: '2026-12-14', economic: [KR_FIXTURE_NEXT_ROW] },
        briefing: null,
        newsDigest: null,
        news: KR_FIXTURE_SOURCES,
        missing: [],
        ...overrides,
    };
}

export function buildKrPreopenSnapshot(
    overrides: Partial<KrPreopenSnapshotV1> = {}
): KrPreopenSnapshotV1 {
    return {
        schemaVersion: 1,
        market: 'kr',
        kind: 'preopen',
        sessionDate: '2026-12-11',
        collectedAt: '2026-12-10T23:05:00.000Z',
        fx: KR_FIXTURE_FX,
        usOvernight: KR_FIXTURE_US_OVERNIGHT,
        today: { date: '2026-12-11', economic: [KR_FIXTURE_ECONOMIC_ROW] },
        previousClose: {
            sessionDate: '2026-12-10',
            title: '12월 10일 코스피 마감: 코스피 0.50% 하락',
            path: '/market/daily/kr/2026-12-10',
        },
        news: KR_FIXTURE_SOURCES,
        missing: [],
        ...overrides,
    };
}

/** 한국 글 서술 픽스처: 요약 40자 이상, 단락 3개, 공백 뺀 서술 400자 이상. */
export const KR_LONG_NARRATIVE: MarketArticleNarrative = {
    summary:
        '11일 코스피는 반도체 업종이 오르며 1.20% 상승 마감했어요. 코스닥은 0.80% 내렸어요. 원/달러 환율은 0.31% 올랐어요.',
    paragraphs: [
        {
            topic: 'drivers',
            body: '연합뉴스는 코스피가 반도체 업종 강세에 힘입어 올랐다고 전했어요. 한국경제는 코스닥이 바이오 업종 부진에 내렸다고 보도했어요. 지수는 장 초반부터 오름세를 이어 갔고 마감 무렵에도 큰 변동은 없었어요. 거래는 비교적 차분하게 이어졌어요.',
            sourceIds: ['news-1', 'news-2'],
        },
        {
            topic: 'sectors_stocks',
            body: '반도체 섹터 ETF는 2.15% 올랐고 은행 섹터 ETF는 0.62% 내렸어요. 2차전지 섹터 ETF는 0.10% 올라 보합권이었어요. 섹터별로 방향이 갈리면서 지수 안에서도 온도 차가 있었어요. 환율은 1,452.30원으로 전일보다 0.31% 올랐어요. 환율 움직임은 지수의 방향과 별개로 오르내렸어요.',
            sourceIds: [],
        },
        {
            topic: 'next_session',
            body: '다음 거래일인 12월 14일에는 무역수지가 발표될 예정이에요. 예상은 55억 달러이고 이전은 48억 달러예요. 간밤 미국 증시는 나스닥이 0.16% 올라 마감했어요. 발표 일정은 시장 참가자들이 미리 확인해 두면 좋아요. 이날 발표되는 지표의 예상과 이전 값은 표에 정리해 두었어요.',
            sourceIds: [],
        },
    ],
};
