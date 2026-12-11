vi.mock('server-only', () => ({}));

import { describe, expect, it } from 'vitest';
import { mapKalshiEvent } from '@/entities/market-expectations/lib/mapKalshiEvent';
import {
    mapPolymarketEvent,
    polymarketEventSubject,
    polymarketFedCutsSubject,
    polymarketFomcSubject,
} from '@/entities/market-expectations/lib/mapPolymarketEvent';
import { selectPrimary } from '@/entities/market-expectations/lib/selectPrimary';
import kalshiFedDecision from '@/shared/api/kalshi/__tests__/fixtures/kxfeddecision.json';
import { mapKalshiEvents } from '@/shared/api/kalshi/kalshiClient';
import fedCutsYear from '@/shared/api/polymarket/__tests__/fixtures/fedCutsYear.json';
import fedDecisionJanuary from '@/shared/api/polymarket/__tests__/fixtures/fedDecisionJanuary.json';
import fedEmergencyCut from '@/shared/api/polymarket/__tests__/fixtures/fedEmergencyCut.json';
import iranCeasefireLadder from '@/shared/api/polymarket/__tests__/fixtures/iranCeasefireLadder.json';
import iranInvasion from '@/shared/api/polymarket/__tests__/fixtures/iranInvasion.json';
import { mapPolymarketEvents } from '@/shared/api/polymarket/gammaClient';
import type { PolymarketEvent } from '@/shared/api/polymarket/polymarket.types';
import { KALSHI_SERIES } from '@/shared/config/marketExpectations';

const AS_OF = '2026-12-10T11:00:00.000Z';

function eventOf(fixture: unknown): PolymarketEvent {
    const result = mapPolymarketEvents(fixture);
    const first = result.ok ? result.data[0] : undefined;
    if (first === undefined) throw new Error('fixture did not map');
    return first;
}

const sum = (probs: readonly number[]): number =>
    probs.reduce((total, value) => total + value, 0);

describe('polymarketFomcSubject', () => {
    it('endDate(ET 23:59 = UTC 다음 날 04:59)를 ET 날짜로 읽어 결정일을 얻는다', () => {
        const january = eventOf(fedDecisionJanuary);

        expect(january.endDate).toBe('2027-01-28T04:59:00Z');
        expect(polymarketFomcSubject(january)).toBe('fomc:2027-01-27');
    });

    it('서머타임(EDT) 달도 같은 결정일로 읽는다', () => {
        const january = eventOf(fedDecisionJanuary);

        expect(
            polymarketFomcSubject({
                ...january,
                slug: 'fed-decision-in-march-2027',
                endDate: '2027-03-18T03:59:00Z',
            })
        ).toBe('fomc:2027-03-17');
        expect(
            polymarketFomcSubject({
                ...january,
                slug: 'fed-decision-in-april-2027',
                endDate: '2027-04-28T23:59:00Z',
            })
        ).toBe('fomc:2027-04-28');
    });

    it('연준 결정 이벤트가 아니거나 날짜가 없으면 null이다', () => {
        const january = eventOf(fedDecisionJanuary);

        expect(
            polymarketFomcSubject({
                ...january,
                slug: 'how-many-fed-rate-cuts-in-2026',
            })
        ).toBeNull();
        expect(polymarketFomcSubject({ ...january, endDate: null })).toBeNull();
        expect(
            polymarketFomcSubject({ ...january, endDate: 'soon' })
        ).toBeNull();
    });
});

describe('mapPolymarketEvent: 다중 시장 (Fed Decision in January 실응답)', () => {
    const january = eventOf(fedDecisionJanuary);
    const mapped = mapPolymarketEvent(
        january,
        { family: 'policy_rate', market: 'us', subject: 'fomc:2027-01-27' },
        AS_OF
    );

    it('시장마다 Yes 가격이 결과 하나이고, 배타적 묶음은 합 1로 정규화한다', () => {
        const raw = fedDecisionJanuary[0]?.markets.map(m =>
            Number(JSON.parse(m.outcomePrices)[0])
        );
        const rawSum = sum(raw ?? []);

        expect(mapped?.rawSum).toBeCloseTo(rawSum);
        expect(mapped?.expectation.outcomes).toHaveLength(5);
        expect(
            sum(mapped?.expectation.outcomes?.map(o => o.prob) ?? [])
        ).toBeCloseTo(1);
        mapped?.expectation.outcomes?.forEach((outcome, index) => {
            expect(outcome.prob).toBeCloseTo((raw?.[index] ?? NaN) / rawSum);
            expect(outcome.label).toBe(
                fedDecisionJanuary[0]?.markets[index]?.groupItemTitle
            );
        });
    });

    it('거래액·미결제는 이벤트 값이고 출처는 예측시장, 질문은 이벤트 제목이다', () => {
        expect(mapped?.expectation).toMatchObject({
            family: 'policy_rate',
            subject: 'fomc:2027-01-27',
            source: 'polymarket',
            sourceKind: 'prediction_market',
            sourceRef: 'fed-decision-in-january-20260729233815502',
            question: 'Fed Decision in January?',
            resolvesAt: '2027-01-28T04:59:00Z',
            asOf: AS_OF,
            primary: false,
        });
        expect(mapped?.expectation.liquidity.volume24hUsd).toBe(
            fedDecisionJanuary[0]?.volume24hr
        );
        expect(mapped?.expectation.liquidity.openInterest).toBe(
            fedDecisionJanuary[0]?.openInterest
        );
    });
});

describe('mapPolymarketEvent: 단일 시장 (Fed emergency rate cut 실응답)', () => {
    it('Yes/No 결과를 그대로 싣고 질문은 시장 질문이다', () => {
        const mapped = mapPolymarketEvent(
            eventOf(fedEmergencyCut),
            {
                family: 'event_odds',
                market: 'us',
                subject: 'fed-emergency-cut:2026',
            },
            AS_OF
        );

        const prices = JSON.parse(
            fedEmergencyCut[0]?.markets[0]?.outcomePrices ?? '[]'
        ).map(Number);
        expect(mapped?.rawSum).toBeNull();
        expect(mapped?.expectation.outcomes).toEqual([
            { key: 'yes', label: 'Yes', prob: prices[0] },
            { key: 'no', label: 'No', prob: prices[1] },
        ]);
        expect(mapped?.expectation.question).toBe(
            fedEmergencyCut[0]?.markets[0]?.question
        );
    });
});

describe('같은 대상의 두 예측시장 대표 선정 (실응답 조합)', () => {
    it('1월 FOMC는 Polymarket(24시간 1.5M)이 Kalshi(약 34만)보다 크므로 Polymarket이 대표다', () => {
        const kalshiEvents = mapKalshiEvents(kalshiFedDecision);
        const series = KALSHI_SERIES.find(s => s.ticker === 'KXFEDDECISION');
        const kalshiJan = kalshiEvents.ok ? kalshiEvents.data[0] : undefined;
        if (series === undefined || kalshiJan === undefined) {
            throw new Error('fixture or series missing');
        }
        const kalshi = mapKalshiEvent(kalshiJan, series, AS_OF)?.expectation;
        const polymarketEvent = eventOf(fedDecisionJanuary);
        const subject = polymarketFomcSubject(polymarketEvent);
        const polymarket =
            subject === null
                ? undefined
                : mapPolymarketEvent(
                      polymarketEvent,
                      { family: 'policy_rate', market: 'us', subject },
                      AS_OF
                  )?.expectation;
        if (kalshi === undefined || polymarket === undefined) {
            throw new Error('mapping failed');
        }

        expect(kalshi.subject).toBe(polymarket.subject);
        const result = selectPrimary([kalshi, polymarket]);

        expect(result.map(r => [r.source, r.primary])).toEqual([
            ['kalshi', false],
            ['polymarket', true],
        ]);
    });
});

describe('polymarketFedCutsSubject', () => {
    it('연간 인하 횟수 이벤트는 연도를 대상 이름으로 쓴다', () => {
        expect(polymarketFedCutsSubject(eventOf(fedCutsYear))).toBe(
            'fed-cuts:2026'
        );
    });

    it('회의별 결정이나 긴급 인하 이벤트는 읽지 않는다', () => {
        expect(
            polymarketFedCutsSubject(eventOf(fedDecisionJanuary))
        ).toBeNull();
        expect(polymarketFedCutsSubject(eventOf(fedEmergencyCut))).toBeNull();
    });

    it('배타적 묶음이 아니면 횟수 분포가 아니라 읽지 않는다', () => {
        expect(
            polymarketFedCutsSubject({
                ...eventOf(fedCutsYear),
                negRisk: false,
            })
        ).toBeNull();
    });

    it('연간 인하 횟수는 13개 결과를 합 1로 맞춘다', () => {
        const event = eventOf(fedCutsYear);
        const mapped = mapPolymarketEvent(
            event,
            { family: 'policy_rate', market: 'us', subject: 'fed-cuts:2026' },
            AS_OF
        );

        expect(mapped?.expectation.outcomes).toHaveLength(13);
        expect(
            sum(mapped?.expectation.outcomes?.map(o => o.prob) ?? [])
        ).toBeCloseTo(1);
        expect(mapped?.expectation.question).toBe(
            'How many Fed rate cuts in 2026?'
        );
    });
});

describe('polymarketEventSubject', () => {
    it('시장 하나짜리 이벤트는 슬러그를 대상 이름으로 쓴다', () => {
        expect(polymarketEventSubject(eventOf(iranInvasion))).toBe(
            'event:will-the-us-invade-iran-before-2027'
        );
    });

    it('비배타적 날짜 사다리(시장 여럿)는 누적 확률이라 읽지 않는다', () => {
        const ladder = eventOf(iranCeasefireLadder);

        expect(ladder.markets.length).toBeGreaterThan(1);
        expect(polymarketEventSubject(ladder)).toBeNull();
    });

    it('배타적 묶음은 시장이 한도(12) 이하일 때만 읽는다', () => {
        const base = eventOf(fedCutsYear);

        expect(
            polymarketEventSubject({
                ...base,
                markets: base.markets.slice(0, 12),
            })
        ).toBe(`event:${base.slug}`);
        expect(polymarketEventSubject(base)).toBeNull();
    });

    it('예/아니오 시장은 두 결과를 그대로 싣는다', () => {
        const mapped = mapPolymarketEvent(
            eventOf(iranInvasion),
            {
                family: 'event_odds',
                market: 'global',
                subject: 'event:will-the-us-invade-iran-before-2027',
            },
            AS_OF
        );

        expect(mapped?.expectation.outcomes?.map(o => o.key)).toEqual([
            'yes',
            'no',
        ]);
        expect(mapped?.expectation.outcomes?.[0]?.prob).toBeCloseTo(0.0265);
    });
});
