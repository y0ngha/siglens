/**
 * news-article 엔티티의 타입 정의 — 위젯 훅이 구현 모듈(`lib/`·`actions/`) 대신 여기서 타입을 import한다.
 */
import type { NewsItem, RunNewsAnalysisResult } from '@y0ngha/siglens-core';
import type {
    AnalysisGateBlockedResult,
    NewsDisplayItem,
} from '@/shared/lib/types';

/** `sentiment`·`priceImpact`가 `null`이면 아직 AI 보강 전이다. */
export interface EnrichableCard {
    sentiment: unknown;
    priceImpact: unknown;
}

/** 목록 폴러의 호출부별 차이. */
export interface CardListPollPolicy {
    /**
     * "전부 보강됨"으로 끝내고 스피너를 끄기 전에 지나야 하는 최소 폴 수. 종목 뉴스는 서버가
     * 뒤에서 새 기사를 받아오는 중일 수 있어 몇 번은 더 확인한다. 마켓 뉴스는 `0`.
     */
    completeMinPolls: number;
    /** 실패도 폴 수로 센다(종목 뉴스) — 실패만 이어지는 빈 목록이 상한까지 끌지 않게. */
    errorsCountAsPolls: boolean;
    /** 5분 상한으로 끝날 때도 완료 알림(`completedItems`)을 보낸다(종목 뉴스). */
    completeOnTimeout: boolean;
}

/** 뉴스 분석 서버 액션의 최종 반환 — core의 뉴스 결과에 siglens 쪽 게이트 오류를 더한 것. */
export type SubmitNewsAnalysisActionResult =
    | RunNewsAnalysisResult
    | AnalysisGateBlockedResult;

/** `news` 테이블 행의 도메인 표현. 표시용 투영(`NewsDisplayItem`)에 영속 전용 필드를 더한다. */
export interface NewsRow extends NewsDisplayItem {
    /**
     * 항상 `null`이다 — 사유는 `toNewsRow`의 주석 참조.
     * core `EnrichedNewsItem` 형상을 맞추기 위한 placeholder다.
     */
    bodyEn: string | null;
    /** 기사가 속한 심볼 — core `NewsItem`에는 있지만 `NewsDisplayItem`에는 없다. */
    symbol: string;
    /** LLM 분석이 붙은 시각. 분석 전에는 null. */
    analyzedAt: Date | null;
}

/**
 * 최신 기사를 찾은 출처 하나의 결과. `failed`는 기사가 없는 것이 아니라 가져오지 못한 것이고, `skipped`는 검색할 한국어 이름을
 * 몰라 찾지 않은 것이다.
 */
export interface LatestNewsSource {
    readonly name: 'FMP' | 'Naver' | 'Yahoo Finance';
    readonly status: 'ok' | 'failed' | 'skipped';
    /** 찾은 기사 수(중복 제외). */
    readonly count: number;
}

/** 출처에서 방금 가져온 기사. */
export interface LatestNews {
    /** 최신순. 아직 아무 모델도 분류하지 않은 원문이다. */
    readonly articles: readonly NewsItem[];
    readonly sources: readonly LatestNewsSource[];
}
