import { MS_PER_DAY, MS_PER_MINUTE } from '@/shared/config/time';

/**
 * `market-pulse` 크론이 15분마다 저장하는 거시 지표 목록과 보관 정책.
 *
 * FMP로 받는 심볼과 Yahoo(`chart()` 배치)로 받는 심볼을 나눠 둔다 — Yahoo `v7/quote`는 서버에서 401이라 쓰지 않는다.
 * 변화 단위는 `macroChangeUnit`이 정한다. 저장하는 `change_pct`는 **모든 지표에서 가격의 % 변화**다 — 금리(`^TNX`, `2YY=F`)도
 * 수익률 자체의 % 변화이지 bp가 아니다(수익률 4.00 → 4.04면 `change_pct`는 1.0). bp 반응은 두 스냅샷의 가격 차이로 계산한다
 * (`reactionWindow`가 가격 차이 × 100을 낸다).
 */

export const MACRO_FMP_INSTRUMENTS = [
    '^GSPC',
    '^DJI',
    '^IXIC',
    '^RUT',
    '^VIX',
    'GCUSD',
    'BTCUSD',
] as const;

export const MACRO_YAHOO_INSTRUMENTS = [
    '^NDX',
    'ES=F',
    'NQ=F',
    '^TNX',
    '2YY=F',
    'DX-Y.NYB',
    'CL=F',
    'NG=F',
    'KRW=X',
] as const;

export const MACRO_INSTRUMENTS = [
    ...MACRO_FMP_INSTRUMENTS,
    ...MACRO_YAHOO_INSTRUMENTS,
] as const;

export type MacroInstrument = (typeof MACRO_INSTRUMENTS)[number];

export type MacroSnapshotSource = 'fmp' | 'yahoo';

/**
 * 사건 반응(`reactionWindow`)의 변화를 어떤 단위로 보여 줄지. `bp`는 금리처럼 가격이 이미 %인 지표의 두 스냅샷 **가격 차이**(1%p = 100bp)다.
 * 저장된 `change_pct` 열의 단위가 아니다 — 그 열은 금리도 % 변화다.
 */
export type MacroChangeUnit = 'pct' | 'bp';

const BP_INSTRUMENTS: readonly string[] = ['^TNX', '2YY=F'];

export function macroChangeUnit(instrument: string): MacroChangeUnit {
    return BP_INSTRUMENTS.includes(instrument) ? 'bp' : 'pct';
}

/** 슬롯 크기(분). 슬롯 시작 시각은 UTC 15분 경계다. */
export const MACRO_SLOT_MINUTES = 15;
export const MACRO_SLOT_MS = MACRO_SLOT_MINUTES * MS_PER_MINUTE;

/** 스냅샷 보관 기간(일). 이보다 오래된 슬롯은 `pruneBefore`가 지운다. */
export const MACRO_SNAPSHOT_RETENTION_DAYS = 30;
export const MACRO_SNAPSHOT_RETENTION_MS =
    MACRO_SNAPSHOT_RETENTION_DAYS * MS_PER_DAY;
