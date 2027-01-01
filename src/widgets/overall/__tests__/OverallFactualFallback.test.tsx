// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import type { NewsDisplayItem } from '@/shared/lib/types';
import { koMessage } from '@/shared/test-utils/koMessage';
import { OverallFactualFallback } from '@/widgets/overall/OverallFactualFallback';

function makeNewsItem(
    id: string,
    overrides: Partial<NewsDisplayItem> = {}
): NewsDisplayItem {
    return {
        id,
        publishedAt: '2026-05-06T00:00:00.000Z',
        titleEn: `English headline ${id}`,
        titleKo: null,
        sentiment: null,
        category: null,
        bodyKo: null,
        summaryKo: null,
        priceImpact: null,
        url: `https://example.com/${id}`,
        source: 'Example',
        ...overrides,
    };
}

describe('OverallFactualFallback', () => {
    it('renders equity axes and news enrichment state', () => {
        render(
            <OverallFactualFallback
                instrumentKind="stock"
                displayName="Apple Inc. (AAPL)"
                marketProfile="us-equity"
                newsItems={[
                    makeNewsItem('news-1', { sentiment: 'bullish' }),
                    makeNewsItem('news-2'),
                    makeNewsItem('news-3', { sentiment: 'neutral' }),
                ]}
            />
        );

        const section = screen.getByRole('region', {
            name: 'Apple Inc. (AAPL) 종합 분석 데이터 상태',
        });
        expect(section).toHaveTextContent(
            'Apple Inc. (AAPL) 종합 분석은 차트, 뉴스, 펀더멘털, 옵션 및 공포 탐욕 지수를 함께 봅니다.'
        );
        // 티커가 두 번 나오지 않는다 — `displayName`이 이미 `(AAPL)`을 품는데
        // 컴포넌트가 `symbol`을 한 번 더 붙여 `(AAPL) (AAPL)`로 나갔다.
        expect(section).not.toHaveTextContent('(AAPL) (AAPL)');
        expect(section).toHaveTextContent(
            '지금 확인된 최근 뉴스는 3건이고, 이 중 2건은 AI가 분석을 마쳤어요.'
        );
        expect(section).toHaveTextContent(
            koMessage('widgets.overall.OverallFactualFallback.ea75f6')
        );
    });

    it('renders crypto axes without equity-only wording', () => {
        render(
            <OverallFactualFallback
                instrumentKind="crypto"
                displayName="Bitcoin (BTCUSD)"
                marketProfile="crypto"
                newsItems={[makeNewsItem('crypto-1', { sentiment: 'bearish' })]}
            />
        );

        const section = screen.getByRole('region', {
            name: 'Bitcoin (BTCUSD) 종합 분석 데이터 상태',
        });
        expect(section).toHaveTextContent(
            'Bitcoin (BTCUSD) 종합 분석은 차트, 뉴스 및 공포 탐욕 지수를 함께 봅니다.'
        );
        expect(section).not.toHaveTextContent('펀더멘털');
        expect(section).not.toHaveTextContent('옵션');
    });

    /**
     * 회귀 가드(SEO 감사 finding 1, 2026-08-18): 한국 개별주식은 assetClass가
     * 'equity'라 예전 `assetClass` 기반 분기에서는 미국 주식과 똑같이 "옵션"을
     * 노출했다. `marketProfile="kr-equity"`가 descriptor의 tabs whitelist를
     * 물어 옵션 문구를 빼는지 pin한다.
     */
    it('renders kr-equity axes without the options claim', () => {
        render(
            <OverallFactualFallback
                instrumentKind="stock"
                displayName="Samsung Electronics (005930.KS)"
                marketProfile="kr-equity"
                newsItems={[makeNewsItem('kr-1', { sentiment: 'bullish' })]}
            />
        );

        const section = screen.getByRole('region', {
            name: 'Samsung Electronics (005930.KS) 종합 분석 데이터 상태',
        });
        expect(section).toHaveTextContent(
            'Samsung Electronics (005930.KS) 종합 분석은 차트, 뉴스, 펀더멘털 및 공포 탐욕 지수를 함께 봅니다.'
        );
        expect(section).not.toHaveTextContent('옵션');
    });

    it('펀드에는 없는 펀더멘털 분석을 적지 않는다', () => {
        render(
            <OverallFactualFallback
                instrumentKind="etf"
                displayName="SPDR S&P 500 ETF Trust (SPY)"
                marketProfile="us-equity"
                newsItems={[]}
            />
        );

        expect(screen.getByRole('region')).toHaveTextContent(
            'SPDR S&P 500 ETF Trust (SPY) 종합 분석은 차트, 뉴스, 옵션 및 공포 탐욕 지수를 함께 봅니다.'
        );
    });

    it('renders an honest empty news state', () => {
        render(
            <OverallFactualFallback
                instrumentKind="stock"
                displayName="Apple Inc. (AAPL)"
                marketProfile="us-equity"
                newsItems={[]}
            />
        );

        const section = screen.getByRole('region', {
            name: 'Apple Inc. (AAPL) 종합 분석 데이터 상태',
        });
        expect(section).toHaveTextContent(
            koMessage('widgets.overall.OverallFactualFallback.3a92a1')
        );
        expect(section).not.toHaveTextContent('지금 확인된 최근 뉴스는');
    });
});
