import type { MarketNewsRow } from '@/entities/market-news/model';

/** 발언 매칭 테스트용 기사 행. 기본값은 Reuters의 영문 기사다. */
export function remarkNewsRow(
    index: number,
    overrides: Partial<MarketNewsRow> = {}
): MarketNewsRow {
    return {
        id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        publishedAt: '2026-12-09T15:00:00.000Z',
        titleEn: `Headline ${index}`,
        titleKo: `헤드라인 ${index}`,
        sentiment: 'neutral',
        category: 'macro',
        bodyKo: null,
        summaryKo: `요약 ${index}`,
        priceImpact: 'low',
        url: `https://example.com/news/${index}`,
        source: 'Reuters',
        bodyEn: null,
        symbol: '__NEWS_GENERAL__',
        tickers: [],
        analyzedAt: new Date('2026-12-09T15:10:00Z'),
        ...overrides,
    };
}
