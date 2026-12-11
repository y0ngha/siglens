vi.mock('server-only', () => ({}));

import { describe, expect, it } from 'vitest';
import { mapKalshiEvent } from '@/entities/market-expectations/lib/mapKalshiEvent';
import cbDecisionKorea from '@/shared/api/kalshi/__tests__/fixtures/kxcbdecisionkorea.json';
import cpiYoy from '@/shared/api/kalshi/__tests__/fixtures/kxcpiyoy.json';
import fedDecision from '@/shared/api/kalshi/__tests__/fixtures/kxfeddecision.json';
import govtShutdown from '@/shared/api/kalshi/__tests__/fixtures/kxgovtshutdown.json';
import inx from '@/shared/api/kalshi/__tests__/fixtures/kxinx.json';
import newTariffs from '@/shared/api/kalshi/__tests__/fixtures/kxnewtariffs.json';
import treasury10yMonthly from '@/shared/api/kalshi/__tests__/fixtures/kxust10am.json';
import type { KalshiEvent } from '@/shared/api/kalshi/kalshi.types';
import { mapKalshiEvents } from '@/shared/api/kalshi/kalshiClient';
import {
    KALSHI_SERIES,
    type KalshiSeriesConfig,
} from '@/shared/config/marketExpectations';

const AS_OF = '2026-12-10T11:00:00.000Z';

function seriesConfig(ticker: string): KalshiSeriesConfig {
    const found = KALSHI_SERIES.find(series => series.ticker === ticker);
    if (found === undefined) throw new Error(`no series config for ${ticker}`);
    return found;
}

function eventsOf(fixture: unknown): KalshiEvent[] {
    const result = mapKalshiEvents(fixture);
    if (!result.ok) throw new Error(`fixture did not map: ${result.reason}`);
    return result.data;
}

const sum = (probs: readonly number[]): number =>
    probs.reduce((total, value) => total + value, 0);

describe('mapKalshiEvent: 배타적 이벤트 (KXFEDDECISION-27JAN 실응답)', () => {
    const [jan] = eventsOf(fedDecision);
    if (jan === undefined) throw new Error('fixture empty');
    const mapped = mapKalshiEvent(jan, seriesConfig('KXFEDDECISION'), AS_OF);

    it('subject는 결정일, 출처는 예측시장이다', () => {
        expect(mapped?.expectation).toMatchObject({
            family: 'policy_rate',
            subject: 'fomc:2027-01-27',
            market: 'us',
            source: 'kalshi',
            sourceKind: 'prediction_market',
            resolvesAt: '2027-01-27T19:00:00Z',
            question: 'Fed decision in Jan 2027?',
            sourceRef: 'KXFEDDECISION-27JAN',
            asOf: AS_OF,
            primary: false,
            scalar: null,
        });
    });

    it('호가 중간값을 합 1로 정규화하고 정규화 전 합을 돌려준다', () => {
        // 중간값: C>25 .005, C25 .005, H0 .305, H25 .665, H>25 .025 → 합 1.005
        expect(mapped?.rawSum).toBeCloseTo(1.005);
        const probs = mapped?.expectation.outcomes?.map(o => o.prob) ?? [];
        expect(sum(probs)).toBeCloseTo(1);
        const hike25 = mapped?.expectation.outcomes?.find(o => o.key === 'H25');
        expect(hike25?.label).toBe('Hike 25bps');
        expect(hike25?.prob).toBeCloseTo(0.665 / 1.005);
        expect(mapped?.expectation.outcomes?.map(o => o.key)).toEqual([
            'C26',
            'C25',
            'H0',
            'H25',
            'H26',
        ]);
    });

    it('거래액·미결제는 시장 합이고 호가 차이는 0.5에 가장 가까운 결과의 것이다', () => {
        expect(mapped?.expectation.liquidity.volume24hUsd).toBeCloseTo(
            23404.51 + 28456.93 + 91650.59 + 150058.84 + 46340.77
        );
        expect(mapped?.expectation.liquidity.openInterest).toBeCloseTo(
            91637.36 + 159902.75 + 235890.07 + 347686.63 + 130569.18
        );
        // H25(.665)가 0.5에 가장 가깝다: 0.67 - 0.66
        expect(mapped?.expectation.liquidity.spread).toBeCloseTo(0.01);
        expect(mapped?.expectation.quality).toBe('ok');
        expect(mapped?.dropped).toBe(0);
    });

    it('두 번째 이벤트(3월)는 그 회의의 날짜를 subject로 쓴다', () => {
        const [, mar] = eventsOf(fedDecision);
        const marMapped =
            mar === undefined
                ? null
                : mapKalshiEvent(mar, seriesConfig('KXFEDDECISION'), AS_OF);

        expect(marMapped?.expectation.subject).toBe('fomc:2027-03-17');
    });
});

describe('mapKalshiEvent: 사다리 (KXCPIYOY-26NOV 실응답)', () => {
    const [nov] = eventsOf(cpiYoy);
    if (nov === undefined) throw new Error('fixture empty');
    const mapped = mapKalshiEvent(nov, seriesConfig('KXCPIYOY'), AS_OF);

    it('"X 초과" 중간값을 구간 확률로 바꾸고 합은 1이다', () => {
        expect(mapped?.expectation.subject).toBe('cpi-yoy:2026-11');
        expect(mapped?.rawSum).toBeNull();
        const buckets = mapped?.expectation.outcomes ?? [];
        expect(buckets.map(b => b.key)).toEqual([
            'lt:3.3%',
            'b:3.3%-3.4%',
            'b:3.4%-3.5%',
            'b:3.5%-3.6%',
            'b:3.6%-3.7%',
            'b:3.7%-3.8%',
            'b:3.8%-3.9%',
            'b:3.9%-4%',
            'gt:4%',
        ]);
        expect(buckets[0]).toMatchObject({
            label: null,
            bounds: { lower: null, upper: 3.3, unit: '%' },
        });
        // 중간값: 3.3 .995, 3.4 .985, 3.5 .955, 3.6 .705, 3.7 .245, 3.8 .05, 3.9 .005, 4.0 .005
        const expected = [
            0.005, 0.01, 0.03, 0.25, 0.46, 0.195, 0.045, 0, 0.005,
        ];
        buckets.forEach((bucket, index) =>
            expect(bucket.prob).toBeCloseTo(expected[index] ?? NaN)
        );
        expect(sum(buckets.map(b => b.prob))).toBeCloseTo(1);
    });

    it('이벤트에 strike_date가 없으면 접미사(26NOV)에서 월을, 해소 시각은 첫 시장 마감에서 얻는다', () => {
        expect(nov.strikeDate).toBeNull();
        expect(mapped?.expectation.resolvesAt).toBe(nov.markets[0]?.closeTime);
    });
});

describe('mapKalshiEvent: 구간 이벤트 (KXINX-26DEC10H1600 실응답)', () => {
    const [today] = eventsOf(inx);
    if (today === undefined) throw new Error('fixture empty');

    it('less/between/greater 구간을 그대로 결과로 쓰고, 가격이 없는 구간은 빼고 합 1로 맞춘다', () => {
        const mapped = mapKalshiEvent(today, seriesConfig('KXINXWD'), AS_OF);

        expect(mapped?.expectation.subject).toBe('spx-week:2026-12-10');
        expect(mapped?.expectation.outcomes?.map(o => o.label)).toEqual([
            '6,899.9999 or below',
            '7,200 to 7,224.9999',
            '7,250 to 7,274.9999',
            '7,600 or above',
        ]);
        expect(
            sum(mapped?.expectation.outcomes?.map(o => o.prob) ?? [])
        ).toBeCloseTo(1);
        // 가격이 있는 네 구간: 0.01(호가 0.00/0.02) + 0.105(0.08/0.13, 차이 0.05 경계) + 0.13(체결가) + 0.01
        expect(mapped?.rawSum).toBeCloseTo(0.255);
    });

    it('호가가 넓고 체결이 없는 구간 셋은 dropped로 세고 시장 품질을 thin으로 낮춘다', () => {
        const mapped = mapKalshiEvent(today, seriesConfig('KXINXWD'), AS_OF);

        expect(mapped?.dropped).toBe(3);
        expect(mapped?.expectation.quality).toBe('thin');
    });
});

describe('mapKalshiEvent: 믿을 수 없는 값', () => {
    it('호가가 넓고 체결이 없는 사다리는 단이 모자라 기대를 만들지 않는다 (KXUST10AM 실응답)', () => {
        const [event] = eventsOf(treasury10yMonthly);
        if (event === undefined) throw new Error('fixture empty');

        expect(
            mapKalshiEvent(event, seriesConfig('KXUST10AM'), AS_OF)
        ).toBeNull();
    });

    it('배타적 이벤트에서 가격이 없는 시장을 빼면 dropped를 세고 thin으로 낮춘다', () => {
        const [jan] = eventsOf(fedDecision);
        if (jan === undefined) throw new Error('fixture empty');
        const [first, ...rest] = jan.markets;
        if (first === undefined) throw new Error('fixture empty');
        const noPrice: KalshiEvent = {
            ...jan,
            markets: [
                { ...first, yesBid: null, yesAsk: null, lastPrice: null },
                ...rest,
            ],
        };

        const mapped = mapKalshiEvent(
            noPrice,
            seriesConfig('KXFEDDECISION'),
            AS_OF
        );

        expect(mapped?.dropped).toBe(1);
        expect(mapped?.expectation.quality).toBe('thin');
        expect(mapped?.expectation.outcomes).toHaveLength(4);
    });

    it('이미 마감된 시장(status active 아님)은 결과에서 제외한다', () => {
        const [jan] = eventsOf(fedDecision);
        if (jan === undefined) throw new Error('fixture empty');
        const [first, ...rest] = jan.markets;
        if (first === undefined) throw new Error('fixture empty');
        const closed: KalshiEvent = {
            ...jan,
            markets: [{ ...first, status: 'finalized' }, ...rest],
        };

        const mapped = mapKalshiEvent(
            closed,
            seriesConfig('KXFEDDECISION'),
            AS_OF
        );

        expect(mapped?.expectation.outcomes?.map(o => o.key)).not.toContain(
            'C26'
        );
    });

    it('거래가 얇으면 thin이다', () => {
        const [jan] = eventsOf(fedDecision);
        if (jan === undefined) throw new Error('fixture empty');
        const thin: KalshiEvent = {
            ...jan,
            markets: jan.markets.map(market => ({ ...market, volume24h: 10 })),
        };

        const mapped = mapKalshiEvent(
            thin,
            seriesConfig('KXFEDDECISION'),
            AS_OF
        );

        expect(mapped?.expectation.quality).toBe('thin');
    });

    it('subject 날짜를 얻을 수 없으면 null이다', () => {
        const [jan] = eventsOf(fedDecision);
        if (jan === undefined) throw new Error('fixture empty');
        const undated: KalshiEvent = {
            ...jan,
            strikeDate: null,
            markets: jan.markets.map(market => ({
                ...market,
                closeTime: null,
            })),
        };

        expect(
            mapKalshiEvent(undated, seriesConfig('KXFEDDECISION'), AS_OF)
        ).toBeNull();
    });
});

describe('mapKalshiEvent: 중앙은행 결정 (KXCBDECISIONKOREA 실응답)', () => {
    const [jan] = eventsOf(cbDecisionKorea);
    if (jan === undefined) throw new Error('fixture empty');
    const mapped = mapKalshiEvent(
        jan,
        seriesConfig('KXCBDECISIONKOREA'),
        AS_OF
    );

    it('대상 이름은 티커에 적힌 회의 날짜다', () => {
        expect(mapped?.expectation).toMatchObject({
            family: 'policy_rate',
            subject: 'bok:2027-01-13',
            market: 'kr',
            source: 'kalshi',
            sourceRef: 'KXCBDECISIONKOREA-27JAN13',
            question: 'Bank of Korea rate decision in January',
        });
    });

    it('결과 다섯 개를 합 1로 맞추고 동결이 가장 높다', () => {
        const outcomes = mapped?.expectation.outcomes ?? [];
        expect(outcomes.map(outcome => outcome.key)).toEqual([
            'C25P',
            'C25',
            'HOLD',
            'H25',
            'H25P',
        ]);
        expect(sum(outcomes.map(outcome => outcome.prob))).toBeCloseTo(1);
        const top = outcomes.toSorted((a, b) => b.prob - a.prob)[0];
        expect(top?.key).toBe('HOLD');
    });

    it('접미사가 월·일 형식이 아닌 티커는 대상을 못 만들어 null이다', () => {
        const odd: KalshiEvent = { ...jan, ticker: 'KXCBDECISIONKOREA-JAN' };
        expect(
            mapKalshiEvent(odd, seriesConfig('KXCBDECISIONKOREA'), AS_OF)
        ).toBeNull();
    });
});

describe('mapKalshiEvent: 시장 하나짜리 예/아니오 이벤트', () => {
    it('셧다운은 yes·no 두 결과이고 합이 1이며 대상 날짜는 마감일이다', () => {
        const [event] = eventsOf(govtShutdown);
        if (event === undefined) throw new Error('fixture empty');
        const mapped = mapKalshiEvent(
            event,
            seriesConfig('KXGOVTSHUTDOWN'),
            AS_OF
        );

        expect(mapped?.expectation).toMatchObject({
            family: 'event_odds',
            subject: 'event-shutdown:2026-12-12',
            market: 'us',
            question: 'Government shutdown on Dec 12, 2026?',
        });
        const outcomes = mapped?.expectation.outcomes ?? [];
        expect(outcomes.map(outcome => outcome.key)).toEqual(['yes', 'no']);
        expect(outcomes[0]?.prob).toBeCloseTo(0.095, 2);
        expect(sum(outcomes.map(outcome => outcome.prob))).toBeCloseTo(1);
    });

    it('새 관세는 티커의 달(`26DEC`)을 대상 이름으로 쓴다', () => {
        const [event] = eventsOf(newTariffs);
        if (event === undefined) throw new Error('fixture empty');

        expect(
            mapKalshiEvent(event, seriesConfig('KXNEWTARIFFS'), AS_OF)
                ?.expectation.subject
        ).toBe('event-tariffs:2026-12');
    });

    it('시장이 하나여도 사다리 단(`greater`)이면 구간으로 바꿀 수 없어 null이다', () => {
        const [event] = eventsOf(govtShutdown);
        if (event === undefined) throw new Error('fixture empty');
        const [market] = event.markets;
        if (market === undefined) throw new Error('fixture empty');
        const ladderLike: KalshiEvent = {
            ...event,
            markets: [{ ...market, strikeType: 'greater', floorStrike: 3 }],
        };

        expect(
            mapKalshiEvent(ladderLike, seriesConfig('KXGOVTSHUTDOWN'), AS_OF)
        ).toBeNull();
    });
});
