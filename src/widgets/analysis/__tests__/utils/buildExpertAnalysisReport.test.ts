import type {
    AnalysisResponse,
    ClusteredKeyLevels,
    CycleReading,
    IndicatorReading,
    PlanState,
} from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import { beforeAll } from 'vitest';
import koMessages from '@/../messages/ko.json';
import type { EnumLabelTranslator } from '@/shared/lib/enumLabelTranslator';
import { defined } from '@/shared/test-utils/defined';
import { buildExpertAnalysisReport } from '@/widgets/analysis/utils/buildExpertAnalysisReport';
import { readingContextFor } from './readingContext';

/** 실제 ko 카탈로그를 읽는 번역자 — 스텁이면 키 누락이 조용히 통과한다. */
const tReport = (key: string, values?: Record<string, string | number>) => {
    const table = koMessages.widgets.analysis.expertReport as Record<
        string,
        string
    >;
    const raw = table[key];
    if (raw === undefined) return key;
    return Object.entries(values ?? {}).reduce(
        (acc, [k, v]) => acc.replaceAll(`{${k}}`, String(v)),
        raw
    );
};

// t는 필수 인자다(§design EnumLabelTranslator required-param). ko로 고정한
// 실제 번역자를 한 번 만들어 모든 호출에 재사용한다.
let t: EnumLabelTranslator;
/** 기본은 원본 이름 그대로 — 표시명 치환 자체는 별도 케이스가 검증한다. */
const skillLabel = (name: string): string => name;
const readingContext = readingContextFor('ko');
beforeAll(async () => {
    t = await getTranslations({ locale: 'ko', namespace: 'shared.enumLabel' });
});

describe('buildExpertAnalysisReport', () => {
    const baseAnalysis: AnalysisResponse = {
        summary:
            '중기 추세는 유지되고 있으나 단기적으로는 저항 돌파 확인이 필요한 구간입니다.',
        trend: 'bullish',
        riskLevel: 'medium',
        indicatorResults: [
            {
                indicatorName: 'RSI',
                signals: [
                    {
                        type: 'skill',
                        trend: 'neutral',
                        description:
                            '과열권은 아니지만 상승 탄력 둔화 여부를 확인해야 합니다.',
                    },
                ],
            },
            {
                indicatorName: 'MACD',
                signals: [
                    {
                        type: 'skill',
                        trend: 'bullish',
                        description:
                            '시그널 상향 우위를 유지하고 있어 추세 자체는 아직 훼손되지 않았습니다.',
                    },
                ],
            },
        ],
        keyLevels: { support: [], resistance: [] },
        priceTargets: {
            bullish: {
                condition: '212.50 상향 안착 시',
                targets: [
                    { price: 218.3, basis: '직전 고점' },
                    { price: 223.4, basis: '확장 구간' },
                ],
            },
            bearish: {
                condition: '202.10 이탈 시',
                targets: [{ price: 196.8, basis: '하단 지지' }],
            },
        },
        patternSummaries: [
            {
                id: 'pattern-1',
                patternName: 'ascending-triangle',
                skillName: '상승 삼각형',
                detected: true,
                trend: 'bullish',
                summary:
                    '상단 저항 테스트가 반복되면서 돌파 시도 가능성이 유지되고 있습니다.',
                confidenceWeight: 0.92,
            },
        ],
        strategyResults: [
            {
                id: 'strategy-1',
                strategyName: 'Breakout',
                trend: 'bullish',
                summary:
                    '저항 상향 안착 전까지는 추격보다 확인 중심 접근이 적절합니다.',
                confidenceWeight: 0.84,
            },
        ],
        candlePatterns: [],
        trendlines: [],
        actionRecommendation: {
            positionAnalysis:
                '현재는 저항 인근 재시험 구간으로, 상단 돌파 여부 확인이 중요합니다.',
            entry: '205.80 부근 지지 확인 시 분할 진입을 검토합니다.',
            exit: '202.10 이탈 시 단기 시나리오를 재평가합니다.',
            riskReward:
                '저항 돌파 전까지는 손익비가 급격히 좋아지는 구간은 아닙니다.',
            entryRecommendation: 'wait',
            planState: {
                position: 'above_zone',
                distanceAtr: 1.2,
                atr: 2,
                stopDistanceAtr: 1.1,
                stopBasis: 'model',
            },
            entryPrices: [205.8, 202.1],
            stopLoss: 199.4,
            takeProfitPrices: [212.5, 218.3],
        },
    };

    const baseKeyLevels: ClusteredKeyLevels = {
        resistance: [
            {
                price: 212.5,
                reason: '직전 고점 저항',
                count: 2,
                sources: [
                    { price: 212.5, reason: '직전 고점 저항' },
                    { price: 212.6, reason: '피보나치 1.0' },
                ],
            },
        ],
        support: [
            {
                price: 205.8,
                reason: '20일선 지지',
                count: 2,
                sources: [
                    { price: 205.8, reason: '20일선 지지' },
                    { price: 205.7, reason: '거래량 집중대' },
                ],
            },
        ],
        poc: {
            price: 207.25,
            reason: '거래량 중심 가격대',
        },
    };

    it('숫자 구간과 기술적 근거를 포함한 리포트를 생성한다', () => {
        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'aapl',
            analysis: baseAnalysis,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).toContain('[AAPL] 기술적 분석 리포트');
        expect(result).toContain('변동성은 보통 수준입니다.');
        expect(result).toContain('212.50');
        expect(result).toContain('205.80');
        expect(result).toContain('207.25');
        expect(result).toContain('기술적 근거:');
        expect(result).toContain('상승 삼각형');
        expect(result).toContain('Breakout');
        expect(result).toContain('시나리오:');
        expect(result).toContain('대응 관점:');
        expect(result).toContain('현재가가 진입 구간보다 위에 있습니다.');
        expect(result).toContain('변동성:');
    });

    it('한국 종목은 가격을 호가 단위 정수로 싣는다(소수점 없음)', () => {
        const krLevel = (price: number, reason: string) => ({
            price,
            reason,
            count: 1,
            sources: [{ price, reason }],
        });
        const result = buildExpertAnalysisReport({
            tReport,
            symbol: '005930.KS',
            analysis: {
                ...baseAnalysis,
                priceTargets: {
                    bullish: {
                        targets: [{ price: 240_300, basis: '유동성 풀' }],
                        condition: '회복',
                    },
                    bearish: null,
                },
                actionRecommendation: {
                    ...baseAnalysis.actionRecommendation!,
                    entryPrices: [210_000, 215_120],
                    stopLoss: 204_480,
                    takeProfitPrices: [224_565],
                },
            },
            keyLevels: {
                resistance: [krLevel(224_565, '켈트너 하단')],
                support: [krLevel(205_325, '카마릴라 S3')],
                poc: { price: 56_663, reason: 'POC' },
            },
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        // 200,000–500,000원은 500원, 50,000–200,000원은 100원 단위.
        expect(result).toContain('224,500');
        expect(result).toContain('205,500');
        expect(result).toContain('240,500');
        expect(result).toContain('215,000');
        expect(result).toContain('56,700');
        expect(result).not.toMatch(/\d,\d{3}\.\d/);
        expect(result).not.toContain('224,565');
    });

    it('ETF는 etp 호가표로 싣고, 표를 안 주면 주식 표로 깎는다', () => {
        const level = {
            price: 40_125,
            reason: '20일선',
            count: 1,
            sources: [{ price: 40_125, reason: '20일선' }],
        };
        const build = (krxTickTable?: 'share' | 'etp') =>
            buildExpertAnalysisReport({
                tReport,
                symbol: '360750.KS',
                krxTickTable,
                analysis: baseAnalysis,
                keyLevels: { resistance: [], support: [level] },
                t,
                contextLines: [],
                skillLabel,
                readingContext,
            });

        expect(build('etp')).toContain('40,125');
        expect(build()).toContain('40,150');
        expect(build()).not.toContain('40,125');
    });

    it('riskReward 문장을 중간에서 자르지 않는다', () => {
        const analysisWithLongRiskReward: AnalysisResponse = {
            ...baseAnalysis,
            actionRecommendation: {
                ...baseAnalysis.actionRecommendation!,
                riskReward:
                    '풀백 진입 시 (예: 188.22 진입, 187.00 손절, 195.00 목표) 리스크는 1.22, 리워드는 6.78로 약 1:5.5의 유리한 비율을 가집니다. 돌파 진입 시 (예: 190.50 진입, 187.00 손절, 195.00 목표) 손익비는 상대적으로 둔화될 수 있습니다.',
            },
        };

        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'nvda',
            analysis: analysisWithLongRiskReward,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).toContain(
            '돌파 진입 시 (예: 190.50 진입, 187.00 손절, 195.00 목표) 손익비는 상대적으로 둔화될 수 있습니다.'
        );
        expect(result).not.toContain('돌파 진입 시 (…');
    });

    it('bearish trend with resistance levels produces bearish stance', () => {
        const bearishAnalysis: AnalysisResponse = {
            ...baseAnalysis,
            trend: 'bearish',
            riskLevel: 'low',
            actionRecommendation: undefined,
        };

        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'tsla',
            analysis: bearishAnalysis,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).toContain('보수적 관리가 더 적절합니다');
        expect(result).toContain(
            '현재 해석이 유지되려면 핵심 지지와 저항 구간 확인이 필요합니다.'
        );
    });

    it('bullish trend with support levels and no actionRecommendation produces bullish stance', () => {
        const bullishNoAction: AnalysisResponse = {
            ...baseAnalysis,
            trend: 'bullish',
            actionRecommendation: undefined,
        };

        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'nvda',
            analysis: bullishNoAction,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).toContain('지지 확인 이후의 분할 접근 여부를 검토');
    });

    const withPlanState = (planState: PlanState): AnalysisResponse => ({
        ...baseAnalysis,
        actionRecommendation: {
            ...baseAnalysis.actionRecommendation!,
            planState,
        },
    });

    const stanceFor = (planState: PlanState): string =>
        buildExpertAnalysisReport({
            tReport,
            symbol: 'aapl',
            analysis: withPlanState(planState),
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

    const base = {
        atr: 2,
        stopDistanceAtr: 1.1,
        stopBasis: 'model',
    } as const;

    it.each([
        ['in_zone', '현재가가 진입 구간 안에 있습니다.'],
        ['above_zone', '현재가가 진입 구간보다 위에 있습니다.'],
        ['below_zone', '현재가가 진입 구간보다 아래에 있습니다.'],
    ] as const)(
        'planState %s writes its own stance sentence',
        (position, sentence) => {
            expect(
                stanceFor({ ...base, position, distanceAtr: 0.5 })
            ).toContain(sentence);
        }
    );

    it('above_zone within 0.5 ATR writes the just-above sentence with its basis, like the badge', () => {
        const report = stanceFor({
            ...base,
            position: 'above_zone',
            distanceAtr: 0.49,
        });
        expect(report).toContain(
            '현재가가 진입 구간 바로 위에 있습니다. 구간 상단과의 거리가 평균 변동폭(ATR)의 0.5배 미만입니다.'
        );
        expect(report).not.toContain('구간보다 위에 있습니다');
    });

    it('above_zone with unknown distance keeps the generic sentence', () => {
        expect(
            stanceFor({ ...base, position: 'above_zone', distanceAtr: null })
        ).toContain('현재가가 진입 구간보다 위에 있습니다.');
    });

    it.each([
        ['no_zone', '진입 구간이 없어 진입 계획을 세울 수 없습니다.'],
        ['no_stop', '손절 기준을 정할 수 없어 진입 계획을 세울 수 없습니다.'],
        [
            'stopped',
            '현재가가 손절 기준 아래에 있어 진입 계획을 세울 수 없습니다.',
        ],
        [
            'no_room_above',
            '진입 구간 위로 여유 있는 목표가가 없어 진입 계획을 세울 수 없습니다.',
        ],
    ] as const)(
        'no_setup reason %s writes its own sentence',
        (reason, sentence) => {
            expect(
                stanceFor({ ...base, position: 'no_setup', reason })
            ).toContain(sentence);
        }
    );

    it('a stored verdict without planState no longer writes a verdict stance', () => {
        const oldResult: AnalysisResponse = {
            ...baseAnalysis,
            trend: 'bearish',
            actionRecommendation: {
                ...baseAnalysis.actionRecommendation!,
                entryRecommendation: 'enter',
                planState: undefined,
            },
        };

        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'aapl',
            analysis: oldResult,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).not.toContain(
            '핵심 지지선을 확인한 뒤 나눠서 진입하는 방안을 검토해 볼 수 있습니다.'
        );
        expect(result).not.toContain('현재가가 진입 구간');
        expect(result).toContain('저항 확인 전까지 보수적 관리');
    });

    it('includes target reference prices when takeProfitPrices are present', () => {
        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'aapl',
            analysis: baseAnalysis,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).toContain('목표 참고 구간:');
        expect(result).toContain('212.50');
    });

    it('includes indicator results with empty indicator name filtered out', () => {
        const analysisWithEmptyIndicator: AnalysisResponse = {
            ...baseAnalysis,
            indicatorResults: [
                ...baseAnalysis.indicatorResults,
                {
                    indicatorName: '',
                    signals: [
                        {
                            type: 'skill',
                            trend: 'neutral',
                            description: 'should be filtered',
                        },
                    ],
                },
            ],
        };

        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'aapl',
            analysis: analysisWithEmptyIndicator,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).not.toContain('should be filtered');
    });

    it('only includes bearish scenario line when bullish has empty targets', () => {
        const onlyBearish: AnalysisResponse = {
            ...baseAnalysis,
            priceTargets: {
                bullish: { condition: '', targets: [] },
                bearish: baseAnalysis.priceTargets.bearish!,
            },
        };

        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'aapl',
            analysis: onlyBearish,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).toContain('하방:');
        expect(result).not.toContain('상방:');
    });

    it('시나리오 목표가가 표시 정밀도로 같으면 한 번만, 다르면 둘 다 보인다', () => {
        const analysis: AnalysisResponse = {
            ...baseAnalysis,
            priceTargets: {
                bullish: {
                    condition: '212.50 상향 안착 시',
                    targets: [
                        { price: 218.301, basis: '직전 고점' },
                        { price: 218.304, basis: '확장 구간' },
                    ],
                },
                bearish: {
                    condition: '202.10 이탈 시',
                    targets: [
                        { price: 196.8, basis: '하단 지지' },
                        { price: 190.2, basis: '하단 확장' },
                    ],
                },
            },
        };

        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'aapl',
            analysis,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).toContain('→ 218.30');
        expect(result).not.toContain('218.30, 218.30');
        expect(result).toContain('→ 196.80, 190.20');
    });

    it('데이터가 희소해도 빈 섹션 없이 보수적인 기본 문구로 마무리한다', () => {
        const sparseAnalysis: AnalysisResponse = {
            ...baseAnalysis,
            summary: '방향성 확인이 더 필요한 구간입니다.',
            trend: 'neutral',
            riskLevel: 'high',
            indicatorResults: [],
            patternSummaries: [],
            strategyResults: [],
            priceTargets: {
                bullish: { condition: '', targets: [] },
                bearish: { condition: '', targets: [] },
            },
            actionRecommendation: undefined,
        };

        const sparseKeyLevels: ClusteredKeyLevels = {
            support: [],
            resistance: [],
            poc: undefined,
        };

        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'tsla',
            analysis: sparseAnalysis,
            keyLevels: sparseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).toContain('[TSLA] 기술적 분석 리포트');
        expect(result).toContain(
            '방향이 다시 확인될 때까지는 지켜보는 편이 낫습니다.'
        );
        expect(result).toContain(
            '변동성 확대 가능성을 우선 염두에 둘 필요가 있습니다.'
        );
        expect(result).not.toContain('기술적 근거:\n\n');
        expect(result).not.toContain('시나리오:');
        expect(result).not.toContain('진입 추천');
    });

    // 부분/누락 입력 방어 — analysis의 배열 필드 누락과 keyLevels의 support/
    // resistance 누락에도 throw 없이 리포트를 생성해야 한다.
    it('생성 시 누락된 배열 필드와 부분 keyLevels를 안전하게 처리한다', () => {
        const partialAnalysis = {
            summary: '요약',
            trend: 'neutral',
            riskLevel: 'medium',
            // indicatorResults / patternSummaries / strategyResults / priceTargets 누락
        } as unknown as AnalysisResponse;

        const partialKeyLevels = {
            poc: { price: 210, reason: '거래량 중심' },
            // support / resistance 누락
        } as unknown as ClusteredKeyLevels;

        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'nvda',
            analysis: partialAnalysis,
            keyLevels: partialKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).toContain('[NVDA] 기술적 분석 리포트');
        // PoC만 존재하므로 주요 가격 구간에 PoC 라인이 포함된다.
        expect(result).toContain('PoC: 210.00');
        // 근거/시나리오 블록은 비어 생략된다.
        expect(result).not.toContain('기술적 근거:');
        expect(result).not.toContain('시나리오:');
    });

    it('보정값이 있으면 AI 원본 대신 보정된 손절/익절을 싣는다', () => {
        // core는 AI가 낸 레벨이 무효할 때 원본을 그대로 두고 보정값을
        // `reconciledLevels`에 따로 붙인다. 원본만 읽으면 core가 이미 거부한
        // 값이 "무효화 기준"·"목표 참고 구간"으로 리포트에 실린다.
        const analysis: AnalysisResponse = {
            ...baseAnalysis,
            actionRecommendation: {
                ...baseAnalysis.actionRecommendation!,
                stopLoss: 260,
                takeProfitPrices: [1, 218.3],
                reconciledLevels: {
                    stopLoss: 199.4,
                    takeProfitPrices: [212.5, 218.3],
                    exit: '보정된 청산 전략',
                    riskReward: '1:2',
                    reason: '손절가가 진입가 위에 있었습니다',
                },
            },
        };

        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'nvda',
            analysis,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).toContain('흐름이 깨지는 가격: 199.40');
        expect(result).not.toContain('260.00');
        expect(result).toContain('목표 참고 구간: 212.50, 218.30');
        expect(result).not.toContain('1.00');
    });

    it('약세면 매수 계획의 진입·손절·목표 줄을 싣지 않는다', () => {
        // 화면(요약 카드·차트 가격선)과 같은 판정이다. 약세 판단 옆의 매수 계획 가격은
        // "지금 사라"로 읽혀 헤드라인과 모순된다. 지지·저항은 그대로 싣는다.
        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'nvda',
            analysis: { ...baseAnalysis, trend: 'bearish' },
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).not.toContain('진입 참고 구간');
        expect(result).not.toContain('흐름이 깨지는 가격');
        expect(result).not.toContain('목표 참고 구간');
        expect(result).not.toContain('199.40');
        expect(result).toContain('205.80');
    });

    it('약세면 대응 관점에 계획 상태 문장 대신 추세 기반 약세 문장을 쓴다', () => {
        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'nvda',
            analysis: { ...baseAnalysis, trend: 'bearish' },
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        // 같은 픽스처가 강세면 계획 상태 문장("현재가가 진입 구간보다 위에 있습니다.")을 쓴다.
        expect(result).not.toContain('현재가가 진입 구간보다 위에 있습니다.');
        expect(result).toContain(tReport('stanceBearish', { v0: '212.50' }));
    });

    it('진입가에 섞인 0은 리포트에 실리지 않는다', () => {
        // AI가 `entryPrices: [0, 150]`으로 응답하면 "진입 구간: 0.00, 150.00"이
        // 그대로 노출된다 — 손절/익절과 같은 실패 모드다.
        const analysis: AnalysisResponse = {
            ...baseAnalysis,
            actionRecommendation: {
                ...baseAnalysis.actionRecommendation!,
                entryPrices: [0, 205.8],
            },
        };

        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'nvda',
            analysis,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).toContain('진입 참고 구간: 205.80');
        expect(result).not.toContain('0.00, 205.80');
    });
    it.each([
        ['같은 값', [205.8, 205.8]],
        ['표시 정밀도로 반올림하면 같은 값', [205.801, 205.804]],
    ])(
        '진입 구간이 한 점이면(%s) "x, x"가 아니라 가격 하나로 보인다',
        (_label, entryPrices) => {
            const analysis: AnalysisResponse = {
                ...baseAnalysis,
                actionRecommendation: {
                    ...defined(baseAnalysis.actionRecommendation),
                    entryPrices,
                },
            };

            const result = buildExpertAnalysisReport({
                tReport,
                symbol: 'nvda',
                analysis,
                keyLevels: baseKeyLevels,
                t,
                contextLines: [],
                skillLabel,
                readingContext,
            });

            expect(result).toContain('진입 참고 구간: 205.80');
            expect(result).not.toContain('205.80, 205.80');
        }
    );

    it('진입 구간의 두 가격이 반올림 후에도 다르면 둘 다 보인다', () => {
        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'nvda',
            analysis: baseAnalysis,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).toContain('진입 참고 구간: 205.80, 202.10');
    });

    it('core가 레벨을 보정했으면 변동성 블록에 보정된 손익비를 싣는다', () => {
        // 원본 riskReward는 core가 거부한 손절·목표 기준이라, 같은 리포트의
        // 핵심 레벨 블록(보정값)과 모순된다.
        const analysis: AnalysisResponse = {
            ...baseAnalysis,
            actionRecommendation: {
                ...baseAnalysis.actionRecommendation!,
                riskReward: 'R:R 1:3',
                reconciledLevels: {
                    stopLoss: 199.4,
                    takeProfitPrices: [212.5],
                    exit: '보정된 청산 전략',
                    riskReward: 'R:R 1:0.8',
                    reason: '손절가가 진입가 위에 있었습니다',
                },
            },
        };

        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'nvda',
            analysis,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).toContain('R:R 1:0.8');
        expect(result).not.toContain('R:R 1:3');
    });

    it('보정 손익비가 비어 있으면 AI 원본 손익비를 싣는다', () => {
        const analysis: AnalysisResponse = {
            ...baseAnalysis,
            actionRecommendation: {
                ...baseAnalysis.actionRecommendation!,
                riskReward: 'R:R 1:3',
                reconciledLevels: {
                    stopLoss: 199.4,
                    takeProfitPrices: [212.5],
                    exit: '보정된 청산 전략',
                    riskReward: '',
                    reason: '목표가만 보정했습니다',
                },
            },
        };

        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'nvda',
            analysis,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });

        expect(result).toContain('R:R 1:3');
    });

    it('근거 블록은 스킬 표시명을 쓰고 패턴과 같은 이름의 전략·지표를 중복으로 싣지 않는다', () => {
        const analysis: AnalysisResponse = {
            ...baseAnalysis,
            strategyResults: [
                ...baseAnalysis.strategyResults,
                {
                    id: 'strategy-dup',
                    strategyName: '상승 삼각형',
                    trend: 'bullish',
                    summary: '패턴과 이름이 같은 전략 요약',
                    confidenceWeight: 0.5,
                },
            ],
        };
        const labels: Record<string, string> = {
            '상승 삼각형': 'Ascending Triangle',
        };

        const result = buildExpertAnalysisReport({
            tReport,
            symbol: 'aapl',
            analysis,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel: name => labels[name] ?? name,
            readingContext,
        });

        expect(result).toContain('- Ascending Triangle');
        expect(result).not.toContain('- 상승 삼각형');
        expect(result).not.toContain('패턴과 이름이 같은 전략 요약');
        expect(result).toContain('- Breakout');
    });

    it('상위 시간대·시장 줄은 제목 아래 항목으로 싣고, 없으면 제목도 없다', () => {
        const withLines = buildExpertAnalysisReport({
            tReport,
            symbol: 'aapl',
            analysis: baseAnalysis,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [
                '주봉 추세는 강세 흐름이고, 이 차트와 같은 방향이에요.',
                '최근 20거래일 변화는 AAPL +4.1%, 지수 +1.3%예요.',
            ],
            skillLabel,
            readingContext,
        });
        expect(withLines).toContain(
            '상위 시간대와 시장:\n- 주봉 추세는 강세 흐름이고, 이 차트와 같은 방향이에요.\n- 최근 20거래일 변화는 AAPL +4.1%, 지수 +1.3%예요.'
        );
        // 해석 블록 뒤, 주요 가격 구간 앞에 놓인다.
        expect(withLines.indexOf('상위 시간대와 시장:')).toBeGreaterThan(
            withLines.indexOf('현재 흐름은')
        );
        expect(withLines.indexOf('상위 시간대와 시장:')).toBeLessThan(
            withLines.indexOf('주요 가격 구간:')
        );

        const without = buildExpertAnalysisReport({
            tReport,
            symbol: 'aapl',
            analysis: baseAnalysis,
            keyLevels: baseKeyLevels,
            t,
            contextLines: [],
            skillLabel,
            readingContext,
        });
        expect(without).not.toContain('상위 시간대와 시장:');
    });

    describe('core가 코드로 만든 카드', () => {
        const rsiReading: IndicatorReading = {
            kind: 'rsi',
            basis: 'event',
            state: 'rsi_oversold',
            values: { rsi: 28.4 },
            signals: [{ type: 'rsi_oversold', phase: 'confirmed', barsAgo: 0 }],
        };
        const cycle: CycleReading = {
            kind: 'macd_cycle',
            stage: 4,
            previousStage: 3,
            barsInStage: 12,
            progression: 'forward',
            stageChanges: 2,
            values: { upper: -1.2, middle: -2.5, lower: -1.3 },
            slopes: { ema9: 'falling', ema21: 'falling', ema60: 'flat' },
        };
        const withCards = (): AnalysisResponse => ({
            ...baseAnalysis,
            indicatorResults: [
                {
                    indicatorName: 'RSI Signal Guide',
                    signals: [
                        {
                            type: 'skill',
                            trend: 'bullish',
                            description:
                                'RSI is oversold at 28.4 (English canonical line).',
                            reading: rsiReading,
                        },
                    ],
                },
            ],
            strategyResults: [
                {
                    id: 'strategy-cycle',
                    strategyName: 'MACD 대순환 분석',
                    trend: 'bearish',
                    summary: 'MACD cycle: stage 4 (English canonical line).',
                    confidenceWeight: 0.55,
                    cycle,
                },
            ],
        });

        it('지표 카드는 영어 정본 대신 읽기를 독자 언어로 푼다', () => {
            const result = buildExpertAnalysisReport({
                tReport,
                symbol: 'aapl',
                analysis: withCards(),
                keyLevels: baseKeyLevels,
                t,
                contextLines: [],
                skillLabel,
                readingContext,
            });

            expect(result).toContain('RSI 과매도 (현재 RSI 28.4)');
            expect(result).not.toContain('English canonical line');
        });

        it('대순환 카드는 줄마다 하위 항목으로 싣는다', () => {
            const result = buildExpertAnalysisReport({
                tReport,
                symbol: 'aapl',
                analysis: withCards(),
                keyLevels: baseKeyLevels,
                t,
                contextLines: [],
                skillLabel,
                readingContext,
            });

            expect(result).toContain(
                '- MACD 대순환 분석\n  - MACD 대순환 4단계 (안정 하락기)\n  - MACD 차이값: EMA9-EMA21 -1.2, EMA9-EMA60 -2.5, EMA21-EMA60 -1.3\n  - 3단계에서 순서대로 넘어왔어요'
            );
        });

        it('읽기가 없는 카드는 description을 그대로 쓴다', () => {
            const analysis = withCards();
            const result = buildExpertAnalysisReport({
                tReport,
                symbol: 'aapl',
                analysis: {
                    ...analysis,
                    indicatorResults: [
                        {
                            indicatorName: 'RSI Signal Guide',
                            signals: [
                                {
                                    type: 'skill',
                                    trend: 'bullish',
                                    description: '옛 캐시 설명',
                                },
                            ],
                        },
                    ],
                },
                keyLevels: baseKeyLevels,
                t,
                contextLines: [],
                skillLabel,
                readingContext,
            });

            expect(result).toContain('옛 캐시 설명');
        });
    });
});
