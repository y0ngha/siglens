import { render, screen } from '@testing-library/react';
import { useContext } from 'react';
import { ChatChartProvider } from '@/app/ai/[locale]/_components/ChatChartProvider';
import type { ChatChartBlock } from '@/entities/chat-conversation/types';
import { ChatChartSlot } from '@/widgets/agent-chat/model/chatChartSlot';

// 차트 청크는 지연 import다 — 지연 컴포넌트 대신 받은 캡션만 그리는 자리를 꽂아 슬롯이 무엇을 넘기는지 본다.
vi.mock('next/dynamic', () => ({
    default:
        () =>
        ({ caption }: { readonly caption?: string }) => (
            <p data-testid="lazy-chart">{caption ?? ''}</p>
        ),
}));

/** 슬롯에 무엇이 꽂혔는지만 본다(꽂힌 컴포넌트를 렌더하지 않는다). */
function SlotProbe() {
    const Chart = useContext(ChatChartSlot);
    return <p>{Chart === null ? 'empty' : 'filled'}</p>;
}

/** 봉만 있는 최소 캔들 차트 블록 — 슬롯이 캡션을 넘기는지만 본다. */
const BARS_BLOCK: ChatChartBlock = {
    version: 1,
    symbol: 'AAPL',
    timeframe: '1Day',
    marketProfile: 'us-equity',
    bars: [],
    overlays: [],
    overlayColors: {},
    overlayLabels: {},
    analyzedAt: null,
};

/** 슬롯에 꽂힌 차트를 캡션과 함께 그린다. */
function CaptionProbe() {
    const Chart = useContext(ChatChartSlot);
    return Chart === null
        ? null
        : [BARS_BLOCK].map(block => (
              <Chart
                  key={block.symbol}
                  block={block}
                  caption="애플 (AAPL) 일봉"
              />
          ));
}

describe('ChatChartProvider', () => {
    it('채팅 위젯의 차트 슬롯에 지연 차트 컴포넌트를 꽂는다', () => {
        render(
            <ChatChartProvider>
                <SlotProbe />
            </ChatChartProvider>
        );
        expect(screen.getByText('filled')).toBeInTheDocument();
    });

    it('캔들 차트 블록에 캡션을 그대로 넘긴다', () => {
        render(
            <ChatChartProvider>
                <CaptionProbe />
            </ChatChartProvider>
        );
        expect(screen.getByTestId('lazy-chart')).toHaveTextContent(
            '애플 (AAPL) 일봉'
        );
    });

    it('프로바이더 밖에서는 슬롯이 비어 있다', () => {
        render(<SlotProbe />);
        expect(screen.getByText('empty')).toBeInTheDocument();
    });
});
