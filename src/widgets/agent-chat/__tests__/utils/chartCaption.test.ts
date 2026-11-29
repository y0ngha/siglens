import { describe, expect, it } from 'vitest';
import type {
    ChatChartBlock,
    ChatChartTimeframe,
    ChatDividendsBlock,
} from '@/entities/chat-conversation/types';
import {
    CHART_ANALYSIS_CHIPS_MAX,
    chartAnalysisFollowUps,
    chartSymbolLabel,
    drawableBlockCaption,
} from '@/widgets/agent-chat/utils/chartCaption';

const chart = (
    symbol: string,
    timeframe: ChatChartTimeframe = '1Day',
    analyzedAt: string | null = null
): ChatChartBlock => ({
    version: 1,
    symbol,
    timeframe,
    marketProfile: 'us-equity',
    bars: [],
    overlays: [],
    overlayColors: {},
    overlayLabels: {},
    analyzedAt,
});

const dividends: ChatDividendsBlock = {
    version: 1,
    kind: 'dividends',
    asOf: '2026-11-19T00:00:00.000Z',
    symbol: 'KO',
    currency: 'USD',
    years: [],
};

const captionOf = (b: ChatChartBlock) => `${b.symbol}/${b.timeframe}`;
const chipText = (caption: string) => `${caption} 분석해 줘`;
const run = (
    blocks: Parameters<
        typeof chartAnalysisFollowUps
    >[0]['charts'][number]['block'][],
    modelItems: string[] = []
) =>
    chartAnalysisFollowUps({
        charts: blocks.map(block => ({ block })),
        captionOf,
        chipText,
        modelItems,
    });

describe('drawableBlockCaption', () => {
    it('캔들 차트에는 제목을 만든다', () => {
        expect(drawableBlockCaption(chart('AAPL', '1Week'), captionOf)).toBe(
            'AAPL/1Week'
        );
    });

    it('시각화 블록에는 제목을 붙이지 않는다', () => {
        expect(drawableBlockCaption(dividends, captionOf)).toBeUndefined();
    });
});

describe('chartSymbolLabel', () => {
    it('이름을 알면 "이름 (코드)"', () => {
        expect(chartSymbolLabel('AAPL', { AAPL: '애플' })).toBe('애플 (AAPL)');
    });

    it('이름을 모르면 코드만', () => {
        expect(chartSymbolLabel('AAPL', {})).toBe('AAPL');
    });

    it('이름이 코드와 같으면 코드만', () => {
        expect(chartSymbolLabel('AAPL', { AAPL: 'AAPL' })).toBe('AAPL');
    });

    it('한국 종목은 원문 심볼로 이름을 찾고 거래소 접미사를 뗀 코드를 붙인다', () => {
        expect(chartSymbolLabel('005930.KS', { '005930.KS': '삼성전자' })).toBe(
            '삼성전자 (005930)'
        );
    });

    it('이름이 원문 심볼과 같으면 단축 코드만', () => {
        expect(
            chartSymbolLabel('005930.KS', { '005930.KS': '005930.KS' })
        ).toBe('005930');
    });
});

describe('chartAnalysisFollowUps', () => {
    it('봉만 있는 차트마다 칩을 만든다', () => {
        expect(run([chart('AAPL')])).toEqual(['AAPL/1Day 분석해 줘']);
    });

    it('분석이 있는 차트와 시각화 블록은 칩이 없다', () => {
        expect(
            run([chart('AAPL', '1Day', '2026-11-19T00:00:00.000Z'), dividends])
        ).toEqual([]);
    });

    it('같은 종목·주기는 한 칩이고 주기가 다르면 따로다', () => {
        expect(
            run([chart('AAPL'), chart('AAPL'), chart('AAPL', '1Week')])
        ).toEqual(['AAPL/1Day 분석해 줘', 'AAPL/1Week 분석해 줘']);
    });

    it('최대 2개까지만 만든다', () => {
        expect(CHART_ANALYSIS_CHIPS_MAX).toBe(2);
        expect(
            run([chart('A'), chart('B'), chart('C')]).filter(t =>
                t.endsWith('분석해 줘')
            )
        ).toHaveLength(2);
    });

    it('칩은 모델의 후속 질문 앞에 온다', () => {
        expect(run([chart('AAPL')], ['실적은?'])).toEqual([
            'AAPL/1Day 분석해 줘',
            '실적은?',
        ]);
    });

    it('모델이 같은 문장을 줬으면 한 번만 보인다', () => {
        expect(
            run([chart('AAPL')], ['AAPL/1Day 분석해 줘', '실적은?'])
        ).toEqual(['AAPL/1Day 분석해 줘', '실적은?']);
    });

    it('차트가 없으면 모델의 후속 질문 그대로', () => {
        expect(run([], ['실적은?'])).toEqual(['실적은?']);
    });
});
