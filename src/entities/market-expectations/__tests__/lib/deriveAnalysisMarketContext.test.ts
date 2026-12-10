vi.mock('server-only', () => ({}));

import { renderAnalysisMarketContext } from '@y0ngha/siglens-core';
import { describe, expect, it, vi } from 'vitest';
import {
    cryptoDerivsAssetOf,
    deriveAnalysisMarketContext,
    narrowToNewsContext,
} from '@/entities/market-expectations/lib/deriveAnalysisMarketContext';
import type { LatestByFamily } from '@/entities/market-expectations/lib/displayModel';
import {
    dvolExpectation,
    fundingExpectation,
} from '@/entities/market-expectations/lib/mapCryptoDerivs';
import { mapKalshiEvent } from '@/entities/market-expectations/lib/mapKalshiEvent';
import type { MarketExpectation } from '@/entities/market-expectations/model';
import dvolBtc from '@/shared/api/deribit/__tests__/fixtures/dvolBtc.json';
import { mapDvol } from '@/shared/api/deribit/dvol';
import cpiYoy from '@/shared/api/kalshi/__tests__/fixtures/kxcpiyoy.json';
import fedDecision from '@/shared/api/kalshi/__tests__/fixtures/kxfeddecision.json';
import { mapKalshiEvents } from '@/shared/api/kalshi/kalshiClient';
import binanceBtc from '@/shared/api/perpFunding/__tests__/fixtures/binancePremiumIndexBtc.json';
import { mapBinanceFunding } from '@/shared/api/perpFunding/fundingRates';
import { KALSHI_SERIES } from '@/shared/config/marketExpectations';
import {
    FIXTURE_AS_OF,
    FIXTURE_NOW,
    FIXTURE_ZQ,
    fredScalar,
} from '../fixtures/displayFixtures';

/** 저장되는 모양 그대로 — Kalshi 실응답을 수집 단계의 매퍼에 통과시킨 항목. */
function kalshiItems(fixture: unknown, ticker: string): MarketExpectation[] {
    const events = mapKalshiEvents(fixture);
    if (!events.ok) throw new Error(`fixture did not map: ${events.reason}`);
    const series = KALSHI_SERIES.find(entry => entry.ticker === ticker);
    if (series === undefined) throw new Error(`no series ${ticker}`);
    return events.data.flatMap(event => {
        const mapped = mapKalshiEvent(event, series, FIXTURE_AS_OF);
        return mapped === null
            ? []
            : [{ ...mapped.expectation, primary: true }];
    });
}

/** 12/9 결정 이후의 관측(12/10)까지 들어온 목표 범위. */
const FRESH_AS_OF = '2026-12-10T00:00:00.000Z';
const fredFresh = (id: string, value: number): MarketExpectation => ({
    ...fredScalar(id, value),
    asOf: FRESH_AS_OF,
});
const RATE_FRED = [
    fredFresh('DFEDTARL', 3.5),
    fredFresh('DFEDTARU', 3.75),
    fredFresh('EFFR', 3.64),
];

const latestOf = (
    overrides: Partial<Record<keyof LatestByFamily, MarketExpectation[]>>
): LatestByFamily =>
    Object.fromEntries(
        Object.entries(overrides).map(([family, items]) => [
            family,
            { asOf: FIXTURE_AS_OF, items },
        ])
    );

const FULL = latestOf({
    policy_rate: [...RATE_FRED, ...kalshiItems(fedDecision, 'KXFEDDECISION')],
    macro_print: kalshiItems(cpiYoy, 'KXCPIYOY'),
});

const eventOf = (
    context: ReturnType<typeof deriveAnalysisMarketContext>,
    label: string
) => context?.events?.find(event => event.label === label);

describe('deriveAnalysisMarketContext', () => {
    describe('다음 FOMC', () => {
        it('금리 선물 경로를 정본으로 하고 동결·인상 확률을 낮은 쪽부터 싣는다', () => {
            const context = deriveAnalysisMarketContext({
                now: FIXTURE_NOW,
                assetClass: 'equity',
                latest: FULL,
                zqRaw: FIXTURE_ZQ,
            });

            const fomc = eventOf(context, 'FOMC 금리 결정');
            expect(fomc).toMatchObject({
                at: '2027-01-27T19:00:00.000Z',
                sourceKind: 'futures',
            });
            expect(fomc?.outcomes?.map(outcome => outcome.name)).toEqual([
                '동결',
                '25bp 인상',
            ]);
            expect(fomc?.outcomes?.[0]?.prob).toBeCloseTo(0.25, 1);
            expect(fomc?.outcomes?.[1]?.prob).toBeCloseTo(0.75, 1);
        });

        it('결정 직후 목표 범위(FRED)가 한 단계 낡았으면 칸 수가 어긋나므로 선물 대신 예측시장을 쓴다', () => {
            const stale = latestOf({
                policy_rate: [
                    // 가장 최근 결정일(12/9)의 값이 마지막 관측이라 결정 반영 전 범위다.
                    fredScalar('DFEDTARL', 3.5),
                    fredScalar('DFEDTARU', 3.75),
                    fredScalar('EFFR', 3.64),
                    ...kalshiItems(fedDecision, 'KXFEDDECISION'),
                ],
            });

            const context = deriveAnalysisMarketContext({
                now: FIXTURE_NOW,
                assetClass: 'equity',
                latest: stale,
                zqRaw: FIXTURE_ZQ,
            });

            expect(eventOf(context, 'FOMC 금리 결정')).toMatchObject({
                sourceKind: 'prediction_market',
            });
        });

        it('동결 결정 직후에도 같은 규칙이라 분석 맥락은 예측시장으로 떨어진다(1~2일 가려지는 것은 설계다)', () => {
            const held = (id: string, value: number): MarketExpectation => ({
                ...fredScalar(id, value),
                asOf: '2026-12-09T00:00:00.000Z',
            });
            const context = deriveAnalysisMarketContext({
                now: FIXTURE_NOW,
                assetClass: 'equity',
                latest: latestOf({
                    policy_rate: [
                        held('DFEDTARL', 3.5),
                        held('DFEDTARU', 3.75),
                        held('EFFR', 3.64),
                        ...kalshiItems(fedDecision, 'KXFEDDECISION'),
                    ],
                }),
                zqRaw: FIXTURE_ZQ,
            });

            expect(eventOf(context, 'FOMC 금리 결정')).toMatchObject({
                sourceKind: 'prediction_market',
            });
        });

        it('결정 이틀 뒤(12/11)에도 관측이 12/9에 머물면 낡은 범위로 보고, 12/10 관측이 들어오면 선물로 돌아온다', () => {
            const at = new Date('2026-12-11T12:00:00.000Z');
            const withTarget = (asOf: string) =>
                latestOf({
                    policy_rate: [
                        ...RATE_FRED.map(item => ({ ...item, asOf })),
                        ...kalshiItems(fedDecision, 'KXFEDDECISION'),
                    ],
                });
            const kindAt = (asOf: string) =>
                eventOf(
                    deriveAnalysisMarketContext({
                        now: at,
                        assetClass: 'equity',
                        latest: withTarget(asOf),
                        zqRaw: FIXTURE_ZQ,
                    }),
                    'FOMC 금리 결정'
                )?.sourceKind;

            expect(kindAt('2026-12-09T00:00:00.000Z')).toBe(
                'prediction_market'
            );
            expect(kindAt('2026-12-10T00:00:00.000Z')).toBe('futures');
        });

        it('월물을 못 읽으면 가장 가까운 예측시장 결정으로 대신하고 sourceKind를 바꾼다', () => {
            const context = deriveAnalysisMarketContext({
                now: FIXTURE_NOW,
                assetClass: 'equity',
                latest: FULL,
                zqRaw: null,
            });

            const fomc = eventOf(context, 'FOMC 금리 결정');
            expect(fomc?.sourceKind).toBe('prediction_market');
            expect(fomc?.at).toBe('2027-01-27T19:00:00.000Z');
            // 5% 미만(인하 0.5%·인상 25bp 초과 2.5%)은 싣지 않는다.
            expect(fomc?.outcomes?.map(outcome => outcome.name)).toEqual([
                '동결',
                '25bp 인상',
            ]);
            expect(fomc?.outcomes?.[1]?.prob).toBeCloseTo(0.6617, 3);
        });

        it('서머타임 기간의 결정 시각(ET 14:00)을 UTC로 바르게 바꾼다', () => {
            const context = deriveAnalysisMarketContext({
                now: new Date('2027-03-10T12:00:00.000Z'),
                assetClass: 'equity',
                latest: FULL,
                zqRaw: null,
            });

            // 1월 결정은 이미 지났고 3월 17일은 EDT(UTC-4)다.
            expect(eventOf(context, 'FOMC 금리 결정')?.at).toBe(
                '2027-03-17T18:00:00.000Z'
            );
        });

        it('호가가 얇은 예측시장은 싣지 않는다', () => {
            const thin = latestOf({
                policy_rate: [
                    ...RATE_FRED,
                    ...kalshiItems(fedDecision, 'KXFEDDECISION').map(item => ({
                        ...item,
                        quality: 'thin' as const,
                    })),
                ],
            });

            expect(
                deriveAnalysisMarketContext({
                    now: FIXTURE_NOW,
                    assetClass: 'equity',
                    latest: thin,
                    zqRaw: null,
                })
            ).toBeUndefined();
        });
    });

    describe('지표 발표', () => {
        it('아직 발표 전인 지표의 구간 확률을 낮은 값부터, 5% 미만은 빼고 싣는다', () => {
            const context = deriveAnalysisMarketContext({
                now: FIXTURE_NOW,
                assetClass: 'equity',
                latest: FULL,
                zqRaw: null,
            });

            const cpi = eventOf(context, 'CPI 발표(전년 대비)');
            expect(cpi).toMatchObject({
                at: '2026-12-10T13:29:00Z',
                sourceKind: 'prediction_market',
            });
            expect(cpi?.outcomes?.map(outcome => outcome.name)).toEqual([
                '3.5~3.6%',
                '3.6~3.7%',
                '3.7~3.8%',
            ]);
            expect(cpi?.outcomes?.map(outcome => outcome.prob)).toEqual([
                0.25, 0.45999999999999996, 0.195,
            ]);
        });

        it('이미 발표 시각이 지난 지표는 싣지 않는다', () => {
            const context = deriveAnalysisMarketContext({
                now: new Date('2026-12-10T14:00:00.000Z'),
                assetClass: 'equity',
                latest: FULL,
                zqRaw: null,
            });

            expect(eventOf(context, 'CPI 발표(전년 대비)')).toBeUndefined();
        });

        it('분석에 쓰지 않는 출처의 항목은 싣지 않는다', () => {
            const context = deriveAnalysisMarketContext({
                now: FIXTURE_NOW,
                assetClass: 'equity',
                latest: latestOf({
                    macro_print: kalshiItems(cpiYoy, 'KXCPIYOY').map(item => ({
                        ...item,
                        source: 'binance' as const,
                    })),
                }),
                zqRaw: null,
            });

            expect(context).toBeUndefined();
        });
    });

    describe('코인', () => {
        const dvol = mapDvol('BTC', dvolBtc);
        const funding = mapBinanceFunding('BTC', binanceBtc);
        if (!dvol.ok || funding === null)
            throw new Error('fixture did not map');
        const cryptoLatest = latestOf({
            crypto_derivs: [
                dvolExpectation(dvol.data),
                fundingExpectation(funding),
            ],
        });

        it('기초 자산의 DVOL과 펀딩비를 싣는다(펀딩비는 8시간 주기당 %)', () => {
            const context = deriveAnalysisMarketContext({
                now: FIXTURE_NOW,
                assetClass: 'crypto',
                symbol: 'BTCUSD',
                latest: cryptoLatest,
                zqRaw: null,
            });

            expect(context?.crypto).toEqual({
                dvol: dvol.data.latest.close,
                fundingRatePct: funding.rate * 100,
            });
        });

        it('파생 지표가 없는 코인은 crypto 조각을 만들지 않는다', () => {
            expect(
                deriveAnalysisMarketContext({
                    now: FIXTURE_NOW,
                    assetClass: 'crypto',
                    symbol: 'SOLUSD',
                    latest: cryptoLatest,
                    zqRaw: null,
                })
            ).toBeUndefined();
        });

        it('주식에는 코인 파생 지표를 싣지 않는다', () => {
            expect(
                deriveAnalysisMarketContext({
                    now: FIXTURE_NOW,
                    assetClass: 'equity',
                    symbol: 'BTCUSD',
                    latest: cryptoLatest,
                    zqRaw: null,
                })
            ).toBeUndefined();
        });
    });

    it('주식 맥락에 옵션 내재 변동폭을 싣지 않는다(옵션 축이 이미 말한다)', () => {
        const context = deriveAnalysisMarketContext({
            now: FIXTURE_NOW,
            assetClass: 'equity',
            latest: FULL,
            zqRaw: FIXTURE_ZQ,
        });

        expect(context).toBeDefined();
        expect(context).not.toHaveProperty('optionsImpliedMove');
    });

    it('말할 것이 하나도 없으면 undefined다(호출부가 옵션을 생략한다)', () => {
        expect(
            deriveAnalysisMarketContext({
                now: FIXTURE_NOW,
                assetClass: 'equity',
                latest: {},
                zqRaw: null,
            })
        ).toBeUndefined();
    });

    it('활성 이슈는 싣지 않는다(검수 표시가 있는 이슈 목록이 아직 없다)', () => {
        const context = deriveAnalysisMarketContext({
            now: FIXTURE_NOW,
            assetClass: 'equity',
            latest: FULL,
            zqRaw: FIXTURE_ZQ,
        });

        expect(context).not.toHaveProperty('activeIssues');
    });
});

/** 1월 회의(1/27) 1주 전 — 주봉 분석 창(한 달) 안, 5분봉 창(하루) 밖이다. */
const NEAR_JAN_MEETING = new Date('2027-01-20T12:00:00.000Z');

describe('core 블록과 캐시 키 안정성', () => {
    const build = (
        item: MarketExpectation,
        zqRaw: typeof FIXTURE_ZQ | null = null
    ) =>
        deriveAnalysisMarketContext({
            now: NEAR_JAN_MEETING,
            assetClass: 'equity',
            latest: latestOf({ policy_rate: [...RATE_FRED, item] }),
            zqRaw,
        });
    const FOMC = kalshiItems(
        fedDecision,
        'KXFEDDECISION'
    )[0] as MarketExpectation;
    const withProb = (hold: number, hike: number): MarketExpectation => ({
        ...FOMC,
        outcomes: [
            { key: 'H0', label: 'Hold', prob: hold },
            { key: 'H25', label: 'Hike 25bps', prob: hike },
        ],
    });
    const block = (context: ReturnType<typeof build>) =>
        renderAnalysisMarketContext(context, {
            kind: 'overall',
            now: NEAR_JAN_MEETING,
            timeframe: '1Week',
            assetClass: 'equity',
        });

    it('분석 창 안의 일정은 5%p로 묶은 한 줄 블록이 된다', () => {
        const rendered = block(build(withProb(0.26, 0.74)));

        expect(rendered).toContain('동결 25%, 25bp 인상 75%');
    });

    it('같은 5%p 칸 안에서 값이 움직이면 블록이 같다(캐시 키 지문이 같다)', () => {
        expect(block(build(withProb(0.26, 0.74)))).toBe(
            block(build(withProb(0.24, 0.76)))
        );
    });

    it('칸이 바뀌면 블록이 달라진다', () => {
        expect(block(build(withProb(0.26, 0.74)))).not.toBe(
            block(build(withProb(0.36, 0.64)))
        );
    });

    it('창 밖의 일정만 있으면 블록이 비어 프롬프트가 그대로다', () => {
        const rendered = renderAnalysisMarketContext(
            build(withProb(0.26, 0.74)),
            {
                kind: 'chart',
                now: NEAR_JAN_MEETING,
                timeframe: '5Min',
                assetClass: 'equity',
            }
        );

        expect(rendered).toBe('');
    });
});

describe('narrowToNewsContext', () => {
    const context = deriveAnalysisMarketContext({
        now: new Date('2026-12-10T12:00:00.000Z'),
        assetClass: 'equity',
        latest: FULL,
        zqRaw: FIXTURE_ZQ,
    });

    it('앞으로 3일 안의 확률이 있는 일정만 남기고 나머지 조각은 버린다', () => {
        const narrowed = narrowToNewsContext(
            context,
            new Date('2026-12-10T12:00:00.000Z')
        );

        expect(narrowed?.events?.map(event => event.label)).toEqual([
            'CPI 발표(전년 대비)',
        ]);
        expect(narrowed).not.toHaveProperty('crypto');
    });

    it('가까운 일정이 없으면 undefined다', () => {
        expect(
            narrowToNewsContext(context, new Date('2026-12-01T00:00:00.000Z'))
        ).toBeUndefined();
        expect(narrowToNewsContext(undefined, FIXTURE_NOW)).toBeUndefined();
    });
});

describe('cryptoDerivsAssetOf', () => {
    it.each([
        ['BTCUSD', 'BTC'],
        ['ethusd', 'ETH'],
        ['BTC', 'BTC'],
        ['BTCUSDT', 'BTC'],
        ['SOLUSD', null],
        ['AAPL', null],
    ])('%s는 %s', (symbol, expected) => {
        expect(cryptoDerivsAssetOf(symbol)).toBe(expected);
    });
});
