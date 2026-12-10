import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';
import type {
    ChatBlock,
    ChatChartBlock,
    ChatChartTimeframe,
} from '@/entities/chat-conversation/types';
import type { AgentUiMessage } from '@/features/agent-chat/model/types';
import { koMessage } from '@/shared/test-utils/koMessage';
import { AssistantMessage } from '@/widgets/agent-chat/message/AssistantMessage';
import { ChatChartSlot } from '@/widgets/agent-chat/model/chatChartSlot';
import ko from '../../../../../messages/ko.json';

const chart = (
    symbol: string,
    timeframe: ChatChartTimeframe = '1Day',
    analyzedAt: string | null = null
): ChatChartBlock => ({
    version: 1,
    symbol,
    timeframe,
    marketProfile: 'us-equity',
    bars: [{ time: 0, open: 1, high: 1, low: 1, close: 1, volume: 1 }],
    overlays: [],
    overlayColors: {},
    overlayLabels: {},
    analyzedAt,
});

const message = (
    charts: ChatChartBlock[],
    followUps?: string[]
): AgentUiMessage => ({
    id: 'a1',
    role: 'assistant',
    content: '답변',
    status: 'complete',
    followUps,
    tools: charts.map((c, i) => ({
        id: `t${i}`,
        name: 'get_bars',
        args: {},
        status: 'ok' as const,
        chart: c,
    })),
});

function FakeChart({ block, caption }: { block: ChatBlock; caption?: string }) {
    return <div data-testid="fake-chart">{'kind' in block ? '' : caption}</div>;
}

function renderMessage(
    m: AgentUiMessage,
    {
        showFollowUps = true,
        labels = {},
        onPick = () => {},
    }: {
        showFollowUps?: boolean;
        labels?: Record<string, string>;
        onPick?: (text: string) => void;
    } = {}
) {
    render(
        <NextIntlClientProvider locale="ko" messages={ko}>
            <ChatChartSlot.Provider value={FakeChart}>
                <AssistantMessage
                    message={m}
                    relatedPages={[]}
                    symbolLabels={labels}
                    showFollowUps={showFollowUps}
                    onPickFollowUp={onPick}
                    siteUrl="https://siglens.io"
                    localePrefix=""
                    minHeight={undefined}
                    actions={null}
                />
            </ChatChartSlot.Provider>
        </NextIntlClientProvider>
    );
}

describe('AssistantMessage — 차트 캡션', () => {
    it.each([
        [
            '이름을 아는 종목',
            'AAPL',
            '1Day',
            { AAPL: '애플' },
            '애플 (AAPL) 일봉',
        ],
        ['이름을 모르는 종목은 코드만', 'AAPL', '1Day', {}, 'AAPL 일봉'],
        [
            '한국 종목은 접미사를 뗀 코드',
            '005930.KS',
            '1Week',
            { '005930.KS': '삼성전자' },
            '삼성전자 (005930) 주봉',
        ],
        ['월봉', 'AAPL', '1Month', { AAPL: '애플' }, '애플 (AAPL) 월봉'],
        ['시간봉', 'AAPL', '1Hour', {}, 'AAPL 1시간봉'],
    ] as const)('%s', (_, symbol, timeframe, labels, expected) => {
        renderMessage(message([chart(symbol, timeframe)]), {
            labels: { ...labels },
        });
        expect(screen.getByTestId('fake-chart')).toHaveTextContent(expected);
    });
});

/** 후속 질문 목록의 칩 — 도구 활동 칩 같은 다른 버튼과 섞이지 않게 목록 안에서만 찾는다. */
const chips = () =>
    within(
        screen.getByRole('list', {
            name: koMessage('widgets.agent-chat.MessageList.followUpsLabel'),
        })
    ).getAllByRole('button');
const noChips = () =>
    expect(
        screen.queryByRole('list', {
            name: koMessage('widgets.agent-chat.MessageList.followUpsLabel'),
        })
    ).toBeNull();

describe('AssistantMessage — 분석해 줘 칩', () => {
    it('봉만 있는 차트는 모델 후속 질문 앞에 칩을 두고, 누르면 그 문장을 보낸다', async () => {
        const onPick = vi.fn();
        renderMessage(message([chart('AAPL')], ['실적은 어때?']), {
            labels: { AAPL: '애플' },
            onPick,
        });
        const buttons = chips();
        expect(buttons.map(b => b.textContent)).toEqual([
            '애플 (AAPL) 일봉 분석해 줘',
            '실적은 어때?',
        ]);
        await userEvent.click(buttons[0]);
        expect(onPick).toHaveBeenCalledWith('애플 (AAPL) 일봉 분석해 줘');
    });

    it('모델 후속 질문이 없어도 칩만으로 목록이 나온다', () => {
        renderMessage(message([chart('AAPL')]));
        expect(chips().map(b => b.textContent)).toEqual([
            'AAPL 일봉 분석해 줘',
        ]);
    });

    it('끝난 마지막 답이 아니면(showFollowUps=false) 칩이 없다', () => {
        renderMessage(message([chart('AAPL')], ['실적은 어때?']), {
            showFollowUps: false,
        });
        noChips();
    });

    it('분석이 있는 차트는 칩이 없다', () => {
        renderMessage(
            message([chart('AAPL', '1Day', '2026-11-19T00:00:00.000Z')])
        );
        noChips();
    });

    it('칩은 최대 2개다', () => {
        renderMessage(message([chart('AAPL'), chart('MSFT'), chart('NVDA')]));
        expect(chips()).toHaveLength(2);
    });
});
