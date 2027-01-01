import type {
    BarsData,
    EarlySessionEnd,
    FearGreedHistoryPoint,
    FearGreedSnapshot,
} from '@y0ngha/siglens-core';

/**
 * 차트가 받는 봉 한 벌. 봉과 지표에, 그 봉이 정규장 마감 전에 끝나는지의 판정을 더한 모양이다.
 *
 * `earlySessionEnd`가 `null`이면 마감까지 닿는 봉, 판정하지 않는 봉(일봉, 4시간봉, 24시간 시장), 또는 근거가 모자란 봉이다.
 * 같은 시각에 일찍 끝난 세션이 셋보다 적거나 끝난 세션의 5분의 4에 못 미치면 core가 판정하지 않는다. 키가 아예 없는 값도
 * 있다: 이 필드가 생기기 전에 정적 캐시에 저장된 값과 일봉뿐인 서버 시드(`toSeedBarsData`). 읽는 쪽은 `null`과 같게 본다.
 */
export interface ChartBarsData extends BarsData {
    readonly earlySessionEnd?: EarlySessionEnd | null;
}

/**
 * 종목 공포·탐욕 한 벌 — 서버가 5년 일봉으로 계산한 현재 스냅샷과 history.
 * 서버 계산(`lib/symbolFearGreed`)과 그 결과를 읽는 클라이언트(위젯 훅)가 같은 모양을 쓴다.
 */
export interface SymbolFearGreedSeries {
    readonly snapshot: FearGreedSnapshot | null;
    readonly history: FearGreedHistoryPoint[];
}
