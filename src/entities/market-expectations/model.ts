import type { FedFundsFuturesContract } from '@/shared/api/yahoo/yahooFedFundsFutures';
import {
    CRYPTO_DERIVS_ENABLED,
    type ExpectationFamily,
    type ExpectationMarket,
    type ExpectationSource,
    type ExpectationSourceKind,
} from '@/shared/config/marketExpectations';

export type {
    ExpectationFamily,
    ExpectationMarket,
    ExpectationSource,
    ExpectationSourceKind,
};

/**
 * 구간 결과의 경계. `lower` 초과 `upper` 이하이고 `null`은 그쪽이 열려 있다는 뜻이다.
 * 언어별 문구("3.5% 이하")는 표시 계층이 카탈로그로 만든다 — 모델에는 로케일 문자열을 두지 않는다.
 */
export interface OutcomeBounds {
    readonly lower: number | null;
    readonly upper: number | null;
    /** 값 단위 접미사(`%`). 단위가 없으면 생략. */
    readonly unit?: string;
}

/** 결과 하나. `prob`은 0~1이다(화면이 5%p로 묶는 일은 표시 계층 몫). */
export interface ExpectationOutcome {
    /** 안정 키(`h25`, `lt:3.0`, `b:3.0-3.1`). 1주 전 값과 맞출 때 쓴다. */
    readonly key: string;
    /**
     * 출처가 준 이름(`Hike 25bps`) 그대로. 사다리에서 만든 구간은 출처 이름이 없어 `null`이고 `bounds`를 쓴다.
     */
    readonly label: string | null;
    /** 사다리에서 만든 구간의 경계. 출처가 이름을 준 결과는 생략. */
    readonly bounds?: OutcomeBounds;
    readonly prob: number;
}

export interface ExpectationScalar {
    readonly value: number;
    readonly unit: string;
    /** 최근 1년 안에서 이 값의 백분위(0~100). */
    readonly pctile1y?: number;
}

export interface ExpectationLiquidity {
    /** 24시간 거래액(달러). Kalshi는 계약 명목가가 1달러라 계약 수를 그대로 쓴다(상한 근사). */
    readonly volume24hUsd: number | null;
    readonly openInterest: number | null;
    /** 대표 결과의 호가 차이(0~1). */
    readonly spread: number | null;
}

/**
 * 정규화한 시장 기대 값. 출처가 달라도 같은 모양이라 페이지·분석 프롬프트·SiglensAI가 한 코드로 읽는다.
 *
 * 말할 수 있는 범위는 `sourceKind`가 정한다: `futures`만 "가격에 반영"이고 `prediction_market`은
 * "예측시장 참가자들은 ~로 본다"다.
 */
export interface MarketExpectation {
    readonly family: ExpectationFamily;
    /** 무엇에 대한 기대인가(`fomc:2027-01-27`, `cpi:2026-11`, `spx-week:2026-12-18`). */
    readonly subject: string;
    readonly market: ExpectationMarket;
    readonly source: ExpectationSource;
    readonly sourceKind: ExpectationSourceKind;
    /** 분포형이면 결과 목록, 스칼라형이면 `null`. */
    readonly outcomes: readonly ExpectationOutcome[] | null;
    readonly scalar: ExpectationScalar | null;
    /** 결과가 정해지는 시각 ISO. */
    readonly resolvesAt: string | null;
    readonly liquidity: ExpectationLiquidity;
    readonly quality: 'ok' | 'thin';
    /** 예측시장의 원래 질문 문장. 다른 출처는 `null`. */
    readonly question: string | null;
    /**
     * 출처 설정이 주는 영어 표시 이름(CFTC 계약: `S&P 500 E-mini`). `question`은 예측시장 질문 전용이라 따로 둔다.
     * 영속성: Redis 최신값(JSON 항목)에만 실리고 `expectation_snapshots` 행에는 컬럼이 없어 저장되지 않는다 —
     * 일일 스냅샷에서 읽은 항목은 `label`이 없으니 필요하면 `subject`의 코드로 설정(`CFTC_*_CONTRACTS`)에서 다시 찾는다.
     * 현지화는 코드를 키로 한 카탈로그가 맡는다. 라벨을 싣는 출처는 CFTC뿐이고 나머지 출처는 생략(또는 `null`)이다.
     */
    readonly label?: string | null;
    /** 출처 안의 식별자(Kalshi 이벤트 티커, Polymarket 슬러그, FRED 시리즈 ID). */
    readonly sourceRef: string;
    /** 이 값을 받은 시각 ISO. */
    readonly asOf: string;
    /** 같은 `subject`·`sourceKind`에서 거래액이 가장 큰 쪽. */
    readonly primary: boolean;
}

/**
 * 수집 단위(한 번의 호출 묶음). `ExpectationSource`와 다른 점: 펀딩비는 Binance→OKX 대체라 어느 거래소가 답하든 한
 * 묶음(`funding`)으로 건강을 센다.
 */
export const EXPECTATION_SOURCE_GROUPS = [
    'zq',
    'kalshi',
    'polymarket',
    'fred',
    'cftc',
    'deribit',
    'funding',
] as const;
export type ExpectationSourceGroup = (typeof EXPECTATION_SOURCE_GROUPS)[number];

/** 코인 파생 수집 단위. `CRYPTO_DERIVS_ENABLED`가 꺼져 있으면 수집하지 않으므로 계획·건강 점검·알림이 세지 않는다. */
export const CRYPTO_DERIVS_SOURCE_GROUPS: readonly ExpectationSourceGroup[] = [
    'deribit',
    'funding',
];

/** 지금 실제로 수집하는 단위. 수집이 꺼진 코인 파생 단위는 빠진다. */
export const ACTIVE_SOURCE_GROUPS: readonly ExpectationSourceGroup[] =
    EXPECTATION_SOURCE_GROUPS.filter(
        group =>
            CRYPTO_DERIVS_ENABLED ||
            !CRYPTO_DERIVS_SOURCE_GROUPS.includes(group)
    );

/** 한 수집 단위의 이번 결과. `detail`은 실패 사유 한 줄(성공이면 `null`). */
export interface SourceStatus {
    readonly group: ExpectationSourceGroup;
    readonly ok: boolean;
    readonly detail: string | null;
    /**
     * 부분(FRED 시리즈)마다 건강을 재는 단위에서 이번에 빠진 부분. 있으면 나머지 부분은 정상으로 센다. 없으면 단위 전체의
     * 성공 여부를 모든 부분에 쓴다(시간 초과·예외처럼 단위가 통째로 실패한 경우).
     */
    readonly failedParts?: readonly string[];
}

/** 연방기금 선물(ZQ) 월물 원본. 확률은 core가 나중에 계산하므로 가격 그대로 보관한다. */
export interface ZqRaw {
    /** 마지막으로 성공한 수집 시각 ISO. */
    readonly asOf: string;
    readonly contracts: readonly FedFundsFuturesContract[];
    readonly missing: readonly string[];
}

/** Redis에 두는 가족별 최신 값(`mx:latest:v1:{family}`). */
export interface LatestExpectations {
    readonly asOf: string;
    readonly items: readonly MarketExpectation[];
}

/** `expectation_snapshots` 한 행. */
export interface ExpectationSnapshotRow {
    /** 수집한 UTC 날짜 `YYYY-MM-DD`. */
    readonly asOfDate: string;
    readonly family: ExpectationFamily;
    readonly subject: string;
    readonly market: ExpectationMarket;
    readonly source: ExpectationSource;
    readonly sourceKind: ExpectationSourceKind;
    readonly outcomes: readonly ExpectationOutcome[] | null;
    readonly scalar: ExpectationScalar | null;
    readonly liquidity: ExpectationLiquidity;
    readonly quality: 'ok' | 'thin';
    readonly question: string | null;
    readonly resolvesAt: Date | null;
    readonly sourceRef: string;
    readonly capturedAt: Date;
}

/** 지표 하나의 발표 +60분 반응. `unit`은 `macroChangeUnit`. */
export interface IndexReactionEntry {
    readonly change: number;
    readonly unit: 'pct' | 'bp';
}

/** 기록 당시 가장 가까운 스냅샷의 분포. */
export interface ExpectedSnapshot {
    readonly source: ExpectationSource;
    readonly asOfDate: string;
    readonly outcomes: readonly ExpectationOutcome[];
}

/** `expectation_outcomes` 한 행. */
export interface ExpectationOutcomeRecord {
    readonly subject: string;
    readonly resolvedAt: Date;
    readonly actual: number;
    readonly unit: string;
    readonly hitBucket: boolean | null;
    readonly expected: ExpectedSnapshot | null;
    readonly indexReaction: Readonly<Record<string, IndexReactionEntry>> | null;
}
