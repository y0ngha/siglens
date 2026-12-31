import type { NewsAnalysisResponse } from '@y0ngha/siglens-core';
import type {
    MarketIssueTopicValue,
    MarketNewsScopeValue,
} from '@/shared/db/constants';
import type { NewsDisplayItem } from '@/shared/lib/types';

/**
 * `market_news` 행 — 표시 투영 + 저장 필드 + 티커. 표시 전용 메타데이터로는 내보내지
 * 않는 DB 행 필드로 `NewsDisplayItem`을 확장한다.
 */
export interface MarketNewsRow extends NewsDisplayItem {
    /**
     * 항상 `null`이다. 읽기 경로가 `body_en`을 SELECT하지 않는다 — 이 값을 읽는
     * 유일한 소비자(core `newsCardPrompt`)는 DB 행이 아니라 FMP 응답 객체를 받는다.
     * core의 `EnrichedNewsItem` 형상을 맞추려고 필드만 남겨 둔다.
     */
    bodyEn: string | null;
    /** 센티널 버킷 심볼(예: `__NEWS_CRYPTO__`). URL에는 노출되지 않는다. */
    symbol: string;
    /** 표시 칩용 기사 자체 티커 심볼. general/articles는 `[]`. */
    tickers: string[];
    /** LLM 분석이 붙은 시각. 분석 전에는 `null`. */
    analyzedAt: Date | null;
}

/**
 * 뉴스 카드 분석이 정한 분류(`market_news.scope`·`topic`·`event_key`). 값이 없으면 `null`(분석 전·모델이 못 정함).
 * `market_news`를 쓰는 쪽이 소유하고, 주요 이슈(`market-issue`)는 이 열을 읽기만 한다.
 */
export interface MarketNewsClassification {
    scope: MarketNewsScopeValue | null;
    topic: MarketIssueTopicValue | null;
    eventKey: string | null;
}

/** `/news/[category]`가 SSR로 읽은 다이제스트(`peekMarketNewsDigestStatic`). */
export interface MarketNewsDigestSeed {
    readonly digest: NewsAnalysisResponse;
    /**
     * 지금 기사 구성으로 만든 글이 아니라 마지막 생성본이면 참이다. 화면은 이 글을 먼저 보여 주되 새 글을 요청해야 한다
     * (`useMarketNewsDigest`).
     */
    readonly fallback: boolean;
    /** 이 글을 만든 시각(ISO). 모르면 `null` — 지어내지 않는다. */
    readonly generatedAt: string | null;
}
