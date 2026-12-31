import {
    prepareAnalysisHandoff,
    prepareFundamentalHandoff,
    prepareNewsHandoff,
    US_EQUITY_SESSION,
    type Bar,
    type Timeframe,
} from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';

/**
 * 실제 `skills/` 파일이 조건을 만족하는 입력에서 프롬프트에 들어가는지 본다.
 *
 * core의 선택 함수는 공개되지 않으므로, 모델을 부르지 않고 프롬프트만 만드는 `prepare…Handoff`로 확인한다.
 * 이벤트 스킬은 트리거 이름이 카탈로그에 있어도 그 신호가 실제로 켜지지 않으면 주입될 수 없으므로,
 * 신호를 켜는 봉으로 만든 프롬프트와 켜지지 않은 프롬프트를 함께 단언한다.
 */
const DAY = 86_400;
const START = Date.UTC(2025, 0, 1) / 1000;

const barsFrom = (closes: readonly number[], halfRange = 0.5): Bar[] =>
    closes.map((close, i) => ({
        time: START + i * DAY,
        open: close,
        high: close + halfRange,
        low: close - halfRange,
        close,
        volume: 1_000_000,
    }));

const range = <T>(length: number, at: (i: number) => T): T[] =>
    Array.from({ length }, (_, i) => at(i));

/** 꾸준히 오르다가 마지막 다섯 봉이 SMA50 바로 위까지 내려온다. */
const PULLBACK = barsFrom([
    ...range(395, i => 100 + i * 0.2),
    177.5,
    176.5,
    175.5,
    175.1,
    174.8,
]);
/** 마지막 봉이 직전 1년의 모든 고가 위에서 갭으로 열린다. */
const GAP_TO_HIGH = barsFrom([
    ...range(399, i => 100 + 5 * Math.sin(i / 7)),
    112,
]);
/** 넓게 움직이다가 마지막 40봉이 거의 움직이지 않는다. */
const SQUEEZED = barsFrom(
    [
        ...range(360, i => 100 + 8 * Math.sin(i / 3)),
        ...range(40, i => 100 + i * 0.001),
    ],
    0.05
);
/** 추세도 급변도 없는 물결. 위상 15에서는 아래 스킬의 트리거가 하나도 켜지지 않는다. */
const QUIET = barsFrom(range(400, i => 100 + 5 * Math.sin((i + 15) / 7)));

const technicalPrompt = async (
    bars: readonly Bar[],
    timeframe: Timeframe = '1Day'
): Promise<string> => {
    const handoff = await prepareAnalysisHandoff(
        'TEST',
        'Test Inc.',
        timeframe,
        undefined,
        {
            marketDataProvider: {
                getBars: async () => [...bars],
                getQuote: async () => null,
            },
            tierContext: { tier: 'pro', userId: 'test' },
            session: US_EQUITY_SESSION,
        }
    );
    if (handoff.status !== 'ready') throw new Error(JSON.stringify(handoff));
    expect(handoff.skillsDegraded).toBe(false);
    return `${handoff.system}\n${handoff.prompt}`;
};

/** 스킬 블록 제목(`### <이름> [라벨]`)이 프롬프트에 있는지. */
const hasSkill = (prompt: string, name: string): boolean =>
    prompt.includes(`\n### ${name} [`);

/**
 * 조건이 실제로 성립했음을 보여 주는 줄: `### Indicator Agreement`의 켜진 신호, 계산된 갭 판정, 52주 고가 줄.
 * 갭과 52주 신호는 이름이 인쇄되지 않아 뒤의 두 줄로 확인한다.
 */
const evidence = (prompt: string): string =>
    prompt
        .split('\n')
        .filter(line =>
            /^((Bullish|Bearish) signals: |- Gap \(last bar|- 52-week high )/.test(
                line
            )
        )
        .join('\n');

/** `GAP_TO_HIGH`의 마지막 봉(400번째 날)이 52주 고가의 날짜로 인쇄된다. */
const LAST_BAR_IS_THE_HIGH = '- 52-week high 112.50 (2026-02-04';

describe('새 이벤트 스킬은 신호가 켜진 차트에만 주입된다', () => {
    it.each([
        ['추세 눌림목 전략', PULLBACK, 'support_proximity_bullish'],
        ['앵커드 VWAP 가이드', PULLBACK, 'support_proximity_bullish'],
        ['변동성 수축 전략', SQUEEZED, 'bollinger_squeeze_'],
        ['상대 거래량 가이드', GAP_TO_HIGH, 'counts as a gap'],
        ['52주 신고가 모멘텀', GAP_TO_HIGH, LAST_BAR_IS_THE_HIGH],
        ['브레이크아웃 전략', GAP_TO_HIGH, LAST_BAR_IS_THE_HIGH],
        ['갭 분석', GAP_TO_HIGH, 'counts as a gap'],
    ])('%s', async (name, bars, signal) => {
        const lit = await technicalPrompt(bars);
        expect(evidence(lit)).toContain(signal);
        expect(hasSkill(lit, name)).toBe(true);

        const quiet = await technicalPrompt(QUIET);
        expect(evidence(quiet)).not.toContain(signal);
        expect(hasSkill(quiet, name)).toBe(false);
    });
});

describe('변동성 수축 전략의 게이트', () => {
    it('모멘텀 제로선 교차만으로는 열리지 않는다 — 스퀴즈 모멘텀 가이드가 맡는다', async () => {
        const crossed = await technicalPrompt(
            barsFrom(range(400, i => 100 + 5 * Math.sin((i + 20) / 7)))
        );
        expect(evidence(crossed)).toContain('squeeze_momentum_bearish');
        expect(evidence(crossed)).not.toContain('bollinger_squeeze_');
        expect(hasSkill(crossed, '스퀴즈 모멘텀 신호 가이드')).toBe(true);
        expect(hasSkill(crossed, '변동성 수축 전략')).toBe(false);
    });
});

describe('gating.timeframes를 단 스킬은 그 시간대에만 주입된다', () => {
    it.each(['5Min', '15Min', '30Min', '1Hour'] as const)(
        '장중 세션 분석은 %s에 들어간다',
        async timeframe => {
            expect(
                hasSkill(
                    await technicalPrompt(QUIET, timeframe),
                    '장중 세션 분석'
                )
            ).toBe(true);
        }
    );

    it.each(['4Hour', '1Day', '1Week'] as const)(
        '장중 세션 분석은 %s에 들어가지 않는다',
        async timeframe => {
            expect(
                hasSkill(
                    await technicalPrompt(QUIET, timeframe),
                    '장중 세션 분석'
                )
            ).toBe(false);
        }
    );

    it('갭 분석과 평균 회귀 전략은 같은 봉이라도 1시간봉에는 들어가지 않는다', async () => {
        const names = ['갭 분석', '평균 회귀 전략'];
        const [daily, hourly] = await Promise.all([
            technicalPrompt(GAP_TO_HIGH),
            technicalPrompt(GAP_TO_HIGH, '1Hour'),
        ]);
        expect(evidence(hourly)).toContain('counts as a gap');
        expect(names.map(name => hasSkill(daily, name))).toEqual([true, true]);
        expect(names.map(name => hasSkill(hourly, name))).toEqual([
            false,
            false,
        ]);
    });
});

describe('새 뉴스, 펀더멘털 스킬은 자기 프롬프트에 항상 들어간다', () => {
    const CHARTLESS = [
        '기업 행위 분석 (Corporate Actions)',
        '지정학과 무역 분석 (Geopolitics & Trade)',
        '업종별 지표 선별 (Sector Fit)',
    ];

    it('뉴스 프롬프트', async () => {
        const handoff = await prepareNewsHandoff({
            symbol: 'TEST',
            news: [
                {
                    id: '1',
                    symbol: 'TEST',
                    source: 'Wire',
                    url: 'https://example.com/1',
                    publishedAt: '2026-12-01T00:00:00Z',
                    titleEn: 'Test Inc. announces share buyback',
                    bodyEn: 'Test Inc. said it will buy back shares.',
                },
            ],
            upcomingCalendar: [],
            now: new Date('2026-12-02T00:00:00Z'),
        });
        if (handoff.status !== 'ready') throw new Error(handoff.status);
        const prompt = `${handoff.system}\n${handoff.prompt}`;
        expect(CHARTLESS.map(name => hasSkill(prompt, name))).toEqual([
            true,
            true,
            false,
        ]);
    });

    it('기본적 분석 프롬프트', async () => {
        const none = async () => null;
        const empty = async () => [];
        const handoff = await prepareFundamentalHandoff({
            symbol: 'TEST',
            dataProvider: {
                getProfile: async () => ({
                    symbol: 'TEST',
                    companyName: 'Test Bank',
                    sector: 'Financial Services',
                    industry: 'Banks',
                    marketCap: 1_000_000_000,
                    ceo: null,
                    website: null,
                    description: null,
                }),
                getKeyMetricsTtm: none,
                getRatiosTtm: none,
                getCashFlowStatement: none,
                getIncomeStatementGrowth: none,
                getFinancialScores: none,
                getStockPeers: empty,
                getAnalystEstimates: none,
                getGradesConsensus: none,
                getPriceTargetConsensus: none,
                getPriceTargetSummary: none,
                getSectorPerformanceSnapshot: empty,
                getHistoricalSectorPerformance: empty,
                getEarningsReport: none,
            },
            now: new Date('2026-12-02T00:00:00Z'),
        });
        if (handoff.status !== 'ready') throw new Error(handoff.status);
        const prompt = `${handoff.system}\n${handoff.prompt}`;
        expect(CHARTLESS.map(name => hasSkill(prompt, name))).toEqual([
            false,
            false,
            true,
        ]);
    });

    it('차트 프롬프트에는 새지 않는다', async () => {
        const prompt = await technicalPrompt(QUIET);
        expect(CHARTLESS.map(name => hasSkill(prompt, name))).toEqual([
            false,
            false,
            false,
        ]);
    });
});
