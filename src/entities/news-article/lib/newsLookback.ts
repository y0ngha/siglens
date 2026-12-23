import { MS_PER_DAY } from '@/shared/config/time';

/** 뉴스 목록 화면 표시와 카드별 보강이 쓰는 조회 창(6개월). */
export const NEWS_LOOKBACK_MS = 180 * MS_PER_DAY;

/** {@link NEWS_ANALYSIS_LOOKBACK_MS}의 날수. 모델이 읽는 문구가 이 값을 쓴다. */
export const NEWS_ANALYSIS_LOOKBACK_DAYS = 30;

/**
 * AI 집계 뉴스 분석이 쓰는 조회 창(약 1개월). `NEWS_LOOKBACK_MS`보다 좁게 잡아 LLM이 오래된
 * 맥락으로 신호를 희석하지 않고 최근 동인에 집중하게 한다.
 */
export const NEWS_ANALYSIS_LOOKBACK_MS =
    NEWS_ANALYSIS_LOOKBACK_DAYS * MS_PER_DAY;

/** 출처에서 가져온 최신 기사를 다시 쓰는 시간(분). 같은 종목을 이어서 부를 때(뉴스 분석 다음 종합 분석) 외부 호출을 되풀이하지 않는다. */
export const LATEST_NEWS_CACHE_MINUTES = 10;
