/**
 * 마지막 종가를 읽으려는 일봉 요청의 창(일). 시세(`yahooChartQuote`)와 연방기금 선물(`yahooFedFundsFutures`)이 함께 쓴다.
 *
 * Yahoo는 CME 그룹 선물의 일봉 요청 창이 7일 이하이면 봉을 하나도 주지 않는다(2027-01-01 실측). 2주면 연말연시 연휴가 끼어도
 * 마지막 거래일 봉이 들어온다.
 */
export const YAHOO_DAILY_WINDOW_DAYS = 14;
