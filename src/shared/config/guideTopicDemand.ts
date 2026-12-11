import { MS_PER_DAY } from '@/shared/config/time';

/**
 * 가이드 용어 수요(`guide_topic_demand`)의 보관·판정 기준.
 *
 * `get_guide`가 못 찾은 질의는 글자를 저장하지 않는다. 사람이 고른 용어 해설 주제(`EXPLAINER_TOPICS`)에 닿을 때만
 * 그 주제 키와 시각을 한 행으로 남긴다. 질의 글자·사용자·대화·IP는 어디에도 쓰지 않으므로 개인정보 처리방침에
 * 더할 항목이 없다. 90일이 지난 행은 보존 크론(`web-search-retention`)이 지운다.
 * 용어 해설 주제 대기열은 최근 30일에 같은 주제로 모이는 행이 3개 이상일 때만 그 주제를 후보로 올린다.
 */
export const GUIDE_TOPIC_DEMAND_RETENTION_DAYS = 90;
export const GUIDE_TOPIC_DEMAND_RETENTION_MS =
    GUIDE_TOPIC_DEMAND_RETENTION_DAYS * MS_PER_DAY;

export const GUIDE_TOPIC_DEMAND_WINDOW_DAYS = 30;
export const GUIDE_TOPIC_DEMAND_WINDOW_MS =
    GUIDE_TOPIC_DEMAND_WINDOW_DAYS * MS_PER_DAY;
export const GUIDE_TOPIC_DEMAND_MIN_COUNT = 3;

/** 집계로 읽는 서로 다른 주제 키 수 상한(주제 목록이 이보다 짧아도 안전 상한으로 둔다). */
export const GUIDE_TOPIC_DEMAND_COUNT_ROWS_MAX = 500;
