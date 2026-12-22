import { render, screen } from '@testing-library/react';
import { defined } from '@/shared/test-utils/defined';
import { koMessage } from '@/shared/test-utils/koMessage';
import type { HomeAnalysisCard as Card } from '../../_lib/loadHomeAnalysisCards';
import { HomeAnalysisCard } from '../HomeAnalysisCard';

const CARD: Card = {
    symbol: 'AAPL',
    marketProfile: 'us-equity',
    facts: {
        lastClose: 252.13,
        changePercent: 1.2,
        recentPercent: 14,
        monthPercent: 3,
        pctFromYearHigh: -5.4,
        pctAboveYearLow: 30,
        trend: 'bullish',
        signal: 'rsi_oversold',
        fearGreed: { score: 61, label: 'GREED' },
        closes: [1, 2, 3, 4, 5, 6, 7],
        averages: null,
    },
    analysis: {
        symbol: 'AAPL',
        trend: 'bearish',
        longTrend: 'bearish',
        pattern: null,
        analyzedAt: '2026-12-21T00:00:00Z',
    },
};

describe('HomeAnalysisCard', () => {
    it('카드 전체가 종목 링크이고 문장, 가격, 수치, 기준일을 보인다', () => {
        render(<HomeAnalysisCard card={CARD} name="애플" locale="ko" />);
        const link = screen.getByRole('link');
        expect(link).toHaveAttribute('href', '/AAPL');
        expect(link).toHaveTextContent(
            '짧게 봐도 길게 봐도 내려오는 흐름이에요. 최근 5일은 14% 올랐어요.'
        );
        expect(link).toHaveTextContent('$252.13 종가 +1.20%');
        expect(link).toHaveTextContent('5% 아래');
        expect(link).toHaveTextContent('61 탐욕');
        expect(link).toHaveTextContent(/12월 21일 기준 분석/);
        expect(link).toHaveTextContent(
            koMessage('app.home.analysisCards.open')
        );
    });

    // 긴 영어 회사 이름이 티커까지 가리면 무슨 종목인지 알 수 없다. 이름만 줄고 티커는 남는다.
    it('이름이 길면 이름만 줄이고 티커는 줄이지 않는다', () => {
        render(
            <HomeAnalysisCard
                card={CARD}
                name="Taiwan Semiconductor Manufacturing"
                locale="ko"
            />
        );
        expect(
            screen.getByText('Taiwan Semiconductor Manufacturing')
        ).toHaveClass('truncate');
        expect(screen.getByText('AAPL')).toHaveClass('shrink-0');
    });

    it('분석이 없으면 계산한 추세로 말하고 분석 전이라고 적는다', () => {
        render(
            <HomeAnalysisCard
                card={{ ...CARD, analysis: null }}
                name="애플"
                locale="ko"
            />
        );
        const link = screen.getByRole('link');
        for (const key of ['flow.up', 'notAnalyzed', 'start']) {
            expect(link).toHaveTextContent(
                koMessage(`app.home.analysisCards.${key}`)
            );
        }
    });

    it('감지된 패턴이 있으면 신호 대신 패턴을 보인다', () => {
        const pattern = 'Bearish Engulfing Guide';
        const analysis = { ...defined(CARD.analysis), pattern };
        render(
            <HomeAnalysisCard
                card={{ ...CARD, analysis }}
                name="애플"
                locale="ko"
            />
        );
        expect(
            screen.getByText(koMessage(`shared.skillName.${pattern}`))
        ).toBeInTheDocument();
        expect(
            screen.queryByText(koMessage('app.home.analysisCards.signal'))
        ).toBeNull();
    });
});
