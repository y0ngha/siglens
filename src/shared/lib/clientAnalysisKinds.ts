import type { CompleteAnalysisHandoffResult } from '@y0ngha/siglens-core';

/** 클라이언트 모델이 쓸 수 있는 분석의 종류. core가 마무리할 수 있는 종류와 같다. */
export type ClientAnalysisKind = Extract<
    CompleteAnalysisHandoffResult,
    { status: 'done' }
>['kind'];

/** 종류마다 시간대를 쓰는지. core에 종류가 늘면 여기서 타입 오류가 난다. */
const USES_TIMEFRAME: Readonly<Record<ClientAnalysisKind, boolean>> = {
    technical: true,
    overall: true,
    news: false,
    options: false,
    fundamental: false,
    financials: false,
    congress: false,
    investorFlows: false,
};

/** 도구 스키마의 열거에 쓰는 종류 목록. */
export const CLIENT_ANALYSIS_KINDS: readonly string[] =
    Object.keys(USES_TIMEFRAME);

/** 밖에서 온 값이 분석의 종류인가. */
export function isClientAnalysisKind(
    value: unknown
): value is ClientAnalysisKind {
    return typeof value === 'string' && Object.hasOwn(USES_TIMEFRAME, value);
}

/** 이 종류가 봉 시간대마다 따로 만들어지는 분석인가. */
export function usesTimeframe(kind: ClientAnalysisKind): boolean {
    return USES_TIMEFRAME[kind];
}
