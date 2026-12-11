import { classifyQuality } from '@/entities/market-expectations/lib/classifyQuality';
import { normalizeProbabilities } from '@/entities/market-expectations/lib/normalizeProbabilities';
import type {
    ExpectationFamily,
    ExpectationLiquidity,
    ExpectationMarket,
    ExpectationOutcome,
    MarketExpectation,
} from '@/entities/market-expectations/model';
import type {
    PolymarketEvent,
    PolymarketMarket,
} from '@/shared/api/polymarket/polymarket.types';
import { EVENT_ODDS_MAX_MARKETS } from '@/shared/config/marketExpectations';
import { zonedDate } from '@/shared/lib/marketSessionDate';

export interface PolymarketEventMeta {
    readonly family: ExpectationFamily;
    readonly market: ExpectationMarket;
    /** 같은 대상을 다루는 다른 출처와 맞출 키(`fomc:2027-01-27`). */
    readonly subject: string;
}

export interface PolymarketMapping {
    readonly expectation: MarketExpectation;
    /** 배타적 묶음(`negRisk`)의 정규화 전 합. 아니면 `null`. */
    readonly rawSum: number | null;
}

const ET_TIME_ZONE = 'America/New_York';
const FED_DECISION_SLUG = /^fed-decision-in-/;

/**
 * 연준 결정 이벤트(`fed-decision-in-january-…`)의 `subject`. Polymarket은 `endDate`를 ET 23:59로 잡아 UTC로는
 * 결정일 다음 날이므로(`2027-01-28T04:59Z`) ET 달력 날짜로 읽어야 Kalshi의 `fomc:2027-01-27`과 맞는다.
 * 연준 결정 이벤트가 아니면 `null`.
 */
export function polymarketFomcSubject(event: PolymarketEvent): string | null {
    if (!FED_DECISION_SLUG.test(event.slug) || event.endDate === null) {
        return null;
    }
    const end = new Date(event.endDate);
    return Number.isFinite(end.getTime())
        ? `fomc:${zonedDate(end, ET_TIME_ZONE)}`
        : null;
}

const FED_CUTS_SLUG = /^how-many-fed-rate-cuts-in-(\d{4})$/;

/**
 * 연간 연준 인하 횟수 이벤트(`how-many-fed-rate-cuts-in-2026`)의 `subject`(`fed-cuts:2026`). 배타적 묶음(`negRisk`)만
 * 횟수 분포로 읽는다. 아니면 `null`.
 */
export function polymarketFedCutsSubject(
    event: PolymarketEvent
): string | null {
    const year = FED_CUTS_SLUG.exec(event.slug)?.[1];
    return year === undefined || !event.negRisk ? null : `fed-cuts:${year}`;
}

/**
 * 사건 확률로 읽을 수 있는 이벤트의 `subject`(`event:<슬러그>`). 시장이 하나(예/아니오)이거나 배타적 묶음이 한도
 * (`EVENT_ODDS_MAX_MARKETS`) 이하일 때만이다. 날짜 사다리(비배타적 다중 시장)는 누적 확률이라 분포로 보이면 오해를 부르고,
 * 한도를 넘는 후보 목록(대선 후보 128명)은 한 줄 막대로 읽히지 않아 건너뛴다.
 */
export function polymarketEventSubject(event: PolymarketEvent): string | null {
    const count = event.markets.length;
    if (count === 1) return `event:${event.slug}`;
    return event.negRisk && count <= EVENT_ODDS_MAX_MARKETS
        ? `event:${event.slug}`
        : null;
}

/** 시장의 "Yes" 가격. 결과 이름이 `Yes`가 아니면 `null`. */
function yesPrice(market: PolymarketMarket): number | null {
    const index = market.outcomes.findIndex(
        outcome => outcome.toLowerCase() === 'yes'
    );
    return market.outcomePrices[index] ?? null;
}

/** 0.5에 가장 가까운 시장의 호가 차이. */
function representativeSpread(
    markets: readonly PolymarketMarket[]
): number | null {
    const closest = markets
        .flatMap(market => {
            const price = yesPrice(market) ?? market.outcomePrices[0];
            return price === undefined ? [] : [{ market, price }];
        })
        .toSorted(
            (a, b) => Math.abs(a.price - 0.5) - Math.abs(b.price - 0.5)
        )[0];
    return closest?.market.spread ?? null;
}

function buildOutcomes(event: PolymarketEvent): {
    outcomes: ExpectationOutcome[];
    rawSum: number | null;
} | null {
    const [only] = event.markets;
    if (event.markets.length === 1 && only !== undefined) {
        return {
            outcomes: only.outcomes.flatMap((label, index) => {
                const prob = only.outcomePrices[index];
                return prob === undefined
                    ? []
                    : [{ key: label.toLowerCase(), label, prob }];
            }),
            rawSum: null,
        };
    }
    const outcomes = event.markets.flatMap((market): ExpectationOutcome[] => {
        const prob = yesPrice(market);
        return prob === null
            ? []
            : [
                  {
                      key: market.id,
                      label: market.groupItemTitle ?? market.question,
                      prob,
                  },
              ];
    });
    if (outcomes.length === 0) return null;
    if (!event.negRisk) return { outcomes, rawSum: null };
    const normalized = normalizeProbabilities(outcomes);
    return { outcomes: [...normalized.outcomes], rawSum: normalized.rawSum };
}

/**
 * Polymarket 이벤트 → 시장 기대. 이벤트에 시장이 하나면 그 시장의 결과(Yes/No)를 그대로 쓰고, 여럿이면 시장마다
 * "Yes" 가격이 결과 하나다(`negRisk` 묶음은 합 1로 맞춘다). `outcomePrices`는 플랫폼이 계산한 중간값이라
 * 호가에서 다시 계산하지 않는다.
 */
export function mapPolymarketEvent(
    event: PolymarketEvent,
    meta: PolymarketEventMeta,
    asOf: string
): PolymarketMapping | null {
    const built = buildOutcomes(event);
    if (built === null) return null;
    const liquidity: ExpectationLiquidity = {
        volume24hUsd: event.volume24hr,
        openInterest: event.openInterest,
        spread: representativeSpread(event.markets),
    };
    const [only] = event.markets;
    const question =
        event.markets.length === 1 && only !== undefined
            ? only.question
            : event.title;
    return {
        expectation: {
            family: meta.family,
            subject: meta.subject,
            market: meta.market,
            source: 'polymarket',
            sourceKind: 'prediction_market',
            outcomes: built.outcomes,
            scalar: null,
            resolvesAt: event.endDate,
            liquidity,
            quality: classifyQuality(liquidity),
            question: question === '' ? null : question,
            sourceRef: event.slug,
            asOf,
            primary: false,
        },
        rawSum: built.rawSum,
    };
}
