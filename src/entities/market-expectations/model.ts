import type {
    ExpectationFamily,
    ExpectationMarket,
    ExpectationSource,
    ExpectationSourceKind,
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
    /** 출처 안의 식별자(Kalshi 이벤트 티커, Polymarket 슬러그, FRED 시리즈 ID). */
    readonly sourceRef: string;
    /** 이 값을 받은 시각 ISO. */
    readonly asOf: string;
    /** 같은 `subject`·`sourceKind`에서 거래액이 가장 큰 쪽. */
    readonly primary: boolean;
}
