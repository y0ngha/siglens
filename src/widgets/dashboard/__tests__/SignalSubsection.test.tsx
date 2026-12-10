import { render, screen } from '@testing-library/react';
import type { StockWithConflict } from '@y0ngha/siglens-core';
import { koMessage } from '@/shared/test-utils/koMessage';
import { SignalSubsection } from '@/widgets/dashboard/SignalSubsection';
import { SIGNAL_CARD_GRID_CLASS } from '@/widgets/dashboard/utils/signalCardGrid';

vi.mock('@/shared/lib/cn', () => ({
    cn: (...args: unknown[]) => args.filter(Boolean).join(' '),
}));

vi.mock('@/shared/ui/InfoTooltip', () => ({
    InfoTooltip: ({ children }: { children: React.ReactNode }) => (
        <span data-testid="info-tooltip">{children}</span>
    ),
}));

/*
 * 목이 `tickerIsReadable`을 DOM으로 흘려보낸다. 삼키면 SignalSubsection이 그 값을
 * 카드에 넘기지 않아도(=한국 신호 카드 제목이 다시 KRX 숫자가 되는 회귀)
 * 아무 테스트가 안 깨진다.
 */
vi.mock('@/widgets/dashboard/SignalStockCard', () => ({
    SignalStockCard: ({
        data,
        tickerIsReadable,
    }: {
        data: { symbol: string };
        tickerIsReadable: boolean;
    }) => (
        <div
            data-testid={`stock-${data.symbol}`}
            data-ticker-readable={String(tickerIsReadable)}
        >
            {data.symbol}
        </div>
    ),
}));

const STOCK: StockWithConflict = {
    symbol: 'AAPL',
    koreanName: '애플',
    sectorSymbol: 'XLK',
    price: 180,
    changePercent: 1,
    trend: 'uptrend',
    signals: [],
};

describe('SignalSubsection', () => {
    it('renders title and marker', () => {
        render(
            <SignalSubsection
                tickerIsReadable
                currencySymbol="$"
                title="상승 신호"
                marker="▲"
                variant="confirmed"
                stocks={[STOCK]}
            />
        );
        expect(screen.getByText('상승 신호')).toBeInTheDocument();
        expect(screen.getByText('▲')).toBeInTheDocument();
    });

    /** 이 prop이 카드까지 닿지 않으면 한국 신호 카드 제목이 KRX 숫자로 남는다. */
    it('tickerIsReadable을 카드에 그대로 넘긴다', () => {
        render(
            <SignalSubsection
                tickerIsReadable={false}
                currencySymbol="₩"
                title="상승 신호"
                marker="▲"
                variant="confirmed"
                stocks={[STOCK]}
            />
        );

        expect(screen.getByTestId('stock-AAPL')).toHaveAttribute(
            'data-ticker-readable',
            'false'
        );
    });

    it('renders zero-padded stock count', () => {
        render(
            <SignalSubsection
                tickerIsReadable
                currencySymbol="$"
                title="상승 신호"
                marker="▲"
                variant="confirmed"
                stocks={[STOCK]}
            />
        );
        expect(screen.getByText('1개 종목')).toBeInTheDocument();
        expect(screen.queryByText('01')).toBeNull();
    });

    it('renders empty message when no stocks', () => {
        render(
            <SignalSubsection
                tickerIsReadable
                currencySymbol="$"
                title="하락 신호"
                marker="▼"
                variant="confirmed"
                stocks={[]}
            />
        );
        expect(
            screen.getByText(
                koMessage('widgets.dashboard.SignalSubsection.48f780')
            )
        ).toBeInTheDocument();
        // 낭독은 패널의 상태 줄이 맡는다 — 소절마다 live region을 두지 않는다.
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
        // 시간대·기간을 단정하는 문구("오늘은")는 쓰지 않는다 — 1시간·1일 어느 탭에서나 맞아야 한다.
        expect(screen.queryByText(/오늘은/)).not.toBeInTheDocument();
    });

    it('renders stock cards when stocks are present', () => {
        render(
            <SignalSubsection
                tickerIsReadable
                currencySymbol="$"
                title="상승 신호"
                marker="▲"
                variant="confirmed"
                stocks={[STOCK]}
            />
        );
        expect(screen.getByTestId('stock-AAPL')).toBeInTheDocument();
    });

    it('카드 그리드는 자리 표시와 공유하는 반응형 클래스를 쓴다', () => {
        render(
            <SignalSubsection
                tickerIsReadable
                currencySymbol="$"
                title="상승 신호"
                marker="▲"
                variant="confirmed"
                stocks={[STOCK]}
            />
        );
        expect(screen.getByTestId('stock-AAPL').parentElement).toHaveClass(
            ...SIGNAL_CARD_GRID_CLASS.split(' ')
        );
    });

    it('renders info tooltip when infoMessage is provided', () => {
        render(
            <SignalSubsection
                tickerIsReadable
                currencySymbol="$"
                title="혼재"
                marker="◈"
                variant="mixed"
                stocks={[]}
                infoMessage={<p>Test info</p>}
            />
        );
        expect(screen.getByTestId('info-tooltip')).toBeInTheDocument();
        expect(screen.getByText('Test info')).toBeInTheDocument();
    });

    it('does not render info tooltip when infoMessage is undefined', () => {
        render(
            <SignalSubsection
                tickerIsReadable
                currencySymbol="$"
                title="상승 신호"
                marker="▲"
                variant="confirmed"
                stocks={[]}
            />
        );
        expect(screen.queryByTestId('info-tooltip')).not.toBeInTheDocument();
    });
});
