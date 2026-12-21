import 'server-only';
import {
    priceLevelStart,
    type PriceLevelCondition,
    type PriceLevelTarget,
} from '@y0ngha/siglens-core';
import { staleKrListingDate } from '@/entities/ticker/lib/freshness';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { MS_PER_SECOND } from '@/shared/config/time';
import type { PriceAlertRecord } from '@/shared/db/types';
import {
    PRICE_ALERT_LEVEL_BAND,
    PRICE_ALERT_PROPOSAL_TTL_SECONDS,
} from '../lib/priceAlertConstants';
import {
    priceAlertExpiresOn,
    priceAlertStartsAfterSession,
} from '../lib/priceAlertExpiry';
import type { PriceAlertBasis, PriceAlertProposal } from '../model';
import {
    readPriceAlertReference,
    type PriceAlertReference,
} from './priceAlertReference';

/**
 * 가격대 알림 제안을 만드는 규칙 — 시그렌즈 AI의 `propose_price_alert` 도구와 분석 카드의 "이 가격대 알림 받기"
 * 액션이 **같은 규칙**을 쓰도록 한 곳에 둔다(시장 제한, 시세 읽기, 가격 범위, 이미 충족 판정, 제안의 만료·세션).
 * 둘 다 가격을 호출자가 보낸 값이 아니라 서버가 읽은 분석·시세에서만 얻는다.
 */

/** 지금 가격이 정해진 뒤에야 알 수 있는 목표(분석에서 읽은 가격대, 사용자가 말한 가격). */
export type PriceAlertTargetOutcome =
    | {
          readonly ok: true;
          readonly target: PriceLevelTarget;
          /** 가격대가 나온 분석의 `analyzedAt`(ISO). 직접 말한 가격이면 null. */
          readonly analysisAt: string | null;
      }
    | { readonly ok: false; readonly error: string };

/**
 * 가격 하나를 `below`·`above` 목표로 만든다. 시세의 ×0.5~×2 밖이면 오타·오해로 보고 거절한다
 * (`PRICE_ALERT_LEVEL_BAND`). 분석 가격대(`analysisAt` 있음)도 같은 범위 검사를 거친다.
 */
export function bandedLevelTarget(
    kind: 'below' | 'above',
    price: number,
    currentPrice: number,
    analysisAt: string | null
): PriceAlertTargetOutcome {
    const withinBand =
        price >= currentPrice * PRICE_ALERT_LEVEL_BAND.min &&
        price <= currentPrice * PRICE_ALERT_LEVEL_BAND.max;
    if (!withinBand) return { ok: false, error: 'out_of_range' };
    return { ok: true, target: { kind, level: price }, analysisAt };
}

/** 목표까지 확인된, 제안으로 묶기 직전의 값. */
export interface PreparedPriceAlert {
    readonly market: PriceAlertRecord['market'];
    readonly currentPrice: number;
    readonly reference: PriceAlertReference;
    readonly startsAfterSession: string;
    readonly analysisAt: string | null;
    readonly condition: PriceLevelCondition;
}

/** 못 만든 이유. `already_met`이면 어느 쪽으로 이미 충족인지(`reason`)와 지금 가격이 함께 온다. */
export interface PrepareFailure {
    readonly ok: false;
    readonly error: string;
    readonly reason?: 'inside' | 'met';
    readonly currentPrice?: number;
}

export interface PreparePriceAlertInput {
    readonly symbol: string;
    readonly market: PriceAlertRecord['market'];
    readonly profile: MarketProfileId;
    /** 시세 조회에 쓰는 심볼(`asset.fmpSymbol ?? symbol`). */
    readonly quoteSymbol: string;
    readonly now: Date;
    /** 지금 가격(시세)을 받아 목표를 정한다. 분석에서 가격대를 읽는 쪽도 여기서 읽는다. */
    readonly resolveTarget: (
        currentPrice: number
    ) => Promise<PriceAlertTargetOutcome>;
}

/**
 * 시세와 마지막 마감 종가를 읽고, 목표를 정하고, 지금 가격이 이미 그 자리에 있지 않은지(`priceLevelStart`) 확인한다.
 * 죽은 한국 리스팅의 낡은 시세는 기준 가격이 아니라 `quote_unavailable`이다. 아무것도 저장하지 않는다.
 */
export async function preparePriceAlert({
    symbol,
    market,
    profile,
    quoteSymbol,
    now,
    resolveTarget,
}: PreparePriceAlertInput): Promise<
    | { readonly ok: true; readonly prepared: PreparedPriceAlert }
    | PrepareFailure
> {
    const startsAfterSession = priceAlertStartsAfterSession(market, now);
    // 시세(지금 가격)와 판정 기준이 되는 마지막 마감 세션의 종가를 함께 읽는다 — 발송기의 분할 판정이 그 종가와 견준다.
    const reference = await readPriceAlertReference({
        symbol,
        quoteSymbol,
        profile,
        startsAfterSession,
        now,
    });
    const quoteMs =
        reference === null || reference.quoteAt === null
            ? undefined
            : Date.parse(reference.quoteAt);
    if (
        reference === null ||
        staleKrListingDate(profile, quoteMs, now.getTime()) !== null
    ) {
        return { ok: false, error: 'quote_unavailable' };
    }
    // 지금 가격(시세)이 구간 밖 입력 검사와 이미 충족 판정의 기준이다.
    const currentPrice = reference.price;
    const target = await resolveTarget(currentPrice);
    if (!target.ok) return { ok: false, error: target.error };
    const start = priceLevelStart(currentPrice, target.target);
    if (!start.ok) {
        // 이미 그 자리에 있거나 넘어선 가격이다.
        return start.reason === 'invalid'
            ? { ok: false, error: 'no_level' }
            : {
                  ok: false,
                  error: 'already_met',
                  reason: start.reason,
                  currentPrice,
              };
    }
    return {
        ok: true,
        prepared: {
            market,
            currentPrice,
            reference,
            startsAfterSession,
            analysisAt: target.analysisAt,
            condition: start.condition,
        },
    };
}

export interface ComposePriceAlertProposalInput {
    readonly prepared: PreparedPriceAlert;
    readonly symbol: string;
    /** 호출자를 가리키는 서명된 해시(`priceAlertSubject`). */
    readonly subject: string;
    readonly basis: PriceAlertBasis;
    readonly now: Date;
}

/** 확인된 값에 호출자·만료를 붙여 제안으로 묶는다. 서명은 호출자가 한다. */
export function composePriceAlertProposal({
    prepared,
    symbol,
    subject,
    basis,
    now,
}: ComposePriceAlertProposalInput): PriceAlertProposal {
    return {
        proposalId: crypto.randomUUID(),
        subject,
        symbol,
        market: prepared.market,
        condition: prepared.condition,
        basis,
        analysisAt: prepared.analysisAt,
        referenceClose: prepared.reference.referenceClose,
        quoteAt: prepared.reference.quoteAt,
        startsAfterSession: prepared.startsAfterSession,
        expiresOn: priceAlertExpiresOn(prepared.market, now),
        exp:
            Math.floor(now.getTime() / MS_PER_SECOND) +
            PRICE_ALERT_PROPOSAL_TTL_SECONDS,
    };
}
