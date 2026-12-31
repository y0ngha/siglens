import type { NewsAnalysisResponse } from '@y0ngha/siglens-core';

/**
 * 다이제스트에 보여 줄 본문이 있는가.
 *
 * 모델이 깨진 응답을 주면 core 정규화는 던지지 않고 도입 문단과 주요 사건이 모두 빈 결과를 돌려준다. 그 결과를
 * 성공으로 다루면 마지막 생성본을 빈 글로 덮고 한 시간 동안 다시 만들지 못한다.
 */
export function hasDigestBody(digest: NewsAnalysisResponse): boolean {
    return (
        digest.currentDriverKo.trim() !== '' ||
        digest.keyEventsKo.some(event => event.trim() !== '')
    );
}
