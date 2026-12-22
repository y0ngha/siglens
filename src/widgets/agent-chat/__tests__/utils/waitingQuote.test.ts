import type {
    ChatChartBlock,
    ChatCompareBlock,
} from '@/entities/chat-conversation/types';
import type { ToolActivityItem } from '@/features/agent-chat/model/types';
import {
    runningAnalysis,
    waitingQuote,
} from '@/widgets/agent-chat/utils/waitingQuote';

function analysisOf(args: Record<string, unknown>): ToolActivityItem {
    return { id: 't', name: 'run_fresh_analysis', args, status: 'running' };
}

function chartOf(
    closes: readonly number[],
    over: Partial<ChatChartBlock> = {}
): { block: ChatChartBlock } {
    return {
        block: {
            version: 1,
            symbol: 'AAPL',
            timeframe: '1Day',
            marketProfile: 'us-equity',
            bars: closes.map((close, time) => ({
                time,
                open: close,
                high: close,
                low: close,
                close,
                volume: 1,
            })),
            overlays: [],
            overlayColors: {},
            overlayLabels: {},
            analyzedAt: null,
            ...over,
        },
    };
}

describe('runningAnalysis', () => {
    it('돌고 있는 새 분석만 찾는다', () => {
        const running = analysisOf({ symbol: 'AAPL' });
        expect(
            runningAnalysis([
                { ...running, id: 'done', status: 'ok' },
                { ...running, id: 'bars', name: 'get_bars_indicators' },
                running,
            ])
        ).toBe(running);
        expect(runningAnalysis([{ ...running, status: 'ok' }])).toBeUndefined();
    });
});

describe('waitingQuote', () => {
    it('분석 중인 종목의 일봉에서 마지막 종가와 전일 대비를 낸다', () => {
        expect(
            waitingQuote(analysisOf({ symbol: 'aapl' }), [chartOf([200, 198])])
        ).toEqual({ symbol: 'AAPL', price: '$198.00', change: '-1.00%' });
    });

    it('거래소 접미사가 달라도 같은 종목이다', () => {
        const chart = chartOf([50_000, 51_000], {
            symbol: '005930.KS',
            marketProfile: 'kr-equity',
        });
        expect(
            waitingQuote(analysisOf({ symbol: '005930.KS' }), [chart])
        ).toMatchObject({ symbol: '005930.KS', change: '+2.00%' });
    });

    it('다른 종목, 일봉이 아닌 차트, 비교 차트에서는 읽지 않는다', () => {
        const compare: { block: ChatCompareBlock } = {
            block: {
                version: 1,
                kind: 'compare',
                asOf: '2026-12-22T00:00:00Z',
                period: '3M',
                series: [],
            },
        };
        const analysis = analysisOf({ symbol: 'AAPL' });
        expect(
            waitingQuote(analysis, [
                chartOf([1, 2], { symbol: 'NVDA' }),
                chartOf([1, 2], { timeframe: '1Hour' }),
                compare,
            ])
        ).toBeNull();
    });

    it('봉이 하나뿐이거나 앞 종가가 0이거나 심볼을 모르면 말하지 않는다', () => {
        const analysis = analysisOf({ symbol: 'AAPL' });
        expect(waitingQuote(analysis, [chartOf([200])])).toBeNull();
        expect(waitingQuote(analysis, [chartOf([0, 200])])).toBeNull();
        expect(waitingQuote(analysisOf({}), [chartOf([1, 2])])).toBeNull();
    });
});
