/**
 * AI 수급 해석이 **로딩 중일 때만**(스켈레톤) 잡아 두는 최소 높이(`InvestorFlowsSummary`가 스켈레톤을 감싼다). 결과 카드는
 * 제목, 요약 문장, 닫힌 "자세히 보기" 한 줄이라 모바일에서 13rem 안팎이다. 요약 길이가 달라 몇 줄 차이는 남는다.
 * Tailwind가 클래스를 찾도록 리터럴로 둔다.
 */
export const SUMMARY_RESERVED_HEIGHT = 'min-h-[13rem] sm:min-h-[12rem]';
