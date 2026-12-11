import 'server-only';
import { EXPLAINER_TOPICS } from '@/entities/macro-explainer/lib/explainerTopics';
import { queryMatchesTopic } from '@/entities/macro-explainer/lib/selectExplainerTopic';
import { getDatabaseClient } from '@/shared/db/client';
import { DrizzleGuideTopicDemandRepository } from './guideTopicDemandRepository';

/**
 * `get_guide`가 못 찾은 질의를 용어 수요로 기록한다. 질의를 사람이 고른 용어 해설 주제(`EXPLAINER_TOPICS`)에 대어 보고
 * 닿은 주제의 키만 쓴다(주제 대기열과 같은 `queryMatchesTopic` 규칙). 어떤 주제에도 닿지 않으면 아무것도 쓰지 않고
 * 0을 돌려준다. 질의 글자는 저장하지 않으므로 사용자가 입력한 글이 DB에 남지 않고, 개인정보 처리방침에 더할 항목도 없다.
 * 쓴 행 수를 돌려준다. 저장이 실패하면 던진다 — 호출한 도구가 답을 막지 않도록 잡아 로그만 남긴다.
 */
export async function recordGuideTopicDemand(query: string): Promise<number> {
    const topicKeys = EXPLAINER_TOPICS.filter(topic =>
        queryMatchesTopic(query, topic)
    ).map(topic => topic.key);
    if (topicKeys.length === 0) return 0;
    await new DrizzleGuideTopicDemandRepository(getDatabaseClient().db).record(
        topicKeys
    );
    return topicKeys.length;
}
