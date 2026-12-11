const gate = vi.hoisted(() => ({ on: true }));
vi.mock('@/shared/config/marketExpectations', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/config/marketExpectations')
    >()),
    get CRYPTO_DERIVS_ENABLED() {
        return gate.on;
    },
}));

import { describe, expect, it, vi } from 'vitest';
import {
    BTC_YEAR_LADDER,
    DVOL_BTC,
    FUNDING_ETH,
} from '@/entities/market-expectations/__tests__/fixtures/localRedisShapes';
import type { ExpectationsDisplayInput } from '@/entities/market-expectations/lib/displayModel';
import {
    buildOutlook,
    buildToolExpectationsView,
} from '@/entities/market-expectations/lib/expectationsToolView';
import {
    BREAKEVEN,
    CURVE_SPREAD,
    expectation,
    FIXTURE_AS_OF,
    FOMC_PREDICTION,
    fullInput,
} from '../fixtures/displayFixtures';

function fomcPrediction(
    outcomes: { key: string; label: string; prob: number }[],
    subject = 'fomc:2027-01-27'
) {
    return expectation({ ...FOMC_PREDICTION, subject, outcomes });
}

function withFomc(
    prediction: ReturnType<typeof fomcPrediction>
): ExpectationsDisplayInput {
    const input = fullInput();
    return {
        ...input,
        latest: {
            ...input.latest,
            policy_rate: {
                asOf: FIXTURE_AS_OF,
                items: [
                    ...(input.latest.policy_rate?.items ?? []).filter(
                        item => item.source !== 'kalshi'
                    ),
                    prediction,
                ],
            },
        },
    };
}

describe('결과 이름은 한국어와 영어를 함께 쓴다', () => {
    it.each([
        ['H0', 'Hold', '동결 (hold)'],
        ['H25', 'Hike 25bps', '25bp 인상 (hike 25bp)'],
        ['H26', 'Hike >25bps', '50bp 이상 인상 (hike 50bp or more)'],
        ['C25', 'Cut 25bps', '25bp 인하 (cut 25bp)'],
        ['C26', 'Cut >25bps', '50bp 이상 인하 (cut 50bp or more)'],
    ])('%s(%s)는 "%s"다', (key, label, expected) => {
        const view = buildToolExpectationsView(
            withFomc(fomcPrediction([{ key, label, prob: 0.9 }])),
            { topic: 'rates', subject: 'fomc' }
        );

        const prediction = view.items.find(item => item.source === 'kalshi');
        expect(prediction?.outcomes?.[0]?.label).toBe(expected);
    });

    it('금리 선물 행도 같은 이름을 쓰고 목표 범위 행은 범위 그대로다', () => {
        const view = buildToolExpectationsView(fullInput(), {
            topic: 'rates',
        });

        const futures = view.items.find(item => item.source === 'zq');
        expect(futures?.outcomes?.map(outcome => outcome.label)).toEqual([
            '동결 (hold)',
            '25bp 인상 (hike 25bp)',
        ]);
        const later = view.items.find(
            item => item.subject === 'fomc:2027-03-17'
        );
        expect(later?.outcomes?.map(outcome => outcome.label)).toEqual([
            '3.50-3.75%',
            '3.75-4.00%',
        ]);
    });

    it('달러 구간은 $ 표시와 함께 쓴다', () => {
        const input = fullInput();
        const view = buildToolExpectationsView(
            {
                ...input,
                latest: {
                    ...input.latest,
                    price_range: {
                        asOf: FIXTURE_AS_OF,
                        items: [BTC_YEAR_LADDER],
                    },
                },
            },
            { topic: 'prices' }
        );

        expect(view.items[0]?.outcomes?.[0]).toEqual({
            label: '$30000-$35000',
            prob: 5,
        });
    });
});

describe('summary: 다음 FOMC의 출처별 가장 높은 결과', () => {
    it('선물과 예측시장을 한 줄로 쓰고 방향은 한국어 이름이다', () => {
        const view = buildToolExpectationsView(fullInput(), {
            topic: 'rates',
        });

        expect(view.summary).toBe(
            '다음 FOMC(1월 27일): 금리 선물 기준 25bp 인상 75%가 가장 높음, 예측시장 참가자 전망 25bp 인상 65%가 가장 높음'
        );
    });

    it('동결이 가장 높으면 동결이라고 쓰고 인상 확률이 낮다는 말을 하지 않는다', () => {
        const view = buildToolExpectationsView(
            withFomc(
                fomcPrediction([
                    { key: 'H0', label: 'Hold', prob: 0.8 },
                    { key: 'H25', label: 'Hike 25bps', prob: 0.2 },
                ])
            ),
            { topic: 'rates' }
        );

        expect(view.summary).toContain(
            '예측시장 참가자 전망 동결 80%가 가장 높음'
        );
        expect(view.summary).not.toContain('낮');
    });

    it('금리 선물이 없으면 예측시장만 쓴다', () => {
        const view = buildToolExpectationsView(fullInput({ zqRaw: null }), {
            topic: 'rates',
        });

        expect(view.summary).toBe(
            '다음 FOMC(1월 27일): 예측시장 참가자 전망 25bp 인상 65%가 가장 높음'
        );
    });

    it('두 회의가 있으면 가장 가까운 회의만 쓴다', () => {
        const input = withFomc(
            fomcPrediction([{ key: 'H0', label: 'Hold', prob: 1 }])
        );
        const later = fomcPrediction(
            [{ key: 'C25', label: 'Cut 25bps', prob: 1 }],
            'fomc:2027-03-17'
        );
        const view = buildToolExpectationsView(
            {
                ...input,
                latest: {
                    ...input.latest,
                    policy_rate: {
                        asOf: FIXTURE_AS_OF,
                        items: [
                            ...(input.latest.policy_rate?.items ?? []),
                            later,
                        ],
                    },
                },
            },
            { topic: 'rates' }
        );

        expect(view.summary).toContain('1월 27일');
        expect(view.summary).not.toContain('3월 17일');
        expect(view.summary).not.toContain('인하');
    });

    it('거래가 적은 예측시장 행은 요약에 쓰지 않는다', () => {
        const thin = expectation({
            ...fomcPrediction([{ key: 'H0', label: 'Hold', prob: 1 }]),
            quality: 'thin',
        });
        const view = buildToolExpectationsView(
            { ...withFomc(thin), zqRaw: null },
            { topic: 'rates', subject: 'fomc:2027-01-27' }
        );

        expect(view.summary).toBeNull();
    });

    it('대상을 물어 걸러진 결과 안에서만 요약한다', () => {
        const view = buildToolExpectationsView(fullInput(), {
            topic: 'rates',
            subject: 'boj',
        });

        expect(view.summary).toBeNull();
    });

    it('금리 주제가 아니면 요약이 없다', () => {
        for (const topic of ['macro', 'bonds', 'positioning'] as const) {
            expect(
                buildToolExpectationsView(fullInput(), { topic }).summary
            ).toBeNull();
        }
    });

    it('시장 요약이 쓰는 outlook 이름도 같은 방향 이름이다', () => {
        const input = fullInput();
        const rateOnly = {
            ...input,
            latest: { ...input.latest, macro_print: null },
        };

        expect(buildOutlook(rateOnly)?.topOutcome).toBe(
            '25bp 인상 (hike 25bp)'
        );
    });
});

describe('meaning: 이 숫자가 무엇인지', () => {
    const view = (topic: 'rates' | 'bonds' | 'macro' | 'positioning') =>
        buildToolExpectationsView(fullInput(), { topic }).items;

    it('모든 항목에 비어 있지 않은 meaning이 있다', () => {
        for (const topic of ['rates', 'bonds', 'macro', 'positioning'] as const)
            for (const item of view(topic))
                expect(item.meaning.length).toBeGreaterThan(10);
    });

    it('10년 기대 인플레이션은 CPI가 아니라고 말한다', () => {
        const breakeven = view('bonds').find(
            item => item.subject === BREAKEVEN.subject
        );

        expect(breakeven?.meaning).toContain('10년 기대 인플레이션(BEI)');
        expect(breakeven?.meaning).toContain('CPI 아님');
    });

    it('장단기 금리차는 물가나 금리 전망이 아니라고 말한다', () => {
        const spread = view('bonds').find(
            item => item.subject === CURVE_SPREAD.subject
        );

        expect(spread?.meaning).toContain('국채 금리 차이(%p)');
        expect(spread?.meaning).toContain('물가나 금리 전망이 아님');
    });

    it('금리 선물은 선물 가격에서 계산한 값이고 예측시장은 가격 반영이 아니라고 갈라 말한다', () => {
        const [futures, prediction] = view('rates');

        expect(futures?.meaning).toContain('연방기금 선물 가격에서 계산한 값');
        expect(futures?.meaning).not.toContain('가격에 반영된 값이 아님');
        expect(prediction?.meaning).toContain('예측시장 참가자 전망');
        expect(prediction?.meaning).toContain('가격에 반영된 값이 아님');
        expect(futures?.meaning).toContain('1월 27일 FOMC');
    });

    it('두 번째 이후 회의 선물 행은 그 회의 하나의 결정이 아니라 누적 범위라고 말한다', () => {
        const later = view('rates').find(
            item => item.subject === 'fomc:2027-03-17'
        );

        expect(later?.meaning).toContain('목표 범위');
        expect(later?.meaning).toContain('그 회의 하나의 결정이 아님');
    });

    it('물가 지표는 전문가 예상치가 아니라 예측시장 전망이라고 말한다', () => {
        const [cpi] = view('macro');

        expect(cpi?.meaning).toContain('2026년 11월');
        expect(cpi?.meaning).toContain('전월 대비');
        expect(cpi?.meaning).toContain('전문가 예상치가 아님');
    });

    it('포지션은 가격 전망이 아니라고 말한다', () => {
        expect(view('positioning')[0]?.meaning).toContain('가격 전망이 아님');
    });

    it('코인 파생은 변동성과 펀딩비가 가격 방향 전망이 아니라고 말한다', () => {
        const input = fullInput();
        const crypto = buildToolExpectationsView(
            {
                ...input,
                latest: {
                    crypto_derivs: {
                        asOf: FIXTURE_AS_OF,
                        items: [DVOL_BTC, FUNDING_ETH],
                    },
                },
            },
            { topic: 'crypto' }
        );

        expect(crypto.items.map(item => item.meaning)).toEqual([
            'BTC 내재 변동성 지수(Deribit DVOL, 연율 %). 옵션 가격에서 읽은 앞으로 30일 기대 변동성이고 가격 방향 전망이 아님',
            'ETH 무기한 선물 펀딩비(8시간당 %). 양수면 롱이 숏에게 지급하며 가격 전망이 아님',
        ]);
    });

    it('날짜가 있는 가격 구간은 결과가 정해지는 날을 적는다', () => {
        const input = fullInput();
        const prices = buildToolExpectationsView(
            {
                ...input,
                latest: {
                    ...input.latest,
                    price_range: {
                        asOf: FIXTURE_AS_OF,
                        items: [BTC_YEAR_LADDER],
                    },
                },
            },
            { topic: 'prices' }
        );

        expect(prices.items[0]?.meaning).toBe(
            '연말 비트코인 가격의 구간별 확률(결과가 정해지는 날 2027-01-01). 예측시장 참가자 전망(가격에 반영된 값이 아님)'
        );
    });
});
