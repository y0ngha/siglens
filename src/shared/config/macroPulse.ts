import { MS_PER_DAY, MS_PER_MINUTE } from '@/shared/config/time';

/**
 * `market-pulse` 크론이 15분마다 저장하는 거시 지표 목록과 보관 정책.
 *
 * FMP로 받는 심볼과 Yahoo(`chart()` 배치)로 받는 심볼을 나눠 둔다 — Yahoo `v7/quote`는
 * 먼저 받는 crumb에 기대, 그 발급이 막히면 전부 실패하므로 쓰지 않는다.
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
    // 한국 시장 이슈(`MARKET_ISSUES_KR_ENABLED`)의 반응 지표. 코스피·코스닥 지수는 Yahoo 차트 시세로 받는다.
    '^KS11',
    '^KQ11',
] as const;

export const MACRO_INSTRUMENTS = [
    ...MACRO_FMP_INSTRUMENTS,
    ...MACRO_YAHOO_INSTRUMENTS,
] as const;

export type MacroInstrument = (typeof MACRO_INSTRUMENTS)[number];

export type MacroSnapshotSource = 'fmp' | 'yahoo';

/** 연속 선물 심볼(`CL=F` 등)인가. 가리키는 월물이 바뀌어서, 시점이 다른 두 값의 차이는 같은 월물의 변화가 아닐 수 있다. */
export function isContinuousFuture(instrument: string): boolean {
    return instrument.endsWith('=F');
}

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

/**
 * 거시 지표 15분 슬롯의 "같이 움직였나" 판정 기준(`findCoMovements`). 슬롯 하나와 바로 앞 슬롯의 가격 변화를
 * 지표마다 자기 임계값과 견주고, 임계값을 넘은 지표가 `CO_MOVE_MIN_INSTRUMENTS`개 이상이면서
 * `CO_MOVE_MIN_GROUPS`개 이상의 묶음에 걸쳐 있으면 "같이 움직인 슬롯"이다. 지수와 선물처럼 한 묶음 안에서
 * 같이 움직이는 것은 당연해서 묶음 수를 함께 본다.
 *
 * 임계값은 15분 변화 기준이다: `pct`는 %, `bp`는 베이시스포인트(금리). 모두 **잠정값**이다: 평온한 날 15분 변동폭
 * 표준편차(σ)의 대략 2배(2σ)를 어림해 잡았고(예: 달러지수 0.15%, 변동성지수 4% = 지수 20일 때 약 0.8포인트, 금리 2.5bp)
 * 실측한 분포가 아니다. 쌓인 15분 스냅샷으로 지표별 σ를 재면 그 값으로 바꾼다. 값은 도구 결과에 그대로 실려 모델이
 * 기준을 함께 말한다. 평온한 날 0슬롯, 큰 사건일에 5슬롯 이하가 나오는지는 `coMovement.test.ts`가 지킨다.
 */
export const CO_MOVE_MIN_INSTRUMENTS = 3;
export const CO_MOVE_MIN_GROUPS = 2;

export type MacroGroup =
    | 'equity'
    | 'equity_kr'
    | 'rates'
    | 'volatility'
    | 'gold'
    | 'crypto'
    | 'oil'
    | 'gas'
    | 'dollar';

interface CoMoveRule {
    group: MacroGroup;
    /** 이 값(`macroChangeUnit` 단위의 절대 변화) 이상이면 임계값을 넘은 것이다. */
    threshold: number;
}

export const CO_MOVE_RULES: Record<MacroInstrument, CoMoveRule> = {
    '^GSPC': { group: 'equity', threshold: 0.2 },
    '^DJI': { group: 'equity', threshold: 0.2 },
    '^IXIC': { group: 'equity', threshold: 0.25 },
    '^RUT': { group: 'equity', threshold: 0.3 },
    '^NDX': { group: 'equity', threshold: 0.25 },
    'ES=F': { group: 'equity', threshold: 0.2 },
    'NQ=F': { group: 'equity', threshold: 0.25 },
    '^VIX': { group: 'volatility', threshold: 4 },
    GCUSD: { group: 'gold', threshold: 0.3 },
    BTCUSD: { group: 'crypto', threshold: 0.8 },
    '^TNX': { group: 'rates', threshold: 2.5 },
    '2YY=F': { group: 'rates', threshold: 2.5 },
    'DX-Y.NYB': { group: 'dollar', threshold: 0.15 },
    // 한국 시장(코스피·코스닥·원/달러)은 한 묶음이다. 미국 지수와 같은 `equity`에 두면 코스피와 미국 지수가 "서로 다른 시장"이
    // 아니라 한 묶음으로 세어지고, 코스피·코스닥·원화만 움직여도 `equity`+`dollar` 두 묶음이 돼 "같이 움직인 슬롯"이 된다.
    // 한 묶음으로 두면 한국 시장 안의 움직임만으로는 묶음 수 조건(`CO_MOVE_MIN_GROUPS`)을 못 채운다.
    'KRW=X': { group: 'equity_kr', threshold: 0.2 },
    '^KS11': { group: 'equity_kr', threshold: 0.3 },
    '^KQ11': { group: 'equity_kr', threshold: 0.4 },
    'CL=F': { group: 'oil', threshold: 0.6 },
    'NG=F': { group: 'gas', threshold: 1.2 },
};

/**
 * 앞 슬롯과의 시세 시각 차이가 이보다 크면 그 변화는 "움직임"이 아니라 휴장 뒤 갭이라 건너뛴다(개장 슬롯에서 지수가
 * 모두 한꺼번에 튀는 것으로 읽히지 않게).
 */
export const CO_MOVE_MAX_QUOTE_GAP_MINUTES = 60;
export const CO_MOVE_MAX_QUOTE_GAP_MS =
    CO_MOVE_MAX_QUOTE_GAP_MINUTES * MS_PER_MINUTE;
