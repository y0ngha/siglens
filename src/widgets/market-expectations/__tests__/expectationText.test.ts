import { describe, expect, it } from 'vitest';
import type {
    MeaningSpec,
    OutcomeLabelSpec,
} from '@/entities/market-expectations/lib/displayModel';
import {
    createExpectationText,
    formatRateBound,
    type ExpectationText,
} from '../lib/expectationText';

describe('formatRateBound', () => {
    it.each([
        [3.5, '3.50'],
        [3.75, '3.75'],
        [4, '4.00'],
        [0.25, '0.25'],
    ])('%d는 소수 둘째 자리까지 쓴다', (value, expected) => {
        expect(formatRateBound(value)).toBe(expected);
    });
});

describe('createExpectationText', () => {
    describe('meaning', () => {
        it.each<[MeaningSpec, string]>([
            [{ kind: 'fomc', date: '2027-01-27' }, '1월 27일 FOMC 금리 결정'],
            [
                { kind: 'fomcAfter', date: '2027-03-17' },
                '3월 17일 FOMC 뒤 금리 범위',
            ],
            [
                { kind: 'macro', series: 'cpi', period: '2026-11' },
                '2026년 11월 소비자물가(CPI) 전월 대비',
            ],
            [
                { kind: 'macro', series: 'cpiYoy', period: '2026-11' },
                '2026년 11월 소비자물가(CPI) 전년 대비',
            ],
            [
                { kind: 'macro', series: 'coreCpiYoy', period: '2026-11' },
                '2026년 11월 근원 소비자물가 전년 대비',
            ],
            [
                { kind: 'macro', series: 'payrolls', period: '2026-11' },
                '2026년 11월 비농업 고용 증가',
            ],
            [
                { kind: 'macro', series: 'unemployment', period: '2026-11' },
                '2026년 11월 실업률',
            ],
            [{ kind: 'gdp', date: '2027-01-29' }, '1월 29일 발표 GDP 성장률'],
            [
                { kind: 'price', series: 'spxWeek', date: '2026-12-18' },
                '12월 18일 주간 마감 S&P 500',
            ],
            [
                { kind: 'price', series: 'spxMonth', date: '2026-12-31' },
                '12월 31일 월말 S&P 500',
            ],
            [
                { kind: 'price', series: 'ndxMonth', date: '2026-12-31' },
                '12월 31일 월말 나스닥 100',
            ],
            [
                { kind: 'price', series: 'us10yWeek', date: '2026-12-18' },
                '12월 18일 주간 마감 미국 10년 국채 금리',
            ],
            [
                { kind: 'price', series: 'us10yMonth', date: '2026-12-31' },
                '12월 31일 월말 미국 10년 국채 금리',
            ],
            [
                { kind: 'price', series: 'goldDay', date: '2026-12-18' },
                '12월 18일 금 가격',
            ],
            [
                { kind: 'price', series: 'goldYear', date: '2026-12-31' },
                '2026년 말 금 가격',
            ],
            [
                { kind: 'price', series: 'btcYear', date: '2026-12-31' },
                '2026년 말 비트코인 가격',
            ],
            [
                { kind: 'price', series: 'btcMonthMax', date: '2026-12-31' },
                '12월 비트코인 월간 최고가',
            ],
            [{ kind: 'bond', series: 'T10YIE' }, '10년 기대 인플레이션'],
            [{ kind: 'bond', series: 'T5YIFR' }, '5년 후 5년 기대 인플레이션'],
            [{ kind: 'bond', series: 'T10Y2Y' }, '10년과 2년 국채 금리 차이'],
            [{ kind: 'bond', series: 'T10Y3M' }, '10년과 3개월 국채 금리 차이'],
            [{ kind: 'cftc', code: '13874A' }, 'S&P 500 선물 큰손 포지션'],
            [{ kind: 'cftc', code: '209742' }, '나스닥 100 선물 큰손 포지션'],
            [{ kind: 'cftc', code: '043602' }, '10년 국채 선물 큰손 포지션'],
            [{ kind: 'cftc', code: '098662' }, '달러 지수 선물 큰손 포지션'],
            [{ kind: 'cftc', code: '088691' }, '금 선물 큰손 포지션'],
            [{ kind: 'cftc', code: '067651' }, 'WTI 원유 선물 큰손 포지션'],
            [{ kind: 'cftc', code: '999999' }, '선물 큰손 포지션 999999'],
            [
                { kind: 'crypto', metric: 'dvol', asset: 'BTC' },
                '비트코인 내재 변동성(DVOL)',
            ],
            [
                { kind: 'crypto', metric: 'dvol', asset: 'ETH' },
                '이더리움 내재 변동성(DVOL)',
            ],
            [
                { kind: 'crypto', metric: 'funding', asset: 'BTC' },
                '비트코인 무기한 선물 펀딩비',
            ],
            [
                { kind: 'crypto', metric: 'funding', asset: 'SOL' },
                'SOL 무기한 선물 펀딩비',
            ],
            [{ kind: 'raw', text: 'Source question' }, 'Source question'],
        ])('%j는 "%s"다', async (spec, expected) => {
            const text = await createExpectationText();

            expect(text.meaning(spec)).toBe(expected);
        });

        it('연도를 자릿점 없이 쓴다(2,026이 아니다)', async () => {
            const text = await createExpectationText();

            expect(
                text.meaning({
                    kind: 'macro',
                    series: 'cpi',
                    period: '2026-11',
                })
            ).not.toContain('2,026');
        });
    });

    describe('outcomeLabel', () => {
        it.each<[OutcomeLabelSpec, string]>([
            [{ kind: 'fed', steps: 0, over: false }, '동결'],
            [{ kind: 'fed', steps: 1, over: false }, '25bp 인상'],
            [{ kind: 'fed', steps: 2, over: true }, '50bp 이상 인상'],
            [{ kind: 'fed', steps: -1, over: false }, '25bp 인하'],
            [{ kind: 'fed', steps: -2, over: true }, '50bp 이상 인하'],
            [{ kind: 'target', lower: 3.75, upper: 4 }, '3.75~4.00%'],
            [
                { kind: 'bounds', lower: null, upper: 7000, unit: '' },
                '7,000 이하',
            ],
            [
                { kind: 'bounds', lower: 7000, upper: null, unit: '' },
                '7,000 초과',
            ],
            [{ kind: 'bounds', lower: 3.1, upper: 3.2, unit: '%' }, '3.1~3.2%'],
            [
                { kind: 'bounds', lower: 30000, upper: 35000, unit: '$' },
                '30,000~35,000달러',
            ],
            [
                { kind: 'bounds', lower: null, upper: 20000, unit: '$' },
                '20,000달러 이하',
            ],
            [
                { kind: 'bounds', lower: 150000, upper: null, unit: '$' },
                '150,000달러 초과',
            ],
            [
                {
                    kind: 'bounds',
                    lower: 3.9,
                    upper: 4,
                    unit: '%',
                    digits: 1,
                },
                '3.9~4.0%',
            ],
            [
                { kind: 'bounds', lower: 4, upper: 4.1, unit: '%', digits: 1 },
                '4.0~4.1%',
            ],
            [
                {
                    kind: 'bounds',
                    lower: 4.1,
                    upper: null,
                    unit: '%',
                    digits: 1,
                },
                '4.1% 초과',
            ],
            [{ kind: 'raw', text: 'Other' }, 'Other'],
        ])('%j는 "%s"다', async (spec, expected) => {
            const text = await createExpectationText();

            expect(text.outcomeLabel(spec)).toBe(expected);
        });
    });

    describe('outcomeLabel (en)', () => {
        it('구간 경계는 en 로케일의 숫자 서식과 문구로 쓴다', async () => {
            const text = await createExpectationText('en');

            expect(
                text.outcomeLabel({
                    kind: 'bounds',
                    lower: 30000,
                    upper: 35000,
                    unit: '$',
                })
            ).toMatch(/30,000.*35,000/);
            expect(
                text.outcomeLabel({
                    kind: 'bounds',
                    lower: 3.9,
                    upper: 4,
                    unit: '%',
                    digits: 1,
                })
            ).toContain('3.9');
        });
    });

    describe('scalarText', () => {
        it.each<[Parameters<ExpectationText['scalarText']>[0], number, string]>(
            [
                ['percent', 73.11, '73.11%'],
                ['percentPoint', 0.14, '0.14%p'],
                ['fundingRate', 0.007785, '8시간마다 0.0078%'],
                ['fundingRate', -0.0123, '8시간마다 -0.0123%'],
                ['netContracts', -2468, '순매도 2,468계약'],
            ]
        )('%s %d는 "%s"다', async (kind, value, expected) => {
            const text = await createExpectationText();

            expect(text.scalarText(kind, value)).toBe(expected);
        });
    });

    describe('나머지 문구', () => {
        it('종류마다 문구가 있다: ⓘ 설명, 출처 이름, 위치', async () => {
            const text = await createExpectationText();

            for (const kind of [
                'fedFutures',
                'prediction',
                'breakeven',
                'curveSpread',
                'cftc',
                'dvol',
                'funding',
            ] as const) {
                expect(text.tip(kind).length).toBeGreaterThan(10);
            }
            expect(
                (
                    [
                        'futures',
                        'prediction_market',
                        'bond_market',
                        'cftc',
                        'derivatives',
                    ] as const
                ).map(text.sourceTag)
            ).toEqual([
                '금리 선물',
                '예측시장 참가자 전망',
                '채권시장',
                'CFTC 공개 자료',
                '파생상품 시장',
            ]);
            expect(
                (['high', 'mid', 'low'] as const).map(text.position)
            ).toEqual([
                '최근 1년 중 높은 편',
                '최근 1년 중 중간',
                '최근 1년 중 낮은 편',
            ]);
        });

        it('예측시장 설명은 "가격에 반영"을 주장하지 않는다', async () => {
            const text = await createExpectationText();

            expect(text.tip('prediction')).toContain(
                '반영됐다는 뜻은 아니에요'
            );
            expect(text.sourceTag('prediction_market')).not.toMatch(/반영/);
        });
    });
});
