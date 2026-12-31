import { fireEvent, render, screen } from '@testing-library/react';
import type { ChartConclusionPeek } from '@/entities/analysis/lib/chartConclusionPeek';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { koMessage } from '@/shared/test-utils/koMessage';
import type { ChartConclusionPeekState } from '@/widgets/analysis/hooks/useChartConclusionPeek';
import { ChartConclusionStrip } from '@/widgets/analysis/ui/ChartConclusionStrip';

const peekState = vi.fn<() => ChartConclusionPeekState>();
const peekArgs = vi.fn();
const trackPathClick = vi.fn();

vi.mock('@/shared/lib/funnel/usageEvents', () => ({
    trackPathClick: (...args: unknown[]) => trackPathClick(...args),
}));

vi.mock('@/widgets/analysis/hooks/useChartConclusionPeek', () => ({
    useChartConclusionPeek: (...args: unknown[]) => {
        peekArgs(...args);
        return peekState();
    },
}));

function peek(over: Partial<ChartConclusionPeek> = {}): ChartConclusionPeek {
    return {
        trend: 'bullish',
        support: 187.25,
        resistance: 201.5,
        ...over,
    };
}

function renderStrip(
    symbol = 'AAPL',
    marketProfile: MarketProfileId = 'us-equity'
) {
    return render(
        <ChartConclusionStrip
            symbol={symbol}
            marketProfile={marketProfile}
            instrumentKind="etf"
        />
    );
}

function strip(container: HTMLElement): HTMLElement {
    const el = container.querySelector<HTMLElement>(
        '[data-chart-conclusion-strip]'
    );
    if (el === null) throw new Error('strip not rendered');
    return el;
}

const BULLISH = koMessage('shared.enumLabel.trend.bullish');

describe('ChartConclusionStrip', () => {
    it('종목과 페이지가 푼 시장 프로필, 상품 종류를 엿보기에 넘긴다', () => {
        peekState.mockReturnValue({ status: 'pending' });
        renderStrip('005930.KS', 'kr-equity');
        expect(peekArgs).toHaveBeenCalledWith('005930.KS', 'kr-equity', 'etf');
    });

    /**
     * happy-dom에는 레이아웃이 없어 높이를 잴 수 없다. 높이를 정하는 것은 뿌리의 고정 2행 그리드이므로, 세 상태가
     * 같은 뿌리 클래스를 쓰는지로 고정한다.
     */
    it('대기와 가격이 보이는 결과는 두 줄, 가격이 없으면 빈 둘째 줄 없이 한 줄이다', () => {
        const rowsOf = (
            state: Parameters<typeof peekState.mockReturnValue>[0]
        ): boolean => {
            peekState.mockReturnValue(state);
            const { container, unmount } = renderStrip();
            const hasTwoRows = strip(container).className.includes(
                'grid-rows-[1.5rem_1.25rem]'
            );
            unmount();
            return hasTwoRows;
        };
        expect(rowsOf({ status: 'pending' })).toBe(true);
        expect(rowsOf({ status: 'ready', peek: peek() })).toBe(true);
        expect(
            rowsOf({
                status: 'ready',
                peek: { ...peek(), support: null, resistance: null },
            })
        ).toBe(false);
        expect(rowsOf({ status: 'none' })).toBe(false);
    });

    it('대기 중이면 aria-busy이고 차트 분석 링크는 그대로 있다', () => {
        peekState.mockReturnValue({ status: 'pending' });
        const { container } = renderStrip();
        expect(strip(container)).toHaveAttribute('aria-busy', 'true');
        expect(
            screen.getByRole('link', {
                name: koMessage('widgets.analysis.conclusionStrip.link'),
            })
        ).toHaveAttribute('href', '/AAPL');
    });

    it('결과가 있으면 판정과 보이는 지지선·저항선 값을 그린다', () => {
        peekState.mockReturnValue({ status: 'ready', peek: peek() });
        const { container } = renderStrip();
        expect(strip(container)).toHaveAttribute('aria-busy', 'false');
        expect(screen.getByText(BULLISH)).toBeInTheDocument();
        expect(
            screen.getByText(koMessage('widgets.analysis.conclusion.support'))
        ).toBeInTheDocument();
        expect(screen.getByText('187.25')).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('widgets.analysis.conclusion.resistance')
            )
        ).toBeInTheDocument();
        expect(screen.getByText('201.50')).toBeInTheDocument();
    });

    it('서버가 가린 가격(null)은 그리지 않고 "회원 전용"도 쓰지 않는다', () => {
        peekState.mockReturnValue({
            status: 'ready',
            peek: peek({ support: null, resistance: null }),
        });
        renderStrip();
        expect(
            screen.queryByText(koMessage('widgets.analysis.conclusion.support'))
        ).toBeNull();
        expect(
            screen.queryByText(koMessage('widgets.analysis.conclusion.locked'))
        ).toBeNull();
        expect(screen.getByText(BULLISH)).toBeInTheDocument();
    });

    it('값이 없는 쪽만 빼고 있는 쪽은 그린다', () => {
        peekState.mockReturnValue({
            status: 'ready',
            peek: peek({ resistance: null }),
        });
        renderStrip();
        expect(screen.getByText('187.25')).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.analysis.conclusion.resistance')
            )
        ).toBeNull();
    });

    it('추세를 모르면 "추세 정보 없음"이다', () => {
        peekState.mockReturnValue({
            status: 'ready',
            peek: peek({ trend: null }),
        });
        renderStrip();
        expect(
            screen.getByText(
                koMessage('widgets.analysis.conclusion.trendUnknown')
            )
        ).toBeInTheDocument();
    });

    it('차트 분석 링크를 누르면 strip_chart 이동으로 센다', () => {
        peekState.mockReturnValue({ status: 'ready', peek: peek() });
        renderStrip();
        fireEvent.click(screen.getByRole('link', { name: /차트 분석 보기/ }));
        expect(trackPathClick).toHaveBeenCalledTimes(1);
        expect(trackPathClick).toHaveBeenCalledWith(
            'strip_chart',
            expect.objectContaining({ type: 'click' })
        );
    });

    /** 자리표시 막대(깜빡이는 빈 칸)의 수. */
    function skeletonCount(container: HTMLElement): number {
        return strip(container).querySelectorAll('.animate-pulse').length;
    }

    it.each([
        ['pending', 2, { status: 'pending' }],
        ['ready', 0, { status: 'ready', peek: peek() }],
        ['none', 0, { status: 'none' }],
    ] as const)(
        '자리표시 막대는 대기 중에만 그린다(%s: %i개)',
        (_status, count, state) => {
            peekState.mockReturnValue(state);
            const { container } = renderStrip();
            expect(skeletonCount(container)).toBe(count);
        }
    );

    it.each([
        ['pending', { status: 'pending' }],
        ['ready', { status: 'ready', peek: peek() }],
    ] as const)('%s 상태에는 "없음" 문구를 그리지 않는다', (_status, state) => {
        peekState.mockReturnValue(state);
        renderStrip();
        expect(
            screen.queryByText(
                koMessage('widgets.analysis.conclusionStrip.none')
            )
        ).toBeNull();
    });

    it('캐시가 없으면 없다고 말하고 같은 링크를 둔다', () => {
        peekState.mockReturnValue({ status: 'none' });
        renderStrip('MSFT');
        expect(
            screen.getByText(koMessage('widgets.analysis.conclusionStrip.none'))
        ).toBeInTheDocument();
        expect(
            screen.getByRole('link', {
                name: koMessage('widgets.analysis.conclusionStrip.link'),
            })
        ).toHaveAttribute('href', '/MSFT');
    });

    it('한국 ETF 호가에 맞춘 원화 값을 주식 호가표로 깎지 않는다', () => {
        peekState.mockReturnValue({
            status: 'ready',
            peek: peek({ support: 40125 }),
        });
        renderStrip('069500.KS', 'kr-equity');
        expect(screen.getByText('40,125')).toBeInTheDocument();
    });
});
