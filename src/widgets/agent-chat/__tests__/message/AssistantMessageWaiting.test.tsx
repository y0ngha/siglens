import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ChatChartBlock } from '@/entities/chat-conversation/types';
import type {
    AgentUiMessage,
    ToolActivityItem,
} from '@/features/agent-chat/model/types';
import { AssistantMessage } from '@/widgets/agent-chat/message/AssistantMessage';
import { ChatChartSlot } from '@/widgets/agent-chat/model/chatChartSlot';
import ko from '../../../../../messages/ko.json';

const copy = ko.widgets['agent-chat'].MessageList;

const CHART: ChatChartBlock = {
    version: 1,
    symbol: 'QQQ',
    timeframe: '1Day',
    marketProfile: 'us-equity',
    bars: [
        { time: 0, open: 600, high: 600, low: 600, close: 600, volume: 1 },
        { time: 1, open: 603, high: 603, low: 603, close: 603, volume: 1 },
    ],
    overlays: [],
    overlayColors: {},
    overlayLabels: {},
    analyzedAt: null,
};
const BARS: ToolActivityItem = {
    id: 't1',
    name: 'get_bars_indicators',
    args: { symbol: 'QQQ' },
    status: 'ok',
    chart: CHART,
};
const FRESH: ToolActivityItem = {
    id: 't2',
    name: 'run_fresh_analysis',
    args: { symbol: 'QQQ' },
    status: 'running',
};

function renderWaiting(tools: ToolActivityItem[], content = '') {
    const message: AgentUiMessage = {
        id: 'a1',
        role: 'assistant',
        content,
        status: 'streaming',
        tools,
    };
    render(
        <NextIntlClientProvider locale="ko" messages={ko}>
            <ChatChartSlot.Provider value={() => <div data-testid="chart" />}>
                <AssistantMessage
                    message={message}
                    relatedPages={[]}
                    symbolLabels={{}}
                    showFollowUps={false}
                    onPickFollowUp={() => {}}
                    siteUrl="https://siglens.io"
                    localePrefix=""
                    minHeight={undefined}
                    actions={null}
                />
            </ChatChartSlot.Provider>
        </NextIntlClientProvider>
    );
}

describe('AssistantMessage — 새 분석을 기다리는 동안', () => {
    it('먼저 온 차트가 있으면 시세를 말하고 무엇을 하는 중인지 적고 차트를 보여 준다', () => {
        renderWaiting([BARS, FRESH]);

        expect(
            screen.getByText('지금 QQQ 가격은 $603.00, 전일 대비 +0.50%예요.')
        ).toBeInTheDocument();
        expect(
            screen.getByText(copy.makingAnalysisWithChart)
        ).toBeInTheDocument();
        expect(screen.getByTestId('chart')).toBeInTheDocument();
    });

    it('차트가 없으면 만드는 중이라는 말만 한다', () => {
        renderWaiting([FRESH]);

        expect(screen.getByText(copy.makingAnalysis)).toBeInTheDocument();
    });

    it('빠른 조회를 기다릴 때는 적지 않는다', () => {
        renderWaiting([{ ...BARS, status: 'running', chart: undefined }]);
        expect(screen.queryByText(/새 분석을 만들고/)).toBeNull();
    });

    it('답이 오기 시작하면 사라진다', () => {
        renderWaiting([BARS, FRESH], '애플은 보합이에요.');
        expect(screen.queryByText(/새 분석을 만들고/)).toBeNull();
    });
});
