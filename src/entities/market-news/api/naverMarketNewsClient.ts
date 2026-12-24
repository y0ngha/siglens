import { searchNaverNews } from '@/shared/api/naver/naverSearch';
import { kstDateKey } from '@/shared/lib/etTimeUtils';
import {
    CATEGORY_CONFIG,
    type NewsFeedCategoryId,
} from '../lib/categoryConfig';
import type {
    MarketNewsClientPort,
    MarketNewsItem,
} from '../lib/marketNewsClientPort';
import { mergeNaverNewsBatches } from '../lib/mergeNaverNewsBatches';

const LOG_TAG = '[naverMarketNewsClient]';

/**
 * 질의 1건당 요청 건수.
 *
 * FMP 경로(`FMP_NEWS_FETCH_LIMIT = 50`)보다 작게 잡은 이유: 네이버는 질의를 여러 번
 * 돌려 합치므로 질의당 50이면 네 질의에 200건이 되고, 그 전부가 카드 단위 LLM 분석 대상이 된다.
 * 30 × 4 = 120건에서 중복을 걷어내면 100건 안팎이다(실측 2026-12-24).
 */
const NAVER_QUERY_COUNT = 30;

/**
 * 오늘 기사를 찾는 검색어. 한국 시황 기사는 본문에 `24일 코스피는…`처럼 날짜를 쓰므로, 날짜를 넣으면 정확도순에서도
 * 그날 기사가 올라온다(실측 2026-12-24, 12시간 안 기사: `코스피` 30건 중 7건, `코스피 24일` 20건 중 20건).
 * 그날 기사가 아직 없는 날에도 며칠 안 기사가 온다(다음 날인 `코스피 25일` 20건 중 19건이 7일 안).
 */
function todayQuery(query: string): string {
    const day = Number(kstDateKey(new Date()).slice(-2));
    return `${query} ${day}일`;
}

/**
 * 한국 시장 뉴스 클라이언트 — 네이버 검색 API.
 *
 * FMP 플랜에 KRX가 없어 국내 증시 시장 단위 피드는 이것이 유일한 소스다.
 * 종목 단위 어댑터(`entities/news-article`의 `NaverNewsClient`)와 저수준 검색
 * 함수·정규화를 공유한다 — 필드 의미(특히 `sourceLanguage: 'ko'`)가 갈리면
 * 한쪽 경로만 프롬프트에서 번역 지시를 받는다.
 *
 * 자격증명이 없거나 네이버가 실패하면 `searchNaverNews`가 `[]`로 degrade하므로
 * 이 클래스는 던지지 않는다 — 한국 카테고리만 비고 다른 카테고리는 영향받지 않는다.
 */
export class NaverMarketNewsClient implements MarketNewsClientPort {
    async fetchCategoryNews(
        category: NewsFeedCategoryId,
        lookbackMs: number
    ): Promise<MarketNewsItem[]> {
        const cfg = CATEGORY_CONFIG[category];
        if (cfg.source !== 'naver') {
            // 배선 실수(FMP 카테고리를 네이버 클라이언트로 보냄)를 조용한 빈 피드가
            // 아니라 로그로 드러낸다. 던지지 않는 이유는 클래스 주석 참조.
            console.error(
                `${LOG_TAG} non-naver category routed here`,
                category
            );
            return [];
        }

        const cutoff = new Date(Date.now() - lookbackMs);
        /*
         * 질의 전부 + **오늘 날짜를 넣은 보조 질의 하나**.
         *
         * 네이버 검색은 정확도순뿐이라 최신을 보장하지 않는다. 뉴스가 뜸한 주에는 상위
         * 결과가 전부 lookback 창 밖으로 밀려 컷오프 뒤에 한 줌만 남고, 그러면
         * `/news/kr`이 200 + 안내문 + noindex로 굳는다 — 로그는 전부 `200 OK`라 아무
         * 신호가 없다.
         *
         * 그래서 첫 질의(가장 넓은 키워드)를 날짜와 함께 한 번 더 돌려 바닥을 깐다.
         * 겹치는 기사는 `mergeNaverNewsBatches`가 걷어낸다.
         */
        const primaryQuery = cfg.naverQueries[0];
        const queries = [
            ...cfg.naverQueries,
            ...(primaryQuery === undefined ? [] : [todayQuery(primaryQuery)]),
        ];
        const batches = await Promise.all(
            queries.map(query =>
                searchNaverNews(query, NAVER_QUERY_COUNT, LOG_TAG)
            )
        );

        return mergeNaverNewsBatches(batches, cfg.sentinel, cutoff);
    }
}
