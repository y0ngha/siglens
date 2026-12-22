import { render, screen } from '@testing-library/react';
import { defined } from '@/shared/test-utils/defined';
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
        expect(link).toHaveTextContent('+1.20%');
        expect(link).toHaveTextContent('5% 아래');
        expect(link).toHaveTextContent('61 탐욕');
        expect(link).toHaveTextContent(/12월 21일 기준 분석/);
        expect(link).toHaveTextContent('가격대 보기');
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
        expect(link).toHaveTextContent('오르는 흐름이에요.');
        expect(link).toHaveTextContent('분석 전, 지표로 계산');
        expect(link).toHaveTextContent('분석 시작하기');
    });

    it('감지된 패턴이 있으면 신호 대신 패턴을 보인다', () => {
        const analysis = {
            ...defined(CARD.analysis),
            pattern: 'Bearish Engulfing Guide',
        };
        render(
            <HomeAnalysisCard
                card={{ ...CARD, analysis }}
                name="애플"
                locale="ko"
            />
        );
        expect(screen.getByText('하락 장악형')).toBeInTheDocument();
        expect(screen.queryByText('신호')).toBeNull();
    });
});
