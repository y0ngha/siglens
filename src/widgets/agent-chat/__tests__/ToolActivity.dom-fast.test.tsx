import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ToolActivity } from '@/widgets/agent-chat/ToolActivity';
import ko from '../../../../messages/ko.json';

const wrap = (ui: React.ReactElement) =>
    render(
        <NextIntlClientProvider locale="ko" messages={ko}>
            {ui}
        </NextIntlClientProvider>
    );

const done = [
    {
        id: 'a',
        name: 'get_quote',
        args: { symbol: 'AAPL' },
        status: 'ok' as const,
        ms: 1200,
        summary: '{"price":1}',
    },
    { id: 'b', name: 'get_news', args: {}, status: 'ok' as const, ms: 2000 },
];

describe('ToolActivity', () => {
    it('labels get_price_stats in plain Korean, not the generic fallback', () => {
        wrap(
            <ToolActivity
                tools={[
                    {
                        id: 'p',
                        name: 'get_price_stats',
                        args: { symbols: ['AAPL'] },
                        status: 'ok' as const,
                        ms: 1000,
                    },
                ]}
            />
        );
        const summary = screen.getByRole('button', { expanded: false });
        fireEvent.click(summary);
        const list = screen.getByRole('list', {
            name: koMessage('widgets.agent-chat.ToolActivity.b4c619'),
        });
        expect(list).toHaveTextContent(
            koMessage('widgets.agent-chat.ToolActivity.toolPriceStats')
        );
        expect(list).not.toHaveTextContent(
            koMessage('widgets.agent-chat.ToolActivity.toolOther')
        );
    });

    it.each([
        ['get_etf_profile', 'ETF 구성과 보수'],
        ['get_market_movers', '급등락과 거래량 상위 종목'],
        ['get_market_calendar', '실적, 배당, 상장 일정'],
        ['get_intraday_window_stats', '시간대별 거래량'],
        ['calculate', '계산'],
    ])('labels %s as %s', (name, label) => {
        wrap(
            <ToolActivity
                tools={[
                    { id: 'n', name, args: {}, status: 'running' as const },
                ]}
            />
        );
        expect(
            screen.getByRole('button', { expanded: false })
        ).toHaveTextContent(`${label} 확인 중`);
    });

    it('renders nothing without tools', () => {
        const { container } = wrap(<ToolActivity tools={[]} />);
        expect(container).toBeEmptyDOMElement();
    });

    it('folds finished tools into one count line — no function names, no raw payloads — and expands to a step list', () => {
        wrap(<ToolActivity tools={done} />);
        const summary = screen.getByRole('button', { expanded: false });
        expect(summary).toHaveTextContent('데이터 2가지를 확인했어요 (3.2초)');
        expect(summary).not.toHaveTextContent('시세');
        expect(screen.queryByText(/get_quote|get_news/)).toBeNull();
        fireEvent.click(summary);
        expect(summary).toHaveAttribute('aria-expanded', 'true');
        const list = screen.getByRole('list', {
            name: koMessage('widgets.agent-chat.ToolActivity.b4c619'),
        });
        expect(list).toHaveTextContent('시세');
        expect(list).toHaveTextContent('AAPL');
        expect(list).toHaveTextContent('1.2초');
        // The tool result preview (`summary`) is an internal payload: never rendered.
        expect(screen.queryByText('{"price":1}')).toBeNull();
    });

    it('labels get_bars_indicators with fear-greed only on the 1Day timeframe', () => {
        const bars = (id: string, args: Record<string, unknown>) => ({
            id,
            name: 'get_bars_indicators',
            args,
            status: 'ok' as const,
            ms: 1000,
        });
        const stepsText = (): string => {
            fireEvent.click(screen.getByRole('button'));
            return (
                screen.getByRole('list', {
                    name: koMessage('widgets.agent-chat.ToolActivity.b4c619'),
                }).textContent ?? ''
            );
        };
        const daily = wrap(
            <ToolActivity
                tools={[bars('d', { symbol: 'AAPL', timeframe: '1Day' })]}
            />
        );
        expect(stepsText()).toContain('차트, 지표, 공포탐욕 지수');
        daily.unmount();
        for (const args of [
            { symbol: 'AAPL', timeframe: '4Hour' },
            { symbol: 'AAPL' },
        ]) {
            const view = wrap(<ToolActivity tools={[bars('x', args)]} />);
            const text = stepsText();
            expect(text).toContain('차트와 지표');
            expect(text).not.toContain('공포탐욕');
            view.unmount();
        }
    });

    it('counts daily and intraday chart lookups as one kind of data but keeps one row per call', () => {
        wrap(
            <ToolActivity
                tools={[
                    {
                        id: '1',
                        name: 'get_bars_indicators',
                        args: { symbol: 'AAPL', timeframe: '1Day' },
                        status: 'ok',
                        ms: 1000,
                    },
                    {
                        id: '2',
                        name: 'get_bars_indicators',
                        args: { symbol: 'AAPL', timeframe: '1Hour' },
                        status: 'ok',
                        ms: 1000,
                    },
                    {
                        id: '3',
                        name: 'get_bars_indicators',
                        args: { symbol: 'MSFT', timeframe: '1Day' },
                        status: 'ok',
                        ms: 1000,
                    },
                ]}
            />
        );
        const summary = screen.getByRole('button');
        expect(summary).toHaveTextContent('데이터 1가지를 확인했어요 (3.0초)');
        fireEvent.click(summary);
        const list = screen.getByRole('list', {
            name: koMessage('widgets.agent-chat.ToolActivity.b4c619'),
        });
        expect(list.querySelectorAll('li')).toHaveLength(3);
    });

    it('shows the fear-greed label while a daily chart lookup is running', () => {
        wrap(
            <ToolActivity
                tools={[
                    {
                        id: 'r',
                        name: 'get_bars_indicators',
                        args: { symbol: 'AAPL', timeframe: '1Day' },
                        status: 'running',
                    },
                ]}
            />
        );
        expect(screen.getByRole('button')).toHaveTextContent(
            '차트, 지표, 공포탐욕 지수 AAPL'
        );
    });

    it('shows the running lookup, its subject and the estimate while a call is in flight', () => {
        wrap(
            <ToolActivity
                tools={[
                    {
                        id: 'r',
                        name: 'run_fresh_analysis',
                        args: { symbol: 'NVDA' },
                        status: 'running',
                        estimatedSeconds: 90,
                    },
                ]}
            />
        );
        expect(screen.getByRole('button')).toHaveTextContent(
            '새 분석 생성 NVDA 확인 중 | 약 90초'
        );
    });

    it('a search lookup shows its query, an unknown tool a generic label', () => {
        wrap(
            <ToolActivity
                tools={[
                    {
                        id: 'w',
                        name: 'web_search',
                        args: { query: '한국은행 기준금리' },
                        status: 'ok',
                        ms: 700,
                    },
                    {
                        id: 'x',
                        name: 'future_tool',
                        args: {},
                        status: 'ok',
                        ms: 10,
                    },
                ]}
            />
        );
        fireEvent.click(screen.getByRole('button'));
        const list = screen.getByRole('list', {
            name: koMessage('widgets.agent-chat.ToolActivity.b4c619'),
        });
        expect(list).toHaveTextContent('웹 검색“한국은행 기준금리”');
        expect(list).toHaveTextContent(
            koMessage('widgets.agent-chat.ToolActivity.toolOther')
        );
    });

    it('counts only lookups that returned data, and marks the rest as a partial failure', () => {
        wrap(
            <ToolActivity
                tools={[
                    ...done,
                    {
                        id: 'e',
                        name: 'get_options_summary',
                        args: {},
                        status: 'error',
                        ms: 10,
                    },
                ]}
            />
        );
        expect(screen.getByRole('button')).toHaveTextContent(
            '데이터 2가지를 확인했어요 (3.2초) | 일부 실패'
        );
    });

    it('when no lookup returned data, says so instead of a count', () => {
        wrap(
            <ToolActivity
                tools={[
                    {
                        id: 'e',
                        name: 'get_news',
                        args: {},
                        status: 'error',
                        ms: 10,
                    },
                ]}
            />
        );
        const summary = screen.getByRole('button');
        expect(summary).toHaveTextContent(
            koMessage('widgets.agent-chat.ToolActivity.checkedNone')
        );
        expect(summary).not.toHaveTextContent('가지를 확인했어요');
        expect(summary).not.toHaveTextContent('일부 실패');
        fireEvent.click(summary);
        expect(screen.getByText('실패')).toBeInTheDocument();
    });

    it('a lookup refused to a guest reads as "login required", not as a failure', () => {
        wrap(
            <ToolActivity
                tools={[
                    {
                        id: 'p',
                        name: 'get_my_portfolio',
                        args: {},
                        status: 'error',
                        ms: 3,
                        summary: '{"error":"login_required"}',
                    },
                ]}
            />
        );
        const summary = screen.getByRole('button');
        expect(summary).toHaveTextContent(
            koMessage('widgets.agent-chat.ToolActivity.loginRequired')
        );
        expect(summary).not.toHaveTextContent('일부 실패');
        fireEvent.click(summary);
        expect(screen.queryByText('실패')).toBeNull();
    });

    it('summary가 login_required를 부분 문자열로만 담아도(다른 error) 로그인 필요로 읽지 않는다', () => {
        wrap(
            <ToolActivity
                tools={[
                    ...done,
                    {
                        id: 'f',
                        name: 'get_news',
                        args: {},
                        status: 'error',
                        ms: 3,
                        summary:
                            '{"error":"tool_failed","note":"login_required"}',
                    },
                ]}
            />
        );
        const summary = screen.getByRole('button');
        expect(summary).toHaveTextContent('일부 실패');
        expect(summary).not.toHaveTextContent(
            koMessage('widgets.agent-chat.ToolActivity.loginRequired')
        );
    });
});
