import type {
    AnalysisInstrument,
    InstrumentNotice,
} from '@y0ngha/siglens-core';

/**
 * 분석 화면에 보일 상품 안내. 결과에 `instrumentNotice`가 없는 옛 분석에만 쓴다(있으면 결과의 값이 이긴다).
 *
 * core `instrumentNoticeOf`(3.27.0)의 사본이다. core가 공개 export하지 않는다(`@internal`). core의 규칙이 바뀌면 함께
 * 바꾼다.
 *
 * - `leveraged_etf`·`inverse_etf`는 그 종류 그대로다.
 * - 그 밖의 종류에 1이 아닌 배수가 있으면 부호로 정한다. 0과 유한하지 않은 배수는 모르는 것으로 본다.
 * - 배수 없는 `etf`·`etn`은 `etf`, 주식과 코인은 `null`이다.
 */
export function instrumentNoticeFor(
    instrument: AnalysisInstrument | undefined
): InstrumentNotice | null {
    if (instrument === undefined) return null;
    const { kind, leverage } = instrument;
    if (kind === 'leveraged_etf' || kind === 'inverse_etf') return kind;
    if (
        leverage !== undefined &&
        Number.isFinite(leverage) &&
        leverage !== 0 &&
        leverage !== 1
    )
        return leverage < 0 ? 'inverse_etf' : 'leveraged_etf';
    return kind === 'etf' || kind === 'etn' ? 'etf' : null;
}
