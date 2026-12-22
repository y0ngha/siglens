import { render, screen } from '@testing-library/react';
import { ChartTimeframeBar } from '@/views/symbol/ui/chart/ChartTimeframeBar';

vi.mock('@/widgets/chart/TimeframeSelector', () => ({
    TimeframeSelector: () => <div data-testid="chips" />,
}));
vi.mock('@/widgets/chart/TimeframeSelect', () => ({
    TimeframeSelect: ({ className }: { className?: string }) => (
        <div data-testid="select" className={className} />
    ),
}));

const BASE = {
    displayName: '애플, Apple Inc. (AAPL)',
    ticker: 'AAPL',
    timeframe: '1Day' as const,
    onTimeframeChange: vi.fn(),
    isFreeTier: true,
    isTierHydrated: true,
    timeframes: ['1Day' as const],
    onLockedTimeframeClick: vi.fn(),
};

const NAME = {
    koreanName: '애플',
    companyName: 'Apple Inc.',
    watchlistLabel: '애플',
    hasName: true,
};

describe('ChartTimeframeBar', () => {
    // 360px에서 "분석"만 다음 줄로 떨어졌다. 모바일은 한국어명만 보이고, "차트 분석"은 한 덩어리로 줄을 바꾼다.
    it('h1 글자는 표시명 그대로이고, 모바일에서는 영문명·티커를 숨기며 "차트 분석"은 끊기지 않는다', () => {
        render(<ChartTimeframeBar {...BASE} headingName={NAME} />);

        const h1 = screen.getByRole('heading', { level: 1 });
        expect(h1).toHaveTextContent('애플, Apple Inc. (AAPL) 차트 분석');
        expect(screen.getByText('Apple Inc.').parentElement).toHaveClass(
            'hidden',
            'sm:inline'
        );
        expect(screen.getByText('(AAPL)', { exact: false })).toHaveClass(
            'hidden',
            'sm:inline'
        );
        expect(screen.getByText('차트 분석')).toHaveClass('whitespace-nowrap');
    });

    // 이름을 모르면 `buildDisplayName`은 괄호 없는 티커다. h1 글자가 그 값과 같아야 한다.
    it('이름을 모르면(hasName=false) 괄호 없는 티커만 그린다', () => {
        render(
            <ChartTimeframeBar
                {...BASE}
                displayName="AAPL"
                headingName={{
                    koreanName: null,
                    companyName: null,
                    watchlistLabel: 'AAPL',
                    hasName: false,
                }}
            />
        );

        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
            /^AAPL 차트 분석$/
        );
    });

    // h1 안의 이름은 h1 색을 물려받는다. 브레드크럼의 흐린 톤을 깔지 않는다.
    it('h1 안의 이름 조각에는 따로 색을 주지 않는다', () => {
        render(<ChartTimeframeBar {...BASE} headingName={NAME} />);

        expect(screen.getByText('애플').className).not.toMatch(
            /text-secondary/
        );
        expect(screen.getByText('Apple Inc.').className).not.toMatch(
            /text-secondary/
        );
    });

    it('이름 조각이 없으면 표시명을 그대로 그린다', () => {
        render(<ChartTimeframeBar {...BASE} />);

        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
            '애플, Apple Inc. (AAPL) 차트 분석'
        );
    });

    it('sm 미만은 선택 상자, sm부터는 칩 줄을 보인다', () => {
        render(<ChartTimeframeBar {...BASE} headingName={NAME} />);

        expect(screen.getByTestId('select')).toHaveClass('sm:hidden');
        expect(screen.getByTestId('chips').parentElement).toHaveClass(
            'hidden',
            'sm:block'
        );
    });
});
