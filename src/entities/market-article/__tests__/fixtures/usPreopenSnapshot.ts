import type {
    CalendarRow,
    MarketArticleNarrative,
    MarketArticleSource,
    QuoteRow,
    UsPreopenSnapshotV1,
} from '../../model';
import { FIXTURE_EXPECTATIONS } from './usCloseSnapshot';

/**
 * 2026-12-10 미국 장 시작 전 스냅샷 픽스처(EST, 개장 14:30 UTC, 만든 때 13:20 UTC). 선물 시세는 운영에서 오는 형태(반올림하기
 * **전**의 부동소수)를 섞었다.
 */

const future = (
    symbol: string,
    nameKo: string,
    price: number,
    changePct: number
): QuoteRow => ({
    symbol,
    nameKo,
    price,
    changePct,
    asOf: '2026-12-10T13:15:00.000Z',
});

export const FIXTURE_FUTURES: QuoteRow[] = [
    future('ES=F', 'S&P 500 선물', 6080.2500000001, 0.3012345),
    future('NQ=F', '나스닥 100 선물', 21650.75, 0.4511111111),
    future('YM=F', '다우 선물', 44200, -0.0312),
    future('RTY=F', '러셀 2000 선물', 2351.9, 0.1999999),
];

/** 한국 시간 밤 10시 30분(22:30)에 발표되는 지표: 13:30 UTC = 8:30 ET. */
export const FIXTURE_TODAY_ECONOMIC_ROW: CalendarRow = {
    date: '2026-12-10T13:30:00.000Z',
    event: 'Initial Jobless Claims',
    nameKo: '신규 실업수당 청구 건수',
    impact: 'High',
    actual: null,
    estimate: 225,
    previous: 224,
    unit: 'K',
    interpretationKo: null,
};

export const FIXTURE_PREOPEN_SOURCES: MarketArticleSource[] = [
    {
        id: 'news-1',
        publisher: 'Reuters',
        url: 'https://example.com/news/10',
        publishedAt: '2026-12-10T11:05:00.000Z',
        titleKo: '미국 선물, 고용 지표 앞두고 소폭 상승',
        summaryKo: '투자자들이 오늘 발표될 실업수당 청구 건수를 기다리고 있다.',
    },
];

export function buildUsPreopenSnapshot(
    overrides: Partial<UsPreopenSnapshotV1> = {}
): UsPreopenSnapshotV1 {
    return {
        schemaVersion: 1,
        market: 'us',
        kind: 'preopen',
        sessionDate: '2026-12-10',
        earlyClose: false,
        collectedAt: '2026-12-10T13:20:00.000Z',
        futures: FIXTURE_FUTURES,
        today: {
            date: '2026-12-10',
            economic: [FIXTURE_TODAY_ECONOMIC_ROW],
            earnings: [
                {
                    symbol: 'ORCL',
                    nameKo: '오라클',
                    timing: 'bmo',
                    epsEstimated: 1.47,
                },
            ],
            exDividends: [],
        },
        previousClose: {
            sessionDate: '2026-12-09',
            title: '12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승',
            path: '/market/daily/us/2026-12-09',
        },
        expectations: FIXTURE_EXPECTATIONS,
        news: FIXTURE_PREOPEN_SOURCES,
        missing: ['premarket'],
        ...overrides,
    };
}

/** 서술 두 단락(요약 포함 공백 뺀 250자 이상). */
export const FIXTURE_PREOPEN_NARRATIVE: MarketArticleNarrative = {
    summary:
        'S&P 500 선물은 전 거래일 종가보다 0.30% 높게 거래되고 있어요. 오늘은 한국 시간 밤 10시 30분에 신규 실업수당 청구 건수가 발표돼요.',
    paragraphs: [
        {
            topic: 'overnight_futures',
            body: 'S&P 500 선물은 0.30% 높고 나스닥 100 선물은 0.45% 높게 거래되고 있어요. 다우 선물은 0.03% 낮고 러셀 2000 선물은 0.20% 높아요. 로이터는 투자자들이 오늘 발표될 실업수당 청구 건수를 기다리고 있다고 전했어요. 전 거래일에는 S&P 500이 보합으로 마감했어요.',
            sourceIds: ['news-1'],
        },
        {
            topic: 'today_schedule',
            body: '오늘은 한국 시간 밤 10시 30분에 신규 실업수당 청구 건수가 발표될 예정이에요. 예상은 225K이고 이전 값은 224K예요. 오라클은 장 시작 전에 실적을 내놓을 예정이고 예상 주당순이익은 1.47달러예요. 발표 결과는 아직 알 수 없어요.',
            sourceIds: [],
        },
    ],
};
