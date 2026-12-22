vi.mock('@/entities/bars/hooks/useBars', () => ({ useBars: vi.fn() }));

import { render, screen } from '@testing-library/react';
import type { Bar, IndicatorResult, Timeframe } from '@y0ngha/siglens-core';
import { useBars } from '@/entities/bars/hooks/useBars';
import { defined } from '@/shared/test-utils/defined';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ChartQuoteLine } from '../ui/chart/ChartQuoteLine';

function bar(time: number, close: number): Bar {
    return { time, open: close, high: close, low: close, close, volume: 1 };
}

const INDICATORS = { rsi: [], macd: [] } as unknown as IndicatorResult;

function renderLine(
    bars: readonly Bar[],
    over: {
        timeframe?: Timeframe;
        marketProfile?: 'us-equity' | 'kr-equity';
    } = {}
) {
    vi.mocked(useBars).mockReturnValue({
        bars: [...bars],
        indicators: INDICATORS,
    });
    return render(
        <ChartQuoteLine
            symbol="AAPL"
            timeframe={over.timeframe ?? '1Day'}
            marketProfile={over.marketProfile ?? 'us-equity'}
        />
    );
}

function quoteOf(container: HTMLElement): HTMLElement {
    return defined(container.querySelector<HTMLElement>('[data-chart-quote]'));
}

describe('ChartQuoteLine', () => {
    it('마지막 두 일봉으로 현재가와 전일 대비를 부호와 상승색으로 보인다', () => {
        const { container } = renderLine([bar(1, 200), bar(2, 210)]);
        const quote = quoteOf(container);

        expect(quote).toHaveTextContent('$210.00');
        const change = screen.getByText('▲ +5.00%');
        expect(change.className).toContain('text-ui-success-text');
        expect(quote.className).toContain('tabular-nums');
    });

    it('내리면 음수 부호와 하락색이다', () => {
        renderLine([bar(1, 200), bar(2, 190)]);

        const change = screen.getByText('▼ -5.00%');
        expect(change.className).toContain('text-ui-danger-text');
    });

    it('같으면 보합 문구이고 방향색을 쓰지 않는다', () => {
        renderLine([bar(1, 200), bar(2, 200)]);

        const flat = screen.getByText(koMessage('shared.ui.misc.flatChange'));
        expect(flat.className).toContain('text-secondary-300');
    });

    it('스크린리더에는 현재가와 전일 대비를 한 문장으로 읽힌다', () => {
        renderLine([bar(1, 200), bar(2, 210)]);

        const sr = screen.getByText(/현재가 \$210\.00/);
        expect(sr).toHaveClass('sr-only');
        expect(sr).toHaveTextContent('현재가 $210.00, 전일 대비 +5.00%');
    });

    it('통화는 시장 프로필을 따른다(한국 종목은 원)', () => {
        const { container } = renderLine([bar(1, 70000), bar(2, 71000)], {
            marketProfile: 'kr-equity',
        });

        expect(quoteOf(container).textContent).toContain('₩71,000');
    });

    // 다른 주기의 마지막 두 봉 차이는 "전일 대비"가 아니다.
    it('일봉이 아니면 현재가만 보이고 등락률은 붙이지 않는다', () => {
        const { container } = renderLine([bar(1, 200), bar(2, 210)], {
            timeframe: '1Hour',
        });

        expect(quoteOf(container)).toHaveTextContent(/^\$210\.00$/);
    });

    it('재조회는 차트가 맡는다 — 같은 캐시를 구독만 한다', () => {
        renderLine([bar(1, 200), bar(2, 210)]);

        expect(useBars).toHaveBeenLastCalledWith(
            expect.objectContaining({ refetchEnabled: false })
        );
    });

    it('봉이 두 개보다 적으면 그리지 않는다', () => {
        const { container } = renderLine([bar(1, 200)]);

        expect(container.querySelector('[data-chart-quote]')).toBeNull();
    });
});
