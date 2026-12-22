import { render, screen, within } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import type { HomeAnalysisCard } from '../../_lib/loadHomeAnalysisCards';
import { HomeAnalysisCards } from '../HomeAnalysisCards';

const card = (symbol: string): HomeAnalysisCard => ({
    symbol,
    marketProfile: 'us-equity',
    facts: {
        lastClose: 10,
        changePercent: 0,
        recentPercent: null,
        monthPercent: null,
        pctFromYearHigh: 0,
        pctAboveYearLow: 0,
        trend: 'neutral',
        signal: null,
        fearGreed: null,
        closes: [1, 2],
        averages: null,
    },
    analysis: null,
});

describe('HomeAnalysisCards', () => {
    it('이름표와 카드에 같은 이름을 쓰고, 이름이 없는 종목은 티커를 쓴다', () => {
        render(
            <HomeAnalysisCards
                cards={[card('AAPL'), card('AMD')]}
                locale="ko"
            />
        );
        const region = screen.getByRole('region', {
            name: koMessage('app.home.analysisCards.heading'),
        });
        for (const name of ['애플', 'AMD']) {
            expect(
                within(region).getByRole('button', { name })
            ).toBeInTheDocument();
            expect(
                within(region).getByRole('link', { name: new RegExp(name) })
            ).toBeInTheDocument();
        }
    });
});
