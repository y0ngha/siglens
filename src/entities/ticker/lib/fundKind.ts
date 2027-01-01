import type { AnalysisInstrument } from '@y0ngha/siglens-core';

/** 상품 종류(`AnalysisInstrument.kind`). */
export type InstrumentKind = AnalysisInstrument['kind'];

/** 펀드(ETF와 ETN)인 상품 종류. */
const FUND_KINDS: ReadonlySet<InstrumentKind> = new Set<InstrumentKind>([
    'etf',
    'leveraged_etf',
    'inverse_etf',
    'etn',
]);

/**
 * 이 종류가 펀드인가. 탭 목록, 펀더멘털과 재무제표 탭, AI 펀더멘털 분석, 종합 분석의 펀더멘털 축, 에이전트 도구가
 * 모두 이 함수로 가른다. 종류를 모르면(`undefined`) 펀드라고 하지 않는다.
 *
 * 종류를 정하는 규칙(`instrumentProfile.ts`)과 파일을 나눈 것은 탭 줄이 클라이언트 컴포넌트라서다. 같이 두면 이름 규칙
 * 전체가 브라우저 번들에 실린다.
 */
export function isFundKind(kind: InstrumentKind | undefined): boolean {
    return kind !== undefined && FUND_KINDS.has(kind);
}
