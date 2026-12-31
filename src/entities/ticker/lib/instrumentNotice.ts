import type {
    AnalysisInstrument,
    InstrumentNotice,
} from '@y0ngha/siglens-core';

/**
 * 페이지가 아는 상품 종류로 정한 분석 화면의 안내. 결과의 `instrumentNotice`가 비었을 때 쓴다(값이 있으면 결과가 이긴다).
 *
 * core `instrumentNoticeOf`의 사본이다. core가 공개 export하지 않는다(`@internal`). `instrumentNotice.test.ts`가 core
 * `runAnalysis`의 결과와 대조한다.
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

/**
 * 화면에 보일 안내를 분석 결과의 값과 페이지가 아는 값 가운데 고른다. 결과의 값이 있으면 그 값을 쓴다. 다만 결과는 일반
 * 펀드(`etf`)인데 페이지가 레버리지나 인버스를 알고 있으면 페이지의 값을 쓴다: 이름을 읽지 못한 채 만든 한국 상장 펀드의
 * 분석은 상장 유형만으로 `etf`가 되어, 그대로 두면 더 구체적인 안내를 가린다. 결과에 값이 없으면(필드가 생기기 전의
 * 결과, 자산 정보를 읽지 못한 결과, 첫 분석을 기다리는 동안) 페이지의 값이다.
 */
export function pickInstrumentNotice(
    fromResult: InstrumentNotice | null | undefined,
    fromPage: InstrumentNotice | null | undefined
): InstrumentNotice | null {
    const page = fromPage ?? null;
    if (fromResult === null || fromResult === undefined) return page;
    if (fromResult === 'etf' && page !== null && page !== 'etf') return page;
    return fromResult;
}
