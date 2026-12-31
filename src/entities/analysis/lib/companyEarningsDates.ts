import type { AnalysisInstrument } from '@y0ngha/siglens-core';

/**
 * core에 넘길 실적 발표일. 회사가 아닌 상품(펀드·코인)에는 실적이 없으므로 넘기지 않는다. 종류를 모르면(`undefined`)
 * 주식처럼 그대로 넘긴다.
 */
export function companyEarningsDates(
    instrument: AnalysisInstrument | undefined,
    dates: readonly string[] | undefined
): readonly string[] | undefined {
    return instrument === undefined || instrument.kind === 'stock'
        ? dates
        : undefined;
}
