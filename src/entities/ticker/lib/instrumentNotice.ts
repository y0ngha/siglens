import type { InstrumentNotice } from '@y0ngha/siglens-core';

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
